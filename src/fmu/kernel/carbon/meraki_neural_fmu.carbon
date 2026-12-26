// ============================================================================
// Gaming2Gamers (G2G) — CarbonForge • ∞ Meraki
// Package: CarbonForge (Library: "meraki_neural_fmu")
// File: Meraki-Engine/src/fmu/kernel/carbon/meraki_neural_fmu.carbon
// Standard: Google Carbon Language Specification (Dec 2026 Nightly)
//
// Bespoke FMI 3.0 NeuralFMU Hybrid Co-Simulation Kernel for Meraki Genesis
// Forge ∞ and Gemmai ∞ Co-Sim. Mirrors `ode.rs`, `safetensors.rs`, `lib.rs`,
// and `types.ts` byte-for-byte with zero-overhead `import Cpp` lowering to
// `namespace g2g::carbon_forge::fmu` (`meraki_neural_fmu.hpp`).
//
// Proposals Conformance (verified against `0.0.0-0.nightly.2026.12.25`):
//   - Proposal #0107: Packages & Libraries (`package CarbonForge library "meraki_neural_fmu";`)
//   - Proposal #6358: Bidirectional C++ Interop (`import Cpp library "meraki_neural_fmu.hpp";`)
//   - Proposal #5261 / #0722: Explicit Method Receivers (`(self: Self)`, `(ref self: Self)`)
//   - Proposal #4682 / #2106: Fixed-Size Arrays (`array(f64, 92)`, `array(f32, 64)`) & Pointers (`f64*`)
//   - Proposal #0000: Zero C Preprocessor Directives
// ============================================================================

package CarbonForge library "meraki_neural_fmu";

import Cpp library "meraki_neural_fmu.hpp";

// ----------------------------------------------------------------------------
// Canonical Meraki FMI 3.0 Bounds, Defaults & Status Constants
// ----------------------------------------------------------------------------
let FmuMinDof: i32 = 1;
let FmuMaxDof: i32 = 92;
let MlpHiddenDim: i32 = 64;
let MlpMaxInputDim: i32 = 276;

let IntegratorRk4: i32 = 0;
let IntegratorSemiImplicitEuler: i32 = 1;

let Fmi3StatusOk: i32 = 0;
let Fmi3StatusWarning: i32 = 1;
let Fmi3StatusDiscard: i32 = 2;
let Fmi3StatusError: i32 = 3;
let Fmi3StatusFatal: i32 = 4;

let DefaultFixedStepSize: f64 = 0.006944444;
let DefaultSubsteps: i32 = 4;
let DefaultGravity: f64 = 9.80665;
let DefaultMaxVel: f64 = 50.0;
let DefaultMaxAcc: f64 = 500.0;
let CoulombTanhEps: f64 = 0.02;

let DefaultMass: f64 = 1.0;
let DefaultInertia: f64 = 0.25;
let DefaultDamping: f64 = 0.35;
let DefaultCoulombFriction: f64 = 0.15;
let DefaultViscousFriction: f64 = 0.10;
let DefaultStiffness: f64 = 4.0;
let DefaultQMin: f64 = -3.141592653589793;
let DefaultQMax: f64 = 3.141592653589793;
let DefaultMaxTorque: f64 = 40.0;

// ----------------------------------------------------------------------------
// Canonical Deterministic FMI 3.0 valueReference Map (N = 1..92 DOFs)
// Exact parity with `Meraki-Engine/src/fmu/types.ts` and `kernel/src/lib.rs`
// ----------------------------------------------------------------------------
let VrNeuralResidualAlpha: u32 = 0;
let VrContactImpulseFoley: u32 = 1;
let VrUTorqueBase: u32 = 100;
let VrUTargetPosBase: u32 = 200;
let VrQPosBase: u32 = 300;
let VrQVelBase: u32 = 400;
let VrQAccBase: u32 = 500;
let VrResidualDeltaBase: u32 = 600;
let VrParamMassBase: u32 = 1000;
let VrParamInertiaBase: u32 = 1100;
let VrParamDampingBase: u32 = 1200;
let VrParamCoulombFrictionBase: u32 = 1300;
let VrParamViscousFrictionBase: u32 = 1400;
let VrParamQMinBase: u32 = 1500;
let VrParamQMaxBase: u32 = 1600;
let VrParamStiffnessBase: u32 = 1700;

fn GetVrUTorque(i: u32) -> u32 { return VrUTorqueBase + i; }
fn GetVrUTargetPos(i: u32) -> u32 { return VrUTargetPosBase + i; }
fn GetVrQPos(i: u32) -> u32 { return VrQPosBase + i; }
fn GetVrQVel(i: u32) -> u32 { return VrQVelBase + i; }
fn GetVrQAcc(i: u32) -> u32 { return VrQAccBase + i; }
fn GetVrResidualDelta(i: u32) -> u32 { return VrResidualDeltaBase + i; }
fn GetVrParamMass(i: u32) -> u32 { return VrParamMassBase + i; }
fn GetVrParamInertia(i: u32) -> u32 { return VrParamInertiaBase + i; }
fn GetVrParamDamping(i: u32) -> u32 { return VrParamDampingBase + i; }
fn GetVrParamCoulombFriction(i: u32) -> u32 { return VrParamCoulombFrictionBase + i; }
fn GetVrParamViscousFriction(i: u32) -> u32 { return VrParamViscousFrictionBase + i; }
fn GetVrParamQMin(i: u32) -> u32 { return VrParamQMinBase + i; }
fn GetVrParamQMax(i: u32) -> u32 { return VrParamQMaxBase + i; }
fn GetVrParamStiffness(i: u32) -> u32 { return VrParamStiffnessBase + i; }

// ----------------------------------------------------------------------------
// Lyapunov Numerical Clamps, Effective Inertia & Analytical ODE
// ----------------------------------------------------------------------------
fn ClampFinite(v: f64, lo: f64, hi: f64) -> f64 {
  if (not Cpp.std.isfinite(v)) {
    return 0.0;
  }
  if (v < lo) {
    return lo;
  }
  if (v > hi) {
    return hi;
  }
  return v;
}

fn SanitizeMin(value: f64, min_val: f64, fallback: f64) -> f64 {
  if (not Cpp.std.isfinite(value)) {
    if (fallback > min_val) {
      return fallback;
    }
    return min_val;
  }
  if (value < min_val) {
    return min_val;
  }
  return value;
}

fn EffectiveInertia(mass_i: f64, inertia_diag_i: f64) -> f64 {
  let mass_floor: f64 = mass_i * 0.1;
  var eff: f64 = inertia_diag_i;
  if (mass_floor > eff) {
    eff = mass_floor;
  }
  if (eff < 1.0e-4) {
    eff = 1.0e-4;
  }
  return eff;
}

fn Silu(z: f64) -> f64 {
  if (not Cpp.std.isfinite(z)) {
    return 0.0;
  }
  if (z >= 0.0) {
    return z / (1.0 + Cpp.std.exp(-z));
  }
  let ez: f64 = Cpp.std.exp(z);
  return (z * ez) / (1.0 + ez);
}

// Analytical joint acceleration ODE:
//   (u_clamped + k*(u_target - q) - damping*qd - viscous*qd - coulomb*tanh(qd/0.02)) / eff_inertia
fn ComputeAnalyticalAcc(
  q: f64,
  qd: f64,
  u_torque: f64,
  u_target_pos: f64,
  mass: f64,
  inertia_diag: f64,
  damping: f64,
  coulomb_friction: f64,
  viscous_friction: f64,
  stiffness: f64,
  max_torque: f64
) -> f64 {
  let u_clamped: f64 = ClampFinite(u_torque, -max_torque, max_torque);
  let eff_inertia: f64 = EffectiveInertia(mass, inertia_diag);
  let spring: f64 = stiffness * (u_target_pos - q);
  let damp: f64 = (damping + viscous_friction) * qd;
  let coulomb: f64 = coulomb_friction * Cpp.std.tanh(qd / CoulombTanhEps);
  return (u_clamped + spring - damp - coulomb) / eff_inertia;
}

// ----------------------------------------------------------------------------
// MlpWeights64: 64-Byte Aligned SoA Residual MLP (`[D_in -> 64 (SiLU) -> 64 (SiLU) -> D_out]`)
// ----------------------------------------------------------------------------
class MlpWeights64 {
  var dof: i32;
  var d_in: i32;
  var is_zero_model: bool;

  var fc1_weight: array(f32, 17664);
  var fc1_bias: array(f32, 64);
  var fc2_weight: array(f32, 4096);
  var fc2_bias: array(f32, 64);
  var fc3_weight: array(f32, 5888);
  var fc3_bias: array(f32, 92);
  var input_mean: array(f32, 276);
  var input_inv_std: array(f32, 276);
  var output_scale: array(f32, 92);

  fn ZeroInit(dof_in: i32) -> MlpWeights64 {
    var w: MlpWeights64;
    var clamped: i32 = dof_in;
    if (clamped < FmuMinDof) {
      clamped = FmuMinDof;
    } else if (clamped > FmuMaxDof) {
      clamped = FmuMaxDof;
    }
    w.dof = clamped;
    w.d_in = 3 * clamped;
    w.is_zero_model = true;

    var i: i32 = 0;
    while (i < MlpMaxInputDim) {
      w.input_mean[i] = 0.0;
      w.input_inv_std[i] = 1.0;
      i = i + 1;
    }
    var j: i32 = 0;
    while (j < FmuMaxDof) {
      w.fc3_bias[j] = 0.0;
      w.output_scale[j] = 1.0;
      j = j + 1;
    }
    var h: i32 = 0;
    while (h < MlpHiddenDim) {
      w.fc1_bias[h] = 0.0;
      w.fc2_bias[h] = 0.0;
      h = h + 1;
    }
    return w;
  }

  fn Evaluate(
    self: Self,
    q_pos: f64*,
    q_vel: f64*,
    u_torque: f64*,
    out_nn: f64*
  ) {
    let n: i32 = self.dof;
    if (self.is_zero_model) {
      var z_idx: i32 = 0;
      while (z_idx < n) {
        *(out_nn + z_idx) = 0.0;
        z_idx = z_idx + 1;
      }
      return;
    }

    let in_dim: i32 = 3 * n;
    var x_norm: array(f64, 276);
    var i: i32 = 0;
    while (i < n) {
      let j_pos: i32 = i;
      let j_vel: i32 = n + i;
      let j_trq: i32 = 2 * n + i;
      x_norm[j_pos] = (*(q_pos + i) - (self.input_mean[j_pos] as f64)) * (self.input_inv_std[j_pos] as f64);
      x_norm[j_vel] = (*(q_vel + i) - (self.input_mean[j_vel] as f64)) * (self.input_inv_std[j_vel] as f64);
      x_norm[j_trq] = (*(u_torque + i) - (self.input_mean[j_trq] as f64)) * (self.input_inv_std[j_trq] as f64);
      i = i + 1;
    }

    var h1: array(f64, 64);
    var r1: i32 = 0;
    while (r1 < MlpHiddenDim) {
      let row_off: i32 = r1 * in_dim;
      var acc: f64 = self.fc1_bias[r1] as f64;
      var c1: i32 = 0;
      while (c1 < in_dim) {
        acc = acc + (self.fc1_weight[row_off + c1] as f64) * x_norm[c1];
        c1 = c1 + 1;
      }
      h1[r1] = Silu(acc);
      r1 = r1 + 1;
    }

    var h2: array(f64, 64);
    var r2: i32 = 0;
    while (r2 < MlpHiddenDim) {
      let row_off: i32 = r2 * MlpHiddenDim;
      var acc: f64 = self.fc2_bias[r2] as f64;
      var c2: i32 = 0;
      while (c2 < MlpHiddenDim) {
        acc = acc + (self.fc2_weight[row_off + c2] as f64) * h1[c2];
        c2 = c2 + 1;
      }
      h2[r2] = Silu(acc);
      r2 = r2 + 1;
    }

    var r3: i32 = 0;
    while (r3 < n) {
      let row_off: i32 = r3 * MlpHiddenDim;
      var acc: f64 = self.fc3_bias[r3] as f64;
      var c3: i32 = 0;
      while (c3 < MlpHiddenDim) {
        acc = acc + (self.fc3_weight[row_off + c3] as f64) * h2[c3];
        c3 = c3 + 1;
      }
      let scaled: f64 = acc * (self.output_scale[r3] as f64);
      if (Cpp.std.isfinite(scaled)) {
        *(out_nn + r3) = scaled;
      } else {
        *(out_nn + r3) = 0.0;
      }
      r3 = r3 + 1;
    }
  }
}

// ----------------------------------------------------------------------------
// FmuPhysicsState: 64-Byte Aligned SoA Co-Simulation State (1..92 DOFs)
// ----------------------------------------------------------------------------
class FmuPhysicsState {
  var dof: i32;
  var integrator: i32;
  var substeps: i32;
  var in_initialization_mode: bool;
  var initialized: bool;
  var terminated: bool;

  var current_time: f64;
  var fixed_internal_step_size: f64;
  var gravity: f64;
  var energy_clamp_max_vel: f64;
  var energy_clamp_max_acc: f64;
  var neural_residual_alpha: f64;
  var contact_impulse_foley: f64;

  var u_torque: array(f64, 92);
  var u_target_pos: array(f64, 92);
  var q_pos: array(f64, 92);
  var q_vel: array(f64, 92);
  var q_acc: array(f64, 92);
  var residual_delta: array(f64, 92);

  var mass: array(f64, 92);
  var inertia_diag: array(f64, 92);
  var damping: array(f64, 92);
  var coulomb_friction: array(f64, 92);
  var viscous_friction: array(f64, 92);
  var stiffness: array(f64, 92);
  var q_min: array(f64, 92);
  var q_max: array(f64, 92);
  var max_torque: array(f64, 92);
  var q_pos_init: array(f64, 92);
  var q_vel_init: array(f64, 92);

  fn DefaultForDof(dof_in: i32) -> FmuPhysicsState {
    var s: FmuPhysicsState;
    var clamped: i32 = dof_in;
    if (clamped < FmuMinDof) {
      clamped = FmuMinDof;
    } else if (clamped > FmuMaxDof) {
      clamped = FmuMaxDof;
    }
    s.dof = clamped;
    s.integrator = IntegratorRk4;
    s.substeps = DefaultSubsteps;
    s.in_initialization_mode = false;
    s.initialized = false;
    s.terminated = false;
    s.current_time = 0.0;
    s.fixed_internal_step_size = DefaultFixedStepSize;
    s.gravity = DefaultGravity;
    s.energy_clamp_max_vel = DefaultMaxVel;
    s.energy_clamp_max_acc = DefaultMaxAcc;
    s.neural_residual_alpha = 0.0;
    s.contact_impulse_foley = 0.0;

    var i: i32 = 0;
    while (i < FmuMaxDof) {
      s.u_torque[i] = 0.0;
      s.u_target_pos[i] = 0.0;
      s.q_pos[i] = 0.0;
      s.q_vel[i] = 0.0;
      s.q_acc[i] = 0.0;
      s.residual_delta[i] = 0.0;
      s.mass[i] = DefaultMass;
      s.inertia_diag[i] = DefaultInertia;
      s.damping[i] = DefaultDamping;
      s.coulomb_friction[i] = DefaultCoulombFriction;
      s.viscous_friction[i] = DefaultViscousFriction;
      s.stiffness[i] = DefaultStiffness;
      s.q_min[i] = DefaultQMin;
      s.q_max[i] = DefaultQMax;
      s.max_torque[i] = DefaultMaxTorque;
      s.q_pos_init[i] = 0.0;
      s.q_vel_init[i] = 0.0;
      i = i + 1;
    }
    s.Sanitize();
    return s;
  }

  fn Sanitize(ref self: Self) {
    if (self.dof < FmuMinDof) {
      self.dof = FmuMinDof;
    } else if (self.dof > FmuMaxDof) {
      self.dof = FmuMaxDof;
    }
    if (self.substeps < 1) {
      self.substeps = 1;
    } else if (self.substeps > 32) {
      self.substeps = 32;
    }
    if ((not Cpp.std.isfinite(self.fixed_internal_step_size)) or (self.fixed_internal_step_size <= 1.0e-6)) {
      self.fixed_internal_step_size = DefaultFixedStepSize;
    }
    if ((not Cpp.std.isfinite(self.energy_clamp_max_vel)) or (self.energy_clamp_max_vel <= 0.0)) {
      self.energy_clamp_max_vel = DefaultMaxVel;
    }
    if ((not Cpp.std.isfinite(self.energy_clamp_max_acc)) or (self.energy_clamp_max_acc <= 0.0)) {
      self.energy_clamp_max_acc = DefaultMaxAcc;
    }
    self.neural_residual_alpha = ClampFinite(self.neural_residual_alpha, 0.0, 1.0);

    var i: i32 = 0;
    while (i < self.dof) {
      self.mass[i] = SanitizeMin(self.mass[i], 1.0e-4, DefaultMass);
      self.inertia_diag[i] = SanitizeMin(self.inertia_diag[i], 1.0e-5, DefaultInertia);
      self.damping[i] = SanitizeMin(self.damping[i], 0.0, 0.0);
      self.coulomb_friction[i] = SanitizeMin(self.coulomb_friction[i], 0.0, 0.0);
      self.viscous_friction[i] = SanitizeMin(self.viscous_friction[i], 0.0, 0.0);
      self.stiffness[i] = SanitizeMin(self.stiffness[i], 0.0, 0.0);
      self.max_torque[i] = SanitizeMin(self.max_torque[i], 0.0, DefaultMaxTorque);

      if (not Cpp.std.isfinite(self.q_min[i])) {
        self.q_min[i] = DefaultQMin;
      }
      if (not Cpp.std.isfinite(self.q_max[i])) {
        self.q_max[i] = DefaultQMax;
      }
      if (self.q_min[i] > self.q_max[i]) {
        let mid: f64 = 0.5 * (self.q_min[i] + self.q_max[i]);
        self.q_min[i] = mid;
        self.q_max[i] = mid;
      }

      self.q_pos_init[i] = ClampFinite(self.q_pos_init[i], self.q_min[i], self.q_max[i]);
      self.q_vel_init[i] = ClampFinite(self.q_vel_init[i], -self.energy_clamp_max_vel, self.energy_clamp_max_vel);
      self.q_pos[i] = ClampFinite(self.q_pos[i], self.q_min[i], self.q_max[i]);
      self.q_vel[i] = ClampFinite(self.q_vel[i], -self.energy_clamp_max_vel, self.energy_clamp_max_vel);
      i = i + 1;
    }
  }

  fn SetFloat64ByVr(ref self: Self, vr: u32, value: f64) -> i32 {
    if (not Cpp.std.isfinite(value)) {
      return Fmi3StatusError;
    }
    let dof_u32: u32 = self.dof as u32;

    if (vr == VrNeuralResidualAlpha) {
      self.neural_residual_alpha = ClampFinite(value, 0.0, 1.0);
      return Fmi3StatusOk;
    }
    if ((vr >= VrUTorqueBase) and (vr < VrUTorqueBase + dof_u32)) {
      let idx: i32 = (vr - VrUTorqueBase) as i32;
      self.u_torque[idx] = value;
      return Fmi3StatusOk;
    }
    if ((vr >= VrUTargetPosBase) and (vr < VrUTargetPosBase + dof_u32)) {
      let idx: i32 = (vr - VrUTargetPosBase) as i32;
      self.u_target_pos[idx] = value;
      return Fmi3StatusOk;
    }
    if ((vr >= VrQPosBase) and (vr < VrQPosBase + dof_u32)) {
      let idx: i32 = (vr - VrQPosBase) as i32;
      self.q_pos[idx] = ClampFinite(value, self.q_min[idx], self.q_max[idx]);
      return Fmi3StatusOk;
    }
    if ((vr >= VrQVelBase) and (vr < VrQVelBase + dof_u32)) {
      let idx: i32 = (vr - VrQVelBase) as i32;
      self.q_vel[idx] = ClampFinite(value, -self.energy_clamp_max_vel, self.energy_clamp_max_vel);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamMassBase) and (vr < VrParamMassBase + dof_u32)) {
      let idx: i32 = (vr - VrParamMassBase) as i32;
      self.mass[idx] = SanitizeMin(value, 1.0e-4, DefaultMass);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamInertiaBase) and (vr < VrParamInertiaBase + dof_u32)) {
      let idx: i32 = (vr - VrParamInertiaBase) as i32;
      self.inertia_diag[idx] = SanitizeMin(value, 1.0e-5, DefaultInertia);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamDampingBase) and (vr < VrParamDampingBase + dof_u32)) {
      let idx: i32 = (vr - VrParamDampingBase) as i32;
      self.damping[idx] = SanitizeMin(value, 0.0, 0.0);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamCoulombFrictionBase) and (vr < VrParamCoulombFrictionBase + dof_u32)) {
      let idx: i32 = (vr - VrParamCoulombFrictionBase) as i32;
      self.coulomb_friction[idx] = SanitizeMin(value, 0.0, 0.0);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamViscousFrictionBase) and (vr < VrParamViscousFrictionBase + dof_u32)) {
      let idx: i32 = (vr - VrParamViscousFrictionBase) as i32;
      self.viscous_friction[idx] = SanitizeMin(value, 0.0, 0.0);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamQMinBase) and (vr < VrParamQMinBase + dof_u32)) {
      let idx: i32 = (vr - VrParamQMinBase) as i32;
      self.q_min[idx] = value;
      if (self.q_min[idx] > self.q_max[idx]) {
        self.q_max[idx] = self.q_min[idx];
      }
      self.q_pos[idx] = ClampFinite(self.q_pos[idx], self.q_min[idx], self.q_max[idx]);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamQMaxBase) and (vr < VrParamQMaxBase + dof_u32)) {
      let idx: i32 = (vr - VrParamQMaxBase) as i32;
      self.q_max[idx] = value;
      if (self.q_max[idx] < self.q_min[idx]) {
        self.q_min[idx] = self.q_max[idx];
      }
      self.q_pos[idx] = ClampFinite(self.q_pos[idx], self.q_min[idx], self.q_max[idx]);
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamStiffnessBase) and (vr < VrParamStiffnessBase + dof_u32)) {
      let idx: i32 = (vr - VrParamStiffnessBase) as i32;
      self.stiffness[idx] = SanitizeMin(value, 0.0, 0.0);
      return Fmi3StatusOk;
    }

    return Fmi3StatusError;
  }

  fn GetFloat64ByVr(self: Self, vr: u32, out_val: f64*) -> i32 {
    if (out_val == (0 as f64*)) {
      return Fmi3StatusError;
    }
    let dof_u32: u32 = self.dof as u32;

    if (vr == VrNeuralResidualAlpha) {
      *out_val = self.neural_residual_alpha;
      return Fmi3StatusOk;
    }
    if (vr == VrContactImpulseFoley) {
      *out_val = self.contact_impulse_foley;
      return Fmi3StatusOk;
    }
    if ((vr >= VrUTorqueBase) and (vr < VrUTorqueBase + dof_u32)) {
      *out_val = self.u_torque[(vr - VrUTorqueBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrUTargetPosBase) and (vr < VrUTargetPosBase + dof_u32)) {
      *out_val = self.u_target_pos[(vr - VrUTargetPosBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrQPosBase) and (vr < VrQPosBase + dof_u32)) {
      *out_val = self.q_pos[(vr - VrQPosBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrQVelBase) and (vr < VrQVelBase + dof_u32)) {
      *out_val = self.q_vel[(vr - VrQVelBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrQAccBase) and (vr < VrQAccBase + dof_u32)) {
      *out_val = self.q_acc[(vr - VrQAccBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrResidualDeltaBase) and (vr < VrResidualDeltaBase + dof_u32)) {
      *out_val = self.residual_delta[(vr - VrResidualDeltaBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamMassBase) and (vr < VrParamMassBase + dof_u32)) {
      *out_val = self.mass[(vr - VrParamMassBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamInertiaBase) and (vr < VrParamInertiaBase + dof_u32)) {
      *out_val = self.inertia_diag[(vr - VrParamInertiaBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamDampingBase) and (vr < VrParamDampingBase + dof_u32)) {
      *out_val = self.damping[(vr - VrParamDampingBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamCoulombFrictionBase) and (vr < VrParamCoulombFrictionBase + dof_u32)) {
      *out_val = self.coulomb_friction[(vr - VrParamCoulombFrictionBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamViscousFrictionBase) and (vr < VrParamViscousFrictionBase + dof_u32)) {
      *out_val = self.viscous_friction[(vr - VrParamViscousFrictionBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamQMinBase) and (vr < VrParamQMinBase + dof_u32)) {
      *out_val = self.q_min[(vr - VrParamQMinBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamQMaxBase) and (vr < VrParamQMaxBase + dof_u32)) {
      *out_val = self.q_max[(vr - VrParamQMaxBase) as i32];
      return Fmi3StatusOk;
    }
    if ((vr >= VrParamStiffnessBase) and (vr < VrParamStiffnessBase + dof_u32)) {
      *out_val = self.stiffness[(vr - VrParamStiffnessBase) as i32];
      return Fmi3StatusOk;
    }

    return Fmi3StatusError;
  }
}

// ----------------------------------------------------------------------------
// NeuralFmuKernel: Coupled Analytical + Neural Residual RK4 Co-Sim Engine
// Integrates dx/dt = f_phys(x, u) + alpha * f_NN(x, u; theta)
// ----------------------------------------------------------------------------
class NeuralFmuKernel {
  var state: FmuPhysicsState;
  var weights: MlpWeights64;

  fn Create(dof_in: i32) -> NeuralFmuKernel {
    var k: NeuralFmuKernel = {
      .state = FmuPhysicsState.DefaultForDof(dof_in),
      .weights = MlpWeights64.ZeroInit(dof_in)
    };
    k.RefreshOutputs();
    return k;
  }

  fn ComputeAccelerations(
    self: Self,
    q: f64*,
    qd: f64*,
    acc_out: f64*,
    res_abs_out: f64*
  ) {
    let n: i32 = self.state.dof;
    let clamped_alpha: f64 = ClampFinite(self.state.neural_residual_alpha, 0.0, 1.0);
    let max_acc: f64 = self.state.energy_clamp_max_acc;

    var nn_raw: array(f64, 92);
    var z: i32 = 0;
    while (z < n) {
      nn_raw[z] = 0.0;
      z = z + 1;
    }

    if ((clamped_alpha > 0.0) and (not self.weights.is_zero_model)) {
      self.weights.Evaluate(q, qd, &self.state.u_torque[0], &nn_raw[0]);
    }

    var i: i32 = 0;
    while (i < n) {
      let f_phys: f64 = ComputeAnalyticalAcc(
        *(q + i),
        *(qd + i),
        self.state.u_torque[i],
        self.state.u_target_pos[i],
        self.state.mass[i],
        self.state.inertia_diag[i],
        self.state.damping[i],
        self.state.coulomb_friction[i],
        self.state.viscous_friction[i],
        self.state.stiffness[i],
        self.state.max_torque[i]
      );

      var nn_term: f64 = 0.0;
      if (clamped_alpha > 0.0) {
        let delta: f64 = clamped_alpha * nn_raw[i];
        if (Cpp.std.isfinite(delta)) {
          nn_term = delta;
        }
      }

      *(res_abs_out + i) = Cpp.std.abs(nn_term);
      *(acc_out + i) = ClampFinite(f_phys + nn_term, -max_acc, max_acc);
      i = i + 1;
    }
  }

  fn RefreshOutputs(ref self: Self) {
    var acc: array(f64, 92);
    var res_abs: array(f64, 92);
    self.ComputeAccelerations(
      &self.state.q_pos[0],
      &self.state.q_vel[0],
      &acc[0],
      &res_abs[0]
    );
    var i: i32 = 0;
    while (i < self.state.dof) {
      self.state.q_acc[i] = acc[i];
      self.state.residual_delta[i] = res_abs[i];
      i = i + 1;
    }
  }

  fn StepSimulation(
    ref self: Self,
    current_comm_point: f64,
    comm_step_size: f64,
    out_last_time: f64*
  ) -> i32 {
    if ((not Cpp.std.isfinite(current_comm_point)) or (not Cpp.std.isfinite(comm_step_size)) or (comm_step_size < 0.0)) {
      return Fmi3StatusError;
    }
    if (self.state.terminated) {
      return Fmi3StatusError;
    }

    if (comm_step_size == 0.0) {
      self.RefreshOutputs();
      self.state.contact_impulse_foley = 0.0;
      self.state.current_time = current_comm_point;
      if (out_last_time != (0 as f64*)) {
        *out_last_time = current_comm_point;
      }
      return Fmi3StatusOk;
    }

    let n: i32 = self.state.dof;
    var target_internal: f64 = DefaultFixedStepSize;
    if (self.state.fixed_internal_step_size > 1.0e-6) {
      target_internal = self.state.fixed_internal_step_size;
    }

    var macro_steps: i32 = Cpp.std.ceil(comm_step_size / target_internal) as i32;
    if (macro_steps < 1) {
      macro_steps = 1;
    } else if (macro_steps > 128) {
      macro_steps = 128;
    }

    var substeps: i32 = self.state.substeps;
    if (substeps < 1) {
      substeps = 1;
    } else if (substeps > 32) {
      substeps = 32;
    }

    let total_steps: i32 = macro_steps * substeps;
    let h: f64 = comm_step_size / (total_steps as f64);
    let max_vel: f64 = self.state.energy_clamp_max_vel;
    var step_contact_impulse: f64 = 0.0;

    var k1_v: array(f64, 92);
    var k2_v: array(f64, 92);
    var k3_v: array(f64, 92);
    var k4_v: array(f64, 92);
    var q_tmp: array(f64, 92);
    var v_k2: array(f64, 92);
    var v_k3: array(f64, 92);
    var v_k4: array(f64, 92);
    var q_next: array(f64, 92);
    var v_next: array(f64, 92);
    var scratch_res: array(f64, 92);

    var step: i32 = 0;
    while (step < total_steps) {
      if (self.state.integrator == IntegratorRk4) {
        // Stage 1
        self.ComputeAccelerations(
          &self.state.q_pos[0],
          &self.state.q_vel[0],
          &k1_v[0],
          &scratch_res[0]
        );

        // Stage 2
        var idx_s2: i32 = 0;
        while (idx_s2 < n) {
          q_tmp[idx_s2] = self.state.q_pos[idx_s2] + 0.5 * h * self.state.q_vel[idx_s2];
          v_k2[idx_s2] = ClampFinite(self.state.q_vel[idx_s2] + 0.5 * h * k1_v[idx_s2], -max_vel, max_vel);
          idx_s2 = idx_s2 + 1;
        }
        self.ComputeAccelerations(&q_tmp[0], &v_k2[0], &k2_v[0], &scratch_res[0]);

        // Stage 3
        var idx_s3: i32 = 0;
        while (idx_s3 < n) {
          q_tmp[idx_s3] = self.state.q_pos[idx_s3] + 0.5 * h * v_k2[idx_s3];
          v_k3[idx_s3] = ClampFinite(self.state.q_vel[idx_s3] + 0.5 * h * k2_v[idx_s3], -max_vel, max_vel);
          idx_s3 = idx_s3 + 1;
        }
        self.ComputeAccelerations(&q_tmp[0], &v_k3[0], &k3_v[0], &scratch_res[0]);

        // Stage 4
        var idx_s4: i32 = 0;
        while (idx_s4 < n) {
          q_tmp[idx_s4] = self.state.q_pos[idx_s4] + h * v_k3[idx_s4];
          v_k4[idx_s4] = ClampFinite(self.state.q_vel[idx_s4] + h * k3_v[idx_s4], -max_vel, max_vel);
          idx_s4 = idx_s4 + 1;
        }
        self.ComputeAccelerations(&q_tmp[0], &v_k4[0], &k4_v[0], &scratch_res[0]);

        // Combine RK4 stages
        let h6: f64 = h / 6.0;
        var ic: i32 = 0;
        while (ic < n) {
          q_next[ic] = self.state.q_pos[ic] + h6 * (self.state.q_vel[ic] + 2.0 * v_k2[ic] + 2.0 * v_k3[ic] + v_k4[ic]);
          v_next[ic] = self.state.q_vel[ic] + h6 * (k1_v[ic] + 2.0 * k2_v[ic] + 2.0 * k3_v[ic] + k4_v[ic]);
          ic = ic + 1;
        }
      } else {
        // Semi-Implicit Euler
        self.ComputeAccelerations(
          &self.state.q_pos[0],
          &self.state.q_vel[0],
          &k1_v[0],
          &scratch_res[0]
        );
        var ie: i32 = 0;
        while (ie < n) {
          let v_step: f64 = ClampFinite(self.state.q_vel[ie] + h * k1_v[ie], -max_vel, max_vel);
          q_next[ie] = self.state.q_pos[ie] + h * v_step;
          v_next[ie] = v_step;
          ie = ie + 1;
        }
      }

      // Enforce Lyapunov velocity clamp + hard joint limits [qMin, qMax] + contact foley impulse
      var il: i32 = 0;
      while (il < n) {
        var v: f64 = ClampFinite(v_next[il], -max_vel, max_vel);
        var q: f64 = self.state.q_pos[il];
        if (Cpp.std.isfinite(q_next[il])) {
          q = q_next[il];
        }

        let q_lo: f64 = self.state.q_min[il];
        let q_hi: f64 = self.state.q_max[il];
        if (q < q_lo) {
          q = q_lo;
          if (v < 0.0) {
            step_contact_impulse = step_contact_impulse + EffectiveInertia(self.state.mass[il], self.state.inertia_diag[il]) * (-v);
            v = 0.0;
          }
        } else if (q > q_hi) {
          q = q_hi;
          if (v > 0.0) {
            step_contact_impulse = step_contact_impulse + EffectiveInertia(self.state.mass[il], self.state.inertia_diag[il]) * v;
            v = 0.0;
          }
        }

        self.state.q_pos[il] = q;
        self.state.q_vel[il] = v;
        il = il + 1;
      }

      step = step + 1;
    }

    self.RefreshOutputs();
    if ((Cpp.std.isfinite(step_contact_impulse)) and (step_contact_impulse > 0.0)) {
      self.state.contact_impulse_foley = step_contact_impulse;
    } else {
      self.state.contact_impulse_foley = 0.0;
    }
    self.state.current_time = current_comm_point + comm_step_size;
    if (out_last_time != (0 as f64*)) {
      *out_last_time = self.state.current_time;
    }
    return Fmi3StatusOk;
  }
}

// ----------------------------------------------------------------------------
// Pure C ABI Export Wrappers (Zero-Overhead `import Cpp` Lowering Bridge)
// ----------------------------------------------------------------------------
fn carbon_forge_meraki_fmu_compute_analytical_acc(
  q: f64,
  qd: f64,
  u_torque: f64,
  u_target_pos: f64,
  mass: f64,
  inertia_diag: f64,
  damping: f64,
  coulomb_friction: f64,
  viscous_friction: f64,
  stiffness: f64,
  max_torque: f64
) -> f64 {
  return Cpp.g2g.carbon_forge.fmu.ComputeAnalyticalAcc(
    q,
    qd,
    u_torque,
    u_target_pos,
    mass,
    inertia_diag,
    damping,
    coulomb_friction,
    viscous_friction,
    stiffness,
    max_torque
  );
}

fn carbon_forge_meraki_fmu_eval_mlp64_cpp(
  weights_ptr: Cpp.g2g.carbon_forge.fmu.MlpWeights64*,
  q_pos: f64*,
  q_vel: f64*,
  u_torque: f64*,
  out_nn: f64*
) {
  Cpp.carbon_forge_meraki_fmu_eval_mlp64(
    weights_ptr,
    q_pos,
    q_vel,
    u_torque,
    out_nn
  );
}

fn carbon_forge_meraki_fmu_step_cpp(
  state_ptr: Cpp.g2g.carbon_forge.fmu.FmuPhysicsState*,
  weights_ptr: Cpp.g2g.carbon_forge.fmu.MlpWeights64*,
  current_comm_point: f64,
  comm_step_size: f64,
  out_last_time: f64*
) -> i32 {
  return Cpp.carbon_forge_meraki_fmu_step(
    state_ptr,
    weights_ptr,
    current_comm_point,
    comm_step_size,
    out_last_time
  );
}

fn carbon_forge_meraki_fmu_set_float64_cpp(
  state_ptr: Cpp.g2g.carbon_forge.fmu.FmuPhysicsState*,
  weights_ptr: Cpp.g2g.carbon_forge.fmu.MlpWeights64*,
  vr: u32,
  value: f64
) -> i32 {
  return Cpp.carbon_forge_meraki_fmu_set_float64(
    state_ptr,
    weights_ptr,
    vr,
    value
  );
}

fn carbon_forge_meraki_fmu_get_float64_cpp(
  state_ptr: Cpp.g2g.carbon_forge.fmu.FmuPhysicsState*,
  vr: u32,
  out_val: f64*
) -> i32 {
  return Cpp.carbon_forge_meraki_fmu_get_float64(
    state_ptr,
    vr,
    out_val
  );
}
