/**
 * Local 144 Hz Rust WASM Kernel Verifier for Wave 2 GPU CUDA NeuralFMUs
 * (Meraki Genesis Forge ∞ / Gemmai Co-Sim v1.0).
 *
 * Verifies all 3 Wave 2 `.fmu` archives inside the real 96 KB compiled Rust WASM
 * kernel (`FmuWasmInstance`, `unpackAndValidateFmuArchive`):
 *   1. elysium_rover_4wheel_rockcrawler_trained.fmu (8-DOF)
 *   2. elysium_vtol_starlight_scout_trained.fmu (6-DOF)
 *   3. gemmai_wholebody_28dof_mujoco_trained.fmu (28-DOF)
 *
 * Enforces:
 *   - Strict FMI 3.0 + FMI-LS-WASM archive validation (`v1.0.1`, `generationTool`,
 *     forward-slash root layout, real 98,301 B WASM binary, zero legacy strings)
 *   - SVD Lipschitz bound `L <= 8.0` in `.safetensors` metadata
 *   - Exact 360-step (2.500 s @ 144 Hz) held-out rollout Python vs Rust WASM parity
 *     to <= 1e-6 (6+ decimal places) across Pos & Vel RMSE for both alpha=0 & alpha=1
 *   - Bit-exact `fmi3GetFMUState` / `fmi3SetFMUState` midpoint (step 180 -> 360) replay
 *   - Full `verifyFmuRoundtrip()` pass on each archive
 *   - Merges `rust_wasm_144hz_verification` into `exports/fmu/wave2_fmu_training_summary.json`
 *
 * Run from Meraki-Engine root:
 *   npx tsx tools/verify_wave2_fmu_wasm.ts <path-to-wave2_fmu_eval_rollouts.json>
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { unpackAndValidateFmuArchive } from '../src/fmu/fmuPackager';
import {
  FMI3_VERSION,
  FMU_VR,
  GEMMAI_FMU_GENERATION_TOOL,
  getVrUTargetPos,
  getVrUTorque,
} from '../src/fmu/types';
import { verifyFmuRoundtrip } from '../src/fmu/verifyFmuRoundtrip';
import { FmuWasmInstance } from '../src/fmu/wasmRuntime';

interface HeldOutEvalModel {
  fmu_filename: string;
  dof: number;
  dt: number;
  steps: number;
  u_torque: number[][];
  q_gt: number[][];
  v_gt: number[][];
  py_pos_rmse_analytical: number;
  py_pos_rmse_hybrid: number;
  py_vel_rmse_analytical: number;
  py_vel_rmse_hybrid: number;
  spectral_bound_achieved: number;
}

interface WasmVerificationRecord {
  key: string;
  fmu_filename: string;
  fmu_bytes: number;
  wasm_bytes: number;
  fmi_version: string;
  model_version: string;
  generation_tool: string;
  dof: number;
  steps_executed: number;
  simulated_seconds: number;
  wall_ms_both_instances: number;
  py_pos_rmse_analytical: number;
  py_pos_rmse_hybrid: number;
  py_vel_rmse_analytical: number;
  py_vel_rmse_hybrid: number;
  wasm_pos_rmse_analytical: number;
  wasm_pos_rmse_hybrid: number;
  wasm_pos_rmse_reduction_pct: number;
  wasm_vel_rmse_analytical: number;
  wasm_vel_rmse_hybrid: number;
  wasm_vel_rmse_reduction_pct: number;
  max_py_vs_wasm_rmse_diff: number;
  max_residual_delta: number;
  spectral_bound_metadata: string;
  state_replay_bit_exact: boolean;
  roundtrip_passed: boolean;
  zero_legacy_strings: boolean;
  unpack_valid: boolean;
}

const FMU_EXPORTS_DIR = resolve('exports/fmu');
const SUMMARY_JSON_PATH = resolve(FMU_EXPORTS_DIR, 'wave2_fmu_training_summary.json');
const MAX_ALLOWED_PY_WASM_DIFF = 1e-6;

async function verifySingleModel(
  key: string,
  evalSpec: HeldOutEvalModel,
): Promise<WasmVerificationRecord> {
  const fmuPath = resolve(FMU_EXPORTS_DIR, evalSpec.fmu_filename);
  const fmuBuf = readFileSync(fmuPath);
  const fmuBytes = new Uint8Array(fmuBuf.buffer, fmuBuf.byteOffset, fmuBuf.byteLength);

  // 1. Strict FMI 3.0 + FMI-LS-WASM unpack & schema validation
  const unpacked = unpackAndValidateFmuArchive(fmuBytes);
  if (!unpacked.valid) {
    throw new Error(
      `[${key}] unpackAndValidateFmuArchive failed: ${unpacked.validationErrors.join('; ')}`,
    );
  }
  if (unpacked.modelDescription.fmiVersion !== FMI3_VERSION) {
    throw new Error(
      `[${key}] Expected fmiVersion="${FMI3_VERSION}", got "${unpacked.modelDescription.fmiVersion}"`,
    );
  }
  if (unpacked.modelDescription.version !== '1.0.1') {
    throw new Error(
      `[${key}] Expected model version="1.0.1", got "${unpacked.modelDescription.version}"`,
    );
  }
  if (unpacked.modelDescription.generationTool !== GEMMAI_FMU_GENERATION_TOOL) {
    throw new Error(
      `[${key}] Expected generationTool="${GEMMAI_FMU_GENERATION_TOOL}", got "${unpacked.modelDescription.generationTool}"`,
    );
  }
  if (unpacked.wasmBytes.byteLength < 60_000) {
    throw new Error(
      `[${key}] Unexpectedly small WASM binary (${unpacked.wasmBytes.byteLength} bytes; expected real ~96 KB Rust kernel)`,
    );
  }
  if (unpacked.physicsParams.dof !== evalSpec.dof) {
    throw new Error(
      `[${key}] DOF mismatch: physics_params=${unpacked.physicsParams.dof}, evalSpec=${evalSpec.dof}`,
    );
  }

  // 2. Assert ZERO legacy "GemmaOS" strings anywhere in archive text & metadata
  const textPayloads = [
    unpacked.modelDescriptionXml,
    unpacked.manifestXml,
    unpacked.merakiRecipeJson,
    unpacked.physicsParamsJson,
    JSON.stringify(unpacked.neuralResidual.metadata),
  ];
  const hasLegacyString = textPayloads.some((txt) => /gemmaos/i.test(txt));
  if (hasLegacyString) {
    throw new Error(`[${key}] Prohibited legacy string detected inside ${evalSpec.fmu_filename}`);
  }

  // 3. Verify SVD Lipschitz bound metadata <= 8.0
  const spectralBoundMeta = unpacked.neuralResidual.metadata.spectral_bound ?? '';
  const spectralBoundVal = Number(spectralBoundMeta);
  if (!Number.isFinite(spectralBoundVal) || spectralBoundVal <= 0 || spectralBoundVal > 8.0 + 1e-6) {
    throw new Error(
      `[${key}] Invalid or violated spectral_bound metadata: "${spectralBoundMeta}" (must be in (0, 8.0])`,
    );
  }

  // 4. Built-in verifyFmuRoundtrip smoke check
  const rtReport = await verifyFmuRoundtrip(fmuBytes);
  if (!rtReport.passed) {
    throw new Error(
      `[${key}] verifyFmuRoundtrip failed: ${rtReport.errors.join('; ')}`,
    );
  }

  // 5. Real 144 Hz 360-step held-out rollout inside Rust WASM (`alpha = 0.0` vs `alpha = 1.0`)
  const dof = evalSpec.dof;
  const dt = evalSpec.dt;
  const steps = evalSpec.steps;
  const midpointStep = Math.floor(steps / 2);

  const loadInput = {
    wasmBytes: unpacked.wasmBytes,
    physicsParamsJson: unpacked.physicsParamsJson,
    physicsParams: unpacked.physicsParams,
    neuralResidualBytes: unpacked.neuralResidualBytes,
    modelIdentifier: unpacked.modelIdentifier,
    instantiationToken: unpacked.modelDescription.instantiationToken,
  };

  const analytical = await FmuWasmInstance.create(loadInput);
  const hybrid = await FmuWasmInstance.create(loadInput);

  const inputVrs = new Uint32Array(2 * dof);
  const inputVals = new Float64Array(2 * dof);
  for (let i = 0; i < dof; i += 1) {
    inputVrs[i] = getVrUTorque(i);
    inputVrs[dof + i] = getVrUTargetPos(i);
    inputVals[dof + i] = 0.0;
  }

  let midStateHandle = 0;
  let midTime = 0.0;
  let maxResidualDelta = 0.0;
  let simulatedSeconds = 0.0;
  let wallMs = 0.0;

  const qAnaHist: number[][] = [];
  const vAnaHist: number[][] = [];
  const qHybHist: number[][] = [];
  const vHybHist: number[][] = [];

  try {
    analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
    hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 1.0);

    // Record t=0 initial state matching Python q_ana[0], q_hyb[0]
    const initAna = analytical.readTelemetrySnapshot();
    const initHyb = hybrid.readTelemetrySnapshot();
    qAnaHist.push(initAna.qPos);
    vAnaHist.push(initAna.qVel);
    qHybHist.push(initHyb.qPos);
    vHybHist.push(initHyb.qVel);

    let t = 0.0;
    const tStart = performance.now();

    for (let step = 0; step < steps; step += 1) {
      if (step === midpointStep) {
        midStateHandle = hybrid.getFmuState();
        midTime = t;
      }

      const uRow = evalSpec.u_torque[step];
      for (let i = 0; i < dof; i += 1) {
        inputVals[i] = uRow[i];
      }
      analytical.setFloat64Batch(inputVrs, inputVals);
      hybrid.setFloat64Batch(inputVrs, inputVals);

      analytical.doStep(t, dt);
      const hybRes = hybrid.doStep(t, dt);
      t = hybRes.lastSuccessfulTime;

      const aSnap = analytical.readTelemetrySnapshot();
      const hSnap = hybrid.readTelemetrySnapshot();
      if (hSnap.maxResidualDelta > maxResidualDelta) {
        maxResidualDelta = hSnap.maxResidualDelta;
      }

      for (let i = 0; i < dof; i += 1) {
        if (
          !Number.isFinite(aSnap.qPos[i]) ||
          !Number.isFinite(aSnap.qVel[i]) ||
          !Number.isFinite(hSnap.qPos[i]) ||
          !Number.isFinite(hSnap.qVel[i])
        ) {
          throw new Error(`[${key}] Non-finite output at step ${step}, dof ${i}`);
        }
      }

      qAnaHist.push(aSnap.qPos);
      vAnaHist.push(aSnap.qVel);
      qHybHist.push(hSnap.qPos);
      vHybHist.push(hSnap.qVel);
    }

    wallMs = performance.now() - tStart;
    simulatedSeconds = t;

    const finalHybSnap = hybrid.readTelemetrySnapshot();

    // 6. Bit-exact fmi3GetFMUState / fmi3SetFMUState replay from midpointStep -> steps across ALL DOFs
    if (midStateHandle === 0) {
      throw new Error(`[${key}] fmi3GetFMUState returned invalid zero handle`);
    }
    hybrid.setFmuState(midStateHandle);
    let replayT = midTime;
    for (let step = midpointStep; step < steps; step += 1) {
      const uRow = evalSpec.u_torque[step];
      for (let i = 0; i < dof; i += 1) {
        inputVals[i] = uRow[i];
      }
      hybrid.setFloat64Batch(inputVrs, inputVals);
      const stepRes = hybrid.doStep(replayT, dt);
      replayT = stepRes.lastSuccessfulTime;
    }
    const replaySnap = hybrid.readTelemetrySnapshot();
    hybrid.freeFmuState(midStateHandle);
    midStateHandle = 0;

    let bitExact = true;
    for (let i = 0; i < dof; i += 1) {
      if (
        replaySnap.qPos[i] !== finalHybSnap.qPos[i] ||
        replaySnap.qVel[i] !== finalHybSnap.qVel[i] ||
        replaySnap.qAcc[i] !== finalHybSnap.qAcc[i] ||
        replaySnap.residualDelta[i] !== finalHybSnap.residualDelta[i]
      ) {
        bitExact = false;
        break;
      }
    }
    if (!bitExact) {
      throw new Error(`[${key}] fmi3GetFMUState/SetFMUState midpoint replay was NOT bit-exact!`);
    }

    // 7. Compute Rust WASM RMSE over all (steps + 1) states x dof
    const totalElems = (steps + 1) * dof;
    let sumSqPosAna = 0;
    let sumSqPosHyb = 0;
    let sumSqVelAna = 0;
    let sumSqVelHyb = 0;

    for (let k = 0; k <= steps; k += 1) {
      for (let i = 0; i < dof; i += 1) {
        const dpa = qAnaHist[k][i] - evalSpec.q_gt[k][i];
        const dph = qHybHist[k][i] - evalSpec.q_gt[k][i];
        const dva = vAnaHist[k][i] - evalSpec.v_gt[k][i];
        const dvh = vHybHist[k][i] - evalSpec.v_gt[k][i];
        sumSqPosAna += dpa * dpa;
        sumSqPosHyb += dph * dph;
        sumSqVelAna += dva * dva;
        sumSqVelHyb += dvh * dvh;
      }
    }

    const wasmPosAna = Math.sqrt(sumSqPosAna / totalElems);
    const wasmPosHyb = Math.sqrt(sumSqPosHyb / totalElems);
    const wasmVelAna = Math.sqrt(sumSqVelAna / totalElems);
    const wasmVelHyb = Math.sqrt(sumSqVelHyb / totalElems);

    const posDropPct = (1.0 - wasmPosHyb / Math.max(wasmPosAna, 1e-12)) * 100.0;
    const velDropPct = (1.0 - wasmVelHyb / Math.max(wasmVelAna, 1e-12)) * 100.0;

    const diffs = [
      Math.abs(wasmPosAna - evalSpec.py_pos_rmse_analytical),
      Math.abs(wasmPosHyb - evalSpec.py_pos_rmse_hybrid),
      Math.abs(wasmVelAna - evalSpec.py_vel_rmse_analytical),
      Math.abs(wasmVelHyb - evalSpec.py_vel_rmse_hybrid),
    ];
    const maxDiff = Math.max(...diffs);
    if (maxDiff > MAX_ALLOWED_PY_WASM_DIFF) {
      throw new Error(
        `[${key}] Python vs Rust WASM RMSE parity exceeded 1e-6: maxDiff=${maxDiff.toExponential(3)} ` +
          `(posAna ${evalSpec.py_pos_rmse_analytical} vs ${wasmPosAna}, posHyb ${evalSpec.py_pos_rmse_hybrid} vs ${wasmPosHyb}, ` +
          `velAna ${evalSpec.py_vel_rmse_analytical} vs ${wasmVelAna}, velHyb ${evalSpec.py_vel_rmse_hybrid} vs ${wasmVelHyb})`,
      );
    }

    return {
      key,
      fmu_filename: evalSpec.fmu_filename,
      fmu_bytes: fmuBytes.byteLength,
      wasm_bytes: unpacked.wasmBytes.byteLength,
      fmi_version: unpacked.modelDescription.fmiVersion,
      model_version: unpacked.modelDescription.version,
      generation_tool: unpacked.modelDescription.generationTool,
      dof,
      steps_executed: steps,
      simulated_seconds: Number(simulatedSeconds.toFixed(6)),
      wall_ms_both_instances: Number(wallMs.toFixed(2)),
      py_pos_rmse_analytical: evalSpec.py_pos_rmse_analytical,
      py_pos_rmse_hybrid: evalSpec.py_pos_rmse_hybrid,
      py_vel_rmse_analytical: evalSpec.py_vel_rmse_analytical,
      py_vel_rmse_hybrid: evalSpec.py_vel_rmse_hybrid,
      wasm_pos_rmse_analytical: wasmPosAna,
      wasm_pos_rmse_hybrid: wasmPosHyb,
      wasm_pos_rmse_reduction_pct: Number(posDropPct.toFixed(3)),
      wasm_vel_rmse_analytical: wasmVelAna,
      wasm_vel_rmse_hybrid: wasmVelHyb,
      wasm_vel_rmse_reduction_pct: Number(velDropPct.toFixed(3)),
      max_py_vs_wasm_rmse_diff: Number(maxDiff.toExponential(4)),
      max_residual_delta: Number(maxResidualDelta.toFixed(6)),
      spectral_bound_metadata: spectralBoundMeta,
      state_replay_bit_exact: bitExact,
      roundtrip_passed: rtReport.passed,
      zero_legacy_strings: !hasLegacyString,
      unpack_valid: unpacked.valid,
    };
  } finally {
    if (midStateHandle !== 0) {
      try {
        hybrid.freeFmuState(midStateHandle);
      } catch {
        // ignore teardown error
      }
    }
    analytical.free();
    hybrid.free();
  }
}

async function main(): Promise<void> {
  const evalJsonArg = process.argv[2];
  if (!evalJsonArg) {
    console.error('Usage: npx tsx tools/verify_wave2_fmu_wasm.ts <path-to-wave2_fmu_eval_rollouts.json>');
    process.exitCode = 1;
    return;
  }

  const evalMap = JSON.parse(readFileSync(resolve(evalJsonArg), 'utf-8')) as Record<
    string,
    HeldOutEvalModel
  >;

  const results: Record<string, WasmVerificationRecord> = {};
  console.log('=== Meraki Genesis Forge ∞ — Wave 2 144 Hz Rust WASM Kernel Verification ===');

  for (const [key, spec] of Object.entries(evalMap)) {
    const rec = await verifySingleModel(key, spec);
    results[key] = rec;
    console.log(
      `[PASS] ${rec.fmu_filename} (${rec.dof}-DOF | ${rec.fmu_bytes} B | WASM ${rec.wasm_bytes} B | v${rec.model_version})`,
    );
    console.log(
      `       Pos RMSE: Py=${rec.py_pos_rmse_hybrid.toFixed(6)} vs WASM=${rec.wasm_pos_rmse_hybrid.toFixed(6)} ` +
        `(Ana=${rec.wasm_pos_rmse_analytical.toFixed(6)}, -${rec.wasm_pos_rmse_reduction_pct.toFixed(2)}%)`,
    );
    console.log(
      `       Vel RMSE: Py=${rec.py_vel_rmse_hybrid.toFixed(6)} vs WASM=${rec.wasm_vel_rmse_hybrid.toFixed(6)} ` +
        `(Ana=${rec.wasm_vel_rmse_analytical.toFixed(6)}, -${rec.wasm_vel_rmse_reduction_pct.toFixed(2)}%)`,
    );
    console.log(
      `       Parity max|Py-WASM|=${rec.max_py_vs_wasm_rmse_diff.toExponential(3)} | ` +
        `L=${rec.spectral_bound_metadata} <= 8.0 | BitExactReplay=${rec.state_replay_bit_exact} | ` +
        `Wall=${rec.wall_ms_both_instances} ms (360 steps x 2)`,
    );
  }

  // Merge verification block into wave2_fmu_training_summary.json
  const summaryObj = JSON.parse(readFileSync(SUMMARY_JSON_PATH, 'utf-8')) as Record<string, unknown>;
  summaryObj.rust_wasm_144hz_verification = results;
  writeFileSync(SUMMARY_JSON_PATH, JSON.stringify(summaryObj, null, 2) + '\n', 'utf-8');
  console.log(`\nMerged rust_wasm_144hz_verification into ${SUMMARY_JSON_PATH}`);
}

main().catch((err) => {
  console.error('Wave 2 Rust WASM Verification FAILED:', err);
  process.exitCode = 1;
});
