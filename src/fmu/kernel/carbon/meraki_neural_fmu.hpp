#ifndef G2G_CARBON_FORGE_MERAKI_NEURAL_FMU_HPP
#define G2G_CARBON_FORGE_MERAKI_NEURAL_FMU_HPP

/**
 * ============================================================================
 * Gaming2Gamers (G2G) — CarbonForge • ∞ Meraki
 * Meraki Genesis Forge ∞ / Gemmai ∞ Co-Sim FMI 3.0 NeuralFMU Kernel (C++20)
 * File: Meraki-Engine/src/fmu/kernel/carbon/meraki_neural_fmu.hpp
 * ============================================================================
 * Bespoke 64-byte cache-line-aligned Structure-of-Arrays (SoA) C++20 lowering
 * header paired with `meraki_neural_fmu.carbon` via:
 *   `import Cpp library "meraki_neural_fmu.hpp";`
 *
 * Implements bit-parity analytical rigid/joint ODE physics, `[D_in -> 64 (SiLU)
 * -> 64 (SiLU) -> D_out]` NeuralFMU residual MLP evaluation, sub-stepped RK4 &
 * semi-implicit Euler integration of:
 *     dx/dt = f_phys(x, u) + alpha * f_NN(x, u; theta)
 * hard joint limits `[qMin, qMax]` emitting `contact_impulse_foley`, canonical
 * 1..92-DOF FMI 3.0 `valueReference` routing, and Lyapunov velocity /
 * acceleration / NaN clamps matching `Meraki-Engine/src/fmu/kernel/src/ode.rs`,
 * `safetensors.rs`, `lib.rs`, and `Meraki-Engine/src/fmu/types.ts`.
 *
 * Standalone standard C++20 header — compiles cleanly with zero external
 * dependencies under MSVC (`/std:c++20 /O2 /W4`), Clang, and GCC.
 */

#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>

#if defined(_MSC_VER)
#pragma warning(push)
#pragma warning(disable : 4324)
#endif

namespace g2g::carbon_forge::fmu {

// ----------------------------------------------------------------------------
// Carbon-Compatible Primitive Aliases
// ----------------------------------------------------------------------------
using i32 = std::int32_t;
using u32 = std::uint32_t;
using f32 = float;
using f64 = double;

// ----------------------------------------------------------------------------
// Canonical Meraki FMI 3.0 Bounds, Defaults & Status Codes
// ----------------------------------------------------------------------------
inline constexpr std::size_t kFmuMinDof = 1;
inline constexpr std::size_t kFmuMaxDof = 92;
inline constexpr std::size_t kFmuMlpHiddenDim = 64;
inline constexpr std::size_t kFmuMaxInputDim = 3 * kFmuMaxDof; // 276

inline constexpr f64 kDefaultFixedStepSize = 0.006944444; // 144 Hz internal target
inline constexpr u32 kDefaultSubsteps = 4;
inline constexpr f64 kDefaultGravity = 9.80665;
inline constexpr f64 kDefaultMaxVel = 50.0;
inline constexpr f64 kDefaultMaxAcc = 500.0;
inline constexpr f64 kCoulombTanhEps = 0.02;

inline constexpr f64 kDefaultMass = 1.0;
inline constexpr f64 kDefaultInertia = 0.25;
inline constexpr f64 kDefaultDamping = 0.35;
inline constexpr f64 kDefaultCoulombFriction = 0.15;
inline constexpr f64 kDefaultViscousFriction = 0.10;
inline constexpr f64 kDefaultStiffness = 4.0;
inline constexpr f64 kDefaultQMin = -3.141592653589793;
inline constexpr f64 kDefaultQMax = 3.141592653589793;
inline constexpr f64 kDefaultMaxTorque = 40.0;

// FMI 3.0 Status Codes (`fmi3Status`)
inline constexpr i32 kFmi3Ok = 0;
inline constexpr i32 kFmi3Warning = 1;
inline constexpr i32 kFmi3Discard = 2;
inline constexpr i32 kFmi3Error = 3;
inline constexpr i32 kFmi3Fatal = 4;

// Canonical Deterministic FMI 3.0 uint32 valueReference Map (N = 1..92 DOFs)
inline constexpr u32 kVrNeuralResidualAlpha = 0;
inline constexpr u32 kVrContactImpulseFoley = 1;
inline constexpr u32 kVrUTorqueBase = 100;
inline constexpr u32 kVrUTargetPosBase = 200;
inline constexpr u32 kVrQPosBase = 300;
inline constexpr u32 kVrQVelBase = 400;
inline constexpr u32 kVrQAccBase = 500;
inline constexpr u32 kVrResidualDeltaBase = 600;
inline constexpr u32 kVrParamMassBase = 1000;
inline constexpr u32 kVrParamInertiaBase = 1100;
inline constexpr u32 kVrParamDampingBase = 1200;
inline constexpr u32 kVrParamCoulombFrictionBase = 1300;
inline constexpr u32 kVrParamViscousFrictionBase = 1400;
inline constexpr u32 kVrParamQMinBase = 1500;
inline constexpr u32 kVrParamQMaxBase = 1600;
inline constexpr u32 kVrParamStiffnessBase = 1700;

enum class IntegratorKind : i32 {
    Rk4 = 0,
    SemiImplicitEuler = 1,
};

// ----------------------------------------------------------------------------
// Scalar Lyapunov & Numerical Safety Helpers
// ----------------------------------------------------------------------------
[[nodiscard]] inline f64 ClampFinite(f64 v, f64 lo, f64 hi) noexcept {
    if (!std::isfinite(v)) {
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

[[nodiscard]] inline f64 SanitizeMin(f64 val, f64 min_val, f64 fallback) noexcept {
    if (!std::isfinite(val)) {
        return (fallback > min_val) ? fallback : min_val;
    }
    return (val < min_val) ? min_val : val;
}

[[nodiscard]] inline f64 EffectiveInertia(f64 mass_i, f64 inertia_diag_i) noexcept {
    const f64 mass_floor = mass_i * 0.1;
    const f64 m = (inertia_diag_i > mass_floor) ? inertia_diag_i : mass_floor;
    return (m > 1.0e-4) ? m : 1.0e-4;
}

[[nodiscard]] inline f64 Silu(f64 z) noexcept {
    if (!std::isfinite(z)) {
        return 0.0;
    }
    if (z >= 0.0) {
        return z / (1.0 + std::exp(-z));
    }
    const f64 ez = std::exp(z);
    return (z * ez) / (1.0 + ez);
}

/**
 * Analytical joint acceleration ODE matching `Meraki-Engine/src/fmu/kernel/src/ode.rs`:
 *   acc = (u_clamped + k * (u_target - q) - damping * qd - viscous * qd
 *          - coulomb * tanh(qd / 0.02)) / eff_inertia
 */
[[nodiscard]] inline f64 ComputeAnalyticalAcc(
    f64 q,
    f64 qd,
    f64 u_torque,
    f64 u_target_pos,
    f64 mass,
    f64 inertia_diag,
    f64 damping,
    f64 coulomb_friction,
    f64 viscous_friction,
    f64 stiffness,
    f64 max_torque
) noexcept {
    const f64 u_clamped = ClampFinite(u_torque, -max_torque, max_torque);
    const f64 eff_inertia = EffectiveInertia(mass, inertia_diag);
    const f64 spring = stiffness * (u_target_pos - q);
    const f64 damp = (damping + viscous_friction) * qd;
    const f64 coulomb = coulomb_friction * std::tanh(qd / kCoulombTanhEps);
    return (u_clamped + spring - damp - coulomb) / eff_inertia;
}

// ----------------------------------------------------------------------------
// 64-Byte Aligned SoA NeuralFMU MLP Weights (`[D_in -> 64 (SiLU) -> 64 (SiLU) -> D_out]`)
// ----------------------------------------------------------------------------
struct alignas(64) MlpWeights64 {
    std::size_t dof{1};
    std::size_t d_in{3};
    bool is_zero_model{true};

    alignas(64) std::array<f32, kFmuMlpHiddenDim * kFmuMaxInputDim> fc1_weight{};
    alignas(64) std::array<f32, kFmuMlpHiddenDim> fc1_bias{};
    alignas(64) std::array<f32, kFmuMlpHiddenDim * kFmuMlpHiddenDim> fc2_weight{};
    alignas(64) std::array<f32, kFmuMlpHiddenDim> fc2_bias{};
    alignas(64) std::array<f32, kFmuMaxDof * kFmuMlpHiddenDim> fc3_weight{};
    alignas(64) std::array<f32, kFmuMaxDof> fc3_bias{};
    alignas(64) std::array<f32, kFmuMaxInputDim> input_mean{};
    alignas(64) std::array<f32, kFmuMaxInputDim> input_inv_std{};
    alignas(64) std::array<f32, kFmuMaxDof> output_scale{};

    [[nodiscard]] static MlpWeights64 ZeroInit(std::size_t dof_in) noexcept {
        MlpWeights64 w{};
        const std::size_t clamped_dof =
            (dof_in < kFmuMinDof) ? kFmuMinDof : ((dof_in > kFmuMaxDof) ? kFmuMaxDof : dof_in);
        w.dof = clamped_dof;
        w.d_in = 3 * clamped_dof;
        w.is_zero_model = true;
        w.input_inv_std.fill(1.0f);
        w.output_scale.fill(1.0f);
        return w;
    }

    /** Recomputes `is_zero_model` flag after writing trained `.safetensors` weights. */
    void RefreshZeroFlag() noexcept {
        const std::size_t n = (dof <= kFmuMaxDof) ? dof : kFmuMaxDof;
        for (std::size_t r = 0; r < n; ++r) {
            if (fc3_bias[r] != 0.0f) {
                is_zero_model = false;
                return;
            }
            const std::size_t row_off = r * kFmuMlpHiddenDim;
            for (std::size_t c = 0; c < kFmuMlpHiddenDim; ++c) {
                if (fc3_weight[row_off + c] != 0.0f) {
                    is_zero_model = false;
                    return;
                }
            }
        }
        is_zero_model = true;
    }

    /**
     * Evaluates `f_NN(q_pos, q_vel, u_torque; theta)` into `out[0..dof-1]` with
     * zero heap allocations and bit-parity f64 accumulation matching `safetensors.rs`.
     */
    void Evaluate(
        const f64* q_pos,
        const f64* q_vel,
        const f64* u_torque,
        f64* out
    ) const noexcept {
        if (!q_pos || !q_vel || !u_torque || !out) {
            return;
        }
        const std::size_t n = (dof < kFmuMinDof) ? kFmuMinDof : ((dof > kFmuMaxDof) ? kFmuMaxDof : dof);
        if (is_zero_model) {
            for (std::size_t i = 0; i < n; ++i) {
                out[i] = 0.0;
            }
            return;
        }

        const std::size_t in_dim = 3 * n;
        alignas(64) std::array<f64, kFmuMaxInputDim> x_norm{};
        for (std::size_t i = 0; i < n; ++i) {
            const std::size_t j_pos = i;
            const std::size_t j_vel = n + i;
            const std::size_t j_trq = 2 * n + i;
            x_norm[j_pos] = (q_pos[i] - static_cast<f64>(input_mean[j_pos])) *
                            static_cast<f64>(input_inv_std[j_pos]);
            x_norm[j_vel] = (q_vel[i] - static_cast<f64>(input_mean[j_vel])) *
                            static_cast<f64>(input_inv_std[j_vel]);
            x_norm[j_trq] = (u_torque[i] - static_cast<f64>(input_mean[j_trq])) *
                            static_cast<f64>(input_inv_std[j_trq]);
        }

        alignas(64) std::array<f64, kFmuMlpHiddenDim> h1{};
        for (std::size_t r = 0; r < kFmuMlpHiddenDim; ++r) {
            const std::size_t row_off = r * in_dim;
            f64 acc = static_cast<f64>(fc1_bias[r]);
            for (std::size_t c = 0; c < in_dim; ++c) {
                acc += static_cast<f64>(fc1_weight[row_off + c]) * x_norm[c];
            }
            h1[r] = Silu(acc);
        }

        alignas(64) std::array<f64, kFmuMlpHiddenDim> h2{};
        for (std::size_t r = 0; r < kFmuMlpHiddenDim; ++r) {
            const std::size_t row_off = r * kFmuMlpHiddenDim;
            f64 acc = static_cast<f64>(fc2_bias[r]);
            for (std::size_t c = 0; c < kFmuMlpHiddenDim; ++c) {
                acc += static_cast<f64>(fc2_weight[row_off + c]) * h1[c];
            }
            h2[r] = Silu(acc);
        }

        for (std::size_t r = 0; r < n; ++r) {
            const std::size_t row_off = r * kFmuMlpHiddenDim;
            f64 acc = static_cast<f64>(fc3_bias[r]);
            for (std::size_t c = 0; c < kFmuMlpHiddenDim; ++c) {
                acc += static_cast<f64>(fc3_weight[row_off + c]) * h2[c];
            }
            const f64 scaled = acc * static_cast<f64>(output_scale[r]);
            out[r] = std::isfinite(scaled) ? scaled : 0.0;
        }
    }
};

static_assert(alignof(MlpWeights64) == 64, "MlpWeights64 must be 64-byte cache-line aligned");

// ----------------------------------------------------------------------------
// 64-Byte Aligned SoA FmuPhysicsState (Bit-Exact Replayable Co-Sim Snapshot)
// ----------------------------------------------------------------------------
struct alignas(64) FmuPhysicsState {
    std::size_t dof{1};
    IntegratorKind integrator{IntegratorKind::Rk4};
    u32 substeps{kDefaultSubsteps};
    bool in_initialization_mode{false};
    bool initialized{false};
    bool terminated{false};

    f64 current_time{0.0};
    f64 fixed_internal_step_size{kDefaultFixedStepSize};
    f64 gravity{kDefaultGravity};
    f64 energy_clamp_max_vel{kDefaultMaxVel};
    f64 energy_clamp_max_acc{kDefaultMaxAcc};
    f64 neural_residual_alpha{0.0};
    f64 contact_impulse_foley{0.0};

    // Contiguous 64-byte aligned Structure-of-Arrays channels (1..92 DOFs)
    alignas(64) std::array<f64, kFmuMaxDof> u_torque{};
    alignas(64) std::array<f64, kFmuMaxDof> u_target_pos{};
    alignas(64) std::array<f64, kFmuMaxDof> q_pos{};
    alignas(64) std::array<f64, kFmuMaxDof> q_vel{};
    alignas(64) std::array<f64, kFmuMaxDof> q_acc{};
    alignas(64) std::array<f64, kFmuMaxDof> residual_delta{};

    alignas(64) std::array<f64, kFmuMaxDof> mass{};
    alignas(64) std::array<f64, kFmuMaxDof> inertia_diag{};
    alignas(64) std::array<f64, kFmuMaxDof> damping{};
    alignas(64) std::array<f64, kFmuMaxDof> coulomb_friction{};
    alignas(64) std::array<f64, kFmuMaxDof> viscous_friction{};
    alignas(64) std::array<f64, kFmuMaxDof> stiffness{};
    alignas(64) std::array<f64, kFmuMaxDof> q_min{};
    alignas(64) std::array<f64, kFmuMaxDof> q_max{};
    alignas(64) std::array<f64, kFmuMaxDof> max_torque{};
    alignas(64) std::array<f64, kFmuMaxDof> q_pos_init{};
    alignas(64) std::array<f64, kFmuMaxDof> q_vel_init{};

    [[nodiscard]] static FmuPhysicsState DefaultForDof(std::size_t dof_in = 1) noexcept {
        FmuPhysicsState s{};
        s.dof = (dof_in < kFmuMinDof) ? kFmuMinDof : ((dof_in > kFmuMaxDof) ? kFmuMaxDof : dof_in);
        s.integrator = IntegratorKind::Rk4;
        s.substeps = kDefaultSubsteps;
        s.fixed_internal_step_size = kDefaultFixedStepSize;
        s.gravity = kDefaultGravity;
        s.energy_clamp_max_vel = kDefaultMaxVel;
        s.energy_clamp_max_acc = kDefaultMaxAcc;
        s.neural_residual_alpha = 0.0;
        s.contact_impulse_foley = 0.0;

        s.mass.fill(kDefaultMass);
        s.inertia_diag.fill(kDefaultInertia);
        s.damping.fill(kDefaultDamping);
        s.coulomb_friction.fill(kDefaultCoulombFriction);
        s.viscous_friction.fill(kDefaultViscousFriction);
        s.stiffness.fill(kDefaultStiffness);
        s.q_min.fill(kDefaultQMin);
        s.q_max.fill(kDefaultQMax);
        s.max_torque.fill(kDefaultMaxTorque);
        s.q_pos_init.fill(0.0);
        s.q_vel_init.fill(0.0);
        s.Sanitize();
        return s;
    }

    void Sanitize() noexcept {
        if (dof < kFmuMinDof) dof = kFmuMinDof;
        if (dof > kFmuMaxDof) dof = kFmuMaxDof;
        if (substeps < 1U) substeps = 1U;
        if (substeps > 32U) substeps = 32U;
        if (!std::isfinite(fixed_internal_step_size) || fixed_internal_step_size <= 1.0e-6) {
            fixed_internal_step_size = kDefaultFixedStepSize;
        }
        if (!std::isfinite(energy_clamp_max_vel) || energy_clamp_max_vel <= 0.0) {
            energy_clamp_max_vel = kDefaultMaxVel;
        }
        if (!std::isfinite(energy_clamp_max_acc) || energy_clamp_max_acc <= 0.0) {
            energy_clamp_max_acc = kDefaultMaxAcc;
        }
        neural_residual_alpha = ClampFinite(neural_residual_alpha, 0.0, 1.0);

        for (std::size_t i = 0; i < dof; ++i) {
            mass[i] = SanitizeMin(mass[i], 1.0e-4, kDefaultMass);
            inertia_diag[i] = SanitizeMin(inertia_diag[i], 1.0e-5, kDefaultInertia);
            damping[i] = SanitizeMin(damping[i], 0.0, 0.0);
            coulomb_friction[i] = SanitizeMin(coulomb_friction[i], 0.0, 0.0);
            viscous_friction[i] = SanitizeMin(viscous_friction[i], 0.0, 0.0);
            stiffness[i] = SanitizeMin(stiffness[i], 0.0, 0.0);
            max_torque[i] = SanitizeMin(max_torque[i], 0.0, kDefaultMaxTorque);

            if (!std::isfinite(q_min[i])) q_min[i] = kDefaultQMin;
            if (!std::isfinite(q_max[i])) q_max[i] = kDefaultQMax;
            if (q_min[i] > q_max[i]) {
                const f64 mid = 0.5 * (q_min[i] + q_max[i]);
                q_min[i] = mid;
                q_max[i] = mid;
            }
            q_pos_init[i] = ClampFinite(q_pos_init[i], q_min[i], q_max[i]);
            q_vel_init[i] = ClampFinite(q_vel_init[i], -energy_clamp_max_vel, energy_clamp_max_vel);
            q_pos[i] = ClampFinite(q_pos[i], q_min[i], q_max[i]);
            q_vel[i] = ClampFinite(q_vel[i], -energy_clamp_max_vel, energy_clamp_max_vel);
        }
    }

    /** Routes canonical FMI 3.0 `fmi3SetFloat64` by `valueReference`. */
    [[nodiscard]] i32 SetFloat64ByVr(u32 vr, f64 val) noexcept {
        if (!std::isfinite(val)) {
            return kFmi3Error;
        }
        const u32 dof_u32 = static_cast<u32>(dof);

        if (vr == kVrNeuralResidualAlpha) {
            neural_residual_alpha = ClampFinite(val, 0.0, 1.0);
            return kFmi3Ok;
        }
        if (vr >= kVrUTorqueBase && vr < kVrUTorqueBase + dof_u32) {
            u_torque[vr - kVrUTorqueBase] = val;
            return kFmi3Ok;
        }
        if (vr >= kVrUTargetPosBase && vr < kVrUTargetPosBase + dof_u32) {
            u_target_pos[vr - kVrUTargetPosBase] = val;
            return kFmi3Ok;
        }
        if (vr >= kVrQPosBase && vr < kVrQPosBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrQPosBase);
            q_pos[idx] = ClampFinite(val, q_min[idx], q_max[idx]);
            return kFmi3Ok;
        }
        if (vr >= kVrQVelBase && vr < kVrQVelBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrQVelBase);
            q_vel[idx] = ClampFinite(val, -energy_clamp_max_vel, energy_clamp_max_vel);
            return kFmi3Ok;
        }
        if (vr >= kVrParamMassBase && vr < kVrParamMassBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamMassBase);
            mass[idx] = (val > 1.0e-4) ? val : 1.0e-4;
            return kFmi3Ok;
        }
        if (vr >= kVrParamInertiaBase && vr < kVrParamInertiaBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamInertiaBase);
            inertia_diag[idx] = (val > 1.0e-5) ? val : 1.0e-5;
            return kFmi3Ok;
        }
        if (vr >= kVrParamDampingBase && vr < kVrParamDampingBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamDampingBase);
            damping[idx] = (val > 0.0) ? val : 0.0;
            return kFmi3Ok;
        }
        if (vr >= kVrParamCoulombFrictionBase && vr < kVrParamCoulombFrictionBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamCoulombFrictionBase);
            coulomb_friction[idx] = (val > 0.0) ? val : 0.0;
            return kFmi3Ok;
        }
        if (vr >= kVrParamViscousFrictionBase && vr < kVrParamViscousFrictionBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamViscousFrictionBase);
            viscous_friction[idx] = (val > 0.0) ? val : 0.0;
            return kFmi3Ok;
        }
        if (vr >= kVrParamQMinBase && vr < kVrParamQMinBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamQMinBase);
            q_min[idx] = val;
            if (q_min[idx] > q_max[idx]) {
                q_max[idx] = q_min[idx];
            }
            q_pos[idx] = ClampFinite(q_pos[idx], q_min[idx], q_max[idx]);
            return kFmi3Ok;
        }
        if (vr >= kVrParamQMaxBase && vr < kVrParamQMaxBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamQMaxBase);
            q_max[idx] = val;
            if (q_max[idx] < q_min[idx]) {
                q_min[idx] = q_max[idx];
            }
            q_pos[idx] = ClampFinite(q_pos[idx], q_min[idx], q_max[idx]);
            return kFmi3Ok;
        }
        if (vr >= kVrParamStiffnessBase && vr < kVrParamStiffnessBase + dof_u32) {
            const std::size_t idx = static_cast<std::size_t>(vr - kVrParamStiffnessBase);
            stiffness[idx] = (val > 0.0) ? val : 0.0;
            return kFmi3Ok;
        }

        return kFmi3Error;
    }

    /** Routes canonical FMI 3.0 `fmi3GetFloat64` by `valueReference`. */
    [[nodiscard]] i32 GetFloat64ByVr(u32 vr, f64* out_val) const noexcept {
        if (!out_val) {
            return kFmi3Error;
        }
        const u32 dof_u32 = static_cast<u32>(dof);

        if (vr == kVrNeuralResidualAlpha) {
            *out_val = neural_residual_alpha;
            return kFmi3Ok;
        }
        if (vr == kVrContactImpulseFoley) {
            *out_val = contact_impulse_foley;
            return kFmi3Ok;
        }
        if (vr >= kVrUTorqueBase && vr < kVrUTorqueBase + dof_u32) {
            *out_val = u_torque[vr - kVrUTorqueBase];
            return kFmi3Ok;
        }
        if (vr >= kVrUTargetPosBase && vr < kVrUTargetPosBase + dof_u32) {
            *out_val = u_target_pos[vr - kVrUTargetPosBase];
            return kFmi3Ok;
        }
        if (vr >= kVrQPosBase && vr < kVrQPosBase + dof_u32) {
            *out_val = q_pos[vr - kVrQPosBase];
            return kFmi3Ok;
        }
        if (vr >= kVrQVelBase && vr < kVrQVelBase + dof_u32) {
            *out_val = q_vel[vr - kVrQVelBase];
            return kFmi3Ok;
        }
        if (vr >= kVrQAccBase && vr < kVrQAccBase + dof_u32) {
            *out_val = q_acc[vr - kVrQAccBase];
            return kFmi3Ok;
        }
        if (vr >= kVrResidualDeltaBase && vr < kVrResidualDeltaBase + dof_u32) {
            *out_val = residual_delta[vr - kVrResidualDeltaBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamMassBase && vr < kVrParamMassBase + dof_u32) {
            *out_val = mass[vr - kVrParamMassBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamInertiaBase && vr < kVrParamInertiaBase + dof_u32) {
            *out_val = inertia_diag[vr - kVrParamInertiaBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamDampingBase && vr < kVrParamDampingBase + dof_u32) {
            *out_val = damping[vr - kVrParamDampingBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamCoulombFrictionBase && vr < kVrParamCoulombFrictionBase + dof_u32) {
            *out_val = coulomb_friction[vr - kVrParamCoulombFrictionBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamViscousFrictionBase && vr < kVrParamViscousFrictionBase + dof_u32) {
            *out_val = viscous_friction[vr - kVrParamViscousFrictionBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamQMinBase && vr < kVrParamQMinBase + dof_u32) {
            *out_val = q_min[vr - kVrParamQMinBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamQMaxBase && vr < kVrParamQMaxBase + dof_u32) {
            *out_val = q_max[vr - kVrParamQMaxBase];
            return kFmi3Ok;
        }
        if (vr >= kVrParamStiffnessBase && vr < kVrParamStiffnessBase + dof_u32) {
            *out_val = stiffness[vr - kVrParamStiffnessBase];
            return kFmi3Ok;
        }

        return kFmi3Error;
    }
};

static_assert(alignof(FmuPhysicsState) == 64, "FmuPhysicsState must be 64-byte cache-line aligned");

// ----------------------------------------------------------------------------
// Hybrid NeuralFMU Acceleration & Sub-Stepped RK4 / Euler Integrator
// ----------------------------------------------------------------------------
inline void ComputeHybridAccelerations(
    const FmuPhysicsState& state,
    const MlpWeights64& nn,
    const f64* q,
    const f64* qd,
    f64* acc_out,
    f64* res_abs_out
) noexcept {
    const std::size_t n = state.dof;
    const f64 clamped_alpha = ClampFinite(state.neural_residual_alpha, 0.0, 1.0);
    const f64 max_acc = state.energy_clamp_max_acc;

    alignas(64) std::array<f64, kFmuMaxDof> nn_raw{};
    if (clamped_alpha > 0.0 && !nn.is_zero_model) {
        nn.Evaluate(q, qd, state.u_torque.data(), nn_raw.data());
    }

    for (std::size_t i = 0; i < n; ++i) {
        const f64 f_phys = ComputeAnalyticalAcc(
            q[i],
            qd[i],
            state.u_torque[i],
            state.u_target_pos[i],
            state.mass[i],
            state.inertia_diag[i],
            state.damping[i],
            state.coulomb_friction[i],
            state.viscous_friction[i],
            state.stiffness[i],
            state.max_torque[i]
        );

        f64 nn_term = 0.0;
        if (clamped_alpha > 0.0) {
            const f64 delta = clamped_alpha * nn_raw[i];
            nn_term = std::isfinite(delta) ? delta : 0.0;
        }

        res_abs_out[i] = std::abs(nn_term);
        acc_out[i] = ClampFinite(f_phys + nn_term, -max_acc, max_acc);
    }
}

inline void RefreshOutputs(FmuPhysicsState& state, const MlpWeights64& nn) noexcept {
    alignas(64) std::array<f64, kFmuMaxDof> acc{};
    alignas(64) std::array<f64, kFmuMaxDof> res_abs{};
    ComputeHybridAccelerations(
        state,
        nn,
        state.q_pos.data(),
        state.q_vel.data(),
        acc.data(),
        res_abs.data()
    );
    for (std::size_t i = 0; i < state.dof; ++i) {
        state.q_acc[i] = acc[i];
        state.residual_delta[i] = res_abs[i];
    }
}

/**
 * Advances `dx/dt = f_phys(x, u) + alpha * f_NN(x, u; theta)` from
 * `current_comm_point` by `comm_step_size` using sub-stepped RK4 (default) or
 * semi-implicit Euler, enforcing hard joint limits `[qMin, qMax]` emitting
 * `contact_impulse_foley` and Lyapunov velocity/acceleration/NaN clamps.
 */
[[nodiscard]] inline i32 StepSimulation(
    FmuPhysicsState& state,
    const MlpWeights64& nn,
    f64 current_comm_point,
    f64 comm_step_size,
    f64* out_last_successful_time = nullptr
) noexcept {
    if (!std::isfinite(current_comm_point) || !std::isfinite(comm_step_size) || comm_step_size < 0.0) {
        return kFmi3Error;
    }
    if (state.terminated) {
        return kFmi3Error;
    }

    if (comm_step_size == 0.0) {
        RefreshOutputs(state, nn);
        state.contact_impulse_foley = 0.0;
        state.current_time = current_comm_point;
        if (out_last_successful_time) {
            *out_last_successful_time = current_comm_point;
        }
        return kFmi3Ok;
    }

    const std::size_t n = state.dof;
    const f64 target_internal =
        (state.fixed_internal_step_size > 1.0e-6) ? state.fixed_internal_step_size : kDefaultFixedStepSize;
    const f64 raw_macro = std::ceil(comm_step_size / target_internal);
    std::size_t macro_steps = static_cast<std::size_t>(raw_macro > 1.0 ? raw_macro : 1.0);
    if (macro_steps > 128U) macro_steps = 128U;

    std::size_t substeps = static_cast<std::size_t>(state.substeps > 1U ? state.substeps : 1U);
    if (substeps > 32U) substeps = 32U;

    const std::size_t total_steps = macro_steps * substeps;
    const f64 h = comm_step_size / static_cast<f64>(total_steps);
    const f64 max_vel = state.energy_clamp_max_vel;

    f64 step_contact_impulse = 0.0;

    alignas(64) std::array<f64, kFmuMaxDof> k1_v{};
    alignas(64) std::array<f64, kFmuMaxDof> k2_v{};
    alignas(64) std::array<f64, kFmuMaxDof> k3_v{};
    alignas(64) std::array<f64, kFmuMaxDof> k4_v{};
    alignas(64) std::array<f64, kFmuMaxDof> q_tmp{};
    alignas(64) std::array<f64, kFmuMaxDof> v_k2{};
    alignas(64) std::array<f64, kFmuMaxDof> v_k3{};
    alignas(64) std::array<f64, kFmuMaxDof> v_k4{};
    alignas(64) std::array<f64, kFmuMaxDof> q_next{};
    alignas(64) std::array<f64, kFmuMaxDof> v_next{};
    alignas(64) std::array<f64, kFmuMaxDof> scratch_res{};

    for (std::size_t step = 0; step < total_steps; ++step) {
        if (state.integrator == IntegratorKind::Rk4) {
            // Stage 1
            ComputeHybridAccelerations(
                state, nn, state.q_pos.data(), state.q_vel.data(), k1_v.data(), scratch_res.data()
            );

            // Stage 2
            for (std::size_t i = 0; i < n; ++i) {
                q_tmp[i] = state.q_pos[i] + 0.5 * h * state.q_vel[i];
                v_k2[i] = ClampFinite(state.q_vel[i] + 0.5 * h * k1_v[i], -max_vel, max_vel);
            }
            ComputeHybridAccelerations(
                state, nn, q_tmp.data(), v_k2.data(), k2_v.data(), scratch_res.data()
            );

            // Stage 3
            for (std::size_t i = 0; i < n; ++i) {
                q_tmp[i] = state.q_pos[i] + 0.5 * h * v_k2[i];
                v_k3[i] = ClampFinite(state.q_vel[i] + 0.5 * h * k2_v[i], -max_vel, max_vel);
            }
            ComputeHybridAccelerations(
                state, nn, q_tmp.data(), v_k3.data(), k3_v.data(), scratch_res.data()
            );

            // Stage 4
            for (std::size_t i = 0; i < n; ++i) {
                q_tmp[i] = state.q_pos[i] + h * v_k3[i];
                v_k4[i] = ClampFinite(state.q_vel[i] + h * k3_v[i], -max_vel, max_vel);
            }
            ComputeHybridAccelerations(
                state, nn, q_tmp.data(), v_k4.data(), k4_v.data(), scratch_res.data()
            );

            // Simpson combine (1/6, 2/6, 2/6, 1/6)
            const f64 h6 = h / 6.0;
            for (std::size_t i = 0; i < n; ++i) {
                q_next[i] = state.q_pos[i] +
                            h6 * (state.q_vel[i] + 2.0 * v_k2[i] + 2.0 * v_k3[i] + v_k4[i]);
                v_next[i] = state.q_vel[i] +
                            h6 * (k1_v[i] + 2.0 * k2_v[i] + 2.0 * k3_v[i] + k4_v[i]);
            }
        } else {
            // Semi-Implicit Euler
            ComputeHybridAccelerations(
                state, nn, state.q_pos.data(), state.q_vel.data(), k1_v.data(), scratch_res.data()
            );
            for (std::size_t i = 0; i < n; ++i) {
                const f64 v_step = ClampFinite(state.q_vel[i] + h * k1_v[i], -max_vel, max_vel);
                q_next[i] = state.q_pos[i] + h * v_step;
                v_next[i] = v_step;
            }
        }

        // Enforce Lyapunov velocity clamp + hard joint limits [qMin, qMax] + contact impulse foley
        for (std::size_t i = 0; i < n; ++i) {
            f64 v = ClampFinite(v_next[i], -max_vel, max_vel);
            f64 q = std::isfinite(q_next[i]) ? q_next[i] : state.q_pos[i];

            const f64 q_lo = state.q_min[i];
            const f64 q_hi = state.q_max[i];
            if (q < q_lo) {
                q = q_lo;
                if (v < 0.0) {
                    step_contact_impulse += EffectiveInertia(state.mass[i], state.inertia_diag[i]) * (-v);
                    v = 0.0;
                }
            } else if (q > q_hi) {
                q = q_hi;
                if (v > 0.0) {
                    step_contact_impulse += EffectiveInertia(state.mass[i], state.inertia_diag[i]) * v;
                    v = 0.0;
                }
            }

            state.q_pos[i] = q;
            state.q_vel[i] = v;
        }
    }

    RefreshOutputs(state, nn);
    state.contact_impulse_foley =
        (std::isfinite(step_contact_impulse) && step_contact_impulse > 0.0)
            ? step_contact_impulse
            : 0.0;
    state.current_time = current_comm_point + comm_step_size;
    if (out_last_successful_time) {
        *out_last_successful_time = state.current_time;
    }
    return kFmi3Ok;
}

} // namespace g2g::carbon_forge::fmu

#if defined(_MSC_VER)
#pragma warning(pop)
#endif

// ----------------------------------------------------------------------------
// Pure C ABI Bridges for Google Carbon (`import Cpp`) & Host FFI Interop
// ----------------------------------------------------------------------------
extern "C" {

inline double carbon_forge_meraki_fmu_compute_analytical_acc(
    double q,
    double qd,
    double u_torque,
    double u_target_pos,
    double mass,
    double inertia_diag,
    double damping,
    double coulomb_friction,
    double viscous_friction,
    double stiffness,
    double max_torque
) noexcept {
    return g2g::carbon_forge::fmu::ComputeAnalyticalAcc(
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

inline void carbon_forge_meraki_fmu_eval_mlp64(
    const g2g::carbon_forge::fmu::MlpWeights64* weights,
    const double* q_pos,
    const double* q_vel,
    const double* u_torque,
    double* out_nn
) noexcept {
    if (!weights) {
        return;
    }
    weights->Evaluate(q_pos, q_vel, u_torque, out_nn);
}

inline std::int32_t carbon_forge_meraki_fmu_step(
    g2g::carbon_forge::fmu::FmuPhysicsState* state,
    const g2g::carbon_forge::fmu::MlpWeights64* weights,
    double current_comm_point,
    double comm_step_size,
    double* out_last_successful_time
) noexcept {
    if (!state || !weights) {
        return g2g::carbon_forge::fmu::kFmi3Error;
    }
    return g2g::carbon_forge::fmu::StepSimulation(
        *state,
        *weights,
        current_comm_point,
        comm_step_size,
        out_last_successful_time
    );
}

inline std::int32_t carbon_forge_meraki_fmu_set_float64(
    g2g::carbon_forge::fmu::FmuPhysicsState* state,
    const g2g::carbon_forge::fmu::MlpWeights64* weights,
    std::uint32_t vr,
    double val
) noexcept {
    if (!state) {
        return g2g::carbon_forge::fmu::kFmi3Error;
    }
    const std::int32_t rc = state->SetFloat64ByVr(vr, val);
    if (rc == g2g::carbon_forge::fmu::kFmi3Ok && weights) {
        g2g::carbon_forge::fmu::RefreshOutputs(*state, *weights);
    }
    return rc;
}

inline std::int32_t carbon_forge_meraki_fmu_get_float64(
    const g2g::carbon_forge::fmu::FmuPhysicsState* state,
    std::uint32_t vr,
    double* out_val
) noexcept {
    if (!state) {
        return g2g::carbon_forge::fmu::kFmi3Error;
    }
    return state->GetFloat64ByVr(vr, out_val);
}

} // extern "C"

#endif // G2G_CARBON_FORGE_MERAKI_NEURAL_FMU_HPP
