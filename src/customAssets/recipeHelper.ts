import {
  ColliderPrimitiveType,
  FoleyProfileId,
  MaterialPresetId,
  ProceduralRecipe,
  VrmAnchor,
} from '../types/recipe';

export interface PresetSpecInput {
  customAssetId: string;
  presetId: string;
  name: string;
  seed: number;
  geometryParams: Record<string, number>;
  materialPreset?: MaterialPresetId;
  baseColor: string;
  accentColor: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  wear?: number;
  colliderStrategy?: ColliderPrimitiveType;
  paddingM?: number;
  massKg?: number;
  foleyProfile?: FoleyProfileId;
  baseFreqHz?: number;
  vrmAnchors?: VrmAnchor[];
}

export function makeCustomRecipe(spec: PresetSpecInput): ProceduralRecipe {
  return {
    version: '1.0.0',
    name: spec.name,
    seed: spec.seed,
    family: 'custom_asset',
    customAssetId: spec.customAssetId,
    presetId: spec.presetId,
    geometryParams: spec.geometryParams,
    constructionTiers: {
      explodeM: 0,
      wallThicknessM: 0.018,
      showInternalFrame: true,
      hallmarkDeboss: true,
    },
    materialParams: {
      preset: spec.materialPreset ?? 'brushed_metal',
      baseColor: spec.baseColor,
      accentColor: spec.accentColor,
      roughness: spec.roughness ?? 0.3,
      metalness: spec.metalness ?? 0.7,
      clearcoat: spec.clearcoat ?? 0.4,
      normalStrength: 0.45,
      wear: spec.wear ?? 0.08,
      emissiveIntensity: 0.65,
      patternScale: 2.0,
    },
    colliderParams: {
      strategy: spec.colliderStrategy ?? 'compound_boxes',
      paddingM: spec.paddingM ?? 0.008,
      autoGround: true,
    },
    physicsParams: {
      massKg: spec.massKg ?? 10,
      friction: 0.65,
      restitution: 0.16,
      windStrength: 0,
      damping: 0.12,
    },
    audioParams: {
      profile: spec.foleyProfile ?? 'metal_clang',
      baseFreqHz: spec.baseFreqHz ?? 340,
      resonance: 0.48,
      decaySec: 0.52,
    },
    vrmAnchors: spec.vrmAnchors ?? [],
  };
}
