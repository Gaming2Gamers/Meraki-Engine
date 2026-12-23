import {
  ProceduralRecipe,
  SanityGateReport,
  SpatialEnclosureMode,
  SpatialRealityId,
  SpatialRealitySelection,
} from '../types/recipe';

export interface SpatialRealitySpec {
  id: SpatialRealityId;
  slug: string;
  name: string;
  shortLabel: string;
  signatureLook: string;
  mechanicsSummary: string;
  defaultEnclosure: Exclude<SpatialEnclosureMode, 'none'>;
  accentHex: string;
  backgroundHex: number;
  fogHex: number;
  floorHex: number;
  keyColorHex: number;
  keyIntensity: number;
  fillColorHex: number;
  fillIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  environmentIntensity: number;
}

export interface RobloxBrickColor {
  id: number;
  name: string;
  hex: string;
  r: number;
  g: number;
  b: number;
}

export const ROBLOX_BRICK_COLORS: readonly RobloxBrickColor[] = [
  { id: 1, name: 'White', hex: '#f2f3f3', r: 242, g: 243, b: 243 },
  { id: 194, name: 'Medium stone grey', hex: '#a3a2a5', r: 163, g: 162, b: 165 },
  { id: 199, name: 'Dark stone grey', hex: '#635f62', r: 99, g: 95, b: 98 },
  { id: 26, name: 'Black', hex: '#1b2a35', r: 27, g: 42, b: 53 },
  { id: 21, name: 'Bright red', hex: '#c4281c', r: 196, g: 40, b: 28 },
  { id: 106, name: 'Bright orange', hex: '#da8541', r: 218, g: 133, b: 65 },
  { id: 24, name: 'Bright yellow', hex: '#f5cd30', r: 245, g: 205, b: 48 },
  { id: 37, name: 'Bright green', hex: '#4b974b', r: 75, g: 151, b: 75 },
  { id: 28, name: 'Dark green', hex: '#287f47', r: 40, g: 127, b: 71 },
  { id: 23, name: 'Bright blue', hex: '#0d69ac', r: 13, g: 105, b: 172 },
  { id: 102, name: 'Medium blue', hex: '#6e99ca', r: 110, g: 153, b: 202 },
  { id: 104, name: 'Bright violet', hex: '#6b327c', r: 107, g: 50, b: 124 },
  { id: 221, name: 'Hot pink', hex: '#ff66cc', r: 255, g: 102, b: 204 },
  { id: 192, name: 'Reddish brown', hex: '#694028', r: 105, g: 64, b: 40 },
  { id: 217, name: 'Brown', hex: '#7c5c46', r: 124, g: 92, b: 70 },
  { id: 5, name: 'Brick yellow', hex: '#d7c59a', r: 215, g: 197, b: 154 },
  { id: 105, name: 'Br. yellowish orange', hex: '#e29b40', r: 226, g: 155, b: 64 },
  { id: 107, name: 'Bright bluish green', hex: '#008f9c', r: 0, g: 143, b: 156 },
] as const;

export const SPATIAL_REALITY_STYLES: readonly SpatialRealitySpec[] = [
  {
    id: 0,
    slug: 'classic_elysium',
    name: 'Classic Elysium',
    shortLabel: '0 Classic',
    signatureLook: 'Stylized Ling Shan archipelago baseline with HDR PMREM radiance IBL',
    mechanicsSummary: 'Baseline Elysium world tier (Priority Tier 3) with sunlit coastal radiance',
    defaultEnclosure: 'sphere',
    accentHex: '#38bdf8',
    backgroundHex: 0x7bc2e6,
    fogHex: 0x9cd4ee,
    floorHex: 0xb9b49e,
    keyColorHex: 0xfff3d8,
    keyIntensity: 2.95,
    fillColorHex: 0x9ad8ff,
    fillIntensity: 1.05,
    rimColorHex: 0xffe4b8,
    rimIntensity: 1.45,
    hemiSkyHex: 0xb9e5ff,
    hemiGroundHex: 0x62705a,
    hemiIntensity: 0.92,
    environmentIntensity: 1.12,
  },
  {
    id: 1,
    slug: 'hyper_pbr',
    name: 'Hyper-Realistic (Hyper-PBR)',
    shortLabel: '1 Hyper-PBR',
    signatureLook: 'Triplanar micro-detail, contact-shadow cavity darkening, Fresnel sheen & filmic ACES contrast',
    mechanicsSummary: 'Photoreal surface micro-relief with crisp ACES specular roll-off & cavity contrast',
    defaultEnclosure: 'sphere',
    accentHex: '#e59a38',
    backgroundHex: 0x10131a,
    fogHex: 0x10131a,
    floorHex: 0x161a24,
    keyColorHex: 0xfff0dd,
    keyIntensity: 3.15,
    fillColorHex: 0xb2d0ff,
    fillIntensity: 0.72,
    rimColorHex: 0xffe0bd,
    rimIntensity: 2.1,
    hemiSkyHex: 0xcbe0ff,
    hemiGroundHex: 0x181c24,
    hemiIntensity: 0.48,
    environmentIntensity: 1.25,
  },
  {
    id: 2,
    slug: 'minecraft_reality',
    name: 'Minecraft Reality',
    shortLabel: '2 Minecraft',
    signatureLook: 'True 3D 1.0 m instanced voxel blocks, 16×16 procedural textures, Ore, Slime Pads & TNT',
    mechanicsSummary: '1.0 m voxel world with Oak/Birch/Spruce/Cherry trees, bouncy Slime Pads & chain TNT',
    defaultEnclosure: 'hex_prism',
    accentHex: '#5fd44c',
    backgroundHex: 0x87bfff,
    fogHex: 0x9ecaff,
    floorHex: 0x5b8f38,
    keyColorHex: 0xfffbe8,
    keyIntensity: 2.55,
    fillColorHex: 0xc7e0ff,
    fillIntensity: 1.15,
    rimColorHex: 0xfff6d6,
    rimIntensity: 0.85,
    hemiSkyHex: 0xbde0ff,
    hemiGroundHex: 0x4b6333,
    hemiIntensity: 1.15,
    environmentIntensity: 0.55,
  },
  {
    id: 3,
    slug: 'anime_toon',
    name: 'Anime Toon',
    shortLabel: '3 Anime Toon',
    signatureLook: '3-band stepped cel-shading, cool indigo shadows, sakura/cyan rim kickers & ink outlines',
    mechanicsSummary: 'Kuwahara painterly smoothing with MRT Sobel ink contours & vibrant cel bands',
    defaultEnclosure: 'sphere',
    accentHex: '#ff7eb6',
    backgroundHex: 0xdbe6fb,
    fogHex: 0xe6e8fb,
    floorHex: 0xc8d2ec,
    keyColorHex: 0xfff8f4,
    keyIntensity: 2.8,
    fillColorHex: 0x8ea4ff,
    fillIntensity: 0.9,
    rimColorHex: 0xff86c8,
    rimIntensity: 2.4,
    hemiSkyHex: 0xe8f0ff,
    hemiGroundHex: 0x535a8f,
    hemiIntensity: 0.85,
    environmentIntensity: 0.4,
  },
  {
    id: 4,
    slug: 'cyberpunk_2080',
    name: 'Cyber Wireframe / Cyberpunk 2080',
    shortLabel: '4 Cyber 2080',
    signatureLook: 'Obsidian matrix grid with #0095ff cyan topo lines & #ffd700 Kintsugi seams',
    mechanicsSummary: '3D Arcology Sky-Towers, holo billboards, 30 Maglev cars, Cyber-Boost Hoops & ICE drones',
    defaultEnclosure: 'hex_prism',
    accentHex: '#0095ff',
    backgroundHex: 0x050912,
    fogHex: 0x060b16,
    floorHex: 0x070d18,
    keyColorHex: 0x55b8ff,
    keyIntensity: 2.3,
    fillColorHex: 0x0066cc,
    fillIntensity: 0.75,
    rimColorHex: 0xffd700,
    rimIntensity: 3.4,
    hemiSkyHex: 0x1b4b80,
    hemiGroundHex: 0x04070e,
    hemiIntensity: 0.45,
    environmentIntensity: 0.75,
  },
  {
    id: 5,
    slug: 'wandavision_1950s_crt',
    name: 'WandaVision 1950s CRT',
    shortLabel: '5 1950s CRT',
    signatureLook: 'Silver-gelatin monochrome sitcom broadcast with raster scanlines, warm CRT halation & grain',
    mechanicsSummary: '6-sided crimson WandaVision Hex Prism broadcast stage with analog phosphor vignette',
    defaultEnclosure: 'hex_prism',
    accentHex: '#ef4444',
    backgroundHex: 0x1c1c1e,
    fogHex: 0x1f1f22,
    floorHex: 0x2b2b2e,
    keyColorHex: 0xfff8ec,
    keyIntensity: 3.1,
    fillColorHex: 0xcfd2d8,
    fillIntensity: 0.82,
    rimColorHex: 0xffffff,
    rimIntensity: 2.6,
    hemiSkyHex: 0xe6e6e8,
    hemiGroundHex: 0x222225,
    hemiIntensity: 0.52,
    environmentIntensity: 0.88,
  },
  {
    id: 6,
    slug: 'comic_halftone',
    name: 'Comic Halftone',
    shortLabel: '6 Halftone',
    signatureLook: 'Spider-Verse posterized comic panels with rotated Ben-Day halftone shadow dots & ink outlines',
    mechanicsSummary: 'Posterized ink shading with rotated 45° Ben-Day dot screen & bold MRT Sobel outlines',
    defaultEnclosure: 'hex_prism',
    accentHex: '#f59e0b',
    backgroundHex: 0xf4ecd8,
    fogHex: 0xf4ecd8,
    floorHex: 0xe5d8b8,
    keyColorHex: 0xfffaf0,
    keyIntensity: 2.9,
    fillColorHex: 0x90b4f0,
    fillIntensity: 0.8,
    rimColorHex: 0xffd055,
    rimIntensity: 1.9,
    hemiSkyHex: 0xfff8e6,
    hemiGroundHex: 0x766c5a,
    hemiIntensity: 0.85,
    environmentIntensity: 0.35,
  },
  {
    id: 7,
    slug: 'neon_synthwave',
    name: 'Neon Synthwave',
    shortLabel: '7 Synthwave',
    signatureLook: 'Midnight violet-indigo outrun realm with glowing magenta/cyan XZ grid, contour rings & lasers',
    mechanicsSummary: 'Outrun horizon grid, neon laser sweeps & Cyberpunk 2080 skyline silhouette overlay',
    defaultEnclosure: 'sphere',
    accentHex: '#ff2bd6',
    backgroundHex: 0x130728,
    fogHex: 0x190935,
    floorHex: 0x120826,
    keyColorHex: 0xff3fd8,
    keyIntensity: 2.65,
    fillColorHex: 0x00e5ff,
    fillIntensity: 1.85,
    rimColorHex: 0x00f2ff,
    rimIntensity: 3.3,
    hemiSkyHex: 0x6f2ca8,
    hemiGroundHex: 0x140624,
    hemiIntensity: 0.58,
    environmentIntensity: 0.92,
  },
  {
    id: 8,
    slug: 'roblox_reality',
    name: 'Roblox Reality',
    shortLabel: '8 Roblox',
    signatureLook: 'Glossy ABS plastic BrickColors, 2m×1m×2m raised 4×4 studded baseplates & Obby Jump Pads',
    mechanicsSummary: 'ABS plastic brick trees, studded terrain cliffs & floating Neon Rainbow Obby Pads',
    defaultEnclosure: 'sphere',
    accentHex: '#3b82f6',
    backgroundHex: 0x7ab9f5,
    fogHex: 0x98caf8,
    floorHex: 0x4b974b,
    keyColorHex: 0xfffdf5,
    keyIntensity: 2.85,
    fillColorHex: 0xd1e7ff,
    fillIntensity: 1.1,
    rimColorHex: 0xffffff,
    rimIntensity: 1.5,
    hemiSkyHex: 0xd6ecff,
    hemiGroundHex: 0x5c7c5c,
    hemiIntensity: 1.02,
    environmentIntensity: 0.95,
  },
] as const;

export function getSpatialRealitySpec(selection?: SpatialRealitySelection): SpatialRealitySpec | null {
  if (selection === undefined || selection === 'studio') return null;
  return SPATIAL_REALITY_STYLES.find((s) => s.id === selection) ?? SPATIAL_REALITY_STYLES[0];
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.padEnd(6, '8').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 163, g: 162, b: 165 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function relativeLuminanceFromHex(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Deterministic nearest Roblox BrickColor quantizer (Euclidean sRGB distance).
 */
export function quantizeHexToRobloxBrickColor(hex: string): RobloxBrickColor {
  const { r, g, b } = parseHexRgb(hex);
  let best = ROBLOX_BRICK_COLORS[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const brick of ROBLOX_BRICK_COLORS) {
    const dr = r - brick.r;
    const dg = g - brick.g;
    const db = b - brick.b;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = brick;
    }
  }
  return best;
}

export interface SpatialRealityReadinessItem {
  id: SpatialRealityId;
  name: string;
  status: 'optimal' | 'watch';
  note: string;
  adaptationTip: string;
}

export interface SpatialRealityCompatibilityProfile {
  priorityStack: [string, string, string];
  supportedEnclosures: ['SPHERE', 'HEX_PRISM'];
  maxNestedDomes: 16;
  maxDomeRadiusM: 260;
  fullWorldRadiusM: 1600;
  recommendedBrickColor: { id: number; name: string; hex: string };
  shaderHints: {
    toonOutlineThicknessM: number;
    cyberKintsugiSeamBoost: number;
    crtMinLuminanceFloor: number;
    voxelScaleSnapM: number;
    halftoneDotScale: number;
    robloxAbsRoughness: number;
  };
  optimalCount: number;
  realities: SpatialRealityReadinessItem[];
}

/**
 * Evaluates how cleanly a procedural asset translates across all 9 Elysium Spatial Reality Styles
 * and emits runtime shader hints embedded into ELYSIUM `.GLB` / `.elysium.json` exports.
 */
export function evaluateSpatialRealityProfile(
  recipe: ProceduralRecipe,
  audit?: Pick<SanityGateReport, 'boundsM' | 'triangles' | 'drawCalls'> | null,
): SpatialRealityCompatibilityProfile {
  const baseHex = recipe.materialParams.baseColor || '#8c94a0';
  const accentHex = recipe.materialParams.accentColor || '#e59a38';
  const baseLum = relativeLuminanceFromHex(baseHex);
  const accentLum = relativeLuminanceFromHex(accentHex);
  const lumSpread = Math.abs(baseLum - accentLum);
  const metalness = recipe.materialParams.metalness ?? 0.35;
  const roughness = recipe.materialParams.roughness ?? 0.45;
  const maxDim = audit
    ? Math.max(audit.boundsM.w, audit.boundsM.h, audit.boundsM.d)
    : 1.0;
  const minDim = audit
    ? Math.min(audit.boundsM.w, audit.boundsM.h, audit.boundsM.d)
    : 0.2;

  const brick = quantizeHexToRobloxBrickColor(baseHex);
  const toonOutlineThicknessM = Number(Math.max(0.0025, Math.min(0.028, maxDim * 0.0065)).toFixed(4));
  const crtMinLuminanceFloor = baseLum < 0.16 ? 0.14 : 0.06;

  const realities: SpatialRealityReadinessItem[] = [
    {
      id: 0,
      name: 'Classic Elysium',
      status: 'optimal',
      note: 'Calibrated PBR albedo & normals read cleanly under Ling Shan archipelago HDR PMREM IBL.',
      adaptationTip: 'Serves as Tier 3 baseline fallback outside nested domes.',
    },
    {
      id: 1,
      name: 'Hyper-Realistic (Hyper-PBR)',
      status: roughness < 0.06 && metalness > 0.96 ? 'watch' : 'optimal',
      note:
        roughness < 0.06 && metalness > 0.96
          ? 'Mirror-smooth chrome reflects environment strictly; micro-roughness variation improves triplanar detail.'
          : 'Material roughness/metalness contrast supports triplanar micro-detail & ACES cavity shading.',
      adaptationTip: 'Raise Wear or Normal Strength slightly if close-up macro inspection feels too uniform.',
    },
    {
      id: 2,
      name: 'Minecraft Reality',
      status: minDim < 0.03 ? 'watch' : 'optimal',
      note:
        minDim < 0.03
          ? `Thin ${Math.round(minDim * 1000)} mm sub-profile reads delicately beside 1.0 m voxel blocks.`
          : 'Silhouette proportions hold clear recognition against 1.0 m instanced voxel geometry.',
      adaptationTip: '16×16 procedural albedo quantization preserves silhouette clarity near Slime Pads & Ore.',
    },
    {
      id: 3,
      name: 'Anime Toon',
      status: metalness > 0.88 && lumSpread < 0.12 ? 'watch' : 'optimal',
      note:
        metalness > 0.88 && lumSpread < 0.12
          ? 'High metalness with narrow base/accent luminance relies on sakura/cyan rim kickers for form separation.'
          : '3-band cel steps, cool indigo shadows & Sobel ink outlines separate primary/secondary forms cleanly.',
      adaptationTip: `Auto outline offset ${(toonOutlineThicknessM * 1000).toFixed(1)} mm keeps silhouette lines crisp.`,
    },
    {
      id: 4,
      name: 'Cyber Wireframe / Cyberpunk 2080',
      status: 'optimal',
      note: 'Obsidian matrix remap with #0095ff cyan topo contours & #ffd700 Kintsugi edge seams locks onto bevels.',
      adaptationTip: 'Sharp 90° bevel creases amplify gold Kintsugi rim visibility against Arcology skyline.',
    },
    {
      id: 5,
      name: 'WandaVision 1950s CRT',
      status: baseLum < 0.14 && lumSpread < 0.15 ? 'watch' : 'optimal',
      note:
        baseLum < 0.14 && lumSpread < 0.15
          ? 'Very dark low-contrast finish can crush into black in silver-gelatin monochrome broadcast.'
          : 'Value separation survives monochrome silver-gelatin conversion & CRT raster halation cleanly.',
      adaptationTip: `Luminance floor ${Math.round(crtMinLuminanceFloor * 100)}% lifts deep shadow detail on 1950s CRT.`,
    },
    {
      id: 6,
      name: 'Comic Halftone',
      status: lumSpread < 0.1 ? 'watch' : 'optimal',
      note:
        lumSpread < 0.1
          ? 'Subtle base/accent tone delta; rotated Ben-Day halftone dots carry midtone shadow punch.'
          : 'Strong tonal contrast pops under Spider-Verse posterized ink & rotated 45° Ben-Day dots.',
      adaptationTip: 'Bold ink contours emphasize mechanical silhouette breaks at panel scale.',
    },
    {
      id: 7,
      name: 'Neon Synthwave',
      status: 'optimal',
      note: 'Dual magenta/cyan directional kickers & specular Fresnel edge sheen integrate cleanly over XZ grid.',
      adaptationTip: 'Metallic and clearcoat surfaces pick up horizon magenta/cyan contour reflections.',
    },
    {
      id: 8,
      name: 'Roblox Reality',
      status: 'optimal',
      note: `Quantizes cleanly to glossy ABS BrickColor "${brick.name}" (${brick.hex}) on 4×4 studded baseplates.`,
      adaptationTip: 'ABS clearcoat roughness 0.22 matches native 2m×1m×2m studded bricks & Obby pads.',
    },
  ];

  const optimalCount = realities.filter((r) => r.status === 'optimal').length;

  return {
    priorityStack: [
      'Personal Visor Override',
      'Smallest Nested Dome/Hex (up to 16 nested, <= 260m or 1600m world)',
      'Classic Elysium (ID 0)',
    ],
    supportedEnclosures: ['SPHERE', 'HEX_PRISM'],
    maxNestedDomes: 16,
    maxDomeRadiusM: 260,
    fullWorldRadiusM: 1600,
    recommendedBrickColor: { id: brick.id, name: brick.name, hex: brick.hex },
    shaderHints: {
      toonOutlineThicknessM,
      cyberKintsugiSeamBoost: Number((0.75 + metalness * 0.5).toFixed(2)),
      crtMinLuminanceFloor,
      voxelScaleSnapM: 1.0,
      halftoneDotScale: Number(Math.max(4.0, Math.min(9.0, 6.2)).toFixed(1)),
      robloxAbsRoughness: 0.22,
    },
    optimalCount,
    realities,
  };
}
