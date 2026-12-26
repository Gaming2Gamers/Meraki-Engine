# CarbonForge Native FMI 3.0 NeuralFMU Bridge (`Meraki Genesis Forge ∞`)

Bespoke **Google Carbon (`package CarbonForge library "meraki_neural_fmu";`)** and **C++20 (`namespace g2g::carbon_forge::fmu`)** lowering of the **Meraki Genesis Forge ∞ / Gemmai ∞ Co-Sim** FMI 3.0 NeuralFMU kernel.

This directory provides bit-exact mathematical parity between three execution tiers—browser WebAssembly, Google Carbon, and bare-metal C++20—without duplicating schemas or diverging on `valueReference` mappings.

---

## Multi-Tier Architecture: Rust WASM32 + Google Carbon + C++20

```mermaid
flowchart TD
    TS["TypeScript FMU Packager & Inspector\n(src/fmu/types.ts + fmuPackager.ts)"]
    RUST["Rust WASM32 Kernel (96 KB Browser Binary)\n(src/fmu/kernel/src/lib.rs, ode.rs, safetensors.rs)"]
    CARBON["Google Carbon Surface\n(package CarbonForge library meraki_neural_fmu)\nmeraki_neural_fmu.carbon"]
    CPP["C++20 64-Byte SoA Lowering\n(namespace g2g::carbon_forge::fmu)\nmeraki_neural_fmu.hpp"]
    HW["Desktop / Jetson Thor / ROS 2\n1kHz Hardware-in-the-Loop Co-Sim"]

    TS -->|"FMI 3.0 + FMI-LS-WASM (.fmu ZIP)"| RUST
    TS -.->|"Identical valueReference (0..1791) & ODE Spec"| CARBON
    CARBON <-->|"Zero-Overhead import Cpp (Proposal 0107)"| CPP
    CPP -->|"64-B Cache-Line SoA + RK4"| HW
```

| Execution Tier | Source Files | Binary / Target | Primary Role |
| :--- | :--- | :--- | :--- |
| **Browser Co-Sim (Rust)** | `src/fmu/kernel/src/{lib,ode,safetensors}.rs` | `meraki_neural_cosim.wasm` (`~96 KB` `wasm32-unknown-unknown`) | Embedded zero-dependency FMI 3.0 + FMI-LS-WASM binary inside exported `.fmu` archives |
| **Google Carbon API** | `src/fmu/kernel/carbon/meraki_neural_fmu.carbon` | `package CarbonForge library "meraki_neural_fmu";` | Dec 2026 nightly (`#0107`, `#6358`, `#5261`, `#4682`, `#0000`) compliant surface with zero C preprocessor macros |
| **C++20 Silicon Lowering** | `src/fmu/kernel/carbon/meraki_neural_fmu.hpp` | `namespace g2g::carbon_forge::fmu` (`alignas(64)`) | Standalone header-only native kernel for desktop workstations, Jetson Thor, and 1kHz ROS 2 HIL co-simulation |

---

## Mathematical & FMI 3.0 Parity Specification

### 1. Coupled Hybrid NeuralFMU ODE

Every tier integrates the exact coupled rigid-body + neural residual differential equation across `N = 1..92` DOFs:

$$\frac{dx}{dt} = f_{\text{phys}}(x, u) + \alpha \cdot f_{\text{NN}}(x, u; \theta), \quad \alpha \in [0, 1]$$

where analytical joint acceleration `ComputeAnalyticalAcc` for DOF $i$ is:

$$f_{\text{phys}, i} = \frac{\operatorname{clamp}(u_{\text{torque}, i}, -\tau_{\max, i}, \tau_{\max, i}) + k_i (u_{\text{target}, i} - q_i) - (d_i + b_{\text{visc}, i})\dot{q}_i - c_{\text{coul}, i}\tanh\!\left(\frac{\dot{q}_i}{0.02}\right)}{I_{\text{eff}, i}}$$

with effective inertia $I_{\text{eff}, i} = \max(I_{\text{diag}, i},\; 0.1\, m_i,\; 10^{-4})$.

### 2. 64-Byte Aligned SoA Neural Residual MLP (`MlpWeights64`)

- **Topology:** `[D_in = 3N -> 64 (SiLU) -> 64 (SiLU) -> D_out = N]` packing normalized `[q_pos, q_vel, u_torque]`.
- **Activation:** Overflow-safe SiLU (`z / (1 + exp(-z))` for `z >= 0`, `(z * exp(z)) / (1 + exp(z))` for `z < 0`).
- **Storage:** `alignas(64)` F32 tensor arrays accumulated in IEEE-754 `f64` for bit-parity with `safetensors.rs`, plus `is_zero_model` short-circuiting when `fc3` weights and biases are zero.

### 3. Sub-Stepped RK4, Hard Joint Limits & Lyapunov Clamps

- **Integrator:** Sub-stepped 4th-Order Runge-Kutta (`IntegratorKind::Rk4`, default 4 substeps over `0.006944444 s` internal horizon) or `IntegratorKind::SemiImplicitEuler`.
- **Hard Joint Limits:** Clamps `q_pos[i]` strictly inside `[qMin[i], qMax[i]]`, zeroes outward velocity on contact, and accumulates `contact_impulse_foley += I_eff[i] * |v|` (VR `1`) for synchronized impact foley audio.
- **Lyapunov Safety:** Every intermediate RK4 stage and post-step state enforces finite NaN guards (`ClampFinite`), `|q_vel| <= energy_clamp_max_vel` (`50.0`), and `|q_acc| <= energy_clamp_max_acc` (`500.0`).

---

## Canonical 1..92-DOF `valueReference` Map

Byte-for-byte identical across `Meraki-Engine/src/fmu/types.ts`, `src/fmu/kernel/src/lib.rs`, `meraki_neural_fmu.carbon`, and `meraki_neural_fmu.hpp`:

| `valueReference` | Symbol | Access | Description |
| :---: | :--- | :---: | :--- |
| `0` | `VrNeuralResidualAlpha` | Input / Parameter | Residual blend weight $\alpha \in [0, 1]$ |
| `1` | `VrContactImpulseFoley` | Output | Accumulated hard-stop contact impulse |
| `100 + i` | `VrUTorqueBase + i` | Input | Joint actuation torque $u_{\text{torque}, i}$ |
| `200 + i` | `VrUTargetPosBase + i` | Input | PD spring target position $u_{\text{target}, i}$ |
| `300 + i` | `VrQPosBase + i` | State / Output | Joint position $q_i \in [q_{\min, i}, q_{\max, i}]$ |
| `400 + i` | `VrQVelBase + i` | State / Output | Joint velocity $\dot{q}_i$ |
| `500 + i` | `VrQAccBase + i` | Output | Clamped hybrid acceleration $\ddot{q}_i$ |
| `600 + i` | `VrResidualDeltaBase + i` | Output | Instantaneous $|\alpha \cdot f_{\text{NN}, i}|$ |
| `1000 + i` | `VrParamMassBase + i` | Tunable Param | Link mass $m_i \ge 10^{-4}$ |
| `1100 + i` | `VrParamInertiaBase + i` | Tunable Param | Diagonal inertia $I_{\text{diag}, i} \ge 10^{-5}$ |
| `1200 + i` | `VrParamDampingBase + i` | Tunable Param | Structural damping $d_i \ge 0$ |
| `1300 + i` | `VrParamCoulombFrictionBase + i` | Tunable Param | Coulomb friction $c_{\text{coul}, i} \ge 0$ |
| `1400 + i` | `VrParamViscousFrictionBase + i` | Tunable Param | Viscous friction $b_{\text{visc}, i} \ge 0$ |
| `1500 + i` | `VrParamQMinBase + i` | Tunable Param | Hard lower joint limit $q_{\min, i}$ |
| `1600 + i` | `VrParamQMaxBase + i` | Tunable Param | Hard upper joint limit $q_{\max, i}$ |
| `1700 + i` | `VrParamStiffnessBase + i` | Tunable Param | Spring stiffness $k_i \ge 0$ |

---

## Carbon Proposals Compliance & Native Compilation

`meraki_neural_fmu.carbon` strictly conforms to Google Carbon's Dec 2026 nightly toolchain (`0.0.0-0.nightly.2026.12.25`):
- **Proposal `#0107` / `#6358`**: `package CarbonForge library "meraki_neural_fmu";` (no trailing `api`) and `import Cpp library "meraki_neural_fmu.hpp";`.
- **Proposal `#5261` / `#0722`**: Explicit method receivers (`(self: Self)` and `(ref self: Self)`).
- **Proposal `#4682` / `#2106`**: Fixed-size arrays (`array(f64, 92)`, `array(f32, 64)`, `array(f32, 276)`) and pointer types (`f64*`).
- **Proposal `#0000`**: Zero `#` C preprocessor directives in `.carbon`.

### Standalone C++20 Compilation Check

```bash
# Windows MSVC (C++20, Warning Level 4)
cl.exe /std:c++20 /O2 /W4 /EHsc /c /Tp meraki_neural_fmu.hpp

# Clang / GCC (C++20, strict warnings)
clang++ -std=c++20 -O3 -Wall -Wextra -Wpedantic -x c++ -fsyntax-only meraki_neural_fmu.hpp
```

### Browser Rust WASM32 Build (`96 KB` Kernel)

```bash
cd Meraki-Engine/src/fmu/kernel
cargo build --release --target wasm32-unknown-unknown
```

---

**Forged with pride by Gaming2Gamers (G2G) for Gemmai ∞ • ∞ Meraki**
