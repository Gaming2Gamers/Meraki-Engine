//! Meraki Genesis Forge ∞ / Gemmai Co-Sim FMI 3.0 + FMI-LS-WASM C-ABI Kernel.
//!
//! Exports all 11 standard FMI 3.0 Co-Simulation entry points plus WASM linear
//! memory allocators and resource registration hooks with zero external crates.

mod ode;
mod safetensors;

use std::alloc::{alloc, dealloc, Layout};
use std::sync::Mutex;

use ode::{clamp_finite, refresh_outputs, step_simulation, PhysicsParams, SimState};
use safetensors::NeuralResidualModel;

// FMI 3.0 status codes (`fmi3Status`)
const FMI3_OK: i32 = 0;
const FMI3_ERROR: i32 = 3;

// Resource registration kinds
const RESOURCE_KIND_PHYSICS_PARAMS: u32 = 1;
const RESOURCE_KIND_NEURAL_RESIDUAL: u32 = 2;

// Canonical deterministic FMI 3.0 uint32 valueReference map (N = 1..92 DOFs)
const VR_NEURAL_RESIDUAL_ALPHA: u32 = 0;
const VR_CONTACT_IMPULSE_FOLEY: u32 = 1;
const VR_U_TORQUE_BASE: u32 = 100;
const VR_U_TARGET_POS_BASE: u32 = 200;
const VR_Q_POS_BASE: u32 = 300;
const VR_Q_VEL_BASE: u32 = 400;
const VR_Q_ACC_BASE: u32 = 500;
const VR_RESIDUAL_DELTA_BASE: u32 = 600;
const VR_PARAM_MASS_BASE: u32 = 1000;
const VR_PARAM_INERTIA_BASE: u32 = 1100;
const VR_PARAM_DAMPING_BASE: u32 = 1200;
const VR_PARAM_COULOMB_FRICTION_BASE: u32 = 1300;
const VR_PARAM_VISCOUS_FRICTION_BASE: u32 = 1400;
const VR_PARAM_Q_MIN_BASE: u32 = 1500;
const VR_PARAM_Q_MAX_BASE: u32 = 1600;
const VR_PARAM_STIFFNESS_BASE: u32 = 1700;

static FMI3_VERSION_CSTR: &[u8] = b"3.0\0";

struct StateEntry {
    id: u32,
    snapshot: SimState,
}

struct FmuInstance {
    handle: u32,
    state: SimState,
    neural_model: NeuralResidualModel,
    saved_states: Vec<StateEntry>,
    next_state_id: u32,
}

struct KernelRegistry {
    staged_physics: Option<PhysicsParams>,
    staged_neural: Option<NeuralResidualModel>,
    instances: Vec<FmuInstance>,
    next_handle: u32,
}

impl KernelRegistry {
    fn new() -> Self {
        Self {
            staged_physics: None,
            staged_neural: None,
            instances: Vec::new(),
            next_handle: 1,
        }
    }

    fn find_instance_mut(&mut self, handle: u32) -> Option<&mut FmuInstance> {
        self.instances.iter_mut().find(|inst| inst.handle == handle)
    }

    fn find_instance(&self, handle: u32) -> Option<&FmuInstance> {
        self.instances.iter().find(|inst| inst.handle == handle)
    }
}

static KERNEL_STATE: Mutex<Option<KernelRegistry>> = Mutex::new(None);

fn with_registry<R>(f: impl FnOnce(&mut KernelRegistry) -> R) -> R {
    let mut guard = KERNEL_STATE.lock().unwrap_or_else(|e| e.into_inner());
    let reg = guard.get_or_insert_with(KernelRegistry::new);
    f(reg)
}

/// Allocates an 8-byte aligned linear memory block safe for `Uint8Array`,
/// `Uint32Array`, `Int32Array`, and `Float64Array` host views.
#[no_mangle]
pub extern "C" fn fmu_alloc(len: usize) -> *mut u8 {
    let alloc_len = len.max(8);
    let layout = match Layout::from_size_align(alloc_len, 8) {
        Ok(l) => l,
        Err(_) => return core::ptr::null_mut(),
    };
    unsafe { alloc(layout) }
}

/// Frees a block previously allocated by `fmu_alloc`.
#[no_mangle]
pub extern "C" fn fmu_free(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let alloc_len = len.max(8);
    if let Ok(layout) = Layout::from_size_align(alloc_len, 8) {
        unsafe { dealloc(ptr, layout) };
    }
}

/// Registers an embedded FMU resource buffer before `fmi3InstantiateCoSimulation`:
/// - `kind == 1`: `resources/physics_params.json`
/// - `kind == 2`: `resources/neural_residual.safetensors`
#[no_mangle]
pub extern "C" fn fmi3RegisterResource(kind: u32, ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() || len == 0 {
        return FMI3_ERROR;
    }
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };

    match kind {
        RESOURCE_KIND_PHYSICS_PARAMS => match PhysicsParams::from_json_bytes(bytes) {
            Ok(params) => {
                with_registry(|reg| {
                    reg.staged_physics = Some(params);
                });
                FMI3_OK
            }
            Err(_) => FMI3_ERROR,
        },
        RESOURCE_KIND_NEURAL_RESIDUAL => match NeuralResidualModel::from_safetensors(bytes) {
            Ok(model) => {
                with_registry(|reg| {
                    reg.staged_neural = Some(model);
                });
                FMI3_OK
            }
            Err(_) => FMI3_ERROR,
        },
        _ => FMI3_ERROR,
    }
}

/// Returns null-terminated FMI standard version string `"3.0\0"`.
#[no_mangle]
pub extern "C" fn fmi3GetVersion() -> *const u8 {
    FMI3_VERSION_CSTR.as_ptr()
}

/// Instantiates a Co-Simulation NeuralFMU instance from staged resource buffers.
/// Returns a non-zero instance handle on success, or `0` on failure.
#[no_mangle]
pub extern "C" fn fmi3InstantiateCoSimulation(
    _instance_name: *const u8,
    _instantiation_token: *const u8,
    _resource_path: *const u8,
    _visible: i32,
    _logging_on: i32,
    _event_mode_used: i32,
    _early_return_allowed: i32,
    _required_intermediate_vrs: *const u32,
    _n_required_intermediate_vrs: usize,
    _instance_env: usize,
    _log_message: usize,
    _intermediate_update: usize,
) -> u32 {
    with_registry(|reg| {
        let params = reg
            .staged_physics
            .clone()
            .unwrap_or_else(PhysicsParams::default_single_dof);

        let neural_model = match &reg.staged_neural {
            Some(model) => {
                if model.dof != params.dof {
                    return 0;
                }
                model.clone()
            }
            None => NeuralResidualModel::zero_init(params.dof),
        };

        let mut state = SimState::from_params(params);
        refresh_outputs(&mut state, &neural_model);

        let handle = reg.next_handle;
        reg.next_handle = reg.next_handle.wrapping_add(1).max(1);

        reg.instances.push(FmuInstance {
            handle,
            state,
            neural_model,
            saved_states: Vec::new(),
            next_state_id: 1,
        });
        handle
    })
}

#[no_mangle]
pub extern "C" fn fmi3EnterInitializationMode(
    handle: u32,
    _tolerance_defined: i32,
    _tolerance: f64,
    start_time: f64,
    _stop_time_defined: i32,
    _stop_time: f64,
) -> i32 {
    if !start_time.is_finite() {
        return FMI3_ERROR;
    }
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        inst.state.current_time = start_time;
        inst.state.in_initialization_mode = true;
        inst.state.terminated = false;
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3ExitInitializationMode(handle: u32) -> i32 {
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        inst.state.in_initialization_mode = false;
        inst.state.initialized = true;
        refresh_outputs(&mut inst.state, &inst.neural_model);
        FMI3_OK
    })
}

fn set_single_vr(state: &mut SimState, vr: u32, val: f64) -> Result<(), ()> {
    if !val.is_finite() {
        return Err(());
    }
    let dof = state.params.dof as u32;

    if vr == VR_NEURAL_RESIDUAL_ALPHA {
        state.neural_residual_alpha = clamp_finite(val, 0.0, 1.0);
        return Ok(());
    }
    if vr >= VR_U_TORQUE_BASE && vr < VR_U_TORQUE_BASE + dof {
        state.u_torque[(vr - VR_U_TORQUE_BASE) as usize] = val;
        return Ok(());
    }
    if vr >= VR_U_TARGET_POS_BASE && vr < VR_U_TARGET_POS_BASE + dof {
        state.u_target_pos[(vr - VR_U_TARGET_POS_BASE) as usize] = val;
        return Ok(());
    }
    if vr >= VR_Q_POS_BASE && vr < VR_Q_POS_BASE + dof {
        let idx = (vr - VR_Q_POS_BASE) as usize;
        state.q_pos[idx] = clamp_finite(val, state.params.q_min[idx], state.params.q_max[idx]);
        return Ok(());
    }
    if vr >= VR_Q_VEL_BASE && vr < VR_Q_VEL_BASE + dof {
        let idx = (vr - VR_Q_VEL_BASE) as usize;
        let max_v = state.params.energy_clamp_max_vel;
        state.q_vel[idx] = clamp_finite(val, -max_v, max_v);
        return Ok(());
    }
    if vr >= VR_PARAM_MASS_BASE && vr < VR_PARAM_MASS_BASE + dof {
        let idx = (vr - VR_PARAM_MASS_BASE) as usize;
        state.params.mass[idx] = val.max(1e-4);
        return Ok(());
    }
    if vr >= VR_PARAM_INERTIA_BASE && vr < VR_PARAM_INERTIA_BASE + dof {
        let idx = (vr - VR_PARAM_INERTIA_BASE) as usize;
        state.params.inertia_diag[idx] = val.max(1e-5);
        return Ok(());
    }
    if vr >= VR_PARAM_DAMPING_BASE && vr < VR_PARAM_DAMPING_BASE + dof {
        let idx = (vr - VR_PARAM_DAMPING_BASE) as usize;
        state.params.damping[idx] = val.max(0.0);
        return Ok(());
    }
    if vr >= VR_PARAM_COULOMB_FRICTION_BASE && vr < VR_PARAM_COULOMB_FRICTION_BASE + dof {
        let idx = (vr - VR_PARAM_COULOMB_FRICTION_BASE) as usize;
        state.params.coulomb_friction[idx] = val.max(0.0);
        return Ok(());
    }
    if vr >= VR_PARAM_VISCOUS_FRICTION_BASE && vr < VR_PARAM_VISCOUS_FRICTION_BASE + dof {
        let idx = (vr - VR_PARAM_VISCOUS_FRICTION_BASE) as usize;
        state.params.viscous_friction[idx] = val.max(0.0);
        return Ok(());
    }
    if vr >= VR_PARAM_Q_MIN_BASE && vr < VR_PARAM_Q_MIN_BASE + dof {
        let idx = (vr - VR_PARAM_Q_MIN_BASE) as usize;
        state.params.q_min[idx] = val;
        if state.params.q_min[idx] > state.params.q_max[idx] {
            state.params.q_max[idx] = state.params.q_min[idx];
        }
        state.q_pos[idx] = clamp_finite(
            state.q_pos[idx],
            state.params.q_min[idx],
            state.params.q_max[idx],
        );
        return Ok(());
    }
    if vr >= VR_PARAM_Q_MAX_BASE && vr < VR_PARAM_Q_MAX_BASE + dof {
        let idx = (vr - VR_PARAM_Q_MAX_BASE) as usize;
        state.params.q_max[idx] = val;
        if state.params.q_max[idx] < state.params.q_min[idx] {
            state.params.q_min[idx] = state.params.q_max[idx];
        }
        state.q_pos[idx] = clamp_finite(
            state.q_pos[idx],
            state.params.q_min[idx],
            state.params.q_max[idx],
        );
        return Ok(());
    }
    if vr >= VR_PARAM_STIFFNESS_BASE && vr < VR_PARAM_STIFFNESS_BASE + dof {
        let idx = (vr - VR_PARAM_STIFFNESS_BASE) as usize;
        state.params.stiffness[idx] = val.max(0.0);
        return Ok(());
    }

    Err(())
}

fn get_single_vr(state: &SimState, vr: u32) -> Result<f64, ()> {
    let dof = state.params.dof as u32;

    if vr == VR_NEURAL_RESIDUAL_ALPHA {
        return Ok(state.neural_residual_alpha);
    }
    if vr == VR_CONTACT_IMPULSE_FOLEY {
        return Ok(state.contact_impulse_foley);
    }
    if vr >= VR_U_TORQUE_BASE && vr < VR_U_TORQUE_BASE + dof {
        return Ok(state.u_torque[(vr - VR_U_TORQUE_BASE) as usize]);
    }
    if vr >= VR_U_TARGET_POS_BASE && vr < VR_U_TARGET_POS_BASE + dof {
        return Ok(state.u_target_pos[(vr - VR_U_TARGET_POS_BASE) as usize]);
    }
    if vr >= VR_Q_POS_BASE && vr < VR_Q_POS_BASE + dof {
        return Ok(state.q_pos[(vr - VR_Q_POS_BASE) as usize]);
    }
    if vr >= VR_Q_VEL_BASE && vr < VR_Q_VEL_BASE + dof {
        return Ok(state.q_vel[(vr - VR_Q_VEL_BASE) as usize]);
    }
    if vr >= VR_Q_ACC_BASE && vr < VR_Q_ACC_BASE + dof {
        return Ok(state.q_acc[(vr - VR_Q_ACC_BASE) as usize]);
    }
    if vr >= VR_RESIDUAL_DELTA_BASE && vr < VR_RESIDUAL_DELTA_BASE + dof {
        return Ok(state.residual_delta[(vr - VR_RESIDUAL_DELTA_BASE) as usize]);
    }
    if vr >= VR_PARAM_MASS_BASE && vr < VR_PARAM_MASS_BASE + dof {
        return Ok(state.params.mass[(vr - VR_PARAM_MASS_BASE) as usize]);
    }
    if vr >= VR_PARAM_INERTIA_BASE && vr < VR_PARAM_INERTIA_BASE + dof {
        return Ok(state.params.inertia_diag[(vr - VR_PARAM_INERTIA_BASE) as usize]);
    }
    if vr >= VR_PARAM_DAMPING_BASE && vr < VR_PARAM_DAMPING_BASE + dof {
        return Ok(state.params.damping[(vr - VR_PARAM_DAMPING_BASE) as usize]);
    }
    if vr >= VR_PARAM_COULOMB_FRICTION_BASE && vr < VR_PARAM_COULOMB_FRICTION_BASE + dof {
        return Ok(state.params.coulomb_friction[(vr - VR_PARAM_COULOMB_FRICTION_BASE) as usize]);
    }
    if vr >= VR_PARAM_VISCOUS_FRICTION_BASE && vr < VR_PARAM_VISCOUS_FRICTION_BASE + dof {
        return Ok(state.params.viscous_friction[(vr - VR_PARAM_VISCOUS_FRICTION_BASE) as usize]);
    }
    if vr >= VR_PARAM_Q_MIN_BASE && vr < VR_PARAM_Q_MIN_BASE + dof {
        return Ok(state.params.q_min[(vr - VR_PARAM_Q_MIN_BASE) as usize]);
    }
    if vr >= VR_PARAM_Q_MAX_BASE && vr < VR_PARAM_Q_MAX_BASE + dof {
        return Ok(state.params.q_max[(vr - VR_PARAM_Q_MAX_BASE) as usize]);
    }
    if vr >= VR_PARAM_STIFFNESS_BASE && vr < VR_PARAM_STIFFNESS_BASE + dof {
        return Ok(state.params.stiffness[(vr - VR_PARAM_STIFFNESS_BASE) as usize]);
    }

    Err(())
}

#[no_mangle]
pub extern "C" fn fmi3SetFloat64(
    handle: u32,
    vrs_ptr: *const u32,
    n_vrs: usize,
    vals_ptr: *const f64,
    n_vals: usize,
) -> i32 {
    if n_vrs != n_vals {
        return FMI3_ERROR;
    }
    if n_vrs == 0 {
        return FMI3_OK;
    }
    if vrs_ptr.is_null() || vals_ptr.is_null() {
        return FMI3_ERROR;
    }

    let vrs = unsafe { core::slice::from_raw_parts(vrs_ptr, n_vrs) };
    let vals = unsafe { core::slice::from_raw_parts(vals_ptr, n_vals) };

    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        for i in 0..n_vrs {
            if set_single_vr(&mut inst.state, vrs[i], vals[i]).is_err() {
                return FMI3_ERROR;
            }
        }
        refresh_outputs(&mut inst.state, &inst.neural_model);
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3GetFloat64(
    handle: u32,
    vrs_ptr: *const u32,
    n_vrs: usize,
    vals_ptr: *mut f64,
    n_vals: usize,
) -> i32 {
    if n_vrs != n_vals {
        return FMI3_ERROR;
    }
    if n_vrs == 0 {
        return FMI3_OK;
    }
    if vrs_ptr.is_null() || vals_ptr.is_null() {
        return FMI3_ERROR;
    }

    let vrs = unsafe { core::slice::from_raw_parts(vrs_ptr, n_vrs) };
    let vals = unsafe { core::slice::from_raw_parts_mut(vals_ptr, n_vals) };

    with_registry(|reg| {
        let Some(inst) = reg.find_instance(handle) else {
            return FMI3_ERROR;
        };
        for i in 0..n_vrs {
            match get_single_vr(&inst.state, vrs[i]) {
                Ok(v) => vals[i] = v,
                Err(()) => return FMI3_ERROR,
            }
        }
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3DoStep(
    handle: u32,
    current_comm_point: f64,
    comm_step_size: f64,
    _no_set_fmu_state_prior: i32,
    event_handling_needed_ptr: *mut i32,
    terminate_sim_ptr: *mut i32,
    early_return_ptr: *mut i32,
    last_successful_time_ptr: *mut f64,
) -> i32 {
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        if inst.state.terminated {
            return FMI3_ERROR;
        }
        match step_simulation(
            &mut inst.state,
            &inst.neural_model,
            current_comm_point,
            comm_step_size,
        ) {
            Ok(last_time) => {
                unsafe {
                    if !event_handling_needed_ptr.is_null() {
                        *event_handling_needed_ptr = 0;
                    }
                    if !terminate_sim_ptr.is_null() {
                        *terminate_sim_ptr = 0;
                    }
                    if !early_return_ptr.is_null() {
                        *early_return_ptr = 0;
                    }
                    if !last_successful_time_ptr.is_null() {
                        *last_successful_time_ptr = last_time;
                    }
                }
                FMI3_OK
            }
            Err(()) => FMI3_ERROR,
        }
    })
}

#[no_mangle]
pub extern "C" fn fmi3GetFMUState(handle: u32, state_out_ptr: *mut u32) -> i32 {
    if state_out_ptr.is_null() {
        return FMI3_ERROR;
    }
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        let existing_id = unsafe { *state_out_ptr };
        let snapshot = inst.state.clone();

        if existing_id != 0 {
            if let Some(slot) = inst.saved_states.iter_mut().find(|s| s.id == existing_id) {
                slot.snapshot = snapshot;
                return FMI3_OK;
            }
        }

        let new_id = inst.next_state_id;
        inst.next_state_id = inst.next_state_id.wrapping_add(1).max(1);
        inst.saved_states.push(StateEntry {
            id: new_id,
            snapshot,
        });
        unsafe {
            *state_out_ptr = new_id;
        }
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3SetFMUState(handle: u32, state_handle: u32) -> i32 {
    if state_handle == 0 {
        return FMI3_ERROR;
    }
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        let Some(entry) = inst.saved_states.iter().find(|s| s.id == state_handle) else {
            return FMI3_ERROR;
        };
        inst.state = entry.snapshot.clone();
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3FreeFMUState(handle: u32, state_handle_ptr: *mut u32) -> i32 {
    if state_handle_ptr.is_null() {
        return FMI3_ERROR;
    }
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        let state_id = unsafe { *state_handle_ptr };
        if state_id != 0 {
            inst.saved_states.retain(|s| s.id != state_id);
            unsafe {
                *state_handle_ptr = 0;
            }
        }
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3Terminate(handle: u32) -> i32 {
    with_registry(|reg| {
        let Some(inst) = reg.find_instance_mut(handle) else {
            return FMI3_ERROR;
        };
        inst.state.terminated = true;
        FMI3_OK
    })
}

#[no_mangle]
pub extern "C" fn fmi3FreeInstance(handle: u32) {
    if handle == 0 {
        return;
    }
    with_registry(|reg| {
        reg.instances.retain(|inst| inst.handle != handle);
    });
}
