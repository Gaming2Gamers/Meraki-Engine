/**
 * End-to-end FMI 3.0 + FMI-LS-WASM NeuralFMU Roundtrip Self-Test for
 * Meraki Genesis Forge ∞ / Gemmai Co-Sim.
 *
 * Works both:
 *   1. Programmatically inside the Browser Co-Sim Inspector (`verifyFmuRoundtrip()`), and
 *   2. Directly from the CLI (`npx tsx src/fmu/verifyFmuRoundtrip.ts`).
 *
 * Verifies:
 *   - Client-side `fflate` packaging speed (< 50 ms)
 *   - Strict FMI 3.0 root paths (no `./`, no `\`, no wrapper folder)
 *   - Zero-init default `.safetensors` yields exact zero residual (`residual_delta_0 === 0`)
 *   - Synthetic friction `.safetensors` yields measurable non-zero divergence between
 *     `alpha = 0.0` (pure analytical ODE) and `alpha = 1.0` (hybrid NeuralFMU) over
 *     144 steps (`1.0 s` at `fixedInternalStepSize = 0.006944444`)
 *   - Bit-exact `fmi3GetFMUState` / `fmi3SetFMUState` deterministic state replay
 *   - Strict finiteness across all Float64 outputs
 */

import {
  buildMinimalValidGlbBytes,
  derivePhysicsParamsFromRecipe,
  packageFmuArchive,
  unpackAndValidateFmuArchive,
} from './fmuPackager';
import { isPlaceholderKernelBytes } from './kernel/prebuiltKernelBytes';
import { createSyntheticFrictionResidualSafetensors } from './safetensorsCodec';
import {
  FMI3_VERSION,
  FMU_DEFAULT_FIXED_STEP_SIZE,
  FMU_VR,
  getVrQAcc,
  getVrQPos,
  getVrQVel,
  getVrResidualDelta,
  getVrUTargetPos,
  getVrUTorque,
  type FmuRoundtripReport,
  type UnpackedFmuArchive,
} from './types';
import { FmuWasmInstance } from './wasmRuntime';

const TOTAL_STEPS = 144;
const MIDPOINT_STEP = 72;
const PACKAGING_BUDGET_MS = 50;

function computeExcitationCommand(
  unpacked: UnpackedFmuArchive,
  stepIndex: number,
  dt: number,
): { torque0: number; targetPos0: number } {
  const p = unpacked.physicsParams;
  const qMin = p.qMin[0] ?? -Math.PI;
  const qMax = p.qMax[0] ?? Math.PI;
  const qInit = p.qPosInit[0] ?? 0;
  const maxTorque = p.maxTorque[0] ?? 40;
  const span = Math.max(0.1, qMax - qMin);

  const t = stepIndex * dt;
  const rawTarget = qInit + 0.22 * span + 0.08 * span * Math.sin(2.0 * Math.PI * 0.75 * t);
  const margin = 0.05 * span;
  const targetPos0 = Math.min(qMax - margin, Math.max(qMin + margin, rawTarget));
  const torque0 = Math.min(3.5, 0.22 * maxTorque) * (1.0 + 0.35 * Math.cos(2.0 * Math.PI * 1.1 * t));
  return { torque0, targetPos0 };
}

/**
 * Executes the full Meraki Genesis Forge ∞ FMI 3.0 + FMI-LS-WASM roundtrip
 * verification suite. Pass optional `customFmuBytes` to validate an externally
 * generated or Python-trained `.fmu` archive; omit to synthesize and test both
 * zero-init and synthetic-friction 1-DOF damped actuator `.fmu` archives.
 */
export async function verifyFmuRoundtrip(
  customFmuBytes?: Uint8Array,
): Promise<FmuRoundtripReport> {
  const errors: string[] = [];
  let fmiVersion: string = FMI3_VERSION;
  let modelIdentifier = 'gemmai_damped_actuator_1dof';
  let packagingMs = 0;
  let entryPaths: string[] = [];
  let analyticalFinalQPos = 0;
  let hybridFinalQPos = 0;
  let analyticalFinalQVel = 0;
  let hybridFinalQVel = 0;
  let maxResidualDelta = 0;
  let positionDivergence = 0;
  let stateReplayExactMatch = false;
  let stepsExecuted = 0;
  let simulatedSeconds = 0;

  let unpackedTarget: UnpackedFmuArchive | null = null;
  let unpackedZeroInit: UnpackedFmuArchive | null = null;

  try {
    if (customFmuBytes) {
      unpackedTarget = unpackAndValidateFmuArchive(customFmuBytes);
      modelIdentifier = unpackedTarget.modelIdentifier || modelIdentifier;
      entryPaths = [...unpackedTarget.entryPaths];
      if (!unpackedTarget.valid) {
        errors.push(...unpackedTarget.validationErrors);
      }
    } else {
      const physicsParams = derivePhysicsParamsFromRecipe(null, 'single_dof_damped_actuator');
      const testGlbBytes = buildMinimalValidGlbBytes();
      const testRecipe: Record<string, unknown> = {
        version: '1.0.0',
        name: 'Gemmai 1-DOF Damped Actuator Self-Test',
        seed: 20260404,
        family: 'cad_hard_surface',
        presetId: 'single_dof_damped_actuator',
      };

      // 1A. Package canonical 1-DOF damped actuator with default zero-init safetensors
      const zeroPkg = packageFmuArchive({
        modelName: 'Gemmai 1-DOF Damped Actuator (Zero-Init)',
        modelIdentifier: 'gemmai_damped_actuator_zero',
        recipe: testRecipe,
        glbBytes: testGlbBytes,
        physicsParams,
        seed: 20260404,
      });

      if (zeroPkg.packagingMs >= PACKAGING_BUDGET_MS) {
        errors.push(
          `Zero-init FMU packaging exceeded ${PACKAGING_BUDGET_MS} ms budget: ${zeroPkg.packagingMs.toFixed(2)} ms`,
        );
      }

      unpackedZeroInit = unpackAndValidateFmuArchive(zeroPkg.fmuBytes);
      if (!unpackedZeroInit.valid) {
        errors.push(
          ...unpackedZeroInit.validationErrors.map((e) => `[zero-init archive] ${e}`),
        );
      }

      // 1B. Package canonical 1-DOF damped actuator with synthetic friction residual weights
      const frictionWeights = createSyntheticFrictionResidualSafetensors(
        physicsParams.dof,
        1.25,
        0.65,
      );
      const hybridPkg = packageFmuArchive({
        modelName: 'Gemmai 1-DOF Damped Actuator (Neural Residual)',
        modelIdentifier: 'gemmai_damped_actuator_1dof',
        recipe: testRecipe,
        glbBytes: testGlbBytes,
        physicsParams,
        neuralResidualBytes: frictionWeights,
        seed: 20260405,
      });

      packagingMs = Math.max(zeroPkg.packagingMs, hybridPkg.packagingMs);
      modelIdentifier = hybridPkg.modelIdentifier;
      entryPaths = [...hybridPkg.entryPaths];

      if (hybridPkg.packagingMs >= PACKAGING_BUDGET_MS) {
        errors.push(
          `Hybrid FMU packaging exceeded ${PACKAGING_BUDGET_MS} ms budget: ${hybridPkg.packagingMs.toFixed(2)} ms`,
        );
      }

      unpackedTarget = unpackAndValidateFmuArchive(hybridPkg.fmuBytes);
      if (!unpackedTarget.valid) {
        errors.push(
          ...unpackedTarget.validationErrors.map((e) => `[hybrid archive] ${e}`),
        );
      }
    }

    // Strict ZIP path sanity double-check (no ./, no \, root modelDescription.xml)
    if (!entryPaths.includes('modelDescription.xml')) {
      errors.push('Archive root is missing modelDescription.xml');
    }
    for (const ep of entryPaths) {
      if (ep.startsWith('./') || ep.startsWith('/') || ep.includes('\\')) {
        errors.push(`Illegal ZIP entry path detected in roundtrip: "${ep}"`);
      }
    }

    if (!unpackedTarget) {
      throw new Error('No unpacked FMU archive available for WASM execution');
    }

    if (isPlaceholderKernelBytes(unpackedTarget.wasmBytes)) {
      errors.push(
        'FMU contains the 8-byte placeholder WASM binary; compile src/fmu/kernel and regenerate prebuiltKernelBytes.ts before running WASM simulation',
      );
      return {
        passed: false,
        fmiVersion,
        modelIdentifier,
        packagingMs,
        entryPaths,
        stepsExecuted: 0,
        simulatedSeconds: 0,
        analyticalFinalQPos: 0,
        hybridFinalQPos: 0,
        analyticalFinalQVel: 0,
        hybridFinalQVel: 0,
        maxResidualDelta: 0,
        positionDivergence: 0,
        stateReplayExactMatch: false,
        errors,
      };
    }

    const dt =
      unpackedTarget.physicsParams.fixedInternalStepSize > 1e-6
        ? unpackedTarget.physicsParams.fixedInternalStepSize
        : FMU_DEFAULT_FIXED_STEP_SIZE;

    // 2. Verify zero-init default weights produce exact zero residual delta when alpha = 1.0
    if (unpackedZeroInit && unpackedZeroInit.valid) {
      const zeroInst = await FmuWasmInstance.create({
        wasmBytes: unpackedZeroInit.wasmBytes,
        physicsParamsJson: unpackedZeroInit.physicsParamsJson,
        physicsParams: unpackedZeroInit.physicsParams,
        neuralResidualBytes: unpackedZeroInit.neuralResidualBytes,
        modelIdentifier: unpackedZeroInit.modelIdentifier,
        instantiationToken: unpackedZeroInit.modelDescription.instantiationToken,
      });
      try {
        zeroInst.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 1.0);
        zeroInst.setFloat64(getVrUTorque(0), 3.0);
        zeroInst.setFloat64(getVrUTargetPos(0), 1.0);
        for (let s = 0; s < 12; s += 1) {
          zeroInst.doStep(s * dt, dt);
        }
        const zeroResDelta = zeroInst.getFloat64(getVrResidualDelta(0));
        if (!Number.isFinite(zeroResDelta) || Math.abs(zeroResDelta) > 1e-12) {
          errors.push(
            `Zero-init neural residual expected residual_delta_0 === 0, got ${zeroResDelta}`,
          );
        }
      } finally {
        zeroInst.free();
      }
    }

    // 3. Instantiate independent alpha=0.0 (analytical) and alpha=1.0 (hybrid) WASM handles
    const loadInput = {
      wasmBytes: unpackedTarget.wasmBytes,
      physicsParamsJson: unpackedTarget.physicsParamsJson,
      physicsParams: unpackedTarget.physicsParams,
      neuralResidualBytes: unpackedTarget.neuralResidualBytes,
      modelIdentifier: unpackedTarget.modelIdentifier,
      instantiationToken: unpackedTarget.modelDescription.instantiationToken,
    };

    const analytical = await FmuWasmInstance.create(loadInput);
    const hybrid = await FmuWasmInstance.create(loadInput);

    let midStateHandle = 0;
    try {
      fmiVersion = hybrid.getVersion();
      if (fmiVersion !== FMI3_VERSION) {
        errors.push(`WASM fmi3GetVersion() returned "${fmiVersion}", expected "${FMI3_VERSION}"`);
      }

      analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
      hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 1.0);

      let t = 0.0;
      let midTime = 0.0;
      let nonFiniteFound = false;

      for (let step = 0; step < TOTAL_STEPS; step += 1) {
        if (step === MIDPOINT_STEP) {
          midStateHandle = hybrid.getFmuState();
          midTime = t;
        }

        const { torque0, targetPos0 } = computeExcitationCommand(unpackedTarget, step, dt);
        analytical.setFloat64(getVrUTorque(0), torque0);
        analytical.setFloat64(getVrUTargetPos(0), targetPos0);
        hybrid.setFloat64(getVrUTorque(0), torque0);
        hybrid.setFloat64(getVrUTargetPos(0), targetPos0);

        analytical.doStep(t, dt);
        const hybridStepRes = hybrid.doStep(t, dt);
        t = hybridStepRes.lastSuccessfulTime;
        stepsExecuted = step + 1;

        const aSnap = analytical.readTelemetrySnapshot();
        const hSnap = hybrid.readTelemetrySnapshot();

        if (hSnap.maxResidualDelta > maxResidualDelta) {
          maxResidualDelta = hSnap.maxResidualDelta;
        }

        const checkNums = [
          aSnap.contactImpulseFoley,
          hSnap.contactImpulseFoley,
          ...aSnap.qPos,
          ...aSnap.qVel,
          ...aSnap.qAcc,
          ...hSnap.qPos,
          ...hSnap.qVel,
          ...hSnap.qAcc,
          ...hSnap.residualDelta,
        ];
        for (let k = 0; k < checkNums.length; k += 1) {
          if (!Number.isFinite(checkNums[k])) {
            nonFiniteFound = true;
            break;
          }
        }
      }

      simulatedSeconds = t;

      if (nonFiniteFound) {
        errors.push('Non-finite Float64 output detected during 144-step fmi3DoStep simulation');
      }

      analyticalFinalQPos = analytical.getFloat64(getVrQPos(0));
      analyticalFinalQVel = analytical.getFloat64(getVrQVel(0));
      hybridFinalQPos = hybrid.getFloat64(getVrQPos(0));
      hybridFinalQVel = hybrid.getFloat64(getVrQVel(0));
      const hybridFinalQAcc = hybrid.getFloat64(getVrQAcc(0));

      positionDivergence = Math.abs(hybridFinalQPos - analyticalFinalQPos);

      if (!(maxResidualDelta > 0)) {
        errors.push(
          `Expected positive neural residual delta with alpha=1.0, got maxResidualDelta=${maxResidualDelta}`,
        );
      }
      if (!(positionDivergence > 1e-6)) {
        errors.push(
          `Expected measurable position divergence between alpha=0.0 and alpha=1.0, got ${positionDivergence}`,
        );
      }

      // 4. Deterministic fmi3GetFMUState / fmi3SetFMUState replay from step 72 -> 144
      if (midStateHandle === 0) {
        errors.push('fmi3GetFMUState returned invalid zero state handle at midpoint');
      } else {
        hybrid.setFmuState(midStateHandle);
        let replayT = midTime;
        for (let step = MIDPOINT_STEP; step < TOTAL_STEPS; step += 1) {
          const { torque0, targetPos0 } = computeExcitationCommand(unpackedTarget, step, dt);
          hybrid.setFloat64(getVrUTorque(0), torque0);
          hybrid.setFloat64(getVrUTargetPos(0), targetPos0);
          const stepRes = hybrid.doStep(replayT, dt);
          replayT = stepRes.lastSuccessfulTime;
        }
        const replayQPos = hybrid.getFloat64(getVrQPos(0));
        const replayQVel = hybrid.getFloat64(getVrQVel(0));
        const replayQAcc = hybrid.getFloat64(getVrQAcc(0));

        stateReplayExactMatch =
          replayQPos === hybridFinalQPos &&
          replayQVel === hybridFinalQVel &&
          replayQAcc === hybridFinalQAcc;

        if (!stateReplayExactMatch) {
          errors.push(
            `fmi3GetFMUState/fmi3SetFMUState replay mismatch: pos(${replayQPos} vs ${hybridFinalQPos}), vel(${replayQVel} vs ${hybridFinalQVel}), acc(${replayQAcc} vs ${hybridFinalQAcc})`,
          );
        }

        hybrid.freeFmuState(midStateHandle);
        midStateHandle = 0;
      }
    } finally {
      if (midStateHandle !== 0) {
        try {
          hybrid.freeFmuState(midStateHandle);
        } catch {
          // Ignore teardown error
        }
      }
      analytical.free();
      hybrid.free();
    }
  } catch (err) {
    errors.push(`Unhandled roundtrip verification exception: ${(err as Error).message}`);
  }

  return {
    passed: errors.length === 0,
    fmiVersion,
    modelIdentifier,
    packagingMs: Number(packagingMs.toFixed(3)),
    entryPaths,
    stepsExecuted,
    simulatedSeconds: Number(simulatedSeconds.toFixed(6)),
    analyticalFinalQPos,
    hybridFinalQPos,
    analyticalFinalQVel,
    hybridFinalQVel,
    maxResidualDelta,
    positionDivergence,
    stateReplayExactMatch,
    errors,
  };
}

// ---------------------------------------------------------------------------
// Direct CLI entry point (`npx tsx src/fmu/verifyFmuRoundtrip.ts`)
// Safe globalThis check preserves zero `@types/node` coupling for Vite builds.
// ---------------------------------------------------------------------------
const runtimeProcess = (
  globalThis as unknown as {
    process?: { argv?: string[]; exitCode?: number };
  }
).process;

const cliEntryArg = (runtimeProcess?.argv?.[1] ?? '').replace(/\\/g, '/');
const isDirectCli =
  typeof window === 'undefined' &&
  /(^|\/)verifyFmuRoundtrip(\.(ts|mts|js|mjs))?$/i.test(cliEntryArg);

if (isDirectCli) {
  verifyFmuRoundtrip()
    .then((report) => {
      console.log('=== Meraki Genesis Forge ∞ / Gemmai Co-Sim FMU Roundtrip Self-Test ===');
      console.log(JSON.stringify(report, null, 2));
      if (!report.passed) {
        console.error(`FMU Roundtrip FAILED with ${report.errors.length} error(s):`);
        for (const err of report.errors) {
          console.error(`  - ${err}`);
        }
        if (runtimeProcess) {
          runtimeProcess.exitCode = 1;
        }
      } else {
        console.log(
          `PASS: FMI ${report.fmiVersion} | ${report.modelIdentifier} | packaging=${report.packagingMs.toFixed(2)}ms | ${report.stepsExecuted} steps (${report.simulatedSeconds}s) | divergence=${report.positionDivergence.toFixed(6)} | maxResidualDelta=${report.maxResidualDelta.toFixed(6)} | stateReplayExactMatch=${report.stateReplayExactMatch}`,
        );
      }
    })
    .catch((err: unknown) => {
      console.error('Fatal error during verifyFmuRoundtrip:', err);
      if (runtimeProcess) {
        runtimeProcess.exitCode = 1;
      }
    });
}
