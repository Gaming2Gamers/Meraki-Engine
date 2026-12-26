import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  CANONICAL_TRAINED_FMU_BY_FILENAME,
  CANONICAL_TRAINED_FMU_FILENAMES,
  hasPathTraversalTokens,
  isSafeFmuFilename,
  type TrainedFmuPresetMeta,
} from './src/fmu/trainedPresets.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Canonical Gemini 4 Main Brain model for procedural 3D co-design synthesis (never self-throttled)
const CODESIGN_MODEL = 'gemini-4-carbon' as const;
const CODESIGN_TIMEOUT_MS = 45_000;
const MAX_CODESIGN_PROMPT_CHARS = 4_000;
const MAX_CODESIGN_IMAGE_BASE64_CHARS = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

// Read-only GPU-trained Gemmai ∞ NeuralFMU presets directory & strict allowlist
const FMU_EXPORTS_DIR = path.resolve(__dirname, 'exports', 'fmu');
const MAX_SUMMARY_JSON_BYTES = 2 * 1024 * 1024;
const MAX_FMU_PRESET_BYTES = 64 * 1024 * 1024;

interface FmuTrainingSummaryHint {
  dof: number | null;
  posRmseReductionPct: number | null;
  velRmseReductionPct: number | null;
  peakJointPosRmseReductionPct: number | null;
  peakJointLabel: string | null;
  spectralBound: number | null;
  gpu: string | null;
  mujocoVersion: string | null;
  modelVersion: string | null;
  wasmVerified144Hz: boolean;
}

function isSafeFmuBasename(filename: string): boolean {
  return isSafeFmuFilename(filename) && path.basename(filename) === filename;
}

function toFiniteNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function computePeakJointPosRmseReduction(
  entry: Record<string, unknown>,
): { pct: number | null; label: string | null } {
  const analytical = entry.per_dof_pos_rmse_analytical;
  const hybrid = entry.per_dof_pos_rmse_hybrid;
  if (!Array.isArray(analytical) || !Array.isArray(hybrid)) {
    return { pct: null, label: null };
  }
  const jointNames = Array.isArray(entry.joint_names) ? entry.joint_names : [];
  const count = Math.min(analytical.length, hybrid.length);
  let bestPct = Number.NEGATIVE_INFINITY;
  let bestIdx = -1;
  for (let i = 0; i < count; i += 1) {
    const a = toFiniteNumberOrNull(analytical[i]);
    const h = toFiniteNumberOrNull(hybrid[i]);
    if (a !== null && h !== null && a > 1e-9) {
      const pct = ((a - h) / a) * 100;
      if (pct > bestPct) {
        bestPct = pct;
        bestIdx = i;
      }
    }
  }
  if (bestIdx < 0 || !Number.isFinite(bestPct) || bestPct <= 0) {
    return { pct: null, label: null };
  }
  const rawName = typeof jointNames[bestIdx] === 'string' ? (jointNames[bestIdx] as string) : null;
  return { pct: bestPct, label: rawName };
}

function mergeSummaryHint(
  existing: FmuTrainingSummaryHint | undefined,
  incoming: FmuTrainingSummaryHint,
): FmuTrainingSummaryHint {
  if (!existing) {
    return incoming;
  }
  return {
    dof: existing.dof ?? incoming.dof,
    posRmseReductionPct: existing.posRmseReductionPct ?? incoming.posRmseReductionPct,
    velRmseReductionPct: existing.velRmseReductionPct ?? incoming.velRmseReductionPct,
    peakJointPosRmseReductionPct:
      existing.peakJointPosRmseReductionPct ?? incoming.peakJointPosRmseReductionPct,
    peakJointLabel: existing.peakJointLabel ?? incoming.peakJointLabel,
    spectralBound: existing.spectralBound ?? incoming.spectralBound,
    gpu: existing.gpu ?? incoming.gpu,
    mujocoVersion: existing.mujocoVersion ?? incoming.mujocoVersion,
    modelVersion: existing.modelVersion ?? incoming.modelVersion,
    wasmVerified144Hz: existing.wasmVerified144Hz || incoming.wasmVerified144Hz,
  };
}

function extractSummaryHintFromEntry(
  entry: Record<string, unknown>,
  fallbackGpu: string | null,
): { filename: string; hint: FmuTrainingSummaryHint } | null {
  const filename =
    typeof entry.fmu_filename === 'string'
      ? entry.fmu_filename
      : typeof entry.filename === 'string'
        ? entry.filename
        : '';
  if (!isSafeFmuBasename(filename)) {
    return null;
  }
  const metrics =
    entry.metrics && typeof entry.metrics === 'object' && !Array.isArray(entry.metrics)
      ? (entry.metrics as Record<string, unknown>)
      : {};
  const repack =
    entry.repack && typeof entry.repack === 'object' && !Array.isArray(entry.repack)
      ? (entry.repack as Record<string, unknown>)
      : {};
  const dof = toFiniteNumberOrNull(metrics.dof ?? entry.dof);
  const posRmseReductionPct = toFiniteNumberOrNull(
    entry.pos_rmse_reduction_pct ??
      entry.wasm_pos_rmse_reduction_pct ??
      metrics.pos_rmse_reduction_pct,
  );
  const velRmseReductionPct = toFiniteNumberOrNull(
    entry.vel_rmse_reduction_pct ??
      entry.wasm_vel_rmse_reduction_pct ??
      metrics.vel_rmse_reduction_pct,
  );
  const spectralBound = toFiniteNumberOrNull(
    metrics.spectral_bound_achieved ??
      entry.spectral_bound_achieved ??
      entry.spectral_bound ??
      entry.spectral_bound_metadata,
  );
  const peak = computePeakJointPosRmseReduction(entry);
  const mujocoVersion =
    typeof entry.mujoco_version === 'string' && entry.mujoco_version.trim()
      ? entry.mujoco_version.trim()
      : null;
  const rawGpu = typeof entry.gpu === 'string' && entry.gpu.trim() ? entry.gpu.trim() : fallbackGpu;
  const gpu = rawGpu && mujocoVersion ? `${rawGpu} · MuJoCo ${mujocoVersion}` : rawGpu;
  const modelVersion =
    typeof repack.new_version === 'string' && repack.new_version.trim()
      ? repack.new_version.trim()
      : typeof entry.model_version === 'string' && entry.model_version.trim()
        ? entry.model_version.trim()
        : null;
  const wasmVerified144Hz =
    entry.unpack_valid === true ||
    entry.state_replay_bit_exact === true ||
    repack.validation_valid === true;

  return {
    filename,
    hint: {
      dof: dof !== null ? Math.round(dof) : null,
      posRmseReductionPct,
      velRmseReductionPct,
      peakJointPosRmseReductionPct: peak.pct,
      peakJointLabel: peak.label,
      spectralBound,
      gpu,
      mujocoVersion,
      modelVersion,
      wasmVerified144Hz,
    },
  };
}

async function loadFmuTrainingSummaryIndex(
  exportsDir: string,
): Promise<Map<string, FmuTrainingSummaryHint>> {
  const index = new Map<string, FmuTrainingSummaryHint>();
  const entries = await fs.promises
    .readdir(exportsDir, { withFileTypes: true })
    .catch(() => null);
  if (!entries) {
    return index;
  }

  const upsertHit = (hit: { filename: string; hint: FmuTrainingSummaryHint } | null) => {
    if (!hit) return;
    index.set(hit.filename, mergeSummaryHint(index.get(hit.filename), hit.hint));
  };

  for (const dirent of entries) {
    if (!dirent.isFile() || !dirent.name.endsWith('.json')) {
      continue;
    }
    const jsonPath = path.join(exportsDir, dirent.name);
    try {
      const stat = await fs.promises.stat(jsonPath);
      if (stat.size <= 0 || stat.size > MAX_SUMMARY_JSON_BYTES) {
        continue;
      }
      const raw = await fs.promises.readFile(jsonPath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        continue;
      }
      const docGpu = typeof parsed.gpu === 'string' && parsed.gpu.trim() ? parsed.gpu.trim() : null;

      upsertHit(extractSummaryHintFromEntry(parsed, docGpu));

      for (const collectionKey of ['models', 'rust_wasm_144hz_verification'] as const) {
        const obj = parsed[collectionKey];
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          for (const val of Object.values(obj as Record<string, unknown>)) {
            if (val && typeof val === 'object' && !Array.isArray(val)) {
              upsertHit(extractSummaryHintFromEntry(val as Record<string, unknown>, docGpu));
            }
          }
        }
      }

      const resultsVal = parsed.results;
      if (Array.isArray(resultsVal)) {
        for (const item of resultsVal) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            upsertHit(extractSummaryHintFromEntry(item as Record<string, unknown>, docGpu));
          }
        }
      } else if (resultsVal && typeof resultsVal === 'object') {
        for (const val of Object.values(resultsVal as Record<string, unknown>)) {
          if (val && typeof val === 'object' && !Array.isArray(val)) {
            upsertHit(extractSummaryHintFromEntry(val as Record<string, unknown>, docGpu));
          }
        }
      }
    } catch {
      // Ignore malformed or partial JSON sidecars while training scripts write
    }
  }

  return index;
}

function formatFallbackPresetLabel(filename: string): string {
  const stem = filename.replace(/\.fmu$/i, '');
  const words = stem
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => {
      if (/^\d+dof$/i.test(w)) return w.toUpperCase().replace('DOF', '-DOF');
      if (/^(a100|h100|t4|l4|fmu|hgr20|can|ik|vrm)$/i.test(w)) return w.toUpperCase();
      if (/^gemmai$/i.test(w)) return 'Gemmai';
      if (/^openarm$/i.test(w)) return 'OpenArm';
      if (/^mujoco$/i.test(w)) return 'MuJoCo';
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  return words.join(' ') || stem;
}

function describeTrainedFmuPreset(
  filename: string,
  sizeBytes: number,
  modifiedAtIso: string,
  summary: FmuTrainingSummaryHint | undefined,
): TrainedFmuPresetMeta {
  const canonical = CANONICAL_TRAINED_FMU_BY_FILENAME.get(filename);
  const lower = filename.toLowerCase();
  const dofMatch = /(\d+)\s*dof/i.exec(lower);
  const inferredDof = summary?.dof ?? canonical?.dof ?? (dofMatch ? Number(dofMatch[1]) : null);

  let label = canonical?.label ?? formatFallbackPresetLabel(filename);
  let shortLabel = canonical?.shortLabel ?? label;
  let description =
    canonical?.description ?? 'Bespoke Gemmai ∞ FMI 3.0 + FMI-LS-WASM NeuralFMU archive';
  let architectureSummary =
    canonical?.architectureSummary ?? 'FMI 3.0 + FMI-LS-WASM · 144 Hz WASM';
  let category: TrainedFmuPresetMeta['category'] = canonical?.category ?? 'custom';
  let dof = inferredDof;
  let sortOrder = canonical?.sortOrder ?? 50;

  if (!canonical) {
    if (lower.includes('bimanual') || lower.includes('17dof')) {
      label = '17-DOF Bimanual OpenArm + Spine';
      shortLabel = '17-DOF Bimanual';
      description =
        'Bespoke Gemmai ∞ dual 8-DOF SteadyWin OpenArm + 1220 mm HGR20 torso lift spine NeuralFMU';
      architectureSummary = 'Dual 8-DOF OpenArm + 1220 mm HGR20 Spine · 144 Hz WASM';
      category = 'bimanual';
      dof = summary?.dof ?? 17;
      sortOrder = 10;
    } else if (lower.includes('humanoid') || lower.includes('23dof') || lower.includes('mujoco')) {
      label = '23-DOF MuJoCo Humanoid NeuralODE';
      shortLabel = '23-DOF Humanoid';
      description =
        'Bespoke 23-DOF real MuJoCo coupled humanoid NeuralODE with Lipschitz-bounded residuals';
      architectureSummary = 'Real MuJoCo Coupled Humanoid NeuralODE · 144 Hz WASM';
      category = 'humanoid';
      dof = summary?.dof ?? 23;
      sortOrder = 20;
    } else if (lower.includes('openarm') || lower.includes('7dof')) {
      label = '7-DOF SteadyWin OpenArm';
      shortLabel = '7-DOF OpenArm';
      description =
        'Bespoke Gemmai ∞ 7-DOF SteadyWin OpenArm CAN actuator chain with spectral-norm neural residual';
      architectureSummary = '7-DOF SteadyWin OpenArm CAN Chain · 144 Hz WASM';
      category = 'openarm';
      dof = summary?.dof ?? 7;
      sortOrder = 30;
    } else if (lower.includes('hgr20') || lower.includes('spine')) {
      label = '1220mm HGR20 Torso Lift Spine';
      shortLabel = '1220mm Spine';
      description =
        'Bespoke Gemmai ∞ 1220 mm HGR20 linear torso lift rail with NEMA 23 brake limits & drag-chain friction';
      architectureSummary = '1220 mm HGR20 Linear Rail + NEMA 23 Brake · 144 Hz WASM';
      category = 'spine';
      dof = summary?.dof ?? 1;
      sortOrder = 40;
    }
  }

  const posPct = summary?.posRmseReductionPct ?? canonical?.defaultPosRmseReductionPct ?? null;
  const velPct = summary?.velRmseReductionPct ?? canonical?.defaultVelRmseReductionPct ?? null;
  const peakJointPct =
    summary?.peakJointPosRmseReductionPct ?? canonical?.defaultPeakJointPosRmseReductionPct ?? null;
  const peakJointLabel =
    category === 'humanoid'
      ? 'gravity joints'
      : summary?.peakJointLabel ?? canonical?.defaultPeakJointLabel ?? null;
  const spectralBound = summary?.spectralBound ?? canonical?.defaultSpectralBound ?? null;
  const gpu = summary?.gpu ?? canonical?.defaultGpu ?? null;
  const modelVersion = summary?.modelVersion ?? canonical?.defaultModelVersion ?? null;
  const wasmVerified144Hz = Boolean(summary?.wasmVerified144Hz || canonical);
  const trained =
    Boolean(summary) || Boolean(canonical) || /(trained|a100|h100|t4|l4|gpu|neural)/i.test(lower);

  const badge =
    posPct !== null
      ? `-${posPct.toFixed(2)}% Pos RMSE`
      : trained
        ? 'GPU Trained'
        : 'Hardware FMU';

  return {
    filename,
    label,
    shortLabel,
    description,
    architectureSummary,
    sizeBytes,
    dof,
    category,
    badge,
    posRmseReductionPct: posPct,
    velRmseReductionPct: velPct,
    peakJointPosRmseReductionPct: peakJointPct,
    peakJointLabel,
    spectralBound,
    gpu,
    modelVersion,
    wasmHz: canonical?.wasmHz ?? 144,
    wasmVerified144Hz,
    trained,
    modifiedAtIso,
    downloadUrl: `/api/fmu/presets/${encodeURIComponent(filename)}`,
    sortOrder,
  };
}

/**
 * Enumerates safe, realpath-contained `.fmu` filenames currently present in `exports/fmu/`.
 */
async function enumerateAllowlistedFmuFiles(
  realDir: string,
): Promise<Map<string, { realFile: string; sizeBytes: number; modifiedAtIso: string }>> {
  const discovered = new Map<
    string,
    { realFile: string; sizeBytes: number; modifiedAtIso: string }
  >();
  const entries = await fs.promises
    .readdir(realDir, { withFileTypes: true })
    .catch(() => null);
  if (!entries) {
    return discovered;
  }

  for (const dirent of entries) {
    const name = dirent.name;
    if (!isSafeFmuBasename(name)) {
      continue;
    }
    const candidate = path.resolve(realDir, name);
    if (path.relative(realDir, candidate) !== name) {
      continue;
    }
    try {
      const realFile = await fs.promises.realpath(candidate);
      const realRel = path.relative(realDir, realFile);
      if (realRel.startsWith('..') || path.isAbsolute(realRel) || realRel !== name) {
        continue;
      }
      const stat = await fs.promises.stat(realFile);
      if (!stat.isFile() || stat.size < 22 || stat.size > MAX_FMU_PRESET_BYTES) {
        continue;
      }
      discovered.set(name, {
        realFile,
        sizeBytes: stat.size,
        modifiedAtIso: stat.mtime.toISOString(),
      });
    } catch {
      // Skip transient/unreadable entries cleanly
    }
  }

  return discovered;
}

const CODESIGN_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Concise studio asset name (2-5 words).' },
    family: {
      type: 'string',
      enum: [
        'cad_hard_surface',
        'curves_strands',
        'soft_body_xpbd',
        'creature_ik',
        'biome_terrain',
        'material_forge',
      ],
    },
    seed: { type: 'integer', description: 'Deterministic positive seed between 100 and 99999.' },
    materialPreset: {
      type: 'string',
      enum: [
        'thin_film_chrome',
        'optical_glass',
        'velvet_sheen',
        'carbon_kintsugi',
        'brushed_metal',
        'emissive_oled',
      ],
    },
    baseColor: { type: 'string', description: 'Hex color e.g. #8d97a6' },
    accentColor: { type: 'string', description: 'Hex accent color e.g. #e59a38' },
    roughness: { type: 'number', description: 'Surface roughness 0.05 to 0.95' },
    metalness: { type: 'number', description: 'Surface metalness 0.0 to 1.0' },
    wear: { type: 'number', description: 'Surface wear 0.0 to 1.0' },
    emissiveIntensity: { type: 'number', description: 'Emissive intensity 0.0 to 2.0' },
    explodeM: { type: 'number', description: 'Construction tier explode distance 0.0 to 0.3' },
    foleyProfile: {
      type: 'string',
      enum: ['metal_clang', 'glass_clink', 'hollow_wood', 'stone_crunch', 'soft_cloth'],
    },
    massKg: { type: 'number', description: 'Physical mass in kg between 0.5 and 200' },
    restitution: { type: 'number', description: 'Bounciness 0.05 to 0.8' },
    geometryOverrides: {
      type: 'object',
      description: 'Numeric overrides matching the chosen family sliders.',
      properties: {
        width: { type: 'number' },
        height: { type: 'number' },
        depth: { type: 'number' },
        bevel: { type: 'number' },
        gearTeeth: { type: 'number' },
        dialAngle: { type: 'number' },
        mode: { type: 'number' },
        radius: { type: 'number' },
        turns: { type: 'number' },
        strands: { type: 'number' },
        taper: { type: 'number' },
        stiffness: { type: 'number' },
        pressure: { type: 'number' },
        shards: { type: 'number' },
        legPairs: { type: 'number' },
        bodyLength: { type: 'number' },
        stanceRadius: { type: 'number' },
        bodyHeight: { type: 'number' },
        gaitSpeed: { type: 'number' },
        stepHeight: { type: 'number' },
        elevation: { type: 'number' },
        ruggedness: { type: 'number' },
        waterLevel: { type: 'number' },
        foliageDensity: { type: 'number' },
        rockCount: { type: 'number' },
        orbRadius: { type: 'number' },
        ringCount: { type: 'number' },
        cavityDepth: { type: 'number' },
        bevelDetail: { type: 'number' },
        plinthHeight: { type: 'number' },
        spinRate: { type: 'number' },
      },
    },
    designNote: { type: 'string', description: 'One concise sentence describing the synthesized recipe choices.' },
  },
  required: [
    'name',
    'family',
    'seed',
    'materialPreset',
    'baseColor',
    'accentColor',
    'roughness',
    'metalness',
    'foleyProfile',
    'massKg',
    'designNote',
  ],
};

const SYSTEM_INSTRUCTION = `You are the Principal Procedural 3D Asset Director inside Meraki Genesis Forge.
Translate the user's text description and/or reference image into a deterministic ProceduralRecipe mutation targeting one of the 6 engine families:
1. cad_hard_surface: beveled industrial/sci-fi/mechanical consoles, instruments, valves, reactor cores (sliders: width 0.35-1.25, height 0.28-0.95, depth 0.24-0.85, bevel 0.008-0.05, gearTeeth 8-24, dialAngle -135..135).
2. curves_strands: braided cables/ropes (mode 0), hard-crease swept industrial ducts/pipes (mode 1), organic vines/tentacles (mode 2), sculpted branching bonsai trees (mode 3). Sliders: mode 0-3, radius 0.025-0.12, turns 1-6, height 0.55-1.65, strands 2-6, taper 0.1-1.0.
3. soft_body_xpbd: ceremonial wind banners (mode 0), pressurized foil balloons/pods (mode 1), Voronoi fracture monoliths/relics (mode 2). Sliders: mode 0-2, width 0.45-1.4, height 0.65-1.75, stiffness 0.15-1.0, pressure 0-1, shards 6-18.
4. creature_ik: quadruped/hexapod/arachnid walkers and recon drones. Sliders: legPairs 2-4, bodyLength 0.38-0.95, stanceRadius 0.36-0.88, bodyHeight 0.26-0.68, gaitSpeed 0-3.5, stepHeight 0.03-0.2.
5. biome_terrain: contoured volcanic outcrops, rocky terraces, alpine springs, caustic water basins. Sliders: radius 0.75-1.85, elevation 0.25-0.95, ruggedness 0.2-1.0, waterLevel 0.04-0.42, foliageDensity 24-160, rockCount 4-20.
6. material_forge: shader calibration orbs & look-dev material studies. Sliders: orbRadius 0.22-0.48, ringCount 1-4, cavityDepth 0.04-0.16, bevelDetail 16-48, plinthHeight 0.08-0.32, spinRate 0-1.5.

Return strict JSON matching the schema with physically realistic hex colors, roughness/metalness, mass, and foley profile.`;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  // Clean JSON responses for malformed or oversized JSON payloads
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (!err || typeof err !== 'object') {
      return next();
    }
    const errObj = err as { type?: string; status?: number };
    if (errObj.type === 'entity.too.large' || errObj.status === 413) {
      return res.status(413).json({
        error: 'Request payload exceeds the 10 MB studio limit.',
      });
    }
    if (errObj.type === 'entity.parse.failed' || errObj.status === 400) {
      return res.status(400).json({
        error: 'Malformed JSON request body.',
      });
    }
    return next(err);
  });

  app.get('/api/health', async (_req, res) => {
    const dirPresent = await fs.promises
      .stat(FMU_EXPORTS_DIR)
      .then((s) => s.isDirectory())
      .catch(() => false);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      service: 'meraki-genesis-forge',
      uptimeSec: Math.round(process.uptime()),
      presetsDirectoryPresent: dirPresent,
    });
  });

  app.post('/api/codesign', async (req, res) => {
    try {
      const { prompt, imageBase64, imageMimeType, currentFamily } = (req.body ?? {}) as {
        prompt?: unknown;
        imageBase64?: unknown;
        imageMimeType?: unknown;
        currentFamily?: unknown;
      };

      const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
      const validImageBase64 = typeof imageBase64 === 'string' ? imageBase64.trim() : '';
      if (!trimmedPrompt && !validImageBase64) {
        return res.status(400).json({ error: 'Provide a text prompt or drop a reference photo to synthesize a recipe.' });
      }
      if (trimmedPrompt.length > MAX_CODESIGN_PROMPT_CHARS) {
        return res.status(400).json({
          error: `Prompt exceeds the ${MAX_CODESIGN_PROMPT_CHARS}-character limit.`,
        });
      }
      if (validImageBase64.length > MAX_CODESIGN_IMAGE_BASE64_CHARS) {
        return res.status(413).json({
          error: 'Reference image exceeds the maximum supported upload size.',
        });
      }
      const normalizedMime =
        typeof imageMimeType === 'string' && ALLOWED_IMAGE_MIME_TYPES.has(imageMimeType.toLowerCase())
          ? imageMimeType.toLowerCase()
          : 'image/jpeg';
      const safeFamily =
        typeof currentFamily === 'string' && currentFamily.length <= 64
          ? currentFamily
          : 'cad_hard_surface';

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a Gemini API key to enable live AI Co-Designer synthesis.',
        });
      }

      const textInstruction = trimmedPrompt
        ? `User prompt: "${trimmedPrompt}". Active studio family: ${safeFamily}. Synthesize the best matching procedural recipe.`
        : `Analyze this reference photo's form, surface material, and physical weight. Active studio family: ${safeFamily}. Synthesize the closest matching procedural recipe.`;

      const input = validImageBase64
        ? [
            {
              type: 'image' as const,
              mime_type: normalizedMime,
              data: validImageBase64,
            },
            {
              type: 'text' as const,
              text: textInstruction,
            },
          ]
        : textInstruction;

      const runInteraction = () =>
        withTimeout(
          ai.interactions.create({
            model: CODESIGN_MODEL,
            input,
            system_instruction: SYSTEM_INSTRUCTION,
            generation_config: { thinking_level: 'high' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: CODESIGN_SCHEMA,
            },
            store: false,
          }),
          CODESIGN_TIMEOUT_MS,
          'Co-Designer synthesis',
        );

      let interaction;
      try {
        interaction = await runInteraction();
      } catch (firstErr) {
        const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const isTransient = /\b(503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily)\b/i.test(firstMsg);
        if (!isTransient) throw firstErr;
        console.warn('[/api/codesign] transient error, retrying once:', firstMsg);
        await new Promise((resolve) => setTimeout(resolve, 1200));
        interaction = await runInteraction();
      }

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: "Couldn't generate a design for that prompt. Try adding a bit more detail." });
      }

      const parsed = JSON.parse(raw);
      return res.json({ mutation: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error';
      console.error('[/api/codesign] error:', message);
      if (/timed out/i.test(message)) {
        return res.status(504).json({
          error: 'Co-Designer synthesis timed out. Please try again in a moment.',
        });
      }
      if (/\b(503|UNAVAILABLE|high demand|overloaded)\b/i.test(message)) {
        return res.status(503).json({
          error: 'Co-Designer is experiencing high demand right now. Please try again in a moment.',
        });
      }
      if (/\b(429|RESOURCE_EXHAUSTED|rate limit|quota)\b/i.test(message)) {
        return res.status(429).json({
          error: 'Too many requests right now. Wait a few seconds and try again.',
        });
      }
      return res.status(500).json({
        error: "Couldn't synthesize that design right now. Please try again.",
      });
    }
  });

  // Read-only list of trained Gemmai ∞ Hardware .FMU presets in exports/fmu/
  app.get('/api/fmu/presets', async (_req, res) => {
    try {
      let realDir: string;
      try {
        realDir = await fs.promises.realpath(FMU_EXPORTS_DIR);
      } catch {
        return res.json({ presets: [], count: 0, directoryPresent: false });
      }

      const dirStat = await fs.promises.stat(realDir);
      if (!dirStat.isDirectory()) {
        return res.json({ presets: [], count: 0, directoryPresent: false });
      }

      const [discoveredFiles, summaryIndex] = await Promise.all([
        enumerateAllowlistedFmuFiles(realDir),
        loadFmuTrainingSummaryIndex(realDir),
      ]);

      const presets: TrainedFmuPresetMeta[] = [];
      for (const [name, info] of discoveredFiles.entries()) {
        presets.push(
          describeTrainedFmuPreset(
            name,
            info.sizeBytes,
            info.modifiedAtIso,
            summaryIndex.get(name),
          ),
        );
      }

      presets.sort((a, b) => a.sortOrder - b.sortOrder || a.filename.localeCompare(b.filename));
      res.setHeader('Cache-Control', 'no-cache');
      return res.json({
        presets,
        count: presets.length,
        directoryPresent: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to list FMU presets';
      console.error('[/api/fmu/presets] error:', message);
      return res.status(500).json({ error: 'Unable to enumerate trained FMU presets.' });
    }
  });

  // Path-traversal & allowlist-guarded read-only binary endpoint for a single trained .FMU archive
  app.get('/api/fmu/presets/:filename', async (req, res) => {
    const rawPath = (req.originalUrl ?? req.url ?? '').split('?')[0];
    const filename = req.params.filename ?? '';

    if (hasPathTraversalTokens(rawPath) || !isSafeFmuBasename(filename)) {
      return res.status(400).json({ error: 'Invalid FMU preset filename.' });
    }

    const resolvedDir = path.resolve(FMU_EXPORTS_DIR);
    const resolvedFile = path.resolve(resolvedDir, filename);
    const rel = path.relative(resolvedDir, resolvedFile);
    if (rel.startsWith('..') || path.isAbsolute(rel) || rel !== filename) {
      return res.status(400).json({ error: 'Invalid FMU preset path.' });
    }

    try {
      const realDir = await fs.promises.realpath(resolvedDir);
      const discoveredFiles = await enumerateAllowlistedFmuFiles(realDir);
      const entry = discoveredFiles.get(filename);

      if (!entry) {
        // Strictly reject any non-allowlisted filename with 400; return 404 only for a known canonical preset absent on disk
        if (CANONICAL_TRAINED_FMU_FILENAMES.has(filename)) {
          return res.status(404).json({ error: 'FMU preset not found.' });
        }
        return res.status(400).json({ error: 'Non-allowlisted FMU preset filename.' });
      }

      const realRel = path.relative(realDir, entry.realFile);
      if (realRel.startsWith('..') || path.isAbsolute(realRel) || realRel !== filename) {
        return res.status(400).json({ error: 'Invalid FMU preset path.' });
      }

      const bytes = await fs.promises.readFile(entry.realFile);
      if (bytes.byteLength < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        return res.status(502).json({ error: 'FMU preset archive is corrupt.' });
      }

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(bytes.byteLength));
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-cache');
      return res.status(200).send(bytes);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        if (CANONICAL_TRAINED_FMU_FILENAMES.has(filename)) {
          return res.status(404).json({ error: 'FMU preset not found.' });
        }
        return res.status(400).json({ error: 'Non-allowlisted FMU preset filename.' });
      }
      const message = err instanceof Error ? err.message : 'Failed to read FMU preset';
      console.error(`[/api/fmu/presets/${filename}] error:`, message);
      return res.status(500).json({ error: 'Unable to load trained FMU preset.' });
    }
  });

  // Catch any multi-segment path traversal attempts under /api/fmu/presets/* (never fall through to SPA 200)
  app.get('/api/fmu/presets/*', (_req, res) => {
    return res.status(400).json({ error: 'Invalid FMU preset path.' });
  });

  let viteServer: { close: () => Promise<void> } | null = null;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const fs = await import('fs');
    const zlib = await import('zlib');
    const distDir = path.resolve(__dirname, 'dist');
    const gzCache = new Map<string, { mtimeMs: number; gz: Buffer; contentType: string }>();
    const mimeByExt: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.html': 'text/html; charset=utf-8',
    };

    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || !/\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? ''))) {
        return next();
      }
      const reqPath = (req.path === '/' ? '/index.html' : req.path);
      const ext = path.extname(reqPath).toLowerCase();
      const contentType = mimeByExt[ext];
      if (!contentType) return next();

      const candidate = path.resolve(distDir, '.' + reqPath);
      if (!candidate.startsWith(distDir + path.sep) && candidate !== path.join(distDir, 'index.html')) {
        return next();
      }
      try {
        const stat = fs.statSync(candidate);
        if (!stat.isFile()) return next();
        let entry = gzCache.get(candidate);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(candidate);
          entry = { mtimeMs: stat.mtimeMs, gz: zlib.gzipSync(raw, { level: 6 }), contentType };
          gzCache.set(candidate, entry);
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', entry.contentType);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(entry.gz.byteLength));
        res.setHeader(
          'Cache-Control',
          reqPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
        if (req.method === 'HEAD') return res.end();
        return res.end(entry.gz);
      } catch {
        return next();
      }
    });

    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meraki Genesis Forge listening on http://localhost:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 60_000;
  httpServer.maxRequestsPerSocket = 1_000;

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[meraki-server] Received ${signal}, shutting down gracefully...`);

    const forceExitTimer = setTimeout(() => {
      console.warn('[meraki-server] Forced exit after graceful shutdown timeout.');
      process.exit(1);
    }, 5_000);
    forceExitTimer.unref();

    const closeHttp = new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
      const srv = httpServer as typeof httpServer & { closeIdleConnections?: () => void };
      srv.closeIdleConnections?.();
    });

    const closeVite = viteServer ? viteServer.close().catch(() => {}) : Promise.resolve();

    void Promise.allSettled([closeHttp, closeVite]).then(() => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
