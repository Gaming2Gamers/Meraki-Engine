import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/codesign', async (req, res) => {
    try {
      const { prompt, imageBase64, imageMimeType, currentFamily } = req.body as {
        prompt?: string;
        imageBase64?: string;
        imageMimeType?: string;
        currentFamily?: string;
      };

      const trimmedPrompt = (prompt ?? '').trim();
      if (!trimmedPrompt && !imageBase64) {
        return res.status(400).json({ error: 'Provide a text prompt or drop a reference photo to synthesize a recipe.' });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a Gemini API key to enable live AI Co-Designer synthesis.',
        });
      }

      const textInstruction = trimmedPrompt
        ? `User prompt: "${trimmedPrompt}". Active studio family: ${currentFamily ?? 'cad_hard_surface'}. Synthesize the best matching procedural recipe.`
        : `Analyze this reference photo's form, surface material, and physical weight. Active studio family: ${currentFamily ?? 'cad_hard_surface'}. Synthesize the closest matching procedural recipe.`;

      const input = imageBase64
        ? [
            {
              type: 'image' as const,
              mime_type: imageMimeType || 'image/jpeg',
              data: imageBase64,
            },
            {
              type: 'text' as const,
              text: textInstruction,
            },
          ]
        : textInstruction;

      const runInteraction = () =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input,
          system_instruction: SYSTEM_INSTRUCTION,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: CODESIGN_SCHEMA,
          },
          store: false,
        });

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

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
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
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
