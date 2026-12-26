//! Analytical rigid/joint ODE, hybrid NeuralFMU residual blending, sub-stepped
//! RK4 & semi-implicit Euler integration, hard joint limit contact impulses,
//! and Lyapunov energy/NaN safety clamps for Gemmai ∞ Co-Sim.

use crate::safetensors::{
    json::{parse_json, JsonValue},
    NeuralResidualModel, MAX_DOF, MIN_DOF,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IntegratorKind {
    Rk4,
    SemiImplicitEuler,
}

#[derive(Clone)]
#[allow(dead_code)]
pub struct PhysicsParams {
    pub dof: usize,
    pub integrator: IntegratorKind,
    pub substeps: u32,
    pub fixed_internal_step_size: f64,
    pub gravity: f64,
    pub energy_clamp_max_vel: f64,
    pub energy_clamp_max_acc: f64,
    pub mass: [f64; MAX_DOF],
    pub inertia_diag: [f64; MAX_DOF],
    pub damping: [f64; MAX_DOF],
    pub coulomb_friction: [f64; MAX_DOF],
    pub viscous_friction: [f64; MAX_DOF],
    pub stiffness: [f64; MAX_DOF],
    pub q_min: [f64; MAX_DOF],
    pub q_max: [f64; MAX_DOF],
    pub max_torque: [f64; MAX_DOF],
    pub q_pos_init: [f64; MAX_DOF],
    pub q_vel_init: [f64; MAX_DOF],
}

impl PhysicsParams {
    pub fn default_single_dof() -> Self {
        let mut p = Self {
            dof: 1,
            integrator: IntegratorKind::Rk4,
            substeps: 4,
            fixed_internal_step_size: 0.006944444,
            gravity: 9.80665,
            energy_clamp_max_vel: 50.0,
            energy_clamp_max_acc: 500.0,
            mass: [1.0; MAX_DOF],
            inertia_diag: [0.25; MAX_DOF],
            damping: [0.35; MAX_DOF],
            coulomb_friction: [0.15; MAX_DOF],
            viscous_friction: [0.10; MAX_DOF],
            stiffness: [4.0; MAX_DOF],
            q_min: [-3.141592653589793; MAX_DOF],
            q_max: [3.141592653589793; MAX_DOF],
            max_torque: [40.0; MAX_DOF],
            q_pos_init: [0.0; MAX_DOF],
            q_vel_init: [0.0; MAX_DOF],
        };
        p.sanitize();
        p
    }

    pub fn from_json_bytes(bytes: &[u8]) -> Result<Self, &'static str> {
        let text = core::str::from_utf8(bytes).map_err(|_| "physics_params.json is not valid UTF-8")?;
        let root = parse_json(text)?;
        if root.as_object().is_none() {
            return Err("physics_params.json root must be a JSON object");
        }

        if let Some(schema) = root.get("schema").and_then(JsonValue::as_str) {
            if schema != "gemmai_fmu_physics_v1" {
                return Err("unsupported physics_params.json schema");
            }
        }

        let dof = root
            .get("dof")
            .and_then(JsonValue::as_usize)
            .ok_or("physics_params.json missing valid dof")?;
        if !(MIN_DOF..=MAX_DOF).contains(&dof) {
            return Err("physics_params.json dof outside [1, 92]");
        }

        let mut p = Self::default_single_dof();
        p.dof = dof;

        if let Some(integ) = root.get("integrator").and_then(JsonValue::as_str) {
            p.integrator = match integ {
                "rk4" => IntegratorKind::Rk4,
                "semi_implicit_euler" => IntegratorKind::SemiImplicitEuler,
                _ => return Err("unsupported integrator in physics_params.json"),
            };
        }

        if let Some(substeps) = root.get("substeps").and_then(JsonValue::as_u64) {
            p.substeps = (substeps as u32).clamp(1, 32);
        }
        if let Some(step) = root.get("fixedInternalStepSize").and_then(JsonValue::as_f64) {
            if step > 1e-6 && step <= 1.0 {
                p.fixed_internal_step_size = step;
            }
        }
        if let Some(g) = root.get("gravity").and_then(JsonValue::as_f64) {
            p.gravity = g;
        }
        if let Some(mv) = root.get("energyClampMaxVel").and_then(JsonValue::as_f64) {
            if mv > 0.0 {
                p.energy_clamp_max_vel = mv;
            }
        }
        if let Some(ma) = root.get("energyClampMaxAcc").and_then(JsonValue::as_f64) {
            if ma > 0.0 {
                p.energy_clamp_max_acc = ma;
            }
        }

        load_f64_array(&root, "mass", dof, &mut p.mass, 1.0);
        load_f64_array(&root, "inertiaDiag", dof, &mut p.inertia_diag, 0.25);
        load_f64_array(&root, "damping", dof, &mut p.damping, 0.35);
        load_f64_array(&root, "coulombFriction", dof, &mut p.coulomb_friction, 0.15);
        load_f64_array(&root, "viscousFriction", dof, &mut p.viscous_friction, 0.10);
        load_f64_array(&root, "stiffness", dof, &mut p.stiffness, 0.0);
        load_f64_array(&root, "qMin", dof, &mut p.q_min, -3.141592653589793);
        load_f64_array(&root, "qMax", dof, &mut p.q_max, 3.141592653589793);
        load_f64_array(&root, "maxTorque", dof, &mut p.max_torque, 40.0);
        load_f64_array(&root, "qPosInit", dof, &mut p.q_pos_init, 0.0);
        load_f64_array(&root, "qVelInit", dof, &mut p.q_vel_init, 0.0);

        p.sanitize();
        Ok(p)
    }

    pub fn sanitize(&mut self) {
        self.dof = self.dof.clamp(MIN_DOF, MAX_DOF);
        self.substeps = self.substeps.clamp(1, 32);
        if !self.fixed_internal_step_size.is_finite() || self.fixed_internal_step_size <= 1e-6 {
            self.fixed_internal_step_size = 0.006944444;
        }
        if !self.energy_clamp_max_vel.is_finite() || self.energy_clamp_max_vel <= 0.0 {
            self.energy_clamp_max_vel = 50.0;
        }
        if !self.energy_clamp_max_acc.is_finite() || self.energy_clamp_max_acc <= 0.0 {
            self.energy_clamp_max_acc = 500.0;
        }
        for i in 0..self.dof {
            self.mass[i] = sanitize_min(self.mass[i], 1e-4, 1.0);
            self.inertia_diag[i] = sanitize_min(self.inertia_diag[i], 1e-5, 0.25);
            self.damping[i] = sanitize_min(self.damping[i], 0.0, 0.0);
            self.coulomb_friction[i] = sanitize_min(self.coulomb_friction[i], 0.0, 0.0);
            self.viscous_friction[i] = sanitize_min(self.viscous_friction[i], 0.0, 0.0);
            self.stiffness[i] = sanitize_min(self.stiffness[i], 0.0, 0.0);
            self.max_torque[i] = sanitize_min(self.max_torque[i], 0.0, 40.0);
            if !self.q_min[i].is_finite() {
                self.q_min[i] = -3.141592653589793;
            }
            if !self.q_max[i].is_finite() {
                self.q_max[i] = 3.141592653589793;
            }
            if self.q_min[i] > self.q_max[i] {
                let mid = 0.5 * (self.q_min[i] + self.q_max[i]);
                self.q_min[i] = mid;
                self.q_max[i] = mid;
            }
            self.q_pos_init[i] = clamp_finite(self.q_pos_init[i], self.q_min[i], self.q_max[i]);
            self.q_vel_init[i] = clamp_finite(
                self.q_vel_init[i],
                -self.energy_clamp_max_vel,
                self.energy_clamp_max_vel,
            );
        }
    }
}

fn load_f64_array(
    root: &JsonValue,
    key: &str,
    dof: usize,
    dest: &mut [f64; MAX_DOF],
    fallback: f64,
) {
    if let Some(arr) = root.get(key).and_then(JsonValue::as_array) {
        let last_valid = arr
            .last()
            .and_then(JsonValue::as_f64)
            .unwrap_or(fallback);
        for i in 0..dof {
            dest[i] = arr
                .get(i)
                .and_then(JsonValue::as_f64)
                .unwrap_or(last_valid);
        }
    } else {
        for val in dest.iter_mut().take(dof) {
            *val = fallback;
        }
    }
}

#[inline]
fn sanitize_min(val: f64, min_val: f64, fallback: f64) -> f64 {
    if !val.is_finite() {
        fallback.max(min_val)
    } else if val < min_val {
        min_val
    } else {
        val
    }
}

#[inline]
pub fn clamp_finite(v: f64, lo: f64, hi: f64) -> f64 {
    if !v.is_finite() {
        0.0
    } else if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[inline]
pub fn effective_inertia(params: &PhysicsParams, i: usize) -> f64 {
    params.inertia_diag[i].max(params.mass[i] * 0.1).max(1e-4)
}

/// Complete mutable Co-Simulation instance state (clonable for bit-exact
/// `fmi3GetFMUState` / `fmi3SetFMUState` deterministic replay).
#[derive(Clone)]
#[allow(dead_code)]
pub struct SimState {
    pub current_time: f64,
    pub in_initialization_mode: bool,
    pub initialized: bool,
    pub terminated: bool,
    pub neural_residual_alpha: f64,
    pub contact_impulse_foley: f64,
    pub params: PhysicsParams,
    pub u_torque: [f64; MAX_DOF],
    pub u_target_pos: [f64; MAX_DOF],
    pub q_pos: [f64; MAX_DOF],
    pub q_vel: [f64; MAX_DOF],
    pub q_acc: [f64; MAX_DOF],
    pub residual_delta: [f64; MAX_DOF],
}

impl SimState {
    pub fn from_params(params: PhysicsParams) -> Self {
        let mut q_pos = [0.0; MAX_DOF];
        let mut q_vel = [0.0; MAX_DOF];
        for i in 0..params.dof {
            q_pos[i] = params.q_pos_init[i];
            q_vel[i] = params.q_vel_init[i];
        }
        Self {
            current_time: 0.0,
            in_initialization_mode: false,
            initialized: false,
            terminated: false,
            neural_residual_alpha: 0.0,
            contact_impulse_foley: 0.0,
            params,
            u_torque: [0.0; MAX_DOF],
            u_target_pos: [0.0; MAX_DOF],
            q_pos,
            q_vel,
            q_acc: [0.0; MAX_DOF],
            residual_delta: [0.0; MAX_DOF],
        }
    }
}

/// Evaluates `acc[i] = clamp(f_phys[i] + alpha * f_NN[i], -maxAcc, +maxAcc)`
/// and `res_abs[i] = |alpha * f_NN[i]|` into stack buffers.
pub fn compute_accelerations(
    params: &PhysicsParams,
    nn: &NeuralResidualModel,
    alpha: f64,
    q: &[f64; MAX_DOF],
    qd: &[f64; MAX_DOF],
    u_torque: &[f64; MAX_DOF],
    u_target_pos: &[f64; MAX_DOF],
    acc_out: &mut [f64; MAX_DOF],
    res_abs_out: &mut [f64; MAX_DOF],
) {
    let dof = params.dof;
    let clamped_alpha = clamp_finite(alpha, 0.0, 1.0);
    let max_acc = params.energy_clamp_max_acc;

    let mut nn_raw = [0.0f64; MAX_DOF];
    if clamped_alpha > 0.0 && !nn.is_zero_model {
        nn.evaluate(&q[..dof], &qd[..dof], &u_torque[..dof], &mut nn_raw[..dof]);
    }

    for i in 0..dof {
        let u_clamped = clamp_finite(u_torque[i], -params.max_torque[i], params.max_torque[i]);
        let eff_i = effective_inertia(params, i);
        let spring = params.stiffness[i] * (u_target_pos[i] - q[i]);
        let damp = (params.damping[i] + params.viscous_friction[i]) * qd[i];
        let coulomb = params.coulomb_friction[i] * (qd[i] / 0.02).tanh();
        let f_phys = (u_clamped + spring - damp - coulomb) / eff_i;

        let nn_term = if clamped_alpha > 0.0 {
            let delta = clamped_alpha * nn_raw[i];
            if delta.is_finite() { delta } else { 0.0 }
        } else {
            0.0
        };

        res_abs_out[i] = nn_term.abs();
        acc_out[i] = clamp_finite(f_phys + nn_term, -max_acc, max_acc);
    }
}

/// Recomputes instantaneous algebraic outputs (`q_acc`, `residual_delta`)
/// without advancing simulation time.
pub fn refresh_outputs(state: &mut SimState, nn: &NeuralResidualModel) {
    let mut acc = [0.0f64; MAX_DOF];
    let mut res_abs = [0.0f64; MAX_DOF];
    compute_accelerations(
        &state.params,
        nn,
        state.neural_residual_alpha,
        &state.q_pos,
        &state.q_vel,
        &state.u_torque,
        &state.u_target_pos,
        &mut acc,
        &mut res_abs,
    );
    let dof = state.params.dof;
    state.q_acc[..dof].copy_from_slice(&acc[..dof]);
    state.residual_delta[..dof].copy_from_slice(&res_abs[..dof]);
}

/// Advances the coupled analytical + neural residual ODE from `current_comm_point`
/// by `comm_step_size` using sub-stepped RK4 (default) or semi-implicit Euler.
pub fn step_simulation(
    state: &mut SimState,
    nn: &NeuralResidualModel,
    current_comm_point: f64,
    comm_step_size: f64,
) -> Result<f64, ()> {
    if !current_comm_point.is_finite() || !comm_step_size.is_finite() || comm_step_size < 0.0 {
        return Err(());
    }

    if comm_step_size == 0.0 {
        refresh_outputs(state, nn);
        state.contact_impulse_foley = 0.0;
        state.current_time = current_comm_point;
        return Ok(current_comm_point);
    }

    let dof = state.params.dof;
    let target_internal = if state.params.fixed_internal_step_size > 1e-6 {
        state.params.fixed_internal_step_size
    } else {
        0.006944444
    };
    let macro_steps = ((comm_step_size / target_internal).ceil() as usize).clamp(1, 128);
    let substeps = (state.params.substeps.max(1) as usize).clamp(1, 32);
    let total_steps = macro_steps * substeps;
    let h = comm_step_size / (total_steps as f64);
    let max_vel = state.params.energy_clamp_max_vel;

    let mut step_contact_impulse = 0.0f64;

    let mut k1_v = [0.0f64; MAX_DOF];
    let mut k2_v = [0.0f64; MAX_DOF];
    let mut k3_v = [0.0f64; MAX_DOF];
    let mut k4_v = [0.0f64; MAX_DOF];
    let mut q_tmp = [0.0f64; MAX_DOF];
    let mut v_tmp = [0.0f64; MAX_DOF];
    let mut v_k2 = [0.0f64; MAX_DOF];
    let mut v_k3 = [0.0f64; MAX_DOF];
    let mut v_k4 = [0.0f64; MAX_DOF];
    let mut scratch_res = [0.0f64; MAX_DOF];

    for _ in 0..total_steps {
        let mut q_next = [0.0f64; MAX_DOF];
        let mut v_next = [0.0f64; MAX_DOF];

        match state.params.integrator {
            IntegratorKind::Rk4 => {
                // Stage 1
                compute_accelerations(
                    &state.params,
                    nn,
                    state.neural_residual_alpha,
                    &state.q_pos,
                    &state.q_vel,
                    &state.u_torque,
                    &state.u_target_pos,
                    &mut k1_v,
                    &mut scratch_res,
                );

                // Stage 2
                for i in 0..dof {
                    q_tmp[i] = state.q_pos[i] + 0.5 * h * state.q_vel[i];
                    v_k2[i] = clamp_finite(state.q_vel[i] + 0.5 * h * k1_v[i], -max_vel, max_vel);
                }
                compute_accelerations(
                    &state.params,
                    nn,
                    state.neural_residual_alpha,
                    &q_tmp,
                    &v_k2,
                    &state.u_torque,
                    &state.u_target_pos,
                    &mut k2_v,
                    &mut scratch_res,
                );

                // Stage 3
                for i in 0..dof {
                    q_tmp[i] = state.q_pos[i] + 0.5 * h * v_k2[i];
                    v_k3[i] = clamp_finite(state.q_vel[i] + 0.5 * h * k2_v[i], -max_vel, max_vel);
                }
                compute_accelerations(
                    &state.params,
                    nn,
                    state.neural_residual_alpha,
                    &q_tmp,
                    &v_k3,
                    &state.u_torque,
                    &state.u_target_pos,
                    &mut k3_v,
                    &mut scratch_res,
                );

                // Stage 4
                for i in 0..dof {
                    q_tmp[i] = state.q_pos[i] + h * v_k3[i];
                    v_k4[i] = clamp_finite(state.q_vel[i] + h * k3_v[i], -max_vel, max_vel);
                }
                compute_accelerations(
                    &state.params,
                    nn,
                    state.neural_residual_alpha,
                    &q_tmp,
                    &v_k4,
                    &state.u_torque,
                    &state.u_target_pos,
                    &mut k4_v,
                    &mut scratch_res,
                );

                // Combine RK4 stages
                let h6 = h / 6.0;
                for i in 0..dof {
                    q_next[i] =
                        state.q_pos[i] + h6 * (state.q_vel[i] + 2.0 * v_k2[i] + 2.0 * v_k3[i] + v_k4[i]);
                    v_next[i] =
                        state.q_vel[i] + h6 * (k1_v[i] + 2.0 * k2_v[i] + 2.0 * k3_v[i] + k4_v[i]);
                }
            }
            IntegratorKind::SemiImplicitEuler => {
                compute_accelerations(
                    &state.params,
                    nn,
                    state.neural_residual_alpha,
                    &state.q_pos,
                    &state.q_vel,
                    &state.u_torque,
                    &state.u_target_pos,
                    &mut k1_v,
                    &mut scratch_res,
                );
                for i in 0..dof {
                    v_tmp[i] = clamp_finite(state.q_vel[i] + h * k1_v[i], -max_vel, max_vel);
                    q_next[i] = state.q_pos[i] + h * v_tmp[i];
                    v_next[i] = v_tmp[i];
                }
            }
        }

        // Enforce Lyapunov energy velocity clamp + hard joint limits + contact foley impulse
        for i in 0..dof {
            let mut v = clamp_finite(v_next[i], -max_vel, max_vel);
            let mut q = if q_next[i].is_finite() {
                q_next[i]
            } else {
                state.q_pos[i]
            };

            let q_lo = state.params.q_min[i];
            let q_hi = state.params.q_max[i];
            if q < q_lo {
                q = q_lo;
                if v < 0.0 {
                    step_contact_impulse += effective_inertia(&state.params, i) * (-v);
                    v = 0.0;
                }
            } else if q > q_hi {
                q = q_hi;
                if v > 0.0 {
                    step_contact_impulse += effective_inertia(&state.params, i) * v;
                    v = 0.0;
                }
            }

            state.q_pos[i] = q;
            state.q_vel[i] = v;
        }
    }

    refresh_outputs(state, nn);
    state.contact_impulse_foley = if step_contact_impulse.is_finite() && step_contact_impulse > 0.0 {
        step_contact_impulse
    } else {
        0.0
    };
    state.current_time = current_comm_point + comm_step_size;
    Ok(state.current_time)
}
