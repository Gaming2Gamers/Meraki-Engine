//! Zero-dependency RFC 8259 JSON parser and HuggingFace `.safetensors` (F32)
//! parser + 2-hidden-layer SiLU residual MLP evaluator for the Gemmai ∞
//! NeuralFMU WebAssembly kernel.

pub const HIDDEN_DIM: usize = 64;
pub const MIN_DOF: usize = 1;
pub const MAX_DOF: usize = 92;

const MAX_HEADER_BYTES: usize = 16 * 1024 * 1024;
const MAX_JSON_DEPTH: usize = 64;

/// Compact zero-dependency RFC 8259 JSON parser shared by `safetensors.rs`
/// and `ode.rs` (`resources/physics_params.json`).
pub mod json {
    use super::MAX_JSON_DEPTH;

    #[derive(Debug, Clone)]
    #[allow(dead_code)]
    pub enum JsonValue {
        Null,
        Bool(bool),
        Number(f64, Option<u64>),
        Str(String),
        Array(Vec<JsonValue>),
        Object(Vec<(String, JsonValue)>),
    }

    impl JsonValue {
        pub fn as_object(&self) -> Option<&[(String, JsonValue)]> {
            match self {
                JsonValue::Object(entries) => Some(entries.as_slice()),
                _ => None,
            }
        }

        pub fn get(&self, key: &str) -> Option<&JsonValue> {
            let entries = self.as_object()?;
            for (k, v) in entries {
                if k == key {
                    return Some(v);
                }
            }
            None
        }

        pub fn as_str(&self) -> Option<&str> {
            match self {
                JsonValue::Str(s) => Some(s.as_str()),
                _ => None,
            }
        }

        pub fn as_f64(&self) -> Option<f64> {
            match self {
                JsonValue::Number(v, _) if v.is_finite() => Some(*v),
                _ => None,
            }
        }

        pub fn as_u64(&self) -> Option<u64> {
            match self {
                JsonValue::Number(_, Some(u)) => Some(*u),
                JsonValue::Number(v, None)
                    if v.is_finite()
                        && *v >= 0.0
                        && (*v).fract() == 0.0
                        && *v < 18446744073709551616.0 =>
                {
                    Some(*v as u64)
                }
                _ => None,
            }
        }

        pub fn as_usize(&self) -> Option<usize> {
            let u = self.as_u64()?;
            usize::try_from(u).ok()
        }

        pub fn as_array(&self) -> Option<&[JsonValue]> {
            match self {
                JsonValue::Array(items) => Some(items.as_slice()),
                _ => None,
            }
        }
    }

    struct Parser<'a> {
        src: &'a str,
        bytes: &'a [u8],
        pos: usize,
        depth: usize,
    }

    impl<'a> Parser<'a> {
        fn new(src: &'a str) -> Self {
            Self {
                src,
                bytes: src.as_bytes(),
                pos: 0,
                depth: 0,
            }
        }

        fn skip_ws(&mut self) {
            while self.pos < self.bytes.len() {
                match self.bytes[self.pos] {
                    b' ' | b'\t' | b'\r' | b'\n' => self.pos += 1,
                    _ => break,
                }
            }
        }

        fn peek(&self) -> Option<u8> {
            self.bytes.get(self.pos).copied()
        }

        fn parse_value(&mut self) -> Result<JsonValue, &'static str> {
            self.skip_ws();
            let b = self.peek().ok_or("unexpected end of JSON")?;
            match b {
                b'{' => self.parse_object(),
                b'[' => self.parse_array(),
                b'"' => self.parse_string().map(JsonValue::Str),
                b't' => self.parse_literal(b"true", JsonValue::Bool(true)),
                b'f' => self.parse_literal(b"false", JsonValue::Bool(false)),
                b'n' => self.parse_literal(b"null", JsonValue::Null),
                b'-' | b'0'..=b'9' => self.parse_number(),
                _ => Err("unexpected JSON token"),
            }
        }

        fn parse_literal(&mut self, expected: &[u8], val: JsonValue) -> Result<JsonValue, &'static str> {
            if self.bytes.len().saturating_sub(self.pos) < expected.len() {
                return Err("truncated JSON literal");
            }
            if &self.bytes[self.pos..self.pos + expected.len()] == expected {
                self.pos += expected.len();
                Ok(val)
            } else {
                Err("invalid JSON literal")
            }
        }

        fn parse_object(&mut self) -> Result<JsonValue, &'static str> {
            if self.depth >= MAX_JSON_DEPTH {
                return Err("JSON nesting depth exceeded");
            }
            self.depth += 1;
            self.pos += 1; // '{'
            self.skip_ws();

            let mut entries = Vec::new();
            if self.peek() == Some(b'}') {
                self.pos += 1;
                self.depth -= 1;
                return Ok(JsonValue::Object(entries));
            }

            loop {
                self.skip_ws();
                if self.peek() != Some(b'"') {
                    return Err("expected string key in JSON object");
                }
                let key = self.parse_string()?;
                self.skip_ws();
                if self.peek() != Some(b':') {
                    return Err("expected ':' after JSON object key");
                }
                self.pos += 1;
                let value = self.parse_value()?;
                entries.push((key, value));

                self.skip_ws();
                match self.peek() {
                    Some(b',') => {
                        self.pos += 1;
                    }
                    Some(b'}') => {
                        self.pos += 1;
                        self.depth -= 1;
                        return Ok(JsonValue::Object(entries));
                    }
                    _ => return Err("expected ',' or '}' in JSON object"),
                }
            }
        }

        fn parse_array(&mut self) -> Result<JsonValue, &'static str> {
            if self.depth >= MAX_JSON_DEPTH {
                return Err("JSON nesting depth exceeded");
            }
            self.depth += 1;
            self.pos += 1; // '['
            self.skip_ws();

            let mut items = Vec::new();
            if self.peek() == Some(b']') {
                self.pos += 1;
                self.depth -= 1;
                return Ok(JsonValue::Array(items));
            }

            loop {
                let item = self.parse_value()?;
                items.push(item);
                self.skip_ws();
                match self.peek() {
                    Some(b',') => {
                        self.pos += 1;
                    }
                    Some(b']') => {
                        self.pos += 1;
                        self.depth -= 1;
                        return Ok(JsonValue::Array(items));
                    }
                    _ => return Err("expected ',' or ']' in JSON array"),
                }
            }
        }

        fn parse_hex4(&mut self) -> Result<u16, &'static str> {
            if self.bytes.len().saturating_sub(self.pos) < 4 {
                return Err("truncated \\uXXXX escape");
            }
            let mut acc: u16 = 0;
            for _ in 0..4 {
                let b = self.bytes[self.pos];
                self.pos += 1;
                let digit = match b {
                    b'0'..=b'9' => (b - b'0') as u16,
                    b'a'..=b'f' => (b - b'a' + 10) as u16,
                    b'A'..=b'F' => (b - b'A' + 10) as u16,
                    _ => return Err("invalid hex digit in \\uXXXX escape"),
                };
                acc = (acc << 4) | digit;
            }
            Ok(acc)
        }

        fn parse_string(&mut self) -> Result<String, &'static str> {
            if self.peek() != Some(b'"') {
                return Err("expected '\"' at start of JSON string");
            }
            self.pos += 1;
            let mut out = String::new();

            while self.pos < self.bytes.len() {
                let b = self.bytes[self.pos];
                if b == b'"' {
                    self.pos += 1;
                    return Ok(out);
                }
                if b == b'\\' {
                    self.pos += 1;
                    let esc = self.peek().ok_or("truncated JSON string escape")?;
                    self.pos += 1;
                    match esc {
                        b'"' => out.push('"'),
                        b'\\' => out.push('\\'),
                        b'/' => out.push('/'),
                        b'b' => out.push('\u{0008}'),
                        b'f' => out.push('\u{000C}'),
                        b'n' => out.push('\n'),
                        b'r' => out.push('\r'),
                        b't' => out.push('\t'),
                        b'u' => {
                            let code = self.parse_hex4()?;
                            if (0xD800..=0xDBFF).contains(&code) {
                                // High surrogate: require matching low surrogate
                                if self.bytes.len().saturating_sub(self.pos) < 2
                                    || self.bytes[self.pos] != b'\\'
                                    || self.bytes[self.pos + 1] != b'u'
                                {
                                    return Err("unpaired UTF-16 high surrogate in JSON string");
                                }
                                self.pos += 2;
                                let low = self.parse_hex4()?;
                                if !(0xDC00..=0xDFFF).contains(&low) {
                                    return Err("invalid UTF-16 low surrogate in JSON string");
                                }
                                let cp = 0x10000u32
                                    + (((code as u32 - 0xD800) << 10) | (low as u32 - 0xDC00));
                                let ch = char::from_u32(cp)
                                    .ok_or("invalid Unicode scalar value in JSON string")?;
                                out.push(ch);
                            } else if (0xDC00..=0xDFFF).contains(&code) {
                                return Err("unexpected UTF-16 low surrogate in JSON string");
                            } else {
                                let ch = char::from_u32(code as u32)
                                    .ok_or("invalid Unicode scalar value in JSON string")?;
                                out.push(ch);
                            }
                        }
                        _ => return Err("unknown JSON escape sequence"),
                    }
                } else if b < 0x20 {
                    return Err("unescaped control character in JSON string");
                } else {
                    // Copy next valid UTF-8 character directly from `self.src`
                    let rest = &self.src[self.pos..];
                    let ch = rest.chars().next().ok_or("invalid UTF-8 in JSON string")?;
                    out.push(ch);
                    self.pos += ch.len_utf8();
                }
            }

            Err("unterminated JSON string")
        }

        fn parse_number(&mut self) -> Result<JsonValue, &'static str> {
            let start = self.pos;
            let mut is_pure_uint = true;

            if self.peek() == Some(b'-') {
                is_pure_uint = false;
                self.pos += 1;
            }

            match self.peek() {
                Some(b'0') => {
                    self.pos += 1;
                }
                Some(b'1'..=b'9') => {
                    self.pos += 1;
                    while matches!(self.peek(), Some(b'0'..=b'9')) {
                        self.pos += 1;
                    }
                }
                _ => return Err("invalid JSON number"),
            }

            if self.peek() == Some(b'.') {
                is_pure_uint = false;
                self.pos += 1;
                if !matches!(self.peek(), Some(b'0'..=b'9')) {
                    return Err("expected fractional digits in JSON number");
                }
                while matches!(self.peek(), Some(b'0'..=b'9')) {
                    self.pos += 1;
                }
            }

            if matches!(self.peek(), Some(b'e' | b'E')) {
                is_pure_uint = false;
                self.pos += 1;
                if matches!(self.peek(), Some(b'+' | b'-')) {
                    self.pos += 1;
                }
                if !matches!(self.peek(), Some(b'0'..=b'9')) {
                    return Err("expected exponent digits in JSON number");
                }
                while matches!(self.peek(), Some(b'0'..=b'9')) {
                    self.pos += 1;
                }
            }

            let slice = &self.src[start..self.pos];
            let as_float = slice.parse::<f64>().map_err(|_| "failed to parse f64")?;
            if !as_float.is_finite() {
                return Err("non-finite JSON number");
            }
            let as_uint = if is_pure_uint {
                slice.parse::<u64>().ok()
            } else {
                None
            };
            Ok(JsonValue::Number(as_float, as_uint))
        }
    }

    pub fn parse_json(input: &str) -> Result<JsonValue, &'static str> {
        let mut parser = Parser::new(input);
        let value = parser.parse_value()?;
        parser.skip_ws();
        if parser.pos != parser.bytes.len() {
            return Err("trailing characters after JSON document");
        }
        Ok(value)
    }
}

use json::JsonValue;

/// Compiled NeuralFMU residual MLP (`D_in -> 64 SiLU -> 64 SiLU -> D_out`).
#[derive(Clone)]
pub struct NeuralResidualModel {
    pub dof: usize,
    pub d_in: usize,
    pub fc1_weight: Vec<f32>,    // [64, d_in]
    pub fc1_bias: Vec<f32>,      // [64]
    pub fc2_weight: Vec<f32>,    // [64, 64]
    pub fc2_bias: Vec<f32>,      // [64]
    pub fc3_weight: Vec<f32>,    // [dof, 64]
    pub fc3_bias: Vec<f32>,      // [dof]
    pub input_mean: Vec<f32>,    // [d_in]
    pub input_inv_std: Vec<f32>, // [d_in]
    pub output_scale: Vec<f32>,  // [dof]
    pub is_zero_model: bool,
}

#[inline]
fn silu(z: f64) -> f64 {
    if !z.is_finite() {
        return 0.0;
    }
    if z >= 0.0 {
        z / (1.0 + (-z).exp())
    } else {
        let ez = z.exp();
        (z * ez) / (1.0 + ez)
    }
}

fn find_entry<'a>(entries: &'a [(String, JsonValue)], name: &str) -> Option<&'a JsonValue> {
    for (k, v) in entries {
        if k == name {
            return Some(v);
        }
    }
    None
}

fn extract_shape(val: &JsonValue) -> Result<Vec<usize>, &'static str> {
    let arr = val.as_array().ok_or("tensor shape is not an array")?;
    let mut shape = Vec::with_capacity(arr.len());
    for item in arr {
        let dim = item.as_usize().ok_or("invalid tensor shape dimension")?;
        shape.push(dim);
    }
    Ok(shape)
}

fn extract_f32_tensor(
    entries: &[(String, JsonValue)],
    data_bytes: &[u8],
    name: &str,
    expected_shape: &[usize],
) -> Result<Vec<f32>, &'static str> {
    let entry = find_entry(entries, name).ok_or("missing required safetensors tensor")?;
    let dtype = entry
        .get("dtype")
        .and_then(JsonValue::as_str)
        .ok_or("missing tensor dtype")?;
    if dtype != "F32" {
        return Err("unsupported tensor dtype (expected F32)");
    }

    let shape_val = entry.get("shape").ok_or("missing tensor shape")?;
    let shape = extract_shape(shape_val)?;
    if shape.as_slice() != expected_shape {
        return Err("tensor shape mismatch");
    }

    let mut elem_count: usize = 1;
    for &dim in &shape {
        elem_count = elem_count
            .checked_mul(dim)
            .ok_or("tensor element count overflow")?;
    }
    let expected_bytes = elem_count
        .checked_mul(4)
        .ok_or("tensor byte size overflow")?;

    let offsets = entry
        .get("data_offsets")
        .and_then(JsonValue::as_array)
        .ok_or("missing tensor data_offsets")?;
    if offsets.len() != 2 {
        return Err("tensor data_offsets must contain exactly 2 integers");
    }
    let begin = offsets[0]
        .as_usize()
        .ok_or("invalid data_offsets[0]")?;
    let end = offsets[1]
        .as_usize()
        .ok_or("invalid data_offsets[1]")?;

    if begin > end || end > data_bytes.len() {
        return Err("tensor data_offsets out of bounds");
    }
    if end - begin != expected_bytes {
        return Err("tensor data_offsets length mismatch");
    }

    let slice = &data_bytes[begin..end];
    let mut out = Vec::with_capacity(elem_count);
    for chunk in slice.chunks_exact(4) {
        let val = f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
        if !val.is_finite() {
            return Err("non-finite float32 weight in safetensors");
        }
        out.push(val);
    }
    Ok(out)
}

impl NeuralResidualModel {
    pub fn zero_init(dof: usize) -> Self {
        let clamped_dof = dof.clamp(MIN_DOF, MAX_DOF);
        let d_in = 3 * clamped_dof;
        Self {
            dof: clamped_dof,
            d_in,
            fc1_weight: vec![0.0; HIDDEN_DIM * d_in],
            fc1_bias: vec![0.0; HIDDEN_DIM],
            fc2_weight: vec![0.0; HIDDEN_DIM * HIDDEN_DIM],
            fc2_bias: vec![0.0; HIDDEN_DIM],
            fc3_weight: vec![0.0; clamped_dof * HIDDEN_DIM],
            fc3_bias: vec![0.0; clamped_dof],
            input_mean: vec![0.0; d_in],
            input_inv_std: vec![1.0; d_in],
            output_scale: vec![1.0; clamped_dof],
            is_zero_model: true,
        }
    }

    pub fn from_safetensors(bytes: &[u8]) -> Result<Self, &'static str> {
        if bytes.len() < 10 {
            return Err("safetensors payload too small");
        }

        let header_len_u64 = u64::from_le_bytes([
            bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7],
        ]);
        if header_len_u64 == 0 || header_len_u64 > (MAX_HEADER_BYTES as u64) {
            return Err("invalid safetensors header length");
        }
        let header_len = usize::try_from(header_len_u64).map_err(|_| "header length overflow")?;
        let data_start = 8usize
            .checked_add(header_len)
            .ok_or("header offset overflow")?;
        if data_start > bytes.len() {
            return Err("safetensors header exceeds buffer bounds");
        }

        let header_str = core::str::from_utf8(&bytes[8..data_start])
            .map_err(|_| "safetensors header is not valid UTF-8")?;
        let root = json::parse_json(header_str)?;
        let entries = root
            .as_object()
            .ok_or("safetensors header root must be a JSON object")?;
        let data_bytes = &bytes[data_start..];

        // Infer DOF from required `fc3.bias` shape `[D_out]`
        let fc3_bias_entry = find_entry(entries, "fc3.bias").ok_or("missing fc3.bias tensor")?;
        let fc3_bias_shape = extract_shape(
            fc3_bias_entry
                .get("shape")
                .ok_or("missing fc3.bias shape")?,
        )?;
        if fc3_bias_shape.len() != 1 {
            return Err("fc3.bias must be a 1D tensor [D_out]");
        }
        let dof = fc3_bias_shape[0];
        if !(MIN_DOF..=MAX_DOF).contains(&dof) {
            return Err("safetensors DOF outside valid range [1, 92]");
        }
        let d_in = 3 * dof;

        // Validate optional `__metadata__` consistency
        if let Some(meta) = find_entry(entries, "__metadata__") {
            if let Some(fmt) = meta.get("format").and_then(JsonValue::as_str) {
                if fmt != "gemmai_neural_fmu_v1" {
                    return Err("unsupported neural FMU metadata format");
                }
            }
            if let Some(act) = meta.get("activation").and_then(JsonValue::as_str) {
                if act != "silu" {
                    return Err("unsupported neural FMU activation (expected silu)");
                }
            }
            if let Some(meta_dof_str) = meta.get("dof").and_then(JsonValue::as_str) {
                if let Ok(meta_dof) = meta_dof_str.parse::<usize>() {
                    if meta_dof != dof {
                        return Err("safetensors metadata dof disagrees with tensor shapes");
                    }
                }
            }
        }

        let fc1_weight = extract_f32_tensor(entries, data_bytes, "fc1.weight", &[HIDDEN_DIM, d_in])?;
        let fc1_bias = extract_f32_tensor(entries, data_bytes, "fc1.bias", &[HIDDEN_DIM])?;
        let fc2_weight =
            extract_f32_tensor(entries, data_bytes, "fc2.weight", &[HIDDEN_DIM, HIDDEN_DIM])?;
        let fc2_bias = extract_f32_tensor(entries, data_bytes, "fc2.bias", &[HIDDEN_DIM])?;
        let fc3_weight = extract_f32_tensor(entries, data_bytes, "fc3.weight", &[dof, HIDDEN_DIM])?;
        let fc3_bias = extract_f32_tensor(entries, data_bytes, "fc3.bias", &[dof])?;

        let input_mean = if find_entry(entries, "input_mean").is_some() {
            extract_f32_tensor(entries, data_bytes, "input_mean", &[d_in])?
        } else {
            vec![0.0; d_in]
        };

        let input_inv_std = if find_entry(entries, "input_std").is_some() {
            let raw_std = extract_f32_tensor(entries, data_bytes, "input_std", &[d_in])?;
            raw_std
                .into_iter()
                .map(|s| 1.0f32 / s.abs().max(1e-4))
                .collect()
        } else {
            vec![1.0; d_in]
        };

        let output_scale = if find_entry(entries, "output_scale").is_some() {
            extract_f32_tensor(entries, data_bytes, "output_scale", &[dof])?
        } else {
            vec![1.0; dof]
        };

        let is_zero_model = fc3_weight.iter().all(|&w| w == 0.0)
            && fc3_bias.iter().all(|&b| b == 0.0);

        Ok(Self {
            dof,
            d_in,
            fc1_weight,
            fc1_bias,
            fc2_weight,
            fc2_bias,
            fc3_weight,
            fc3_bias,
            input_mean,
            input_inv_std,
            output_scale,
            is_zero_model,
        })
    }

    /// Evaluates `f_NN(q_pos, q_vel, u_torque; theta)` into `out[0..dof]`
    /// with zero heap allocations.
    pub fn evaluate(&self, q_pos: &[f64], q_vel: &[f64], u_torque: &[f64], out: &mut [f64]) {
        let dof = self.dof;
        if self.is_zero_model {
            for val in out.iter_mut().take(dof) {
                *val = 0.0;
            }
            return;
        }

        let d_in = self.d_in;
        let mut x_norm = [0.0f64; 3 * MAX_DOF];
        for i in 0..dof {
            let j_pos = i;
            let j_vel = dof + i;
            let j_trq = 2 * dof + i;

            x_norm[j_pos] =
                (q_pos[i] - self.input_mean[j_pos] as f64) * (self.input_inv_std[j_pos] as f64);
            x_norm[j_vel] =
                (q_vel[i] - self.input_mean[j_vel] as f64) * (self.input_inv_std[j_vel] as f64);
            x_norm[j_trq] =
                (u_torque[i] - self.input_mean[j_trq] as f64) * (self.input_inv_std[j_trq] as f64);
        }

        let mut h1 = [0.0f64; HIDDEN_DIM];
        for r in 0..HIDDEN_DIM {
            let row_off = r * d_in;
            let mut acc = self.fc1_bias[r] as f64;
            for c in 0..d_in {
                acc += (self.fc1_weight[row_off + c] as f64) * x_norm[c];
            }
            h1[r] = silu(acc);
        }

        let mut h2 = [0.0f64; HIDDEN_DIM];
        for r in 0..HIDDEN_DIM {
            let row_off = r * HIDDEN_DIM;
            let mut acc = self.fc2_bias[r] as f64;
            for c in 0..HIDDEN_DIM {
                acc += (self.fc2_weight[row_off + c] as f64) * h1[c];
            }
            h2[r] = silu(acc);
        }

        for r in 0..dof {
            let row_off = r * HIDDEN_DIM;
            let mut acc = self.fc3_bias[r] as f64;
            for c in 0..HIDDEN_DIM {
                acc += (self.fc3_weight[row_off + c] as f64) * h2[c];
            }
            let scaled = acc * (self.output_scale[r] as f64);
            out[r] = if scaled.is_finite() { scaled } else { 0.0 };
        }
    }
}
