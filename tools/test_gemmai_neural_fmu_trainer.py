#!/usr/bin/env python3
"""Comprehensive unittest suite for Gemmai ∞ NeuralFMU Sim-to-Real Residual Trainer.

Covers:
  - Analytical ODE byte-for-byte parity with Rust ``ode.rs``
  - Pure-NumPy Savitzky-Golay & non-uniform Lagrange ``dq_vel / dt`` estimation
  - CSV and ``.safetensors`` trajectory ingestion (1-DOF, 7-DOF OpenArm, 92-DOF Gemmai rig)
  - PyTorch residual MLP convergence (>90% validation MSE drop + 144 Hz RK4 rollout gain)
  - Exact SVD-verified Lipschitz spectral norm bounds on every layer
  - Canonical ``neural_residual.safetensors`` schema, dtypes, shapes, clamps & metadata
  - ``modelDescription.xml`` SemVer auto-increment (``1.0.0 -> 1.0.1 -> 1.0.2``),
    timestamp update, ``generationTool`` preservation & strict FMI 3.0 ZIP layout
  - Optional ``fmpy`` validation hook resilience (installed, missing, WASM-only, error)
"""

from __future__ import annotations

import builtins
import csv
import json
import math
import sys
import tempfile
import types
import unittest
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from unittest import mock

import numpy as np
import torch
from safetensors.numpy import (
    load as load_st_numpy_bytes,
    save_file as save_st_numpy_file,
)
from safetensors.torch import load as load_st_torch_bytes

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import gemmai_neural_fmu_trainer as trainer  # noqa: E402


# ---------------------------------------------------------------------------
# Canonical FMI 3.0 + FMI-LS-WASM Fixture Helpers
# ---------------------------------------------------------------------------


def make_physics_params(dof: int = 1, preset: str = "single_dof_damped_actuator") -> trainer.PhysicsParams:
    idx = np.arange(dof, dtype=np.float64)
    return trainer.PhysicsParams(
        schema="gemmai_fmu_physics_v1",
        dof=dof,
        integrator="rk4",
        substeps=4,
        fixed_internal_step_size=0.006944444,
        gravity=9.80665,
        energy_clamp_max_vel=50.0,
        energy_clamp_max_acc=500.0,
        mass=1.0 + 0.15 * (idx % 5),
        inertia_diag=0.08 + 0.02 * (idx % 4),
        damping=0.25 + 0.05 * (idx % 3),
        coulomb_friction=0.18 + 0.03 * (idx % 4),
        viscous_friction=0.08 + 0.02 * (idx % 3),
        stiffness=1.8 + 0.2 * (idx % 3),
        q_min=np.full((dof,), -2.5, dtype=np.float64),
        q_max=np.full((dof,), 2.5, dtype=np.float64),
        max_torque=np.full((dof,), 12.0, dtype=np.float64),
        q_pos_init=np.zeros((dof,), dtype=np.float64),
        q_vel_init=np.zeros((dof,), dtype=np.float64),
        joint_names=tuple(f"gemmai_joint_{i}" for i in range(dof)),
        preset=preset,
    )


def build_canonical_model_description_xml(
    model_id: str,
    dof: int,
    version: str = "1.0.0",
    generation_tool: str = trainer.DEFAULT_GENERATION_TOOL,
) -> bytes:
    variables: list[str] = [
        '    <Float64 name="neural_residual_alpha" valueReference="0" causality="input" '
        'variability="continuous" start="0.0" min="0.0" max="1.0" '
        'description="Residual blend alpha"/>',
        '    <Float64 name="contact_impulse_foley" valueReference="1" causality="output" '
        'variability="continuous" description="Boundary contact impulse"/>',
    ]
    outputs: list[str] = ['    <Output valueReference="1"/>']
    for i in range(dof):
        variables.extend(
            [
                f'    <Float64 name="u_torque_{i}" valueReference="{100 + i}" causality="input" '
                f'variability="continuous" start="0.0"/>',
                f'    <Float64 name="u_target_pos_{i}" valueReference="{200 + i}" causality="input" '
                f'variability="continuous" start="0.0"/>',
                f'    <Float64 name="q_pos_{i}" valueReference="{300 + i}" causality="output" '
                f'variability="continuous"/>',
                f'    <Float64 name="q_vel_{i}" valueReference="{400 + i}" causality="output" '
                f'variability="continuous"/>',
                f'    <Float64 name="q_acc_{i}" valueReference="{500 + i}" causality="output" '
                f'variability="continuous"/>',
                f'    <Float64 name="residual_delta_{i}" valueReference="{600 + i}" causality="output" '
                f'variability="continuous"/>',
            ]
        )
        outputs.extend(
            [
                f'    <Output valueReference="{300 + i}"/>',
                f'    <Output valueReference="{400 + i}"/>',
                f'    <Output valueReference="{500 + i}"/>',
                f'    <Output valueReference="{600 + i}"/>',
            ]
        )

    xml_str = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<fmiModelDescription fmiVersion="3.0" modelName="Gemmai {model_id}" '
        f'instantiationToken="11111111-2222-5333-8444-555555555555" '
        f'generationTool="{generation_tool}" '
        f'generationDateAndTime="2026-01-01T00:00:00Z" '
        f'version="{version}">\n'
        f'  <CoSimulation modelIdentifier="{model_id}" '
        f'canHandleVariableCommunicationStepSize="true" '
        f'fixedInternalStepSize="0.006944444" '
        f'canGetAndSetFMUState="true" hasEventMode="false"/>\n'
        f"  <ModelVariables>\n"
        + "\n".join(variables)
        + "\n  </ModelVariables>\n"
        f"  <ModelStructure>\n"
        + "\n".join(outputs)
        + "\n  </ModelStructure>\n"
        "</fmiModelDescription>\n"
    )
    return xml_str.encode("utf-8")


def build_zero_residual_safetensors(dof: int) -> bytes:
    d_in = 3 * dof
    model = trainer.SpectralBoundedResidualMLP(
        dof=dof,
        input_mean=np.zeros((d_in,), dtype=np.float32),
        input_std=np.ones((d_in,), dtype=np.float32),
        output_scale=np.ones((dof,), dtype=np.float32),
    )
    with torch.no_grad():
        for layer in model.linear_layers():
            layer.weight.zero_()
            layer.bias.zero_()
    return model.to_safetensors_bytes(spectral_bound=0.0)


def write_test_fmu(
    fmu_path: Path,
    params: trainer.PhysicsParams,
    model_id: str = "gemmai_test_actuator",
    version: str = "1.0.0",
) -> dict[str, bytes]:
    """Create a strictly compliant FMI 3.0 + FMI-LS-WASM ``.fmu`` archive for tests."""
    manifest_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<fmiLayeredStandardManifest fmi-ls-name="org.modelica.fmi-ls-wasm" '
        'fmi-ls-version="0.1.0" fmi-ls-description="FMI Layered Standard for WebAssembly">\n'
        f'  <WasmBinary path="binaries/wasm32-wasip2/{model_id}.wasm"/>\n'
        "</fmiLayeredStandardManifest>\n"
    ).encode("utf-8")

    # Minimal valid WASM & GLB headers so binary preservation is byte-verifiable
    wasm_bytes = b"\x00asm\x01\x00\x00\x00" + b"\x00" * 24
    glb_bytes = b"glTF\x02\x00\x00\x00\x14\x00\x00\x00\x00\x00\x00\x00JSON"
    recipe_bytes = json.dumps({"name": f"Gemmai {model_id}", "seed": 42}).encode("utf-8")
    physics_bytes = json.dumps(params.to_dict(), indent=2).encode("utf-8")
    model_desc_bytes = build_canonical_model_description_xml(model_id, params.dof, version=version)
    neural_bytes = build_zero_residual_safetensors(params.dof)

    files = {
        "modelDescription.xml": model_desc_bytes,
        "extra/org.modelica.fmi-ls-wasm/manifest.xml": manifest_xml,
        f"binaries/wasm32-wasip2/{model_id}.wasm": wasm_bytes,
        "resources/meraki_recipe.json": recipe_bytes,
        f"resources/{model_id}.glb": glb_bytes,
        "resources/physics_params.json": physics_bytes,
        "resources/neural_residual.safetensors": neural_bytes,
    }
    with zipfile.ZipFile(fmu_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_path, content in files.items():
            zf.writestr(rel_path, content)
    return files


# ---------------------------------------------------------------------------
# Unit Test Suite
# ---------------------------------------------------------------------------


class TestGemmaiNeuralFmuTrainer(unittest.TestCase):
    def test_analytical_ode_formula_parity(self) -> None:
        """Exact byte-for-byte parity check against Rust ode.rs formula (including edge floors)."""
        params = trainer.PhysicsParams(
            schema="gemmai_fmu_physics_v1",
            dof=3,
            integrator="rk4",
            substeps=4,
            fixed_internal_step_size=0.006944444,
            gravity=9.80665,
            energy_clamp_max_vel=50.0,
            energy_clamp_max_acc=500.0,
            mass=np.array([0.5, 4.0, 0.0001], dtype=np.float64),
            inertia_diag=np.array([0.2, 0.05, 0.00001], dtype=np.float64),
            damping=np.array([0.3, 0.5, 0.1], dtype=np.float64),
            coulomb_friction=np.array([0.4, 0.2, 0.05], dtype=np.float64),
            viscous_friction=np.array([0.1, 0.2, 0.02], dtype=np.float64),
            stiffness=np.array([2.0, 1.5, 0.5], dtype=np.float64),
            q_min=np.array([-3.0, -3.0, -3.0], dtype=np.float64),
            q_max=np.array([3.0, 3.0, 3.0], dtype=np.float64),
            max_torque=np.array([5.0, 10.0, 2.0], dtype=np.float64),
            q_pos_init=np.zeros((3,), dtype=np.float64),
            q_vel_init=np.zeros((3,), dtype=np.float64),
            joint_names=("j0", "j1", "j2"),
            preset="parity_test",
        )
        # Verify all three branches of eff_inertia = max(inertiaDiag, mass*0.1, 1e-4)
        np.testing.assert_allclose(params.eff_inertia, [0.2, 0.4, 1e-4], rtol=0, atol=1e-12)

        q = np.array([0.5, -0.25, 0.1], dtype=np.float64)
        qd = np.array([1.2, -0.01, 0.0], dtype=np.float64)
        # Joint 0 exceeds +maxTorque, joint 2 exceeds -maxTorque -> must clamp!
        u = np.array([8.5, -3.0, -5.0], dtype=np.float64)
        u_tgt = np.array([0.2, 0.4, -0.1], dtype=np.float64)

        expected_with_tgt = np.zeros((3,), dtype=np.float64)
        for i in range(3):
            u_c = max(-params.max_torque[i], min(params.max_torque[i], u[i]))
            eff_i = max(params.inertia_diag[i], params.mass[i] * 0.1, 1e-4)
            expected_with_tgt[i] = (
                u_c
                + params.stiffness[i] * (u_tgt[i] - q[i])
                - params.damping[i] * qd[i]
                - params.viscous_friction[i] * qd[i]
                - params.coulomb_friction[i] * math.tanh(qd[i] / 0.02)
            ) / eff_i

        actual_with_tgt = trainer.compute_analytical_acceleration(params, q, qd, u, u_tgt)
        np.testing.assert_allclose(actual_with_tgt, expected_with_tgt, rtol=1e-12, atol=1e-12)

        # When u_target_pos is omitted, must default cleanly to 0.0
        actual_no_tgt = trainer.compute_analytical_acceleration(params, q, qd, u, None)
        actual_zero_tgt = trainer.compute_analytical_acceleration(
            params, q, qd, u, np.zeros_like(q)
        )
        np.testing.assert_allclose(actual_no_tgt, actual_zero_tgt, rtol=0, atol=1e-15)

    def test_savgol_and_nonuniform_acceleration_estimation(self) -> None:
        """Verify both uniform Savitzky-Golay and non-uniform SocketCAN Lagrange differentiation."""
        dt = 0.006944444
        t_uniform = np.arange(200, dtype=np.float64) * dt
        omega = 2.5
        vel = np.stack([np.sin(omega * t_uniform), np.cos(1.8 * t_uniform)], axis=1)
        acc_true = np.stack(
            [omega * np.cos(omega * t_uniform), -1.8 * np.sin(1.8 * t_uniform)], axis=1
        )
        acc_est = trainer.estimate_acceleration_from_velocity(
            vel, t_uniform, np.full_like(t_uniform, dt)
        )
        rmse_uniform = float(np.sqrt(np.mean((acc_est - acc_true) ** 2)))
        self.assertLess(rmse_uniform, 1e-3, f"Savitzky-Golay RMSE too high: {rmse_uniform}")

        # Non-uniform jittery timestamps (>5% jitter triggers Lagrange 3-point branch)
        rng = np.random.default_rng(123)
        dts_jitter = dt * rng.uniform(0.65, 1.45, size=150)
        t_jitter = np.concatenate([[0.0], np.cumsum(dts_jitter[:-1])])
        vel_j = np.sin(2.0 * t_jitter)[:, None]
        acc_j_true = (2.0 * np.cos(2.0 * t_jitter))[:, None]
        acc_j_est = trainer.estimate_acceleration_from_velocity(vel_j, t_jitter, dts_jitter)
        rmse_jitter = float(np.sqrt(np.mean((acc_j_est - acc_j_true) ** 2)))
        self.assertLess(rmse_jitter, 2e-3, f"Lagrange non-uniform RMSE too high: {rmse_jitter}")

    def test_csv_and_safetensors_ingestion_modes(self) -> None:
        """Test CSV (with & without q_acc/u_target_pos) and 7-DOF OpenArm .safetensors ingestion."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params_1 = make_physics_params(dof=1)
            csv_full = tmp / "full_1dof.csv"
            trainer.generate_synthetic_telemetry(params_1, csv_full, steps=120, seed=7)

            ds_full = trainer.load_telemetry(csv_full, params_1)
            self.assertEqual(ds_full.source_format, "csv")
            self.assertEqual(ds_full.steps, 120)
            self.assertEqual(ds_full.dof, 1)
            self.assertFalse(ds_full.q_acc_estimated)
            self.assertTrue(ds_full.u_target_pos_provided)

            # Strip q_acc_0 and u_target_pos_0 to mimic minimal SocketCAN can0 log
            csv_minimal = tmp / "minimal_can0.csv"
            with csv_full.open("r", encoding="utf-8", newline="") as fin, csv_minimal.open(
                "w", encoding="utf-8", newline=""
            ) as fout:
                reader = csv.DictReader(fin)
                keep = ["timestamp", "q_pos_0", "q_vel_0", "u_torque_0"]
                writer = csv.DictWriter(fout, fieldnames=keep)
                writer.writeheader()
                for row in reader:
                    writer.writerow({k: row[k] for k in keep})

            ds_min = trainer.load_telemetry(csv_minimal, params_1)
            self.assertTrue(ds_min.q_acc_estimated)
            self.assertFalse(ds_min.u_target_pos_provided)
            np.testing.assert_allclose(ds_min.u_target_pos, 0.0)
            # Estimated acceleration must stay close to true acceleration on interior steps
            interior_rmse = float(
                np.sqrt(np.mean((ds_min.q_acc[5:-5] - ds_full.q_acc[5:-5]) ** 2))
            )
            acc_scale = max(float(np.std(ds_full.q_acc[5:-5])), 1.0)
            self.assertLess(interior_rmse, 0.08 * acc_scale)

            # 7-DOF SteadyWin OpenArm .safetensors trajectory (with scalar dt and without q_acc)
            params_7 = make_physics_params(dof=7, preset="gemmai_openarm_7dof")
            st_full = tmp / "openarm_7dof.safetensors"
            synth_7 = trainer.generate_synthetic_telemetry(
                params_7, st_full, steps=80, seed=11, include_q_acc=True
            )
            ds_st_full = trainer.load_telemetry(st_full, params_7)
            self.assertEqual(ds_st_full.source_format, "safetensors")
            self.assertEqual(ds_st_full.dof, 7)
            self.assertFalse(ds_st_full.q_acc_estimated)

            st_scalar_dt = tmp / "openarm_7dof_scalar_dt.safetensors"
            save_st_numpy_file(
                {
                    "q_pos": synth_7.q_pos.astype(np.float32),
                    "q_vel": synth_7.q_vel.astype(np.float32),
                    "u_torque": synth_7.u_torque.astype(np.float32),
                    "dt": np.array(params_7.fixed_internal_step_size, dtype=np.float32),
                },
                str(st_scalar_dt),
            )
            ds_st_scalar = trainer.load_telemetry(st_scalar_dt, params_7)
            self.assertTrue(ds_st_scalar.q_acc_estimated)
            self.assertFalse(ds_st_scalar.u_target_pos_provided)
            self.assertEqual(ds_st_scalar.q_acc.shape, (80, 7))

    def test_pytorch_convergence_lipschitz_bounds_and_rollout_gain(self) -> None:
        """Val MSE must drop >90%, hybrid 144 Hz rollout must beat analytical, and SVD bounds must hold."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params = make_physics_params(dof=1, preset="single_dof_damped_actuator")
            csv_path = tmp / "synth_1dof.csv"
            dataset = trainer.generate_synthetic_telemetry(params, csv_path, steps=400, seed=42)

            lip_target = 8.0
            model, metrics = trainer.train_residual_mlp(
                params,
                dataset,
                epochs=200,
                lr=3e-3,
                lipschitz_bound=lip_target,
                seed=42,
            )

            # 1. >90% validation MSE drop
            self.assertGreater(
                metrics.val_mse_reduction_pct,
                90.0,
                f"Expected val_mse drop >90%, got {metrics.val_mse_reduction_pct:.2f}% "
                f"(baseline={metrics.baseline_val_mse:.6f}, final={metrics.val_mse:.6f})",
            )

            # 2. 144 Hz RK4 open-loop rollout must dramatically beat analytical-only (alpha=0)
            self.assertLess(
                metrics.rollout_pos_rmse_hybrid,
                metrics.rollout_pos_rmse_analytical * 0.35,
                f"Hybrid pos RMSE ({metrics.rollout_pos_rmse_hybrid:.6f}) did not clearly beat "
                f"analytical ({metrics.rollout_pos_rmse_analytical:.6f})",
            )
            self.assertLess(
                metrics.rollout_vel_rmse_hybrid,
                metrics.rollout_vel_rmse_analytical * 0.35,
            )

            # 3. Independent NumPy SVD verification of every layer's spectral norm
            expected_layer_cap = trainer.compute_layer_spectral_limit(lip_target)
            st_bytes = model.to_safetensors_bytes(spectral_bound=metrics.spectral_bound_achieved)
            np_tensors = load_st_numpy_bytes(st_bytes)

            sigmas = []
            for key in ("fc1.weight", "fc2.weight", "fc3.weight"):
                sigma = float(np.linalg.svd(np_tensors[key].astype(np.float64), compute_uv=False)[0])
                sigmas.append(sigma)
                self.assertLessEqual(
                    sigma,
                    expected_layer_cap + 1e-5,
                    f"Layer {key} spectral norm {sigma:.6f} exceeded cap {expected_layer_cap:.6f}",
                )

            composed = (trainer.SILU_LIPSCHITZ ** 2) * sigmas[0] * sigmas[1] * sigmas[2]
            self.assertLessEqual(composed, lip_target + 1e-5)
            self.assertLessEqual(sigmas[0] * sigmas[1] * sigmas[2], lip_target + 1e-5)

            # 4. Tight Lipschitz cap stress test (L_total <= 2.0) proves projection strictly binds
            tight_model, tight_metrics = trainer.train_residual_mlp(
                params, dataset, epochs=60, lr=3e-3, lipschitz_bound=2.0, seed=42
            )
            tight_cap = trainer.compute_layer_spectral_limit(2.0)
            for layer_sigma in tight_model.exact_spectral_norms():
                self.assertLessEqual(layer_sigma, tight_cap + 1e-5)
            self.assertLessEqual(tight_metrics.spectral_bound_achieved, 2.0 + 1e-5)

    def test_training_convergence_without_q_acc_column(self) -> None:
        """Even without q_acc in CSV, Savitzky-Golay dq_vel/dt residual training drops val MSE >90%."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params = make_physics_params(dof=1)
            csv_no_acc = tmp / "no_acc.csv"
            trainer.generate_synthetic_telemetry(
                params, csv_no_acc, steps=400, seed=99, include_q_acc=False
            )
            dataset = trainer.load_telemetry(csv_no_acc, params)
            self.assertTrue(dataset.q_acc_estimated)

            _, metrics = trainer.train_residual_mlp(
                params, dataset, epochs=200, lr=3e-3, lipschitz_bound=8.0, seed=99
            )
            self.assertGreater(
                metrics.val_mse_reduction_pct,
                90.0,
                f"Savitzky-Golay training drop was {metrics.val_mse_reduction_pct:.2f}% (expected >90%)",
            )

    def test_safetensors_schema_and_numpy_torch_forward_parity(self) -> None:
        """Verify canonical tensor keys, dtypes, shapes, metadata, and exact manual forward parity."""
        params = make_physics_params(dof=2)
        with tempfile.TemporaryDirectory() as tmp_dir:
            csv_path = Path(tmp_dir) / "two_dof.csv"
            ds = trainer.generate_synthetic_telemetry(params, csv_path, steps=160, seed=5)

        model, metrics = trainer.train_residual_mlp(
            params, ds, epochs=50, lr=3e-3, lipschitz_bound=8.0, seed=5
        )
        raw = model.to_safetensors_bytes(spectral_bound=metrics.spectral_bound_achieved)

        meta = trainer.read_safetensors_metadata_from_bytes(raw)
        self.assertEqual(meta["format"], "gemmai_neural_fmu_v1")
        self.assertEqual(meta["activation"], "silu")
        self.assertEqual(meta["dof"], "2")
        self.assertEqual(meta["d_in"], "6")
        self.assertEqual(meta["d_out"], "2")
        self.assertEqual(meta["trainer"], "Gemmai NeuralFMU Trainer v1.0")
        self.assertAlmostEqual(float(meta["spectral_bound"]), metrics.spectral_bound_achieved, places=4)

        np_t = load_st_numpy_bytes(raw)
        pt_t = load_st_torch_bytes(raw)
        expected_shapes = {
            "fc1.weight": (64, 6),
            "fc1.bias": (64,),
            "fc2.weight": (64, 64),
            "fc2.bias": (64,),
            "fc3.weight": (2, 64),
            "fc3.bias": (2,),
            "input_mean": (6,),
            "input_std": (6,),
            "output_scale": (2,),
        }
        self.assertEqual(set(np_t.keys()), set(expected_shapes.keys()))
        self.assertEqual(set(pt_t.keys()), set(expected_shapes.keys()))
        for key, shape in expected_shapes.items():
            self.assertEqual(np_t[key].dtype, np.float32)
            self.assertEqual(tuple(np_t[key].shape), shape)
            self.assertEqual(pt_t[key].dtype, torch.float32)
            self.assertEqual(tuple(pt_t[key].shape), shape)

        self.assertTrue(np.all(np_t["input_std"] >= 1e-4 - 1e-8))

        # Manual Rust-equivalent float32 forward pass must match PyTorch model(z)
        z_sample = np.array([0.3, -0.4, 1.1, -0.8, 2.5, -1.7], dtype=np.float32)
        z_norm = (z_sample - np_t["input_mean"]) / np.maximum(np_t["input_std"], np.float32(1e-4))
        h1_pre = np_t["fc1.weight"] @ z_norm + np_t["fc1.bias"]
        h1 = h1_pre / (1.0 + np.exp(-h1_pre))
        h2_pre = np_t["fc2.weight"] @ h1 + np_t["fc2.bias"]
        h2 = h2_pre / (1.0 + np.exp(-h2_pre))
        y_manual = (np_t["fc3.weight"] @ h2 + np_t["fc3.bias"]) * np_t["output_scale"]

        with torch.no_grad():
            y_torch = model(torch.from_numpy(z_sample)).numpy()
        np.testing.assert_allclose(y_manual, y_torch, rtol=1e-5, atol=1e-5)

    def test_semver_increment_and_cli_fmu_repack_strict_zip(self) -> None:
        """Full CLI end-to-end test: synthetic telemetry -> train -> repack -> strict ZIP & SemVer."""
        self.assertEqual(trainer.increment_semver("1.0.0"), "1.0.1")
        self.assertEqual(trainer.increment_semver("1.0.1"), "1.0.2")
        self.assertEqual(trainer.increment_semver("2.9.99"), "2.9.100")
        self.assertEqual(trainer.increment_semver("1.2"), "1.2.1")
        self.assertEqual(trainer.increment_semver(None), "1.0.1")

        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params = make_physics_params(dof=1, preset="single_dof_damped_actuator")
            model_id = "gemmai_single_actuator"
            in_fmu = tmp / f"{model_id}.fmu"
            orig_files = write_test_fmu(in_fmu, params, model_id=model_id, version="1.0.0")

            telemetry_csv = tmp / "telemetry.csv"
            out_fmu = tmp / f"{model_id}_trained.fmu"
            report_json = tmp / "report.json"

            # Step 1: CLI synthetic telemetry generation
            rc_gen = trainer.main(
                [
                    "--generate-synthetic-telemetry",
                    str(telemetry_csv),
                    "--fmu",
                    str(in_fmu),
                    "--steps",
                    "240",
                    "--seed",
                    "42",
                ]
            )
            self.assertEqual(rc_gen, 0)
            self.assertTrue(telemetry_csv.exists())

            # Step 2: CLI training + repacking
            rc_train = trainer.main(
                [
                    "--fmu",
                    str(in_fmu),
                    "--telemetry",
                    str(telemetry_csv),
                    "--out",
                    str(out_fmu),
                    "--epochs",
                    "120",
                    "--lr",
                    "3e-3",
                    "--lipschitz-bound",
                    "8.0",
                    "--json-report",
                    str(report_json),
                ]
            )
            self.assertEqual(rc_train, 0)
            self.assertTrue(out_fmu.exists())
            self.assertTrue(report_json.exists())

            report = trainer.validate_fmu_zip(out_fmu)
            self.assertTrue(report.valid, f"Strict FMU validation errors: {report.errors}")
            self.assertEqual(report.fmi_version, "3.0")
            self.assertEqual(report.model_identifier, model_id)
            self.assertEqual(report.version, "1.0.1")
            self.assertEqual(report.generation_tool, trainer.DEFAULT_GENERATION_TOOL)
            self.assertRegex(
                report.generation_date_and_time, r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$"
            )
            self.assertNotEqual(report.generation_date_and_time, "2026-01-01T00:00:00Z")

            expected_entries = {
                "modelDescription.xml",
                "extra/org.modelica.fmi-ls-wasm/manifest.xml",
                f"binaries/wasm32-wasip2/{model_id}.wasm",
                "resources/meraki_recipe.json",
                f"resources/{model_id}.glb",
                "resources/physics_params.json",
                "resources/neural_residual.safetensors",
            }
            self.assertEqual(set(report.entry_paths), expected_entries)
            for entry in report.entry_paths:
                self.assertFalse(entry.startswith("./"))
                self.assertFalse(entry.startswith("/"))
                self.assertNotIn("\\", entry)

            # Verify untouched assets survived byte-for-byte
            with zipfile.ZipFile(out_fmu, "r") as zf:
                for immutable_key in (
                    "extra/org.modelica.fmi-ls-wasm/manifest.xml",
                    f"binaries/wasm32-wasip2/{model_id}.wasm",
                    "resources/meraki_recipe.json",
                    f"resources/{model_id}.glb",
                    "resources/physics_params.json",
                ):
                    self.assertEqual(zf.read(immutable_key), orig_files[immutable_key])
                # Verify XML parses cleanly with ElementTree and preserves UTF-8 ∞ symbol
                xml_root = ET.fromstring(zf.read("modelDescription.xml"))
                self.assertEqual(xml_root.get("version"), "1.0.1")
                self.assertIn("∞", xml_root.get("generationTool", ""))

            # Step 3: In-place second training run bumps 1.0.1 -> 1.0.2 safely
            rc_inplace = trainer.main(
                [
                    "--fmu",
                    str(out_fmu),
                    "--telemetry",
                    str(telemetry_csv),
                    "--out",
                    str(out_fmu),
                    "--epochs",
                    "20",
                ]
            )
            self.assertEqual(rc_inplace, 0)
            report2 = trainer.validate_fmu_zip(out_fmu)
            self.assertTrue(report2.valid)
            self.assertEqual(report2.version, "1.0.2")

    def test_strict_zip_validator_rejects_malformed_archives(self) -> None:
        """Rejects ./ prefixes and top-level wrapper folders per strict FMI 3.0 spec."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params = make_physics_params(dof=1)
            valid_fmu = tmp / "valid.fmu"
            files = write_test_fmu(valid_fmu, params, model_id="bad_test")

            # 1. Forbidden ./ prefix
            dot_slash_fmu = tmp / "dot_slash.fmu"
            with zipfile.ZipFile(dot_slash_fmu, "w") as zf:
                for k, v in files.items():
                    zf.writestr(f"./{k}", v)
            rep_dot = trainer.validate_fmu_zip(dot_slash_fmu)
            self.assertFalse(rep_dot.valid)
            self.assertTrue(any("./" in err or "prefix" in err for err in rep_dot.errors))

            # 2. Forbidden top-level wrapper folder
            wrapped_fmu = tmp / "wrapped.fmu"
            with zipfile.ZipFile(wrapped_fmu, "w") as zf:
                for k, v in files.items():
                    zf.writestr(f"wrapper_folder/{k}", v)
            rep_wrap = trainer.validate_fmu_zip(wrapped_fmu)
            self.assertFalse(rep_wrap.valid)
            self.assertTrue(any("modelDescription.xml" in err for err in rep_wrap.errors))

    def test_92_dof_gemmai_full_body_pipeline(self) -> None:
        """Smoke & schema verification at full 92-DOF Gemmai MuJoCo + OpenArm + HGR20 spine scale."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params_92 = make_physics_params(dof=92, preset="gemmai_full_92dof_mujoco")
            in_fmu = tmp / "gemmai_92dof.fmu"
            out_fmu = tmp / "gemmai_92dof_trained.fmu"
            st_telemetry = tmp / "gemmai_92dof_log.safetensors"

            write_test_fmu(in_fmu, params_92, model_id="gemmai_92dof", version="1.0.0")
            trainer.generate_synthetic_telemetry(params_92, st_telemetry, steps=60, seed=19)

            metrics, repack = trainer.train_and_repack_fmu(
                in_fmu,
                st_telemetry,
                out_fmu,
                epochs=25,
                lr=3e-3,
                lipschitz_bound=8.0,
                seed=19,
            )
            self.assertEqual(metrics.dof, 92)
            self.assertEqual(metrics.d_in, 276)
            self.assertEqual(metrics.d_out, 92)
            self.assertLessEqual(metrics.spectral_bound_achieved, 8.0 + 1e-5)
            self.assertTrue(repack.validation.valid)
            self.assertEqual(repack.new_version, "1.0.1")

            with zipfile.ZipFile(out_fmu, "r") as zf:
                tensors = load_st_numpy_bytes(zf.read("resources/neural_residual.safetensors"))
                self.assertEqual(tensors["fc1.weight"].shape, (64, 276))
                self.assertEqual(tensors["fc2.weight"].shape, (64, 64))
                self.assertEqual(tensors["fc3.weight"].shape, (92, 64))

    def test_optional_fmpy_hook_resilience(self) -> None:
        """Verify optional fmpy hook skips cleanly if missing and reports accurately if installed."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp = Path(tmp_dir)
            params = make_physics_params(dof=1)
            fmu_path = tmp / "fmpy_hook_test.fmu"
            write_test_fmu(fmu_path, params, model_id="fmpy_hook_test")

            # 1. Live environment call must never crash regardless of fmpy presence
            live_res = trainer.validate_with_fmpy(fmu_path)
            self.assertIsInstance(live_res.available, bool)
            self.assertTrue(bool(live_res.summary))

            # 2. Simulate fmpy NOT installed (ImportError)
            real_import = builtins.__import__

            def _block_fmpy(name, globals=None, locals=None, fromlist=(), level=0):  # type: ignore[no-untyped-def]
                if name == "fmpy" or name.startswith("fmpy."):
                    raise ImportError("Simulated missing fmpy")
                return real_import(name, globals, locals, fromlist, level)

            with mock.patch.object(builtins, "__import__", side_effect=_block_fmpy):
                missing_res = trainer.validate_with_fmpy(fmu_path)
                self.assertFalse(missing_res.available)
                self.assertTrue(missing_res.skipped)
                self.assertIsNone(missing_res.passed)

            # 3. Simulate fmpy installed and passing (with benign WASM platform note)
            fake_fmpy = types.ModuleType("fmpy")
            fake_fmpy.__version__ = "0.3.99"  # type: ignore[attr-defined]
            fake_fmpy.read_model_description = lambda path, validate=True: {"fmiVersion": "3.0"}  # type: ignore[attr-defined]
            fake_val = types.ModuleType("fmpy.validation")
            fake_val.validate_fmu = lambda path: ["No native win64 shared library binary found"]  # type: ignore[attr-defined]

            with mock.patch.dict(sys.modules, {"fmpy": fake_fmpy, "fmpy.validation": fake_val}):
                pass_res = trainer.validate_with_fmpy(fmu_path)
                self.assertTrue(pass_res.available)
                self.assertFalse(pass_res.skipped)
                self.assertTrue(pass_res.passed)

            # 4. Simulate fmpy installed and catching a real XML schema violation
            fake_val_err = types.ModuleType("fmpy.validation")
            fake_val_err.validate_fmu = lambda path: ["XML schema error: missing instantiationToken"]  # type: ignore[attr-defined]

            with mock.patch.dict(sys.modules, {"fmpy": fake_fmpy, "fmpy.validation": fake_val_err}):
                fail_res = trainer.validate_with_fmpy(fmu_path)
                self.assertTrue(fail_res.available)
                self.assertFalse(fail_res.passed)


if __name__ == "__main__":
    unittest.main(verbosity=2)
