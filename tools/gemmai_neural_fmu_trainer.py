#!/usr/bin/env python3
"""Gemmai ∞ Python / ROS 2 Lyrical Sim-to-Real NeuralFMU Residual Trainer.

Trains a compact, provably Lipschitz-bounded residual MLP
``[D_in -> 64 (SiLU) -> 64 (SiLU) -> D_out]`` against empirical sim-to-real
acceleration residuals from Gemmai's 1..92-DOF MuJoCo, SteadyWin OpenArm
(``can0`` SocketCAN), and 1220 mm HGR20 linear spine telemetry logs.

The trained weights are serialized into ``resources/neural_residual.safetensors``
matching the canonical Meraki Genesis Forge ∞ Rust WASM kernel and TypeScript
FMI 3.0 + FMI-LS-WASM packager contract byte-for-byte, the SemVer ``version``
attribute inside ``modelDescription.xml`` is auto-incremented, and an updated
FMI 3.0 ``.fmu`` archive is repacked with strict forward-slash root paths.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import re
import struct
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping, Sequence

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from safetensors.numpy import (
    load as load_safetensors_numpy_bytes,
    load_file as load_safetensors_numpy_file,
    save_file as save_safetensors_numpy_file,
)
from safetensors.torch import (
    load as load_safetensors_torch_bytes,
    save as save_safetensors_torch_bytes,
)

# ---------------------------------------------------------------------------
# Canonical Contract Constants (Byte-for-Byte Parity with Rust ode.rs & TS)
# ---------------------------------------------------------------------------

HIDDEN_DIM = 64
MIN_DOF = 1
MAX_DOF = 92
# Exact global supremum of |d/dx silu(x)| is ~1.0998393 at x ~= 2.399357.
# Use a conservative upper bound of 1.10 so the composed Lipschitz guarantee is strict.
SILU_LIPSCHITZ = 1.10
MIN_INPUT_STD = 1e-4
MIN_EFF_INERTIA = 1e-4
COULOMB_TANH_SCALE = 0.02
DEFAULT_FIXED_STEP_SIZE = 0.006944444  # 1 / 144 s
DEFAULT_GENERATION_TOOL = "Meraki Genesis Forge ∞ / Gemmai Co-Sim v1.0"
NEURAL_FORMAT_ID = "gemmai_neural_fmu_v1"
TRAINER_LABEL = "Gemmai NeuralFMU Trainer v1.0"
PHYSICS_SCHEMA_ID = "gemmai_fmu_physics_v1"
FMI_LS_WASM_MANIFEST_PATH = "extra/org.modelica.fmi-ls-wasm/manifest.xml"

REQUIRED_NEURAL_TENSOR_KEYS = (
    "fc1.weight",
    "fc1.bias",
    "fc2.weight",
    "fc2.bias",
    "fc3.weight",
    "fc3.bias",
    "input_mean",
    "input_std",
    "output_scale",
)


# ---------------------------------------------------------------------------
# Data Structures
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class PhysicsParams:
    """Canonical ``resources/physics_params.json`` schema matching Rust ``ode.rs``."""

    schema: str
    dof: int
    integrator: str
    substeps: int
    fixed_internal_step_size: float
    gravity: float
    energy_clamp_max_vel: float
    energy_clamp_max_acc: float
    mass: np.ndarray
    inertia_diag: np.ndarray
    damping: np.ndarray
    coulomb_friction: np.ndarray
    viscous_friction: np.ndarray
    stiffness: np.ndarray
    q_min: np.ndarray
    q_max: np.ndarray
    max_torque: np.ndarray
    q_pos_init: np.ndarray
    q_vel_init: np.ndarray
    joint_names: tuple[str, ...]
    preset: str

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> "PhysicsParams":
        dof = int(raw.get("dof", 0))
        if not (MIN_DOF <= dof <= MAX_DOF):
            raise ValueError(
                f"physics_params.json must specify dof in [{MIN_DOF}, {MAX_DOF}], got {dof!r}"
            )

        def _vec(key: str, default_val: float) -> np.ndarray:
            arr = raw.get(key)
            if arr is None:
                return np.full((dof,), default_val, dtype=np.float64)
            vec = np.asarray(arr, dtype=np.float64).reshape(-1)
            if vec.shape[0] != dof:
                raise ValueError(
                    f"physics_params.json field '{key}' length {vec.shape[0]} != dof {dof}"
                )
            if not np.all(np.isfinite(vec)):
                raise ValueError(f"physics_params.json field '{key}' contains non-finite values")
            return vec

        raw_names = raw.get("jointNames")
        if isinstance(raw_names, list) and len(raw_names) == dof:
            joint_names = tuple(str(name) for name in raw_names)
        else:
            joint_names = tuple(f"joint_{i}" for i in range(dof))

        integrator = str(raw.get("integrator", "rk4")).lower()
        if integrator not in ("rk4", "semi_implicit_euler"):
            integrator = "rk4"

        substeps = max(1, int(raw.get("substeps", 4)))
        fixed_step = float(raw.get("fixedInternalStepSize", DEFAULT_FIXED_STEP_SIZE))
        if not math.isfinite(fixed_step) or fixed_step <= 0.0:
            fixed_step = DEFAULT_FIXED_STEP_SIZE

        return cls(
            schema=str(raw.get("schema", PHYSICS_SCHEMA_ID)),
            dof=dof,
            integrator=integrator,
            substeps=substeps,
            fixed_internal_step_size=fixed_step,
            gravity=float(raw.get("gravity", 9.80665)),
            energy_clamp_max_vel=max(1e-3, float(raw.get("energyClampMaxVel", 50.0))),
            energy_clamp_max_acc=max(1e-3, float(raw.get("energyClampMaxAcc", 500.0))),
            mass=_vec("mass", 1.0),
            inertia_diag=_vec("inertiaDiag", 0.05),
            damping=_vec("damping", 0.2),
            coulomb_friction=_vec("coulombFriction", 0.1),
            viscous_friction=_vec("viscousFriction", 0.05),
            stiffness=_vec("stiffness", 1.0),
            q_min=_vec("qMin", -math.pi),
            q_max=_vec("qMax", math.pi),
            max_torque=_vec("maxTorque", 25.0),
            q_pos_init=_vec("qPosInit", 0.0),
            q_vel_init=_vec("qVelInit", 0.0),
            joint_names=joint_names,
            preset=str(raw.get("preset", "custom")),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema": self.schema,
            "dof": self.dof,
            "integrator": self.integrator,
            "substeps": self.substeps,
            "fixedInternalStepSize": self.fixed_internal_step_size,
            "gravity": self.gravity,
            "energyClampMaxVel": self.energy_clamp_max_vel,
            "energyClampMaxAcc": self.energy_clamp_max_acc,
            "mass": self.mass.tolist(),
            "inertiaDiag": self.inertia_diag.tolist(),
            "damping": self.damping.tolist(),
            "coulombFriction": self.coulomb_friction.tolist(),
            "viscousFriction": self.viscous_friction.tolist(),
            "stiffness": self.stiffness.tolist(),
            "qMin": self.q_min.tolist(),
            "qMax": self.q_max.tolist(),
            "maxTorque": self.max_torque.tolist(),
            "qPosInit": self.q_pos_init.tolist(),
            "qVelInit": self.q_vel_init.tolist(),
            "jointNames": list(self.joint_names),
            "preset": self.preset,
        }

    @property
    def eff_inertia(self) -> np.ndarray:
        return np.maximum(np.maximum(self.inertia_diag, self.mass * 0.1), MIN_EFF_INERTIA)


@dataclass
class TelemetryDataset:
    """Normalized multi-DOF trajectory ingested from CSV or ``.safetensors``."""

    timestamps: np.ndarray  # [T]
    dt: np.ndarray  # [T]
    q_pos: np.ndarray  # [T, N]
    q_vel: np.ndarray  # [T, N]
    u_torque: np.ndarray  # [T, N]
    u_target_pos: np.ndarray  # [T, N]
    q_acc: np.ndarray  # [T, N]
    q_acc_estimated: bool
    u_target_pos_provided: bool
    source_format: str

    @property
    def steps(self) -> int:
        return int(self.q_pos.shape[0])

    @property
    def dof(self) -> int:
        return int(self.q_pos.shape[1])


@dataclass
class TrainingMetrics:
    """Complete quantitative report emitted by ``train_residual_mlp``."""

    dof: int
    d_in: int
    d_out: int
    steps_total: int
    train_samples: int
    val_samples: int
    epochs: int
    best_epoch: int
    baseline_val_mse: float
    train_mse: float
    val_mse: float
    val_mse_reduction_pct: float
    rollout_pos_rmse_analytical: float
    rollout_pos_rmse_hybrid: float
    rollout_vel_rmse_analytical: float
    rollout_vel_rmse_hybrid: float
    lipschitz_bound_target: float
    layer_spectral_limit: float
    layer_spectral_norms: tuple[float, float, float]
    weight_spectral_product: float
    spectral_bound_achieved: float
    physical_lipschitz_estimate: float


@dataclass
class FmuValidationReport:
    """Strict FMI 3.0 + FMI-LS-WASM ZIP validation summary."""

    valid: bool
    model_identifier: str
    model_name: str
    fmi_version: str
    version: str
    generation_tool: str
    generation_date_and_time: str
    dof: int
    entry_paths: tuple[str, ...]
    neural_metadata: dict[str, str]
    errors: tuple[str, ...]


@dataclass
class FmpyValidationResult:
    """Outcome of optional ``fmpy`` validation hook."""

    available: bool
    skipped: bool
    passed: bool | None
    messages: tuple[str, ...]
    summary: str


@dataclass
class RepackResult:
    """Metadata returned after repacking a trained ``.fmu`` archive."""

    output_path: Path
    model_identifier: str
    old_version: str
    new_version: str
    generation_tool: str
    generation_date_and_time: str
    entry_paths: tuple[str, ...]
    validation: FmuValidationReport
    fmpy_validation: FmpyValidationResult


# ---------------------------------------------------------------------------
# Analytical ODE & Sub-Stepped Integrator (Identical to Rust kernel/src/ode.rs)
# ---------------------------------------------------------------------------


def compute_analytical_acceleration(
    params: PhysicsParams,
    q_pos: np.ndarray,
    q_vel: np.ndarray,
    u_torque: np.ndarray,
    u_target_pos: np.ndarray | None = None,
) -> np.ndarray:
    """Compute exact analytical rigid/joint acceleration ``f_phys(q, qd, u)``.

    Matches Rust ``src/fmu/kernel/src/ode.rs`` byte-for-byte:
    ``u_clamped = clamp(u_torque, -maxTorque, maxTorque)``
    ``eff_inertia = max(inertiaDiag, mass * 0.1, 1e-4)``
    ``f_phys = (u_clamped + stiffness*(u_target_pos - q_pos)
                - damping*q_vel - viscousFriction*q_vel
                - coulombFriction*tanh(q_vel / 0.02)) / eff_inertia``
    """
    q = np.asarray(q_pos, dtype=np.float64)
    qd = np.asarray(q_vel, dtype=np.float64)
    u = np.asarray(u_torque, dtype=np.float64)
    if u_target_pos is None:
        u_tgt = np.zeros_like(q, dtype=np.float64)
    else:
        u_tgt = np.asarray(u_target_pos, dtype=np.float64)

    u_clamped = np.clip(u, -params.max_torque, params.max_torque)
    eff_inertia = params.eff_inertia

    torque_net = (
        u_clamped
        + params.stiffness * (u_tgt - q)
        - params.damping * qd
        - params.viscous_friction * qd
        - params.coulomb_friction * np.tanh(qd / COULOMB_TANH_SCALE)
    )
    return torque_net / eff_inertia


def step_dynamics(
    params: PhysicsParams,
    q_pos: np.ndarray,
    q_vel: np.ndarray,
    u_torque: np.ndarray,
    dt: float,
    u_target_pos: np.ndarray | None = None,
    residual_fn: Callable[[np.ndarray, np.ndarray, np.ndarray], np.ndarray] | None = None,
    alpha: float = 0.0,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Advance ``(q_pos, q_vel)`` by one communication step ``dt`` using RK4 or Semi-Implicit Euler.

    Mirrors Rust ``ode.rs`` substepping, energy clamps, and hard joint limits ``[qMin, qMax]``.
    Returns ``(q_next, v_next, last_acc)``.
    """
    q = np.asarray(q_pos, dtype=np.float64).copy()
    v = np.asarray(q_vel, dtype=np.float64).copy()
    u = np.asarray(u_torque, dtype=np.float64)
    u_tgt = np.zeros_like(q) if u_target_pos is None else np.asarray(u_target_pos, dtype=np.float64)
    alpha_clamped = float(min(1.0, max(0.0, alpha)))

    max_vel = params.energy_clamp_max_vel
    max_acc = params.energy_clamp_max_acc

    def _eval_acc(q_cur: np.ndarray, v_cur: np.ndarray) -> np.ndarray:
        acc = compute_analytical_acceleration(params, q_cur, v_cur, u, u_tgt)
        if residual_fn is not None and alpha_clamped > 0.0:
            res = np.asarray(residual_fn(q_cur, v_cur, u), dtype=np.float64)
            acc = acc + alpha_clamped * res
        acc = np.nan_to_num(acc, nan=0.0, posinf=max_acc, neginf=-max_acc)
        return np.clip(acc, -max_acc, max_acc)

    def _apply_limits(q_cur: np.ndarray, v_cur: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        v_cur = np.nan_to_num(v_cur, nan=0.0, posinf=max_vel, neginf=-max_vel)
        v_cur = np.clip(v_cur, -max_vel, max_vel)
        q_cur = np.nan_to_num(q_cur, nan=0.0)
        low_hit = q_cur < params.q_min
        if np.any(low_hit):
            q_cur = np.where(low_hit, params.q_min, q_cur)
            v_cur = np.where(low_hit & (v_cur < 0.0), 0.0, v_cur)
        high_hit = q_cur > params.q_max
        if np.any(high_hit):
            q_cur = np.where(high_hit, params.q_max, q_cur)
            v_cur = np.where(high_hit & (v_cur > 0.0), 0.0, v_cur)
        return q_cur, v_cur

    target_internal = (
        params.fixed_internal_step_size
        if params.fixed_internal_step_size > 1e-6
        else DEFAULT_FIXED_STEP_SIZE
    )
    macro_steps = max(1, min(128, int(math.ceil(float(dt) / target_internal))))
    substeps = max(1, min(32, int(params.substeps)))
    total_steps = macro_steps * substeps
    h = float(dt) / float(total_steps)
    last_acc = _eval_acc(q, v)

    for _ in range(total_steps):
        if params.integrator == "semi_implicit_euler":
            a = _eval_acc(q, v)
            v = v + h * a
            v = np.clip(np.nan_to_num(v, nan=0.0), -max_vel, max_vel)
            q = q + h * v
            last_acc = a
        else:
            a1 = _eval_acc(q, v)
            dq1 = v
            dv1 = a1

            q2 = q + 0.5 * h * dq1
            v2 = np.clip(v + 0.5 * h * dv1, -max_vel, max_vel)
            a2 = _eval_acc(q2, v2)
            dq2 = v2
            dv2 = a2

            q3 = q + 0.5 * h * dq2
            v3 = np.clip(v + 0.5 * h * dv2, -max_vel, max_vel)
            a3 = _eval_acc(q3, v3)
            dq3 = v3
            dv3 = a3

            q4 = q + h * dq3
            v4 = np.clip(v + h * dv3, -max_vel, max_vel)
            a4 = _eval_acc(q4, v4)
            dq4 = v4
            dv4 = a4

            q = q + (h / 6.0) * (dq1 + 2.0 * dq2 + 2.0 * dq3 + dq4)
            v = v + (h / 6.0) * (dv1 + 2.0 * dv2 + 2.0 * dv3 + dv4)
            last_acc = (a1 + 2.0 * a2 + 2.0 * a3 + a4) / 6.0

        q, v = _apply_limits(q, v)

    return q, v, last_acc


# ---------------------------------------------------------------------------
# Pure-NumPy Savitzky-Golay / Non-Uniform Central-Difference Differentiation
# ---------------------------------------------------------------------------


def _savgol_first_derivative_matrix(window_length: int, polyorder: int) -> np.ndarray:
    """Return exact Vandermonde least-squares coefficient matrix ``pinv(A)`` of shape ``[p+1, W]``."""
    half = (window_length - 1) // 2
    offsets = np.arange(-half, half + 1, dtype=np.float64)
    vandermonde = np.vander(offsets, N=polyorder + 1, increasing=True)  # [W, p+1]
    return np.linalg.pinv(vandermonde)  # [p+1, W]


def estimate_acceleration_from_velocity(
    q_vel: np.ndarray,
    timestamps: np.ndarray,
    dt: np.ndarray,
) -> np.ndarray:
    """Compute smoothed ``q_acc_real = dq_vel / dt`` without external SciPy dependencies.

    - For uniform timestamps (``relative jitter < 5%`` and ``T >= 5``): applies a
      cubic Savitzky-Golay 1st-derivative filter (7-point cubic when ``T >= 7``,
      5-point quadratic when ``T >= 5``) with exact local polynomial boundary derivatives.
    - For jittery non-uniform SocketCAN ``can0`` logs or short sequences: applies
      2nd-order 3-point Lagrange non-uniform central differences with 2nd-order endpoints.
    """
    vel = np.asarray(q_vel, dtype=np.float64)
    t = np.asarray(timestamps, dtype=np.float64).reshape(-1)
    dt_arr = np.asarray(dt, dtype=np.float64).reshape(-1)

    if vel.ndim != 2:
        raise ValueError(f"Expected 2D q_vel [T, N], got shape {vel.shape}")

    steps, dof = vel.shape
    if steps <= 1:
        return np.zeros((steps, dof), dtype=np.float64)

    if steps == 2:
        step_dt = float(t[1] - t[0]) if (t[1] > t[0]) else float(dt_arr[0])
        step_dt = max(step_dt, 1e-6)
        slope = (vel[1] - vel[0]) / step_dt
        return np.stack([slope, slope], axis=0)

    # Check timestep uniformity from timestamps when monotonic, else from dt_arr
    diffs = np.diff(t)
    if np.all(diffs > 1e-9):
        step_diffs = diffs
        t_grid = t
    else:
        safe_dt = np.maximum(dt_arr, 1e-6)
        step_diffs = safe_dt[:-1]
        t_grid = np.concatenate([[0.0], np.cumsum(step_diffs)])

    median_dt = float(np.median(step_diffs))
    max_rel_jitter = float(np.max(np.abs(step_diffs - median_dt)) / max(median_dt, 1e-9))

    if steps >= 5 and max_rel_jitter < 0.05:
        window = 7 if steps >= 7 else 5
        polyorder = 3 if window == 7 else 2
        half = (window - 1) // 2
        pinv_vander = _savgol_first_derivative_matrix(window, polyorder)  # [p+1, W]
        center_weights = pinv_vander[1] / median_dt  # [W]

        acc = np.zeros((steps, dof), dtype=np.float64)
        # Interior points via exact Savitzky-Golay 1st-derivative convolution
        for k, weight in enumerate(center_weights):
            acc[half : steps - half] += weight * vel[k : steps - window + 1 + k]

        # Left boundary points evaluated from polynomial fit on [0..window-1]
        left_coeffs = pinv_vander @ vel[:window]  # [p+1, N]
        for idx in range(half):
            x_val = float(idx - half)
            deriv = np.zeros((dof,), dtype=np.float64)
            for power in range(1, polyorder + 1):
                deriv += power * (x_val ** (power - 1)) * left_coeffs[power]
            acc[idx] = deriv / median_dt

        # Right boundary points evaluated from polynomial fit on [T-window..T-1]
        right_coeffs = pinv_vander @ vel[steps - window :]  # [p+1, N]
        for offset in range(1, half + 1):
            x_val = float(offset)
            deriv = np.zeros((dof,), dtype=np.float64)
            for power in range(1, polyorder + 1):
                deriv += power * (x_val ** (power - 1)) * right_coeffs[power]
            acc[steps - half - 1 + offset] = deriv / median_dt

        return acc

    # Non-uniform 3-point Lagrange 2nd-order differentiation
    acc = np.zeros((steps, dof), dtype=np.float64)
    h1 = np.maximum(t_grid[1:-1] - t_grid[:-2], 1e-6)[:, None]
    h2 = np.maximum(t_grid[2:] - t_grid[1:-1], 1e-6)[:, None]
    h_sum = h1 + h2
    acc[1:-1] = (
        (-h2 / (h1 * h_sum)) * vel[:-2]
        + ((h2 - h1) / (h1 * h2)) * vel[1:-1]
        + (h1 / (h2 * h_sum)) * vel[2:]
    )

    # 2nd-order one-sided endpoints
    h01 = max(float(t_grid[1] - t_grid[0]), 1e-6)
    h12 = max(float(t_grid[2] - t_grid[1]), 1e-6)
    acc[0] = (
        (-(2.0 * h01 + h12) / (h01 * (h01 + h12))) * vel[0]
        + ((h01 + h12) / (h01 * h12)) * vel[1]
        - (h01 / (h12 * (h01 + h12))) * vel[2]
    )

    hm2 = max(float(t_grid[-2] - t_grid[-3]), 1e-6)
    hm1 = max(float(t_grid[-1] - t_grid[-2]), 1e-6)
    acc[-1] = (
        (hm1 / (hm2 * (hm2 + hm1))) * vel[-3]
        - ((hm2 + hm1) / (hm2 * hm1)) * vel[-2]
        + ((hm2 + 2.0 * hm1) / (hm1 * (hm2 + hm1))) * vel[-1]
    )

    return acc


# ---------------------------------------------------------------------------
# Telemetry Ingestion (CSV & .safetensors)
# ---------------------------------------------------------------------------


def _ensure_2d_telemetry(arr: np.ndarray, expected_dof: int, name: str) -> np.ndarray:
    a = np.asarray(arr, dtype=np.float64)
    if a.ndim == 1:
        if expected_dof != 1:
            raise ValueError(
                f"Telemetry tensor '{name}' has 1D shape {a.shape}, expected [T, {expected_dof}]"
            )
        a = a[:, None]
    if a.ndim != 2 or a.shape[1] != expected_dof:
        raise ValueError(
            f"Telemetry tensor '{name}' has shape {a.shape}, expected [T, {expected_dof}]"
        )
    if not np.all(np.isfinite(a)):
        raise ValueError(f"Telemetry tensor '{name}' contains NaN or Inf values")
    return a


def load_telemetry_csv(
    csv_path: Path,
    dof: int,
    default_dt: float = DEFAULT_FIXED_STEP_SIZE,
) -> TelemetryDataset:
    """Load Gemmai SocketCAN / MuJoCo CSV telemetry into a validated ``TelemetryDataset``."""
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise ValueError(f"CSV file '{csv_path}' is missing a header row")
        fields = [f.strip() for f in reader.fieldnames if f is not None]
        field_set = set(fields)

        required_cols = [
            f"{prefix}_{i}"
            for prefix in ("q_pos", "q_vel", "u_torque")
            for i in range(dof)
        ]
        missing = [col for col in required_cols if col not in field_set]
        if missing:
            raise ValueError(
                f"CSV telemetry '{csv_path}' missing required columns for dof={dof}: {missing[:8]}"
            )

        has_q_acc = all(f"q_acc_{i}" in field_set for i in range(dof))
        has_u_target = all(f"u_target_pos_{i}" in field_set for i in range(dof))
        ts_col = next((c for c in ("timestamp", "time", "t", "t_sec") if c in field_set), None)
        has_dt = "dt" in field_set

        rows: list[dict[str, str]] = []
        for raw_row in reader:
            cleaned = {k.strip(): (v.strip() if v is not None else "") for k, v in raw_row.items() if k is not None}
            if not any(cleaned.values()):
                continue
            rows.append(cleaned)

    if len(rows) < 2:
        raise ValueError(f"CSV telemetry '{csv_path}' must contain at least 2 rows, found {len(rows)}")

    steps = len(rows)
    q_pos = np.zeros((steps, dof), dtype=np.float64)
    q_vel = np.zeros((steps, dof), dtype=np.float64)
    u_torque = np.zeros((steps, dof), dtype=np.float64)
    u_target_pos = np.zeros((steps, dof), dtype=np.float64)
    q_acc = np.zeros((steps, dof), dtype=np.float64) if has_q_acc else None
    timestamps_raw = np.zeros((steps,), dtype=np.float64) if ts_col else None
    dt_raw = np.zeros((steps,), dtype=np.float64) if has_dt else None

    for t_idx, row in enumerate(rows):
        if ts_col is not None and timestamps_raw is not None:
            timestamps_raw[t_idx] = float(row[ts_col])
        if has_dt and dt_raw is not None:
            dt_raw[t_idx] = float(row["dt"])
        for j in range(dof):
            q_pos[t_idx, j] = float(row[f"q_pos_{j}"])
            q_vel[t_idx, j] = float(row[f"q_vel_{j}"])
            u_torque[t_idx, j] = float(row[f"u_torque_{j}"])
            if has_u_target:
                u_target_pos[t_idx, j] = float(row[f"u_target_pos_{j}"])
            if q_acc is not None:
                q_acc[t_idx, j] = float(row[f"q_acc_{j}"])

    if timestamps_raw is not None and dt_raw is not None:
        timestamps = timestamps_raw
        dt_arr = np.maximum(dt_raw, 1e-6)
    elif timestamps_raw is not None:
        timestamps = timestamps_raw
        diffs = np.diff(timestamps)
        pos_diffs = diffs[diffs > 1e-9]
        fallback_dt = float(np.median(pos_diffs)) if pos_diffs.size > 0 else default_dt
        dt_arr = np.empty((steps,), dtype=np.float64)
        dt_arr[:-1] = np.where(diffs > 1e-9, diffs, fallback_dt)
        dt_arr[-1] = float(dt_arr[-2]) if steps >= 2 else fallback_dt
    elif dt_raw is not None:
        dt_arr = np.maximum(dt_raw, 1e-6)
        timestamps = np.concatenate([[0.0], np.cumsum(dt_arr[:-1])])
    else:
        dt_arr = np.full((steps,), float(default_dt), dtype=np.float64)
        timestamps = np.arange(steps, dtype=np.float64) * float(default_dt)

    for arr_name, arr in (
        ("q_pos", q_pos),
        ("q_vel", q_vel),
        ("u_torque", u_torque),
        ("u_target_pos", u_target_pos),
        ("timestamps", timestamps),
        ("dt", dt_arr),
    ):
        if not np.all(np.isfinite(arr)):
            raise ValueError(f"CSV telemetry '{csv_path}' contains non-finite values in '{arr_name}'")

    if q_acc is None:
        q_acc_final = estimate_acceleration_from_velocity(q_vel, timestamps, dt_arr)
        q_acc_estimated = True
    else:
        if not np.all(np.isfinite(q_acc)):
            raise ValueError(f"CSV telemetry '{csv_path}' contains non-finite values in 'q_acc'")
        q_acc_final = q_acc
        q_acc_estimated = False

    return TelemetryDataset(
        timestamps=timestamps,
        dt=dt_arr,
        q_pos=q_pos,
        q_vel=q_vel,
        u_torque=u_torque,
        u_target_pos=u_target_pos,
        q_acc=q_acc_final,
        q_acc_estimated=q_acc_estimated,
        u_target_pos_provided=has_u_target,
        source_format="csv",
    )


def load_telemetry_safetensors(
    st_path: Path,
    dof: int,
    default_dt: float = DEFAULT_FIXED_STEP_SIZE,
) -> TelemetryDataset:
    """Load Gemmai ``.safetensors`` trajectory archive into a validated ``TelemetryDataset``."""
    tensors = load_safetensors_numpy_file(str(st_path))
    for required in ("q_pos", "q_vel", "u_torque"):
        if required not in tensors:
            raise ValueError(
                f"Safetensors telemetry '{st_path}' missing required tensor '{required}'"
            )

    q_pos = _ensure_2d_telemetry(tensors["q_pos"], dof, "q_pos")
    q_vel = _ensure_2d_telemetry(tensors["q_vel"], dof, "q_vel")
    u_torque = _ensure_2d_telemetry(tensors["u_torque"], dof, "u_torque")

    steps = q_pos.shape[0]
    if steps < 2:
        raise ValueError(f"Safetensors telemetry '{st_path}' must contain at least 2 timesteps")
    if q_vel.shape[0] != steps or u_torque.shape[0] != steps:
        raise ValueError(
            f"Safetensors telemetry '{st_path}' mismatched lengths: "
            f"q_pos={q_pos.shape[0]}, q_vel={q_vel.shape[0]}, u_torque={u_torque.shape[0]}"
        )

    if "u_target_pos" in tensors:
        u_target_pos = _ensure_2d_telemetry(tensors["u_target_pos"], dof, "u_target_pos")
        if u_target_pos.shape[0] != steps:
            raise ValueError("u_target_pos timestep count does not match q_pos")
        u_target_provided = True
    else:
        u_target_pos = np.zeros((steps, dof), dtype=np.float64)
        u_target_provided = False

    ts_tensor = tensors.get("timestamp", tensors.get("time"))
    dt_tensor = tensors.get("dt")

    if dt_tensor is not None:
        dt_flat = np.asarray(dt_tensor, dtype=np.float64).reshape(-1)
        if dt_flat.size == 1:
            dt_arr = np.full((steps,), max(float(dt_flat[0]), 1e-6), dtype=np.float64)
        elif dt_flat.size == steps:
            dt_arr = np.maximum(dt_flat, 1e-6)
        else:
            raise ValueError(f"Tensor 'dt' has size {dt_flat.size}, expected 1 or {steps}")
    else:
        dt_arr = None

    if ts_tensor is not None:
        timestamps = np.asarray(ts_tensor, dtype=np.float64).reshape(-1)
        if timestamps.size != steps:
            raise ValueError(f"Tensor 'timestamp' has size {timestamps.size}, expected {steps}")
        if dt_arr is None:
            diffs = np.diff(timestamps)
            pos_diffs = diffs[diffs > 1e-9]
            fallback = float(np.median(pos_diffs)) if pos_diffs.size > 0 else default_dt
            dt_arr = np.empty((steps,), dtype=np.float64)
            dt_arr[:-1] = np.where(diffs > 1e-9, diffs, fallback)
            dt_arr[-1] = float(dt_arr[-2])
    else:
        if dt_arr is None:
            dt_arr = np.full((steps,), float(default_dt), dtype=np.float64)
        timestamps = np.concatenate([[0.0], np.cumsum(dt_arr[:-1])])

    if not np.all(np.isfinite(timestamps)) or not np.all(np.isfinite(dt_arr)):
        raise ValueError(f"Safetensors telemetry '{st_path}' contains non-finite timing values")

    if "q_acc" in tensors:
        q_acc = _ensure_2d_telemetry(tensors["q_acc"], dof, "q_acc")
        if q_acc.shape[0] != steps:
            raise ValueError("q_acc timestep count does not match q_pos")
        q_acc_estimated = False
    else:
        q_acc = estimate_acceleration_from_velocity(q_vel, timestamps, dt_arr)
        q_acc_estimated = True

    return TelemetryDataset(
        timestamps=timestamps,
        dt=dt_arr,
        q_pos=q_pos,
        q_vel=q_vel,
        u_torque=u_torque,
        u_target_pos=u_target_pos,
        q_acc=q_acc,
        q_acc_estimated=q_acc_estimated,
        u_target_pos_provided=u_target_provided,
        source_format="safetensors",
    )


def load_telemetry(
    telemetry_path: Path,
    params: PhysicsParams,
) -> TelemetryDataset:
    """Auto-dispatch telemetry loader supporting ``.csv`` and ``.safetensors``."""
    suffix = telemetry_path.suffix.lower()
    if suffix == ".csv":
        return load_telemetry_csv(telemetry_path, params.dof, params.fixed_internal_step_size)
    if suffix == ".safetensors":
        return load_telemetry_safetensors(telemetry_path, params.dof, params.fixed_internal_step_size)
    raise ValueError(
        f"Unsupported telemetry extension '{telemetry_path.suffix}' for '{telemetry_path}'. "
        "Expected '.csv' or '.safetensors'."
    )


def compute_empirical_residual(
    params: PhysicsParams,
    dataset: TelemetryDataset,
) -> np.ndarray:
    """Compute sim-to-real residual target ``r_target = q_acc_real - f_phys(q, qd, u)``."""
    f_phys = compute_analytical_acceleration(
        params,
        dataset.q_pos,
        dataset.q_vel,
        dataset.u_torque,
        dataset.u_target_pos,
    )
    return dataset.q_acc - f_phys


# ---------------------------------------------------------------------------
# Synthetic SocketCAN / MuJoCo Telemetry Generator (Sim-to-Real Benchmark)
# ---------------------------------------------------------------------------


def compute_synthetic_unmodeled_residual(
    params: PhysicsParams,
    q_pos: np.ndarray,
    q_vel: np.ndarray,
    u_torque: np.ndarray,
) -> np.ndarray:
    """Realistic unmodeled hardware residual for Gemmai OpenArm + HGR20 spine.

    Models three physical phenomena omitted from idealized CAD parameters:
      1. Stribeck + extra Coulomb harmonic/planetary gearbox stiction
      2. HGR20 cable drag-chain position-periodic resistance + quadratic velocity drag
      3. Steady-state thermal viscous drift + load-dependent gear meshing friction
    """
    q = np.asarray(q_pos, dtype=np.float64)
    qd = np.asarray(q_vel, dtype=np.float64)
    u_clamped = np.clip(np.asarray(u_torque, dtype=np.float64), -params.max_torque, params.max_torque)

    q_center = 0.5 * (params.q_min + params.q_max)
    q_half_span = np.maximum(0.5 * (params.q_max - params.q_min), 0.25)

    # Scale disturbance magnitudes smoothly to each joint's nominal torque & friction envelope
    c_extra = np.maximum(0.45 * params.coulomb_friction, 0.055 * params.max_torque)
    c_stiction = np.maximum(0.35 * params.coulomb_friction, 0.035 * params.max_torque)
    v_stribeck = 0.35

    b_thermal = np.maximum(0.65 * (params.damping + params.viscous_friction), 0.035 * params.max_torque)
    b_quad = 0.008 * params.max_torque
    k_drag = 0.055 * params.max_torque
    mu_load = 0.05

    qd_clamped = np.clip(qd, -12.0, 12.0)

    # 1. Stribeck / Coulomb stiction (smooth physical ramp across zero-velocity reversal)
    tau_stribeck = -(
        c_extra + c_stiction * np.exp(-((qd / v_stribeck) ** 2))
    ) * np.tanh(qd / 0.12)

    # 2. HGR20 cable drag-chain position wave + quadratic velocity resistance
    phase_pos = 2.2 * (q - q_center) / q_half_span
    tau_drag_chain = -k_drag * np.sin(phase_pos) - b_quad * qd_clamped * np.abs(qd_clamped)

    # 3. Thermal viscous drift + load-dependent planetary/harmonic meshing friction
    tau_thermal_load = -b_thermal * qd - mu_load * np.abs(u_clamped) * np.tanh(qd / 0.10)

    return (tau_stribeck + tau_drag_chain + tau_thermal_load) / params.eff_inertia


def generate_synthetic_telemetry(
    params: PhysicsParams,
    out_path: Path,
    steps: int = 400,
    seed: int = 42,
    noise_std: float = 0.0,
    include_q_acc: bool = True,
) -> TelemetryDataset:
    """Simulate a realistic Gemmai SocketCAN / MuJoCo trajectory with unmodeled plant residuals.

    Starts from ``(params.q_pos_init, params.q_vel_init)`` with ``u_target_pos = 0.0``
    and advances using the identical RK4 / Semi-Implicit Euler substepper as Rust ``ode.rs``.
    Writes ``.csv`` or ``.safetensors`` depending on ``out_path.suffix``.
    """
    if steps < 4:
        raise ValueError(f"steps must be >= 4, got {steps}")

    rng = np.random.default_rng(seed)
    dof = params.dof
    dt_step = params.fixed_internal_step_size

    q_center = 0.5 * (params.q_min + params.q_max)
    q_half_span = np.maximum(0.5 * (params.q_max - params.q_min), 0.25)

    # Per-DOF multi-frequency harmonic excitation parameters (richly exciting state space)
    freqs_1 = 0.65 + 0.11 * (np.arange(dof, dtype=np.float64) % 7)
    freqs_2 = 1.75 + 0.17 * (np.arange(dof, dtype=np.float64) % 5)
    freqs_3 = 3.10 + 0.23 * (np.arange(dof, dtype=np.float64) % 3)
    phases_1 = rng.uniform(0.0, 2.0 * math.pi, size=dof)
    phases_2 = rng.uniform(0.0, 2.0 * math.pi, size=dof)
    phases_3 = rng.uniform(0.0, 2.0 * math.pi, size=dof)

    timestamps = np.arange(steps, dtype=np.float64) * dt_step
    dt_arr = np.full((steps,), dt_step, dtype=np.float64)
    q_pos_hist = np.zeros((steps, dof), dtype=np.float64)
    q_vel_hist = np.zeros((steps, dof), dtype=np.float64)
    u_torque_hist = np.zeros((steps, dof), dtype=np.float64)
    u_target_hist = np.zeros((steps, dof), dtype=np.float64)
    q_acc_hist = np.zeros((steps, dof), dtype=np.float64)

    q_cur = params.q_pos_init.copy()
    v_cur = params.q_vel_init.copy()

    # Keep excitation brisk yet well inside joint limits so trajectories explore smoothly
    u_amp = np.minimum(
        0.55 * params.max_torque,
        np.maximum(
            0.25 * params.max_torque,
            params.stiffness * 0.45 * q_half_span
            + (params.damping + params.viscous_friction) * 2.5
            + 2.0 * params.coulomb_friction
            + 2.5 * params.eff_inertia,
        ),
    )

    def _residual_cb(q_s: np.ndarray, v_s: np.ndarray, u_s: np.ndarray) -> np.ndarray:
        return compute_synthetic_unmodeled_residual(params, q_s, v_s, u_s)

    for step_idx in range(steps):
        t_now = float(timestamps[step_idx])
        # Multi-sine + gentle chirp envelope
        wave = (
            0.55 * np.sin(2.0 * math.pi * freqs_1 * t_now + phases_1)
            + 0.30 * np.cos(2.0 * math.pi * freqs_2 * t_now + phases_2)
            + 0.15 * np.sin(2.0 * math.pi * freqs_3 * t_now + phases_3)
        )
        # Soft centering term inside u_torque keeps asymmetric joints (e.g. HGR20 spine [0, 1.22])
        # moving smoothly away from hard stops while staying 100% captured inside u_torque.
        center_pull = (
            params.stiffness * q_center
            - 0.25 * u_amp * ((q_cur - q_center) / q_half_span)
        )
        u_cmd = np.clip(u_amp * wave + center_pull, -0.85 * params.max_torque, 0.85 * params.max_torque)
        u_tgt = np.zeros((dof,), dtype=np.float64)

        acc_phys = compute_analytical_acceleration(params, q_cur, v_cur, u_cmd, u_tgt)
        acc_res = _residual_cb(q_cur, v_cur, u_cmd)
        acc_true = np.clip(
            acc_phys + acc_res,
            -params.energy_clamp_max_acc,
            params.energy_clamp_max_acc,
        )

        q_pos_hist[step_idx] = q_cur
        q_vel_hist[step_idx] = v_cur
        u_torque_hist[step_idx] = u_cmd
        u_target_hist[step_idx] = u_tgt
        q_acc_hist[step_idx] = acc_true

        q_cur, v_cur, _ = step_dynamics(
            params,
            q_cur,
            v_cur,
            u_cmd,
            dt_step,
            u_target_pos=u_tgt,
            residual_fn=_residual_cb,
            alpha=1.0,
        )

    if noise_std > 0.0:
        q_acc_hist = q_acc_hist + rng.normal(0.0, noise_std, size=q_acc_hist.shape)

    dataset = TelemetryDataset(
        timestamps=timestamps,
        dt=dt_arr,
        q_pos=q_pos_hist,
        q_vel=q_vel_hist,
        u_torque=u_torque_hist,
        u_target_pos=u_target_hist,
        q_acc=q_acc_hist,
        q_acc_estimated=not include_q_acc,
        u_target_pos_provided=True,
        source_format="safetensors" if out_path.suffix.lower() == ".safetensors" else "csv",
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.suffix.lower() == ".safetensors":
        payload: dict[str, np.ndarray] = {
            "timestamp": timestamps.astype(np.float32),
            "dt": dt_arr.astype(np.float32),
            "q_pos": q_pos_hist.astype(np.float32),
            "q_vel": q_vel_hist.astype(np.float32),
            "u_torque": u_torque_hist.astype(np.float32),
            "u_target_pos": u_target_hist.astype(np.float32),
        }
        if include_q_acc:
            payload["q_acc"] = q_acc_hist.astype(np.float32)
        save_safetensors_numpy_file(
            payload,
            str(out_path),
            metadata={
                "generator": TRAINER_LABEL,
                "dof": str(dof),
                "preset": params.preset,
                "steps": str(steps),
            },
        )
    else:
        fieldnames = ["timestamp", "dt"]
        fieldnames += [f"q_pos_{i}" for i in range(dof)]
        fieldnames += [f"q_vel_{i}" for i in range(dof)]
        fieldnames += [f"u_torque_{i}" for i in range(dof)]
        fieldnames += [f"u_target_pos_{i}" for i in range(dof)]
        if include_q_acc:
            fieldnames += [f"q_acc_{i}" for i in range(dof)]

        with out_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(fieldnames)
            for t_idx in range(steps):
                row: list[str] = [
                    f"{timestamps[t_idx]:.9f}",
                    f"{dt_arr[t_idx]:.9f}",
                ]
                row += [f"{v:.9f}" for v in q_pos_hist[t_idx]]
                row += [f"{v:.9f}" for v in q_vel_hist[t_idx]]
                row += [f"{v:.9f}" for v in u_torque_hist[t_idx]]
                row += [f"{v:.9f}" for v in u_target_hist[t_idx]]
                if include_q_acc:
                    row += [f"{v:.9f}" for v in q_acc_hist[t_idx]]
                writer.writerow(row)

    return dataset


# ---------------------------------------------------------------------------
# Spectral-Norm-Bounded PyTorch Residual MLP
# ---------------------------------------------------------------------------


def compute_layer_spectral_limit(lipschitz_bound: float) -> float:
    """Compute per-layer operator 2-norm cap ``L_layer`` guaranteeing full MLP bound.

    Since ``f_NN_norm(z) = W3 * silu(W2 * silu(W1 * z + b1) + b2) + b3`` and
    ``Lip(silu) <= SILU_LIPSCHITZ``, clamping each ``||W_l||_2 <= L_layer`` where
    ``L_layer = (lipschitz_bound / SILU_LIPSCHITZ^2)^(1/3)`` guarantees BOTH:
      - ``||W_1||_2 * ||W_2||_2 * ||W_3||_2 <= lipschitz_bound``
      - ``SILU_LIPSCHITZ^2 * ||W_1||_2 * ||W_2||_2 * ||W_3||_2 <= lipschitz_bound``
    """
    if not math.isfinite(lipschitz_bound) or lipschitz_bound <= 0.0:
        raise ValueError(f"lipschitz_bound must be finite and > 0, got {lipschitz_bound!r}")
    return float((lipschitz_bound / (SILU_LIPSCHITZ ** 2)) ** (1.0 / 3.0))


class SpectralBoundedResidualMLP(nn.Module):
    """Compact ``[D_in -> 64 (SiLU) -> 64 (SiLU) -> D_out]`` NeuralFMU residual MLP."""

    def __init__(
        self,
        dof: int,
        input_mean: np.ndarray,
        input_std: np.ndarray,
        output_scale: np.ndarray,
        seed: int = 42,
    ) -> None:
        super().__init__()
        self.dof = int(dof)
        self.d_in = 3 * self.dof
        self.d_out = self.dof

        self.fc1 = nn.Linear(self.d_in, HIDDEN_DIM)
        self.fc2 = nn.Linear(HIDDEN_DIM, HIDDEN_DIM)
        self.fc3 = nn.Linear(HIDDEN_DIM, self.d_out)

        mean_t = torch.as_tensor(input_mean, dtype=torch.float32).reshape(self.d_in)
        std_t = torch.clamp(
            torch.as_tensor(input_std, dtype=torch.float32).reshape(self.d_in),
            min=MIN_INPUT_STD,
        )
        scale_t = torch.as_tensor(output_scale, dtype=torch.float32).reshape(self.d_out)
        scale_t = torch.where(scale_t > MIN_INPUT_STD, scale_t, torch.ones_like(scale_t))

        self.register_buffer("input_mean", mean_t)
        self.register_buffer("input_std", std_t)
        self.register_buffer("output_scale", scale_t)

        # Running power-iteration singular vectors for fast differentiable spectral estimation
        gen = torch.Generator().manual_seed(seed + 1337)
        for idx, layer in enumerate(self.linear_layers()):
            u_init = F.normalize(torch.randn(layer.weight.shape[0], generator=gen), dim=0, eps=1e-12)
            v_init = F.normalize(torch.randn(layer.weight.shape[1], generator=gen), dim=0, eps=1e-12)
            self.register_buffer(f"_spec_u_{idx}", u_init)
            self.register_buffer(f"_spec_v_{idx}", v_init)

        # Near-zero residual initialization for smooth Lyapunov-safe convergence
        nn.init.kaiming_uniform_(self.fc1.weight, a=math.sqrt(5))
        nn.init.zeros_(self.fc1.bias)
        nn.init.kaiming_uniform_(self.fc2.weight, a=math.sqrt(5))
        nn.init.zeros_(self.fc2.bias)
        nn.init.xavier_uniform_(self.fc3.weight, gain=0.1)
        nn.init.zeros_(self.fc3.bias)

    def linear_layers(self) -> tuple[nn.Linear, nn.Linear, nn.Linear]:
        return (self.fc1, self.fc2, self.fc3)

    def forward_normalized(self, z_norm: torch.Tensor) -> torch.Tensor:
        """Evaluate residual in output-normalized space (before multiplying by ``output_scale``)."""
        h1 = F.silu(self.fc1(z_norm))
        h2 = F.silu(self.fc2(h1))
        return self.fc3(h2)

    def forward(self, z: torch.Tensor) -> torch.Tensor:
        """Evaluate physical residual acceleration ``f_NN(z)`` matching Rust ``ode.rs``."""
        z_norm = (z - self.input_mean) / self.input_std
        return self.forward_normalized(z_norm) * self.output_scale

    def power_iteration_spectral_norms(self, n_iters: int = 3) -> list[torch.Tensor]:
        """Update power-iteration singular vectors and return differentiable ``sigma_l = u^T W v``."""
        sigmas: list[torch.Tensor] = []
        for idx, layer in enumerate(self.linear_layers()):
            weight = layer.weight
            u: torch.Tensor = getattr(self, f"_spec_u_{idx}")
            v: torch.Tensor = getattr(self, f"_spec_v_{idx}")
            with torch.no_grad():
                u_cur = u
                v_cur = v
                for _ in range(max(1, n_iters)):
                    v_next = torch.mv(weight.t(), u_cur)
                    v_norm = torch.linalg.vector_norm(v_next)
                    if float(v_norm.item()) > 1e-12:
                        v_cur = v_next / v_norm
                    u_next = torch.mv(weight, v_cur)
                    u_norm = torch.linalg.vector_norm(u_next)
                    if float(u_norm.item()) > 1e-12:
                        u_cur = u_next / u_norm
                u.copy_(u_cur)
                v.copy_(v_cur)
            sigma = torch.dot(u.detach(), torch.mv(weight, v.detach()))
            sigmas.append(sigma)
        return sigmas

    @torch.no_grad()
    def project_spectral_norms(
        self,
        layer_limit: float,
        *,
        exact_svd: bool = False,
        safety_factor: float = 0.9999,
    ) -> tuple[float, float, float]:
        """Hard-project every linear layer weight matrix onto ``||W_l||_2 <= layer_limit``."""
        cap = layer_limit * safety_factor
        norms: list[float] = []
        for idx, layer in enumerate(self.linear_layers()):
            weight = layer.weight
            if exact_svd:
                sigma = float(torch.linalg.svdvals(weight)[0].item())
            else:
                u: torch.Tensor = getattr(self, f"_spec_u_{idx}")
                v: torch.Tensor = getattr(self, f"_spec_v_{idx}")
                u_cur = u
                v_cur = v
                for _ in range(5):
                    v_next = torch.mv(weight.t(), u_cur)
                    v_norm = float(torch.linalg.vector_norm(v_next).item())
                    if v_norm > 1e-12:
                        v_cur = v_next / v_norm
                    u_next = torch.mv(weight, v_cur)
                    u_norm = float(torch.linalg.vector_norm(u_next).item())
                    if u_norm > 1e-12:
                        u_cur = u_next / u_norm
                u.copy_(u_cur)
                v.copy_(v_cur)
                sigma = float(torch.dot(u_cur, torch.mv(weight, v_cur)).item())

            if sigma > cap and sigma > 1e-12:
                weight.mul_(cap / sigma)
                sigma = cap
            norms.append(max(0.0, sigma))
        return (norms[0], norms[1], norms[2])

    @torch.no_grad()
    def exact_spectral_norms(self) -> tuple[float, float, float]:
        """Compute exact largest singular value ``||W_l||_2`` of every layer via SVD."""
        vals = [
            float(torch.linalg.svdvals(layer.weight.detach().to(dtype=torch.float64))[0].item())
            for layer in self.linear_layers()
        ]
        return (vals[0], vals[1], vals[2])

    def to_safetensors_bytes(self, spectral_bound: float | None = None) -> bytes:
        """Serialize model weights & metadata into canonical ``neural_residual.safetensors``."""
        exact_norms = self.exact_spectral_norms()
        achieved_bound = (
            (SILU_LIPSCHITZ ** 2) * exact_norms[0] * exact_norms[1] * exact_norms[2]
            if spectral_bound is None
            else float(spectral_bound)
        )

        tensors: dict[str, torch.Tensor] = {
            "fc1.weight": self.fc1.weight.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "fc1.bias": self.fc1.bias.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "fc2.weight": self.fc2.weight.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "fc2.bias": self.fc2.bias.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "fc3.weight": self.fc3.weight.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "fc3.bias": self.fc3.bias.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "input_mean": self.input_mean.detach().to(device="cpu", dtype=torch.float32).contiguous(),
            "input_std": torch.clamp(
                self.input_std.detach().to(device="cpu", dtype=torch.float32),
                min=MIN_INPUT_STD,
            ).contiguous(),
            "output_scale": self.output_scale.detach().to(device="cpu", dtype=torch.float32).contiguous(),
        }
        metadata: dict[str, str] = {
            "format": NEURAL_FORMAT_ID,
            "activation": "silu",
            "dof": str(self.dof),
            "d_in": str(self.d_in),
            "d_out": str(self.d_out),
            "spectral_bound": f"{achieved_bound:.6f}",
            "trainer": TRAINER_LABEL,
        }
        return save_safetensors_torch_bytes(tensors, metadata=metadata)


def evaluate_rollout_rmse(
    params: PhysicsParams,
    dataset: TelemetryDataset,
    model: SpectralBoundedResidualMLP,
) -> tuple[float, float, float, float]:
    """Compare 144 Hz open-loop RK4 rollout RMSE for pure analytical (``alpha=0``) vs hybrid (``alpha=1``)."""
    steps = dataset.steps
    dof = params.dof

    model.eval()

    @torch.no_grad()
    def _nn_residual(q_s: np.ndarray, v_s: np.ndarray, u_s: np.ndarray) -> np.ndarray:
        z_vec = np.concatenate([q_s, v_s, u_s], axis=0).astype(np.float32)
        z_t = torch.from_numpy(z_vec)
        return model(z_t).cpu().numpy().astype(np.float64)

    q_ana = np.zeros((steps, dof), dtype=np.float64)
    v_ana = np.zeros((steps, dof), dtype=np.float64)
    q_hyb = np.zeros((steps, dof), dtype=np.float64)
    v_hyb = np.zeros((steps, dof), dtype=np.float64)

    q_a = dataset.q_pos[0].copy()
    v_a = dataset.q_vel[0].copy()
    q_h = dataset.q_pos[0].copy()
    v_h = dataset.q_vel[0].copy()

    q_ana[0] = q_a
    v_ana[0] = v_a
    q_hyb[0] = q_h
    v_hyb[0] = v_h

    for t_idx in range(steps - 1):
        step_dt = float(dataset.dt[t_idx])
        u_cmd = dataset.u_torque[t_idx]
        u_tgt = dataset.u_target_pos[t_idx]

        q_a, v_a, _ = step_dynamics(
            params, q_a, v_a, u_cmd, step_dt, u_target_pos=u_tgt, residual_fn=None, alpha=0.0
        )
        q_h, v_h, _ = step_dynamics(
            params, q_h, v_h, u_cmd, step_dt, u_target_pos=u_tgt, residual_fn=_nn_residual, alpha=1.0
        )
        q_ana[t_idx + 1] = q_a
        v_ana[t_idx + 1] = v_a
        q_hyb[t_idx + 1] = q_h
        v_hyb[t_idx + 1] = v_h

    pos_rmse_ana = float(np.sqrt(np.mean((q_ana - dataset.q_pos) ** 2)))
    pos_rmse_hyb = float(np.sqrt(np.mean((q_hyb - dataset.q_pos) ** 2)))
    vel_rmse_ana = float(np.sqrt(np.mean((v_ana - dataset.q_vel) ** 2)))
    vel_rmse_hyb = float(np.sqrt(np.mean((v_hyb - dataset.q_vel) ** 2)))
    return pos_rmse_ana, pos_rmse_hyb, vel_rmse_ana, vel_rmse_hyb


def train_residual_mlp(
    params: PhysicsParams,
    dataset: TelemetryDataset,
    *,
    epochs: int = 200,
    lr: float = 3e-3,
    lipschitz_bound: float = 8.0,
    batch_size: int = 64,
    val_fraction: float = 0.2,
    spec_reg_weight: float = 0.05,
    seed: int = 42,
) -> tuple[SpectralBoundedResidualMLP, TrainingMetrics]:
    """Train Gemmai's Lipschitz-bounded NeuralFMU residual MLP on empirical sim-to-real residuals."""
    if epochs < 1:
        raise ValueError(f"epochs must be >= 1, got {epochs}")
    if lr <= 0.0:
        raise ValueError(f"lr must be > 0, got {lr}")

    torch.manual_seed(seed)
    np.random.seed(seed)

    r_target_np = compute_empirical_residual(params, dataset)  # [T, dof]
    z_all_np = np.concatenate(
        [dataset.q_pos, dataset.q_vel, dataset.u_torque], axis=1
    ).astype(np.float64)  # [T, 3*dof]

    total_samples = z_all_np.shape[0]
    if total_samples < 4:
        raise ValueError(f"Need at least 4 telemetry samples to train, got {total_samples}")

    rng = np.random.default_rng(seed)
    perm = rng.permutation(total_samples)
    n_val = max(1, min(total_samples - 2, int(round(total_samples * val_fraction))))
    val_idx = perm[:n_val]
    train_idx = perm[n_val:]

    # Fit normalization strictly on training split
    z_train_np = z_all_np[train_idx]
    r_train_np = r_target_np[train_idx]

    input_mean = np.mean(z_train_np, axis=0)
    input_std = np.maximum(np.std(z_train_np, axis=0), MIN_INPUT_STD)
    raw_out_std = np.std(r_train_np, axis=0)
    output_scale = np.where(raw_out_std > MIN_INPUT_STD, raw_out_std, 1.0)

    model = SpectralBoundedResidualMLP(
        dof=params.dof,
        input_mean=input_mean,
        input_std=input_std,
        output_scale=output_scale,
        seed=seed,
    )

    layer_limit = compute_layer_spectral_limit(lipschitz_bound)
    model.project_spectral_norms(layer_limit, exact_svd=True)

    z_train = torch.from_numpy(z_train_np.astype(np.float32))
    r_train = torch.from_numpy(r_train_np.astype(np.float32))
    z_val = torch.from_numpy(z_all_np[val_idx].astype(np.float32))
    r_val = torch.from_numpy(r_target_np[val_idx].astype(np.float32))

    z_train_norm = (z_train - model.input_mean) / model.input_std
    r_train_norm = r_train / model.output_scale
    z_val_norm = (z_val - model.input_mean) / model.input_std

    # Zero-residual analytical baseline MSE on validation split
    baseline_val_mse = float(torch.mean(r_val ** 2).item())

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-5)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, epochs), eta_min=lr * 0.02
    )

    eff_batch = max(1, min(batch_size, z_train.shape[0]))
    batch_gen = torch.Generator().manual_seed(seed + 7)

    best_val_mse = float("inf")
    best_epoch = 0
    best_state: dict[str, torch.Tensor] = {
        k: v.detach().clone() for k, v in model.state_dict().items()
    }

    for epoch in range(1, epochs + 1):
        model.train()
        order = torch.randperm(z_train.shape[0], generator=batch_gen)

        for start in range(0, z_train.shape[0], eff_batch):
            idx = order[start : start + eff_batch]
            optimizer.zero_grad(set_to_none=True)

            pred_norm = model.forward_normalized(z_train_norm[idx])
            mse_loss = F.mse_loss(pred_norm, r_train_norm[idx])

            sigmas = model.power_iteration_spectral_norms(n_iters=3)
            spec_pen = torch.stack(
                [F.relu(sigma - 0.95 * layer_limit) ** 2 for sigma in sigmas]
            ).sum()
            total_loss = mse_loss + spec_reg_weight * spec_pen
            total_loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=5.0)
            optimizer.step()

            model.project_spectral_norms(layer_limit, exact_svd=False)

        scheduler.step()

        # Periodically enforce exact SVD projection so power iteration never drifts
        if epoch % 10 == 0 or epoch == epochs:
            model.project_spectral_norms(layer_limit, exact_svd=True)

        model.eval()
        with torch.no_grad():
            val_pred = model.forward_normalized(z_val_norm) * model.output_scale
            val_mse = float(F.mse_loss(val_pred, r_val).item())
            if val_mse < best_val_mse:
                best_val_mse = val_mse
                best_epoch = epoch
                best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}

    # Restore best validation checkpoint and apply exact float32-safe SVD spectral clamp
    model.load_state_dict(best_state)
    model.project_spectral_norms(layer_limit, exact_svd=True, safety_factor=0.9999)
    model.eval()

    with torch.no_grad():
        final_train_mse = float(F.mse_loss(model(z_train), r_train).item())
        final_val_mse = float(F.mse_loss(model(z_val), r_val).item())

    exact_norms = model.exact_spectral_norms()
    weight_prod = exact_norms[0] * exact_norms[1] * exact_norms[2]
    achieved_bound = (SILU_LIPSCHITZ ** 2) * weight_prod

    min_in_std = float(torch.min(model.input_std).item())
    max_out_scale = float(torch.max(torch.abs(model.output_scale)).item())
    physical_lip = achieved_bound * max_out_scale / max(min_in_std, MIN_INPUT_STD)

    if baseline_val_mse > 1e-12:
        reduction_pct = (1.0 - final_val_mse / baseline_val_mse) * 100.0
    else:
        reduction_pct = 100.0 if final_val_mse <= 1e-12 else 0.0

    pos_ana, pos_hyb, vel_ana, vel_hyb = evaluate_rollout_rmse(params, dataset, model)

    metrics = TrainingMetrics(
        dof=params.dof,
        d_in=3 * params.dof,
        d_out=params.dof,
        steps_total=total_samples,
        train_samples=int(train_idx.size),
        val_samples=int(val_idx.size),
        epochs=epochs,
        best_epoch=best_epoch,
        baseline_val_mse=baseline_val_mse,
        train_mse=final_train_mse,
        val_mse=final_val_mse,
        val_mse_reduction_pct=reduction_pct,
        rollout_pos_rmse_analytical=pos_ana,
        rollout_pos_rmse_hybrid=pos_hyb,
        rollout_vel_rmse_analytical=vel_ana,
        rollout_vel_rmse_hybrid=vel_hyb,
        lipschitz_bound_target=lipschitz_bound,
        layer_spectral_limit=layer_limit,
        layer_spectral_norms=exact_norms,
        weight_spectral_product=weight_prod,
        spectral_bound_achieved=achieved_bound,
        physical_lipschitz_estimate=physical_lip,
    )
    return model, metrics


# ---------------------------------------------------------------------------
# FMI 3.0 XML, SemVer, Safetensors & Strict ZIP Validation / Repacking
# ---------------------------------------------------------------------------


def increment_semver(version_str: str | None) -> str:
    """Increment the SemVer patch digit (e.g. ``1.0.0 -> 1.0.1``, ``2.3.9 -> 2.3.10``)."""
    if not version_str or not version_str.strip():
        return "1.0.1"
    cleaned = version_str.strip()
    match = re.match(r"^v?(\d+)\.(\d+)\.(\d+)(.*)$", cleaned)
    if match:
        major, minor, patch, suffix = match.groups()
        return f"{int(major)}.{int(minor)}.{int(patch) + 1}{suffix}"
    match_two = re.match(r"^v?(\d+)\.(\d+)$", cleaned)
    if match_two:
        major, minor = match_two.groups()
        return f"{int(major)}.{int(minor)}.1"
    match_one = re.match(r"^v?(\d+)$", cleaned)
    if match_one:
        return f"{int(match_one.group(1))}.0.1"
    return "1.0.1"


def _local_tag(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1]
    return tag


def _register_xml_namespaces(xml_text: str) -> None:
    """Register declared namespaces from raw XML so ElementTree avoids ``ns0:`` mangling."""
    for prefix, uri in re.findall(r'xmlns(?::([A-Za-z0-9_.-]+))?="([^"]+)"', xml_text):
        ET.register_namespace(prefix or "", uri)
    for prefix, uri in re.findall(r"xmlns(?::([A-Za-z0-9_.-]+))?='([^']+)'", xml_text):
        ET.register_namespace(prefix or "", uri)


def extract_model_identifier(root: ET.Element) -> str:
    """Extract ``CoSimulation/@modelIdentifier`` from parsed ``modelDescription.xml``."""
    for child in root:
        if _local_tag(child.tag) == "CoSimulation":
            mid = child.get("modelIdentifier", "").strip()
            if mid:
                return mid
    raise ValueError("modelDescription.xml missing <CoSimulation modelIdentifier='...'/>")


def update_model_description_xml(xml_bytes: bytes) -> tuple[bytes, str, str, str, str]:
    """Parse ``modelDescription.xml``, increment SemVer ``version``, update timestamp, preserve tool.

    Returns ``(updated_xml_bytes, old_version, new_version, generation_tool, generation_date)``.
    """
    xml_text = xml_bytes.decode("utf-8")
    _register_xml_namespaces(xml_text)
    root = ET.fromstring(xml_bytes)

    if _local_tag(root.tag) != "fmiModelDescription":
        raise ValueError(
            f"Expected root element <fmiModelDescription>, found <{root.tag}>"
        )

    old_version = root.get("version", "1.0.0")
    new_version = increment_semver(old_version)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    existing_tool = (root.get("generationTool") or "").strip()
    generation_tool = existing_tool if existing_tool else DEFAULT_GENERATION_TOOL

    root.set("version", new_version)
    root.set("generationDateAndTime", now_iso)
    root.set("generationTool", generation_tool)

    body_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=False)
    updated_bytes = b'<?xml version="1.0" encoding="UTF-8"?>\n' + body_bytes + b"\n"
    return updated_bytes, old_version, new_version, generation_tool, now_iso


def read_safetensors_metadata_from_bytes(raw: bytes) -> dict[str, str]:
    """Read ``__metadata__`` directly from a safetensors binary payload without temp files."""
    if len(raw) < 8:
        raise ValueError("Safetensors buffer too short (< 8 bytes)")
    header_len = struct.unpack_from("<Q", raw, 0)[0]
    if 8 + header_len > len(raw):
        raise ValueError(
            f"Safetensors header length {header_len} exceeds buffer size {len(raw)}"
        )
    header_obj = json.loads(raw[8 : 8 + header_len].decode("utf-8"))
    meta = header_obj.get("__metadata__", {})
    if not isinstance(meta, dict):
        return {}
    return {str(k): str(v) for k, v in meta.items()}


def validate_neural_residual_safetensors_bytes(
    raw: bytes,
    expected_dof: int,
) -> tuple[dict[str, str], list[str]]:
    """Validate canonical tensor names, float32 dtypes, shapes, clamps, and metadata."""
    errors: list[str] = []
    meta: dict[str, str] = {}
    try:
        meta = read_safetensors_metadata_from_bytes(raw)
        tensors = load_safetensors_numpy_bytes(raw)
    except Exception as exc:
        return {}, [f"Failed to parse resources/neural_residual.safetensors: {exc}"]

    d_in = 3 * expected_dof
    expected_shapes = {
        "fc1.weight": (HIDDEN_DIM, d_in),
        "fc1.bias": (HIDDEN_DIM,),
        "fc2.weight": (HIDDEN_DIM, HIDDEN_DIM),
        "fc2.bias": (HIDDEN_DIM,),
        "fc3.weight": (expected_dof, HIDDEN_DIM),
        "fc3.bias": (expected_dof,),
        "input_mean": (d_in,),
        "input_std": (d_in,),
        "output_scale": (expected_dof,),
    }

    for key, shape in expected_shapes.items():
        if key not in tensors:
            errors.append(f"Missing neural_residual tensor '{key}'")
            continue
        arr = tensors[key]
        if arr.dtype != np.float32:
            errors.append(f"Tensor '{key}' dtype is {arr.dtype}, expected float32")
        if tuple(arr.shape) != shape:
            errors.append(f"Tensor '{key}' shape is {tuple(arr.shape)}, expected {shape}")
        if not np.all(np.isfinite(arr)):
            errors.append(f"Tensor '{key}' contains NaN or Inf")

    if "input_std" in tensors and tensors["input_std"].size > 0:
        min_std = float(np.min(tensors["input_std"]))
        if min_std < MIN_INPUT_STD * (1.0 - 1e-4):
            errors.append(f"input_std has entry {min_std:.6e} < {MIN_INPUT_STD:.1e}")

    if meta.get("format") != NEURAL_FORMAT_ID:
        errors.append(
            f"Metadata 'format' is {meta.get('format')!r}, expected {NEURAL_FORMAT_ID!r}"
        )
    if meta.get("activation") != "silu":
        errors.append(f"Metadata 'activation' is {meta.get('activation')!r}, expected 'silu'")
    if meta.get("dof") != str(expected_dof):
        errors.append(f"Metadata 'dof' is {meta.get('dof')!r}, expected '{expected_dof}'")
    if meta.get("d_in") != str(d_in):
        errors.append(f"Metadata 'd_in' is {meta.get('d_in')!r}, expected '{d_in}'")
    if meta.get("d_out") != str(expected_dof):
        errors.append(f"Metadata 'd_out' is {meta.get('d_out')!r}, expected '{expected_dof}'")

    return meta, errors


def read_physics_params_from_fmu(fmu_path: Path) -> PhysicsParams:
    """Extract and parse ``resources/physics_params.json`` from an FMI 3.0 ``.fmu`` archive."""
    with zipfile.ZipFile(fmu_path, "r") as zf:
        if "resources/physics_params.json" not in zf.namelist():
            raise ValueError(
                f"FMU '{fmu_path}' is missing canonical root entry 'resources/physics_params.json'"
            )
        raw = json.loads(zf.read("resources/physics_params.json").decode("utf-8"))
    return PhysicsParams.from_dict(raw)


def validate_fmu_zip(fmu_source: Path | bytes) -> FmuValidationReport:
    """Strictly validate FMI 3.0 + FMI-LS-WASM ZIP layout, XML header, physics params & weights."""
    errors: list[str] = []
    model_identifier = ""
    model_name = ""
    fmi_version = ""
    version = ""
    generation_tool = ""
    generation_date = ""
    dof = 0
    neural_meta: dict[str, str] = {}
    entry_paths: tuple[str, ...] = ()

    source_obj: Any = io.BytesIO(fmu_source) if isinstance(fmu_source, (bytes, bytearray)) else fmu_source
    try:
        with zipfile.ZipFile(source_obj, "r") as zf:
            names = [info.filename for info in zf.infolist() if not info.is_dir()]
            entry_paths = tuple(names)
            name_set = set(names)

            for name in names:
                if "\\" in name:
                    errors.append(f"ZIP entry contains backslash: '{name}'")
                if name.startswith("./") or name.startswith("/"):
                    errors.append(f"ZIP entry has forbidden leading prefix: '{name}'")
                if ".." in name.split("/"):
                    errors.append(f"ZIP entry contains path traversal '..': '{name}'")

            if "modelDescription.xml" not in name_set:
                errors.append("Missing root entry 'modelDescription.xml' (no wrapper folder allowed)")
            else:
                try:
                    xml_bytes = zf.read("modelDescription.xml")
                    root = ET.fromstring(xml_bytes)
                    if _local_tag(root.tag) != "fmiModelDescription":
                        errors.append(f"Unexpected root XML element <{root.tag}>")
                    fmi_version = root.get("fmiVersion", "")
                    if fmi_version != "3.0":
                        errors.append(f"Expected fmiVersion='3.0', got {fmi_version!r}")
                    model_name = root.get("modelName", "")
                    version = root.get("version", "")
                    generation_tool = root.get("generationTool", "")
                    generation_date = root.get("generationDateAndTime", "")
                    model_identifier = extract_model_identifier(root)
                except Exception as exc:
                    errors.append(f"Failed to parse modelDescription.xml: {exc}")

            required_entries = [
                "modelDescription.xml",
                FMI_LS_WASM_MANIFEST_PATH,
                "resources/meraki_recipe.json",
                "resources/physics_params.json",
                "resources/neural_residual.safetensors",
            ]
            if model_identifier:
                required_entries.append(f"binaries/wasm32-wasip2/{model_identifier}.wasm")
                required_entries.append(f"resources/{model_identifier}.glb")

            for req in required_entries:
                if req not in name_set:
                    errors.append(f"Missing canonical FMI 3.0 + FMI-LS-WASM entry '{req}'")

            if "resources/physics_params.json" in name_set:
                try:
                    params = PhysicsParams.from_dict(
                        json.loads(zf.read("resources/physics_params.json").decode("utf-8"))
                    )
                    dof = params.dof
                except Exception as exc:
                    errors.append(f"Invalid resources/physics_params.json: {exc}")

            if "resources/neural_residual.safetensors" in name_set and dof >= 1:
                neural_meta, st_errors = validate_neural_residual_safetensors_bytes(
                    zf.read("resources/neural_residual.safetensors"), dof
                )
                errors.extend(st_errors)
    except zipfile.BadZipFile as exc:
        errors.append(f"Corrupt ZIP archive: {exc}")

    return FmuValidationReport(
        valid=len(errors) == 0,
        model_identifier=model_identifier,
        model_name=model_name,
        fmi_version=fmi_version,
        version=version,
        generation_tool=generation_tool,
        generation_date_and_time=generation_date,
        dof=dof,
        entry_paths=entry_paths,
        neural_metadata=neural_meta,
        errors=tuple(errors),
    )


def validate_with_fmpy(fmu_path: Path) -> FmpyValidationResult:
    """Optional ``fmpy`` validation hook; skips cleanly when ``fmpy`` is not installed."""
    try:
        import fmpy  # type: ignore[import-not-found]
        from fmpy.validation import validate_fmu as fmpy_validate_fmu  # type: ignore[import-not-found]
    except ImportError:
        return FmpyValidationResult(
            available=False,
            skipped=True,
            passed=None,
            messages=(),
            summary="fmpy not installed; skipped optional FMPy validation (strict built-in FMI 3.0 validator active)",
        )

    messages: list[str] = []
    xml_ok = True
    try:
        problems = fmpy_validate_fmu(str(fmu_path))
        if problems:
            messages.extend(str(p) for p in problems)
    except Exception as exc:
        messages.append(f"fmpy.validation.validate_fmu raised: {exc}")
        xml_ok = False

    try:
        fmpy.read_model_description(str(fmu_path), validate=True)
    except Exception as exc:
        messages.append(f"fmpy.read_model_description(validate=True) raised: {exc}")
        xml_ok = False

    # FMI-LS-WASM archives intentionally ship wasm32-wasip2 rather than native win64/linux64 binaries.
    # Distinguish fatal XML/schema issues from platform-binary notices cleanly.
    blocking = [
        msg
        for msg in messages
        if not any(
            benign in msg.lower()
            for benign in ("binary", "platform", "shared library", "wasm", "no binaries")
        )
    ]
    passed = xml_ok and len(blocking) == 0
    fmpy_ver = getattr(fmpy, "__version__", "unknown")
    if passed:
        note = f" ({len(messages)} non-blocking WASM platform note(s))" if messages else ""
        summary = f"fmpy {fmpy_ver} validation PASSED{note}"
    else:
        summary = f"fmpy {fmpy_ver} validation reported {len(blocking)} schema error(s)"

    return FmpyValidationResult(
        available=True,
        skipped=False,
        passed=passed,
        messages=tuple(messages),
        summary=summary,
    )


def _normalize_zip_entry_path(raw_path: str) -> str:
    """Enforce strict FMI 3.0 forward-slash root entry paths with zero ``./`` prefixes."""
    normalized = raw_path.replace("\\", "/")
    while normalized.startswith("./"):
        normalized = normalized[2:]
    normalized = normalized.lstrip("/")
    if not normalized or ".." in normalized.split("/"):
        raise ValueError(f"Refusing invalid FMI ZIP entry path: {raw_path!r}")
    return normalized


def repack_fmu_with_residual(
    input_fmu_path: Path,
    output_fmu_path: Path,
    safetensors_bytes: bytes,
    *,
    run_fmpy: bool = True,
) -> RepackResult:
    """Inject trained ``neural_residual.safetensors``, bump SemVer XML ``version``, and repack ``.fmu``."""
    with zipfile.ZipFile(input_fmu_path, "r") as zin:
        entries: dict[str, bytes] = {}
        for info in zin.infolist():
            if info.is_dir():
                continue
            clean_name = _normalize_zip_entry_path(info.filename)
            entries[clean_name] = zin.read(info.filename)

    if "modelDescription.xml" not in entries:
        raise ValueError(
            f"Input FMU '{input_fmu_path}' is missing root 'modelDescription.xml'"
        )

    updated_xml, old_ver, new_ver, gen_tool, gen_date = update_model_description_xml(
        entries["modelDescription.xml"]
    )
    model_identifier = extract_model_identifier(ET.fromstring(updated_xml))

    entries["modelDescription.xml"] = updated_xml
    entries["resources/neural_residual.safetensors"] = safetensors_bytes

    # Deterministic canonical entry order (modelDescription.xml first at archive root)
    canonical_order = [
        "modelDescription.xml",
        FMI_LS_WASM_MANIFEST_PATH,
        f"binaries/wasm32-wasip2/{model_identifier}.wasm",
        "resources/meraki_recipe.json",
        f"resources/{model_identifier}.glb",
        "resources/physics_params.json",
        "resources/neural_residual.safetensors",
    ]
    ordered_keys = [k for k in canonical_order if k in entries]
    ordered_keys += sorted(k for k in entries if k not in set(ordered_keys))

    output_fmu_path.parent.mkdir(parents=True, exist_ok=True)
    # Atomic write via temporary sibling so in-place (--out == --fmu) updates never corrupt source
    fd, tmp_name = tempfile.mkstemp(
        prefix=".gemmai_fmu_tmp_", suffix=".fmu", dir=str(output_fmu_path.parent)
    )
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
            for key in ordered_keys:
                zout.writestr(key, entries[key])
        os.replace(tmp_path, output_fmu_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise

    validation = validate_fmu_zip(output_fmu_path)
    if not validation.valid:
        raise ValueError(
            "Repacked FMU failed strict FMI 3.0 + FMI-LS-WASM validation: "
            + "; ".join(validation.errors)
        )

    fmpy_result = (
        validate_with_fmpy(output_fmu_path)
        if run_fmpy
        else FmpyValidationResult(
            available=False,
            skipped=True,
            passed=None,
            messages=(),
            summary="fmpy validation disabled",
        )
    )

    return RepackResult(
        output_path=output_fmu_path,
        model_identifier=model_identifier,
        old_version=old_ver,
        new_version=new_ver,
        generation_tool=gen_tool,
        generation_date_and_time=gen_date,
        entry_paths=tuple(ordered_keys),
        validation=validation,
        fmpy_validation=fmpy_result,
    )


# ---------------------------------------------------------------------------
# High-Level Orchestration & CLI Entrypoint
# ---------------------------------------------------------------------------


def train_and_repack_fmu(
    fmu_path: Path,
    telemetry_path: Path,
    out_path: Path,
    *,
    epochs: int = 200,
    lr: float = 3e-3,
    lipschitz_bound: float = 8.0,
    batch_size: int = 64,
    seed: int = 42,
    strict_fmpy: bool = False,
) -> tuple[TrainingMetrics, RepackResult]:
    """Full pipeline: read ``.fmu`` -> load telemetry -> train MLP -> repack & validate ``.fmu``."""
    params = read_physics_params_from_fmu(fmu_path)
    dataset = load_telemetry(telemetry_path, params)
    model, metrics = train_residual_mlp(
        params,
        dataset,
        epochs=epochs,
        lr=lr,
        lipschitz_bound=lipschitz_bound,
        batch_size=batch_size,
        seed=seed,
    )
    safetensors_bytes = model.to_safetensors_bytes(spectral_bound=metrics.spectral_bound_achieved)
    # Cross-verify safetensors roundtrip with torch loader before repacking
    loaded_torch = load_safetensors_torch_bytes(safetensors_bytes)
    for req_key in REQUIRED_NEURAL_TENSOR_KEYS:
        if req_key not in loaded_torch or loaded_torch[req_key].dtype != torch.float32:
            raise RuntimeError(f"Safetensors self-check failed for tensor '{req_key}'")

    repack = repack_fmu_with_residual(
        fmu_path,
        out_path,
        safetensors_bytes,
        run_fmpy=True,
    )
    if strict_fmpy and repack.fmpy_validation.available and repack.fmpy_validation.passed is False:
        raise RuntimeError(
            "FMPy schema validation failed: " + "; ".join(repack.fmpy_validation.messages)
        )
    return metrics, repack


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="gemmai_neural_fmu_trainer.py",
        description=(
            "Gemmai ∞ Sim-to-Real NeuralFMU Residual Trainer (FMI 3.0 + FMI-LS-WASM). "
            "Trains a spectral-norm-bounded residual MLP on SocketCAN / MuJoCo telemetry "
            "and repacks an updated SemVer-bumped .fmu archive."
        ),
    )
    parser.add_argument(
        "--fmu",
        type=Path,
        required=True,
        help="Path to input FMI 3.0 + FMI-LS-WASM .fmu archive.",
    )
    parser.add_argument(
        "--telemetry",
        type=Path,
        default=None,
        help="Path to recorded telemetry (.csv or .safetensors).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Path to write the trained & SemVer-incremented output .fmu archive.",
    )
    parser.add_argument(
        "--generate-synthetic-telemetry",
        type=Path,
        default=None,
        dest="generate_synthetic_telemetry",
        help=(
            "Generate deterministic synthetic SocketCAN/MuJoCo telemetry (.csv or .safetensors) "
            "with Stribeck/Coulomb friction, HGR20 drag-chain resistance, and thermal drift."
        ),
    )
    parser.add_argument(
        "--steps",
        type=int,
        default=400,
        help="Number of simulation steps for --generate-synthetic-telemetry (default: 400).",
    )
    parser.add_argument(
        "--noise-std",
        type=float,
        default=0.0,
        help="Optional Gaussian acceleration noise std for synthetic telemetry (default: 0.0).",
    )
    parser.add_argument(
        "--epochs",
        type=int,
        default=200,
        help="PyTorch training epochs (default: 200).",
    )
    parser.add_argument(
        "--lr",
        type=float,
        default=3e-3,
        help="AdamW initial learning rate (default: 3e-3).",
    )
    parser.add_argument(
        "--lipschitz-bound",
        type=float,
        default=8.0,
        help="Global Lipschitz composition upper bound L_total (default: 8.0).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=64,
        help="Mini-batch size for PyTorch optimization (default: 64).",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Deterministic random seed (default: 42).",
    )
    parser.add_argument(
        "--validate-fmpy",
        action="store_true",
        help="Enforce strict failure if optional fmpy is installed and reports schema errors.",
    )
    parser.add_argument(
        "--json-report",
        type=Path,
        default=None,
        help="Optional path to save structured JSON training & validation metrics.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if not args.fmu.exists():
        parser.error(f"Input FMU not found: {args.fmu}")

    telemetry_path: Path | None = args.telemetry

    if args.generate_synthetic_telemetry is not None:
        params = read_physics_params_from_fmu(args.fmu)
        synth_ds = generate_synthetic_telemetry(
            params,
            args.generate_synthetic_telemetry,
            steps=args.steps,
            seed=args.seed,
            noise_std=args.noise_std,
        )
        print(
            f"[Gemmai NeuralFMU] Generated synthetic telemetry: {args.generate_synthetic_telemetry} "
            f"(dof={synth_ds.dof}, steps={synth_ds.steps}, dt={params.fixed_internal_step_size:.9f}s, "
            f"format={synth_ds.source_format})"
        )
        if args.out is None:
            return 0
        if telemetry_path is None:
            telemetry_path = args.generate_synthetic_telemetry

    if telemetry_path is None or args.out is None:
        parser.error(
            "Training mode requires --fmu, --telemetry, and --out "
            "(or pass --generate-synthetic-telemetry with --fmu)."
        )

    metrics, repack = train_and_repack_fmu(
        args.fmu,
        telemetry_path,
        args.out,
        epochs=args.epochs,
        lr=args.lr,
        lipschitz_bound=args.lipschitz_bound,
        batch_size=args.batch_size,
        seed=args.seed,
        strict_fmpy=bool(args.validate_fmpy),
    )

    print(
        f"[Gemmai NeuralFMU] Trained '{repack.model_identifier}' "
        f"(dof={metrics.dof}, version {repack.old_version} -> {repack.new_version})"
    )
    print(
        f"  MSE       : baseline_val={metrics.baseline_val_mse:.6f}, "
        f"train={metrics.train_mse:.6f}, val={metrics.val_mse:.6f} "
        f"(drop={metrics.val_mse_reduction_pct:.2f}%, best_epoch={metrics.best_epoch}/{metrics.epochs})"
    )
    print(
        f"  Rollout   : pos_rmse {metrics.rollout_pos_rmse_analytical:.6f} -> "
        f"{metrics.rollout_pos_rmse_hybrid:.6f} | "
        f"vel_rmse {metrics.rollout_vel_rmse_analytical:.6f} -> "
        f"{metrics.rollout_vel_rmse_hybrid:.6f}"
    )
    print(
        f"  Lipschitz : layer_norms={[round(x, 4) for x in metrics.layer_spectral_norms]} "
        f"(limit={metrics.layer_spectral_limit:.4f}), "
        f"L_total={metrics.spectral_bound_achieved:.4f} <= {metrics.lipschitz_bound_target:.4f}"
    )
    print(f"  ZIP Check : valid={repack.validation.valid} ({len(repack.entry_paths)} entries)")
    print(f"  FMPy Hook : {repack.fmpy_validation.summary}")
    print(f"  Output    : {repack.output_path}")

    if args.json_report is not None:
        report_payload = {
            "metrics": asdict(metrics),
            "repack": {
                "output_path": str(repack.output_path),
                "model_identifier": repack.model_identifier,
                "old_version": repack.old_version,
                "new_version": repack.new_version,
                "generation_tool": repack.generation_tool,
                "generation_date_and_time": repack.generation_date_and_time,
                "entry_paths": list(repack.entry_paths),
                "validation_valid": repack.validation.valid,
                "fmpy_validation": asdict(repack.fmpy_validation),
            },
        }
        args.json_report.parent.mkdir(parents=True, exist_ok=True)
        args.json_report.write_text(json.dumps(report_payload, indent=2), encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
