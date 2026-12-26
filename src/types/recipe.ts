import type { PcbScratchLayout } from '../customAssets/electronics/pcbScratch';

export type AssetFamilyId =
  | 'custom_asset'
  | 'cad_hard_surface'
  | 'curves_strands'
  | 'soft_body_xpbd'
  | 'creature_ik'
  | 'biome_terrain'
  | 'material_forge';

export type MaterialPresetId =
  | 'thin_film_chrome'
  | 'optical_glass'
  | 'velvet_sheen'
  | 'carbon_kintsugi'
  | 'brushed_metal'
  | 'emissive_oled';

export type FoleyProfileId =
  | 'metal_clang'
  | 'glass_clink'
  | 'hollow_wood'
  | 'stone_crunch'
  | 'soft_cloth';

export type CycloramaPresetId =
  | 'bright_editorial'
  | 'neutral_studio'
  | 'dark_broadcast'
  | 'outdoor_sky';

export type StudioLightingPresetId =
  | 'cinematic_3point'
  | 'dramatic_rim'
  | 'soft_overcast'
  | 'golden_studio';

export type SpatialRealityId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type SpatialRealitySelection = 'studio' | SpatialRealityId;

export type SpatialEnclosureMode = 'none' | 'sphere' | 'hex_prism';

export type ColorGradeId = 'agx' | 'aces_filmic' | 'velvia' | 'noir';

export type AovModeId =
  | 'beauty'
  | 'normals'
  | 'wireframe'
  | 'roughness'
  | 'colliders'
  | 'uv_checker'
  | 'linear_depth';

export type ColliderPrimitiveType =
  | 'compound_boxes'
  | 'capsules'
  | 'obb'
  | 'convex_hull'
  | 'heightfield'
  | 'sphere_cluster';

export type VrmAnchorRole =
  | 'hand_grip_r'
  | 'hand_grip_l'
  | 'sit_bone'
  | 'passenger_sit_bone'
  | 'foot_rest_l'
  | 'foot_rest_r'
  | 'strap_mount'
  | 'look_target'
  | 'shoulder_weld'
  | 'holster_mount'
  | 'ads_eye'
  | 'muzzle_tip'
  | 'mag_grab'
  | 'mouth_bite'
  | 'interact_point'
  | 'carry_center';

export type VrmHumanoidBoneName =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'upperChest'
  | 'neck'
  | 'head'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftHand'
  | 'rightHand'
  | 'leftFoot'
  | 'rightFoot';

export type VrmGripPose =
  | 'pistol'
  | 'rifle_foregrip'
  | 'power_grip'
  | 'pinch'
  | 'open_palm'
  | 'cradle'
  | 'button_poke'
  | 'seated'
  | 'mount'
  | 'stow'
  | 'sightline'
  | 'muzzle';

export type KinematicConstraintType =
  | 'fixed_lock'
  | 'hinge_1dof'
  | 'ball_socket_3dof'
  | 'prismatic_slide'
  | 'planar_2dof'
  | 'spring_tether';

export interface KinematicConstraintSpec {
  type: KinematicConstraintType;
  /** Primary hinge/slide/cone unit axis in anchor local space */
  axis: [number, number, number];
  /** Angular limit [minDeg, maxDeg] for `hinge_1dof` */
  hingeLimitsDeg?: [number, number];
  /** Maximum cone half-angle (degrees) around `axis` for `ball_socket_3dof` */
  swingLimitDeg?: number;
  /** Twist limits [minDeg, maxDeg] around `axis` for `ball_socket_3dof` */
  twistLimitDeg?: [number, number];
  /** Linear travel limits [minM, maxM] along `axis` (`prismatic_slide`) or max radius (`spring_tether`) */
  linearLimitM?: [number, number];
  /** Lateral plane bounds [halfWidthM, halfDepthM] for `planar_2dof` */
  planarHalfExtentsM?: [number, number];
  /** Auto-snap capture radius (meters) */
  snapToleranceM: number;
  /** Locks attached object flush to socket transform with zero drift once snapped */
  autoLock: boolean;
  /** Optional spring stiffness (0..1) and damping (0..1) for compliant/tether joints */
  stiffness?: number;
  damping?: number;
  /** Optional detachment threshold force in Newtons (undefined = never breaks) */
  breakForceN?: number;
}

export interface VrmAnchor {
  id: string;
  role: VrmAnchorRole;
  occupant?:
    | 'pilot'
    | 'driver'
    | 'rider'
    | 'copilot'
    | 'passenger_1'
    | 'passenger_2'
    | 'passenger_3'
    | 'pillion';
  /** Standard VRM 1.0 humanoid bone target for ELYSIUM / Unity / Godot / Unreal IK */
  vrmBone?: VrmHumanoidBoneName;
  /** Human-readable socket label for studio HUD & ELYSIUM inspector */
  label?: string;
  /** Hand/body pose hint for VR controllers & VRM finger/limb IK */
  gripPose?: VrmGripPose;
  /** Physical joint limits & snap-lock rules for attached items and VRM limbs */
  kinematicConstraint?: KinematicConstraintSpec;
  position: [number, number, number];
  rotationEuler: [number, number, number];
}

export type PartSocketRole = 'plug' | 'receptacle' | 'flange' | 'hinge' | 'pivot';

export interface PartSocketInterfaceSpec {
  boltCount?: number;
  boltCircleM?: number;
  boreDiameterM?: number;
  outerDiameterM?: number;
  shaftDiameterM?: number;
  shaftLengthM?: number;
  widthM?: number;
  thicknessM?: number;
  threadSpec?: string;
  clearanceM?: number;
}

export interface PartSocket {
  id: string;
  /** Shared mechanical/electrical mating identifier matching `objectRelationships.ts` */
  socketId: string;
  role: PartSocketRole;
  label?: string;
  protocol?: string;
  /** Local-space mating point in real-world meters (Y-up) */
  position: [number, number, number];
  /** Outward unit mating normal vector (child mates with `childAxis = -parentAxis`) */
  axis: [number, number, number];
  /** Equivalent Euler rotation (radians, XYZ) aligning local +Z with `axis` */
  rotationEuler: [number, number, number];
  /** Optional physical tolerance & fastener dimensions for fit checking */
  interfaceSpec?: PartSocketInterfaceSpec;
  /** Optional catalog `customAssetId` this socket is designed to mate with */
  connectsToId?: string;
}

export interface MaterialParams {
  preset: MaterialPresetId;
  baseColor: string;
  accentColor: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  normalStrength: number;
  wear: number;
  emissiveIntensity: number;
  patternScale: number;
}

export interface ColliderParams {
  strategy: ColliderPrimitiveType;
  paddingM: number;
  autoGround: boolean;
}

export interface PhysicsParams {
  massKg: number;
  friction: number;
  restitution: number;
  windStrength: number;
  damping: number;
}

export interface AudioParams {
  profile: FoleyProfileId;
  baseFreqHz: number;
  resonance: number;
  decaySec: number;
}

export interface ConstructionTierParams {
  explodeM: number;
  wallThicknessM: number;
  showInternalFrame: boolean;
  hallmarkDeboss: boolean;
}

export interface ProceduralRecipe {
  version: '1.0.0';
  name: string;
  seed: number;
  family: AssetFamilyId;
  customAssetId?: string;
  presetId: string;
  geometryParams: Record<string, number>;
  constructionTiers: ConstructionTierParams;
  materialParams: MaterialParams;
  colliderParams: ColliderParams;
  physicsParams: PhysicsParams;
  audioParams: AudioParams;
  vrmAnchors: VrmAnchor[];
  partSockets?: PartSocket[];
  pcbScratch?: PcbScratchLayout;
}

export interface SliderOption {
  value: number;
  label: string;
}

export interface SliderSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  options?: SliderOption[];
}

export interface FamilyStarterPreset {
  id: string;
  label: string;
  recipe: ProceduralRecipe;
}

export interface FamilyDefinition {
  id: AssetFamilyId;
  shortLabel: string;
  title: string;
  description: string;
  sliders: SliderSpec[];
  presets: FamilyStarterPreset[];
}

export interface ColliderBoxData {
  type: 'box';
  center: [number, number, number];
  halfExtents: [number, number, number];
  quaternion: [number, number, number, number];
}

export interface ColliderCapsuleData {
  type: 'capsule';
  center: [number, number, number];
  radius: number;
  halfHeight: number;
  quaternion: [number, number, number, number];
}

export interface ColliderSphereData {
  type: 'sphere';
  center: [number, number, number];
  radius: number;
}

export interface ColliderHeightfieldData {
  type: 'heightfield';
  rows: number;
  cols: number;
  widthM: number;
  depthM: number;
  minY: number;
  maxY: number;
  heights: number[];
}

export interface ColliderConvexHullData {
  type: 'convex_hull';
  vertices: [number, number, number][];
}

export type ColliderPrimitiveData =
  | ColliderBoxData
  | ColliderCapsuleData
  | ColliderSphereData
  | ColliderHeightfieldData
  | ColliderConvexHullData;

export interface SynthesizedColliderSet {
  strategy: ColliderPrimitiveType;
  primitives: ColliderPrimitiveData[];
  totalColliderVolumeM3: number;
  meshBboxVolumeM3: number;
  tightnessRatioPct: number;
  groundOffsetAppliedM: number;
}

export type AuditStatus = 'PASS' | 'WARN' | 'FAIL';

export interface SanityCheckItem {
  id: string;
  label: string;
  status: AuditStatus;
  detail: string;
}

export interface SanityGateReport {
  overall: AuditStatus;
  boundsM: { w: number; h: number; d: number; minY: number };
  triangles: number;
  drawCalls: number;
  tightnessRatioPct: number;
  checks: SanityCheckItem[];
}

export interface StageLightingOverrides {
  /** Key light elevation angle in degrees (10..85) */
  keyElevationDeg?: number;
  /** Key light azimuth angle around +Z in degrees (0..360) */
  keyAzimuthDeg?: number;
  /** Key light intensity multiplier (0..4.5) */
  keyIntensity?: number;
  /** Key light correlated color temperature in Kelvin (2700..8500) */
  keyWarmthK?: number;
  /** Fill light intensity override (0..2.5) */
  fillIntensity?: number;
  /** Rim backlight intensity override (0..5.0) */
  rimIntensity?: number;
  /** PMREM studio environment reflection intensity (0..2.2) */
  envIntensity?: number;
  /** PCF shadow softness radius (0.5..12.0) */
  shadowSoftness?: number;
  /** Directional shadow darkness / intensity (0.1..1.25) */
  shadowIntensity?: number;
  /** Shadow map resolution (1024 | 2048 | 4096) */
  shadowMapSize?: 1024 | 2048 | 4096;
  /** Shadow depth bias (-0.004..0.0005) */
  shadowBias?: number;
  /** Ground contact shadow disc opacity override (0..1) */
  contactShadowOpacity?: number;
}

export interface LookDevState {
  cyclorama: CycloramaPresetId;
  lightingPreset?: StudioLightingPresetId;
  lightingOverrides?: StageLightingOverrides;
  spatialReality?: SpatialRealitySelection;
  spatialEnclosure?: SpatialEnclosureMode;
  colorGrade: ColorGradeId;
  aovMode: AovModeId;
  showColliders: boolean;
  showVrmAvatar: boolean;
  showVrmAnchors: boolean;
  showPartSockets?: boolean;
  vrmWalkMode?: boolean;
  firstPersonWalkMode?: boolean;
  showAedPadsOnVrm?: boolean;
  cutawayEnabled?: boolean;
  cutawayAxis?: 'x' | 'y' | 'z';
  cutawayOffset?: number;
  showIsoCalibration?: boolean;
  showIsoClearanceGate?: boolean;
  calibrationUnit?: 'mm' | 'm' | 'in';
  vrmStatureM?: number;
}

export const MATERIAL_PRESET_META: Record<
  MaterialPresetId,
  {
    label: string;
    swatch: string;
    defaultFoley: FoleyProfileId;
    defaults: Partial<MaterialParams>;
  }
> = {
  thin_film_chrome: {
    label: 'Thin-Film Chrome',
    swatch: '#c8d6e5',
    defaultFoley: 'metal_clang',
    defaults: {
      baseColor: '#d9e2ec',
      accentColor: '#e59a38',
      roughness: 0.12,
      metalness: 0.96,
      clearcoat: 0.9,
      normalStrength: 0.55,
      wear: 0.14,
      emissiveIntensity: 0.15,
      patternScale: 2.0,
    },
  },
  optical_glass: {
    label: 'Optical Glass',
    swatch: '#9ed8eb',
    defaultFoley: 'glass_clink',
    defaults: {
      baseColor: '#d7f1f8',
      accentColor: '#48b8d0',
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      normalStrength: 0.25,
      wear: 0.05,
      emissiveIntensity: 0.12,
      patternScale: 1.5,
    },
  },
  velvet_sheen: {
    label: 'Velvet Sheen',
    swatch: '#7a2e40',
    defaultFoley: 'soft_cloth',
    defaults: {
      baseColor: '#6f2438',
      accentColor: '#d6a554',
      roughness: 0.86,
      metalness: 0.02,
      clearcoat: 0.0,
      normalStrength: 0.85,
      wear: 0.18,
      emissiveIntensity: 0.0,
      patternScale: 4.0,
    },
  },
  carbon_kintsugi: {
    label: 'Carbon + Kintsugi',
    swatch: '#272a30',
    defaultFoley: 'stone_crunch',
    defaults: {
      baseColor: '#1f2329',
      accentColor: '#e6b24c',
      roughness: 0.28,
      metalness: 0.42,
      clearcoat: 0.85,
      normalStrength: 1.0,
      wear: 0.35,
      emissiveIntensity: 0.28,
      patternScale: 3.2,
    },
  },
  brushed_metal: {
    label: 'Brushed Titanium',
    swatch: '#8d96a3',
    defaultFoley: 'metal_clang',
    defaults: {
      baseColor: '#98a1ae',
      accentColor: '#d98a2b',
      roughness: 0.26,
      metalness: 0.92,
      clearcoat: 0.25,
      normalStrength: 0.75,
      wear: 0.28,
      emissiveIntensity: 0.08,
      patternScale: 3.5,
    },
  },
  emissive_oled: {
    label: 'Emissive OLED / Heat',
    swatch: '#e59a38',
    defaultFoley: 'glass_clink',
    defaults: {
      baseColor: '#1b2029',
      accentColor: '#ff7b29',
      roughness: 0.22,
      metalness: 0.65,
      clearcoat: 0.8,
      normalStrength: 0.7,
      wear: 0.16,
      emissiveIntensity: 1.45,
      patternScale: 2.5,
    },
  },
};

export const FAMILY_DEFINITIONS: FamilyDefinition[] = [
  {
    id: 'cad_hard_surface',
    shortLabel: 'CAD Hard-Surface',
    title: 'Hard-Surface & Multi-Tier Construction CAD',
    description:
      'Beveled det=+1 extrusions with true CW shape.holes apertures, lathe collars, interactive 270° drag-dial valve, debossed ∞ MERAKI hallmark, and multi-tier explode.',
    sliders: [
      { key: 'width', label: 'Chassis Width', min: 0.35, max: 1.25, step: 0.01, unit: 'm' },
      { key: 'height', label: 'Chassis Height', min: 0.28, max: 0.95, step: 0.01, unit: 'm' },
      { key: 'depth', label: 'Extrude Depth', min: 0.24, max: 0.85, step: 0.01, unit: 'm' },
      { key: 'bevel', label: 'Chamfer Bevel', min: 0.008, max: 0.05, step: 0.002, unit: 'm' },
      { key: 'gearTeeth', label: 'Valve Gear Teeth', min: 8, max: 24, step: 1 },
      { key: 'dialAngle', label: 'Valve Dial (270°)', min: -135, max: 135, step: 1, unit: '°' },
    ],
    presets: [
      {
        id: 'cad_field_synth',
        label: 'Field Valve Console',
        recipe: {
          version: '1.0.0',
          name: 'Meraki Field Valve Console',
          seed: 4207,
          family: 'cad_hard_surface',
          presetId: 'cad_field_synth',
          geometryParams: {
            width: 0.74,
            height: 0.56,
            depth: 0.44,
            bevel: 0.022,
            gearTeeth: 16,
            dialAngle: -28,
          },
          constructionTiers: {
            explodeM: 0.0,
            wallThicknessM: 0.028,
            showInternalFrame: true,
            hallmarkDeboss: true,
          },
          materialParams: {
            preset: 'brushed_metal',
            baseColor: '#8d97a6',
            accentColor: '#e59a38',
            roughness: 0.24,
            metalness: 0.9,
            clearcoat: 0.35,
            normalStrength: 0.75,
            wear: 0.24,
            emissiveIntensity: 0.9,
            patternScale: 3.0,
          },
          colliderParams: { strategy: 'compound_boxes', paddingM: 0.005, autoGround: true },
          physicsParams: { massKg: 14.5, friction: 0.58, restitution: 0.22, windStrength: 0.0, damping: 0.25 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 540, resonance: 0.72, decaySec: 0.58 },
          vrmAnchors: [
            { id: 'grip_left', role: 'hand_grip_l', position: [-0.39, 0.32, 0.02], rotationEuler: [0, 0, Math.PI / 2] },
            { id: 'grip_right', role: 'hand_grip_r', position: [0.39, 0.32, 0.02], rotationEuler: [0, 0, -Math.PI / 2] },
            { id: 'strap_top', role: 'strap_mount', position: [0, 0.62, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'cad_reactor_core',
        label: 'Kintsugi Core Cell',
        recipe: {
          version: '1.0.0',
          name: 'Kintsugi Thermal Core Cell',
          seed: 8819,
          family: 'cad_hard_surface',
          presetId: 'cad_reactor_core',
          geometryParams: {
            width: 0.58,
            height: 0.78,
            depth: 0.52,
            bevel: 0.032,
            gearTeeth: 20,
            dialAngle: 42,
          },
          constructionTiers: {
            explodeM: 0.08,
            wallThicknessM: 0.034,
            showInternalFrame: true,
            hallmarkDeboss: true,
          },
          materialParams: {
            preset: 'carbon_kintsugi',
            baseColor: '#20242c',
            accentColor: '#f0b649',
            roughness: 0.24,
            metalness: 0.48,
            clearcoat: 0.9,
            normalStrength: 0.95,
            wear: 0.32,
            emissiveIntensity: 1.15,
            patternScale: 3.4,
          },
          colliderParams: { strategy: 'compound_boxes', paddingM: 0.005, autoGround: true },
          physicsParams: { massKg: 24.0, friction: 0.65, restitution: 0.16, windStrength: 0.0, damping: 0.3 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 390, resonance: 0.85, decaySec: 0.75 },
          vrmAnchors: [
            { id: 'grip_left', role: 'hand_grip_l', position: [-0.31, 0.44, 0], rotationEuler: [0, 0, Math.PI / 2] },
            { id: 'grip_right', role: 'hand_grip_r', position: [0.31, 0.44, 0], rotationEuler: [0, 0, -Math.PI / 2] },
          ],
        },
      },
    ],
  },
  {
    id: 'curves_strands',
    shortLabel: 'Curves & Strands',
    title: 'Material-Locked Curves & Organic Strands',
    description:
      'Twist-free Parallel-Transport (Bishop) frame solver for braided ropes, hard-crease swept industrial conduits, organic tentacles, and branching trees.',
    sliders: [
      { key: 'mode', label: 'Strand Archetype (0-3)', min: 0, max: 3, step: 1 },
      { key: 'radius', label: 'Core Radius', min: 0.025, max: 0.12, step: 0.005, unit: 'm' },
      { key: 'turns', label: 'Helix / Twist Turns', min: 1.0, max: 6.0, step: 0.25 },
      { key: 'height', label: 'Total Span', min: 0.55, max: 1.65, step: 0.05, unit: 'm' },
      { key: 'strands', label: 'Sub-Strands / Branches', min: 2, max: 6, step: 1 },
      { key: 'taper', label: 'Tip Taper', min: 0.1, max: 1.0, step: 0.05 },
    ],
    presets: [
      {
        id: 'strand_braided_cable',
        label: 'Braided Conduit',
        recipe: {
          version: '1.0.0',
          name: 'High-Voltage Braided Conduit',
          seed: 1337,
          family: 'curves_strands',
          presetId: 'strand_braided_cable',
          geometryParams: {
            mode: 0,
            radius: 0.048,
            turns: 3.5,
            height: 1.05,
            strands: 4,
            taper: 0.85,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.015, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'thin_film_chrome',
            baseColor: '#cbd5e1',
            accentColor: '#e59a38',
            roughness: 0.18,
            metalness: 0.92,
            clearcoat: 0.75,
            normalStrength: 0.7,
            wear: 0.2,
            emissiveIntensity: 0.35,
            patternScale: 3.0,
          },
          colliderParams: { strategy: 'capsules', paddingM: 0.01, autoGround: true },
          physicsParams: { massKg: 7.2, friction: 0.5, restitution: 0.3, windStrength: 0.1, damping: 0.3 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 620, resonance: 0.65, decaySec: 0.45 },
          vrmAnchors: [
            { id: 'grip_handle', role: 'hand_grip_r', position: [0.22, 0.52, 0.08], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'strand_swept_pipe',
        label: 'Hard-Crease Manifold',
        recipe: {
          version: '1.0.0',
          name: 'Hard-Crease Octagonal Pipe',
          seed: 2049,
          family: 'curves_strands',
          presetId: 'strand_swept_pipe',
          geometryParams: {
            mode: 1,
            radius: 0.072,
            turns: 1.75,
            height: 1.15,
            strands: 3,
            taper: 0.95,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'brushed_metal',
            baseColor: '#8d9aa8',
            accentColor: '#d97706',
            roughness: 0.25,
            metalness: 0.9,
            clearcoat: 0.2,
            normalStrength: 0.65,
            wear: 0.26,
            emissiveIntensity: 0.1,
            patternScale: 2.8,
          },
          colliderParams: { strategy: 'capsules', paddingM: 0.01, autoGround: true },
          physicsParams: { massKg: 11.4, friction: 0.55, restitution: 0.2, windStrength: 0.0, damping: 0.2 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 460, resonance: 0.78, decaySec: 0.62 },
          vrmAnchors: [
            { id: 'grip_valve', role: 'hand_grip_r', position: [0.28, 0.62, 0.0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'strand_botanical_tree',
        label: 'Bonsai Canopy Tree',
        recipe: {
          version: '1.0.0',
          name: 'Bishop-Frame Sculpted Bonsai',
          seed: 5512,
          family: 'curves_strands',
          presetId: 'strand_botanical_tree',
          geometryParams: {
            mode: 3,
            radius: 0.068,
            turns: 2.2,
            height: 1.35,
            strands: 5,
            taper: 0.22,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.015, showInternalFrame: false, hallmarkDeboss: false },
          materialParams: {
            preset: 'velvet_sheen',
            baseColor: '#5c4636',
            accentColor: '#4c7c48',
            roughness: 0.82,
            metalness: 0.04,
            clearcoat: 0.05,
            normalStrength: 0.95,
            wear: 0.35,
            emissiveIntensity: 0.0,
            patternScale: 4.2,
          },
          colliderParams: { strategy: 'capsules', paddingM: 0.01, autoGround: true },
          physicsParams: { massKg: 18.0, friction: 0.75, restitution: 0.1, windStrength: 0.35, damping: 0.4 },
          audioParams: { profile: 'hollow_wood', baseFreqHz: 260, resonance: 0.55, decaySec: 0.38 },
          vrmAnchors: [
            { id: 'look_canopy', role: 'look_target', position: [0, 1.05, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
    ],
  },
  {
    id: 'soft_body_xpbd',
    shortLabel: 'Soft-Body XPBD',
    title: 'Soft-Body, Cloth & Fracture (XPBD)',
    description:
      'Extended Position-Based Dynamics solver for wind-reactive banners, pressurized foil cushions, flexible foliage fronds, and pre-scored Voronoi fracture monoliths.',
    sliders: [
      { key: 'mode', label: 'Soft-Body Mode (0-2)', min: 0, max: 2, step: 1 },
      { key: 'width', label: 'Span Width', min: 0.45, max: 1.4, step: 0.05, unit: 'm' },
      { key: 'height', label: 'Span Height', min: 0.65, max: 1.75, step: 0.05, unit: 'm' },
      { key: 'stiffness', label: 'XPBD Stiffness', min: 0.15, max: 1.0, step: 0.05 },
      { key: 'pressure', label: 'Inflate / Tension', min: 0.0, max: 1.0, step: 0.05 },
      { key: 'shards', label: 'Voronoi Shards', min: 6, max: 18, step: 1 },
    ],
    presets: [
      {
        id: 'xpbd_banner',
        label: 'Ceremonial Banner',
        recipe: {
          version: '1.0.0',
          name: 'XPBD Velvet Studio Banner',
          seed: 3141,
          family: 'soft_body_xpbd',
          presetId: 'xpbd_banner',
          geometryParams: {
            mode: 0,
            width: 0.88,
            height: 1.48,
            stiffness: 0.68,
            pressure: 0.25,
            shards: 10,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.01, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'velvet_sheen',
            baseColor: '#8c283d',
            accentColor: '#e5b254',
            roughness: 0.84,
            metalness: 0.06,
            clearcoat: 0.05,
            normalStrength: 0.78,
            wear: 0.14,
            emissiveIntensity: 0.05,
            patternScale: 3.6,
          },
          colliderParams: { strategy: 'sphere_cluster', paddingM: 0.015, autoGround: true },
          physicsParams: { massKg: 3.4, friction: 0.7, restitution: 0.12, windStrength: 0.85, damping: 0.18 },
          audioParams: { profile: 'soft_cloth', baseFreqHz: 190, resonance: 0.3, decaySec: 0.32 },
          vrmAnchors: [
            { id: 'grip_pole', role: 'hand_grip_r', position: [0.0, 0.95, 0.0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'xpbd_foil_balloon',
        label: 'Pressurized Foil Pod',
        recipe: {
          version: '1.0.0',
          name: 'Pressurized Mylar Buoyancy Pod',
          seed: 6180,
          family: 'soft_body_xpbd',
          presetId: 'xpbd_foil_balloon',
          geometryParams: {
            mode: 1,
            width: 0.82,
            height: 0.95,
            stiffness: 0.55,
            pressure: 0.82,
            shards: 12,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.012, showInternalFrame: false, hallmarkDeboss: false },
          materialParams: {
            preset: 'thin_film_chrome',
            baseColor: '#d9e3f0',
            accentColor: '#e59a38',
            roughness: 0.1,
            metalness: 0.96,
            clearcoat: 1.0,
            normalStrength: 0.45,
            wear: 0.08,
            emissiveIntensity: 0.18,
            patternScale: 2.2,
          },
          colliderParams: { strategy: 'sphere_cluster', paddingM: 0.015, autoGround: true },
          physicsParams: { massKg: 1.8, friction: 0.35, restitution: 0.65, windStrength: 0.5, damping: 0.14 },
          audioParams: { profile: 'soft_cloth', baseFreqHz: 240, resonance: 0.48, decaySec: 0.28 },
          vrmAnchors: [
            { id: 'tether_grip', role: 'hand_grip_l', position: [0, 0.22, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'xpbd_voronoi_monolith',
        label: 'Voronoi Fracture Relic',
        recipe: {
          version: '1.0.0',
          name: 'Pre-Scored Kintsugi Monolith',
          seed: 7742,
          family: 'soft_body_xpbd',
          presetId: 'xpbd_voronoi_monolith',
          geometryParams: {
            mode: 2,
            width: 0.72,
            height: 1.08,
            stiffness: 0.85,
            pressure: 0.15,
            shards: 14,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'carbon_kintsugi',
            baseColor: '#252932',
            accentColor: '#f0b649',
            roughness: 0.34,
            metalness: 0.38,
            clearcoat: 0.7,
            normalStrength: 1.0,
            wear: 0.4,
            emissiveIntensity: 0.45,
            patternScale: 3.0,
          },
          colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
          physicsParams: { massKg: 32.0, friction: 0.72, restitution: 0.18, windStrength: 0.0, damping: 0.25 },
          audioParams: { profile: 'stone_crunch', baseFreqHz: 310, resonance: 0.42, decaySec: 0.46 },
          vrmAnchors: [
            { id: 'look_relic', role: 'look_target', position: [0, 0.65, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
    ],
  },
  {
    id: 'creature_ik',
    shortLabel: 'Creatures & IK',
    title: 'Procedural Creatures & Analytical IK',
    description:
      'Multi-legged biomechanical drones & critters using exact 2-bone/3-bone analytical law-of-cosines IK legs, phase-offset gait oscillators, and live groundHeightAt(x,z) stepping.',
    sliders: [
      { key: 'legPairs', label: 'Leg Pairs (2-4)', min: 2, max: 4, step: 1 },
      { key: 'bodyLength', label: 'Thorax Length', min: 0.38, max: 0.95, step: 0.02, unit: 'm' },
      { key: 'stanceRadius', label: 'Stance Radius', min: 0.36, max: 0.88, step: 0.02, unit: 'm' },
      { key: 'bodyHeight', label: 'Chassis Ride Height', min: 0.26, max: 0.68, step: 0.02, unit: 'm' },
      { key: 'gaitSpeed', label: 'Gait Cycle Speed', min: 0.0, max: 3.5, step: 0.1, unit: 'Hz' },
      { key: 'stepHeight', label: 'Foot Lift Height', min: 0.03, max: 0.2, step: 0.01, unit: 'm' },
    ],
    presets: [
      {
        id: 'ik_hexapod_scout',
        label: 'Hexapod Recon Drone',
        recipe: {
          version: '1.0.0',
          name: 'Meraki Hexapod Recon Walker',
          seed: 9012,
          family: 'creature_ik',
          presetId: 'ik_hexapod_scout',
          geometryParams: {
            legPairs: 3,
            bodyLength: 0.62,
            stanceRadius: 0.58,
            bodyHeight: 0.42,
            gaitSpeed: 1.5,
            stepHeight: 0.09,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'carbon_kintsugi',
            baseColor: '#222730',
            accentColor: '#e59a38',
            roughness: 0.26,
            metalness: 0.64,
            clearcoat: 0.72,
            normalStrength: 0.75,
            wear: 0.22,
            emissiveIntensity: 1.15,
            patternScale: 2.8,
          },
          colliderParams: { strategy: 'sphere_cluster', paddingM: 0.015, autoGround: true },
          physicsParams: { massKg: 19.5, friction: 0.75, restitution: 0.18, windStrength: 0.0, damping: 0.28 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 510, resonance: 0.62, decaySec: 0.34 },
          vrmAnchors: [
            { id: 'creature_saddle_seat', role: 'sit_bone', occupant: 'rider', position: [0, 0.5465, -0.0248], rotationEuler: [0, 0, 0] },
            { id: 'creature_handle_grip_l', role: 'hand_grip_l', occupant: 'rider', position: [0.1071, 0.6283, 0.124], rotationEuler: [0, 0, 0] },
            { id: 'creature_handle_grip_r', role: 'hand_grip_r', occupant: 'rider', position: [-0.1071, 0.6283, 0.124], rotationEuler: [0, 0, 0] },
            { id: 'creature_stirrup_foot_l', role: 'foot_rest_l', occupant: 'rider', position: [0.1607, 0.4021, 0.0124], rotationEuler: [0, 0, 0] },
            { id: 'creature_stirrup_foot_r', role: 'foot_rest_r', occupant: 'rider', position: [-0.1607, 0.4021, 0.0124], rotationEuler: [0, 0, 0] },
            { id: 'creature_visor_look_target', role: 'look_target', position: [0, 0.4423, 0.3844], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'ik_quadruped_strider',
        label: 'Quadruped Strider',
        recipe: {
          version: '1.0.0',
          name: 'Titanium Quadruped Strider',
          seed: 4418,
          family: 'creature_ik',
          presetId: 'ik_quadruped_strider',
          geometryParams: {
            legPairs: 2,
            bodyLength: 0.78,
            stanceRadius: 0.48,
            bodyHeight: 0.54,
            gaitSpeed: 1.8,
            stepHeight: 0.12,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: false },
          materialParams: {
            preset: 'brushed_metal',
            baseColor: '#98a3b2',
            accentColor: '#f59e0b',
            roughness: 0.22,
            metalness: 0.92,
            clearcoat: 0.35,
            normalStrength: 0.68,
            wear: 0.2,
            emissiveIntensity: 0.95,
            patternScale: 3.2,
          },
          colliderParams: { strategy: 'sphere_cluster', paddingM: 0.015, autoGround: true },
          physicsParams: { massKg: 26.0, friction: 0.8, restitution: 0.15, windStrength: 0.0, damping: 0.32 },
          audioParams: { profile: 'metal_clang', baseFreqHz: 420, resonance: 0.7, decaySec: 0.42 },
          vrmAnchors: [
            { id: 'creature_saddle_seat', role: 'sit_bone', occupant: 'rider', position: [0, 0.6991, -0.0312], rotationEuler: [0, 0, 0] },
            { id: 'creature_handle_grip_l', role: 'hand_grip_l', occupant: 'rider', position: [0.1348, 0.8021, 0.156], rotationEuler: [0, 0, 0] },
            { id: 'creature_handle_grip_r', role: 'hand_grip_r', occupant: 'rider', position: [-0.1348, 0.8021, 0.156], rotationEuler: [0, 0, 0] },
            { id: 'creature_stirrup_foot_l', role: 'foot_rest_l', occupant: 'rider', position: [0.2022, 0.5175, 0.0156], rotationEuler: [0, 0, 0] },
            { id: 'creature_stirrup_foot_r', role: 'foot_rest_r', occupant: 'rider', position: [-0.2022, 0.5175, 0.0156], rotationEuler: [0, 0, 0] },
            { id: 'creature_visor_look_target', role: 'look_target', position: [0, 0.5681, 0.4836], rotationEuler: [0, 0, 0] },
          ],
        },
      },
    ],
  },
  {
    id: 'biome_terrain',
    shortLabel: 'Biomes & Fluids',
    title: 'Biomes, Terrain & Stylized Fluids',
    description:
      'Contoured heightfield volcanic outcrops & basins, deterministically hashed InstancedMesh moss/grass with det>0 mirrored geometry safety, thermal updrafts, and caustic water.',
    sliders: [
      { key: 'radius', label: 'Outcrop Radius', min: 0.75, max: 1.85, step: 0.05, unit: 'm' },
      { key: 'elevation', label: 'Peak Elevation', min: 0.25, max: 0.95, step: 0.03, unit: 'm' },
      { key: 'ruggedness', label: 'Ridge Ruggedness', min: 0.2, max: 1.0, step: 0.05 },
      { key: 'waterLevel', label: 'Basin Water Level', min: 0.04, max: 0.42, step: 0.01, unit: 'm' },
      { key: 'foliageDensity', label: 'Instanced Moss / Grass', min: 24, max: 160, step: 8 },
      { key: 'rockCount', label: 'Basalt Boulders', min: 4, max: 20, step: 1 },
    ],
    presets: [
      {
        id: 'biome_caldera_spring',
        label: 'Thermal Caldera Basin',
        recipe: {
          version: '1.0.0',
          name: 'Volcanic Caldera & Caustic Spring',
          seed: 7319,
          family: 'biome_terrain',
          presetId: 'biome_caldera_spring',
          geometryParams: {
            radius: 1.25,
            elevation: 0.58,
            ruggedness: 0.68,
            waterLevel: 0.19,
            foliageDensity: 96,
            rockCount: 11,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.03, showInternalFrame: false, hallmarkDeboss: false },
          materialParams: {
            preset: 'carbon_kintsugi',
            baseColor: '#484d52',
            accentColor: '#3eb8c7',
            roughness: 0.76,
            metalness: 0.08,
            clearcoat: 0.12,
            normalStrength: 1.05,
            wear: 0.52,
            emissiveIntensity: 0.35,
            patternScale: 3.8,
          },
          colliderParams: { strategy: 'heightfield', paddingM: 0.0, autoGround: true },
          physicsParams: { massKg: 140.0, friction: 0.85, restitution: 0.08, windStrength: 0.25, damping: 0.35 },
          audioParams: { profile: 'stone_crunch', baseFreqHz: 210, resonance: 0.35, decaySec: 0.44 },
          vrmAnchors: [
            { id: 'sit_ledge', role: 'sit_bone', position: [0.42, 0.38, 0.35], rotationEuler: [0, -0.7, 0] },
          ],
        },
      },
      {
        id: 'biome_alpine_terrace',
        label: 'Mossy Basalt Terrace',
        recipe: {
          version: '1.0.0',
          name: 'Alpine Mossy Basalt Outcrop',
          seed: 2891,
          family: 'biome_terrain',
          presetId: 'biome_alpine_terrace',
          geometryParams: {
            radius: 1.4,
            elevation: 0.74,
            ruggedness: 0.52,
            waterLevel: 0.14,
            foliageDensity: 136,
            rockCount: 14,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.03, showInternalFrame: false, hallmarkDeboss: false },
          materialParams: {
            preset: 'velvet_sheen',
            baseColor: '#4d5b49',
            accentColor: '#76b569',
            roughness: 0.84,
            metalness: 0.04,
            clearcoat: 0.04,
            normalStrength: 0.95,
            wear: 0.45,
            emissiveIntensity: 0.08,
            patternScale: 4.5,
          },
          colliderParams: { strategy: 'heightfield', paddingM: 0.0, autoGround: true },
          physicsParams: { massKg: 180.0, friction: 0.88, restitution: 0.05, windStrength: 0.4, damping: 0.4 },
          audioParams: { profile: 'stone_crunch', baseFreqHz: 180, resonance: 0.28, decaySec: 0.38 },
          vrmAnchors: [
            { id: 'look_peak', role: 'look_target', position: [0, 0.75, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
    ],
  },
  {
    id: 'material_forge',
    shortLabel: 'Material Forge',
    title: 'Procedural Material & Shader Forge',
    description:
      'Offscreen 512×512 3×3 Sobel tangent-space normal + cavity roughness + AO synthesizer showcased on a multi-aperture look-dev shader orb and lathe plinth.',
    sliders: [
      { key: 'orbRadius', label: 'Shader Orb Radius', min: 0.22, max: 0.48, step: 0.01, unit: 'm' },
      { key: 'ringCount', label: 'Calibration Rings', min: 1, max: 4, step: 1 },
      { key: 'cavityDepth', label: 'Cavity Cutout Depth', min: 0.04, max: 0.16, step: 0.01, unit: 'm' },
      { key: 'bevelDetail', label: 'Facet Resolution', min: 16, max: 48, step: 4 },
      { key: 'plinthHeight', label: 'Plinth Pedestal', min: 0.08, max: 0.32, step: 0.02, unit: 'm' },
      { key: 'spinRate', label: 'Turntable Spin', min: 0.0, max: 1.5, step: 0.05, unit: 'rad/s' },
    ],
    presets: [
      {
        id: 'mat_kintsugi_orb',
        label: '2×2 Twill + Kintsugi',
        recipe: {
          version: '1.0.0',
          name: 'Kintsugi Carbon Calibration Orb',
          seed: 5150,
          family: 'material_forge',
          presetId: 'mat_kintsugi_orb',
          geometryParams: {
            orbRadius: 0.34,
            ringCount: 2,
            cavityDepth: 0.09,
            bevelDetail: 36,
            plinthHeight: 0.14,
            spinRate: 0.25,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.024, showInternalFrame: true, hallmarkDeboss: true },
          materialParams: {
            preset: 'carbon_kintsugi',
            baseColor: '#1e222a',
            accentColor: '#f2ba49',
            roughness: 0.26,
            metalness: 0.45,
            clearcoat: 0.92,
            normalStrength: 1.0,
            wear: 0.34,
            emissiveIntensity: 0.38,
            patternScale: 3.4,
          },
          colliderParams: { strategy: 'obb', paddingM: 0.005, autoGround: true },
          physicsParams: { massKg: 8.6, friction: 0.42, restitution: 0.34, windStrength: 0.0, damping: 0.2 },
          audioParams: { profile: 'glass_clink', baseFreqHz: 940, resonance: 0.88, decaySec: 0.68 },
          vrmAnchors: [
            { id: 'grip_orb', role: 'hand_grip_r', position: [0.35, 0.46, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'mat_optical_prism',
        label: 'Optical Glass & Chrome',
        recipe: {
          version: '1.0.0',
          name: 'Optical Crown Glass Calibrator',
          seed: 1080,
          family: 'material_forge',
          presetId: 'mat_optical_prism',
          geometryParams: {
            orbRadius: 0.36,
            ringCount: 3,
            cavityDepth: 0.11,
            bevelDetail: 40,
            plinthHeight: 0.16,
            spinRate: 0.2,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
          materialParams: {
            preset: 'optical_glass',
            baseColor: '#d7f3fc',
            accentColor: '#38bdf8',
            roughness: 0.05,
            metalness: 0.06,
            clearcoat: 1.0,
            normalStrength: 0.35,
            wear: 0.05,
            emissiveIntensity: 0.22,
            patternScale: 2.0,
          },
          colliderParams: { strategy: 'obb', paddingM: 0.005, autoGround: true },
          physicsParams: { massKg: 6.4, friction: 0.3, restitution: 0.4, windStrength: 0.0, damping: 0.15 },
          audioParams: { profile: 'glass_clink', baseFreqHz: 1320, resonance: 0.94, decaySec: 0.85 },
          vrmAnchors: [
            { id: 'grip_orb', role: 'hand_grip_r', position: [0.36, 0.48, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
      {
        id: 'mat_emissive_oled',
        label: 'CRT / OLED Heat Core',
        recipe: {
          version: '1.0.0',
          name: 'Emissive OLED Thermal Shader Core',
          seed: 8086,
          family: 'material_forge',
          presetId: 'mat_emissive_oled',
          geometryParams: {
            orbRadius: 0.35,
            ringCount: 2,
            cavityDepth: 0.1,
            bevelDetail: 36,
            plinthHeight: 0.14,
            spinRate: 0.3,
          },
          constructionTiers: { explodeM: 0.0, wallThicknessM: 0.022, showInternalFrame: true, hallmarkDeboss: true },
          materialParams: {
            preset: 'emissive_oled',
            baseColor: '#191e28',
            accentColor: '#ff7d29',
            roughness: 0.2,
            metalness: 0.68,
            clearcoat: 0.86,
            normalStrength: 0.72,
            wear: 0.18,
            emissiveIntensity: 1.55,
            patternScale: 2.8,
          },
          colliderParams: { strategy: 'obb', paddingM: 0.005, autoGround: true },
          physicsParams: { massKg: 9.2, friction: 0.45, restitution: 0.28, windStrength: 0.0, damping: 0.22 },
          audioParams: { profile: 'glass_clink', baseFreqHz: 860, resonance: 0.82, decaySec: 0.55 },
          vrmAnchors: [
            { id: 'grip_orb', role: 'hand_grip_r', position: [0.35, 0.46, 0], rotationEuler: [0, 0, 0] },
          ],
        },
      },
    ],
  },
];

export function getFamilyDefinition(familyId: AssetFamilyId): FamilyDefinition {
  return FAMILY_DEFINITIONS.find((f) => f.id === familyId) ?? FAMILY_DEFINITIONS[0];
}

export function cloneRecipe(recipe: ProceduralRecipe): ProceduralRecipe {
  return JSON.parse(JSON.stringify(recipe)) as ProceduralRecipe;
}

export function getDefaultRecipe(familyId: AssetFamilyId = 'cad_hard_surface'): ProceduralRecipe {
  const def = getFamilyDefinition(familyId);
  return cloneRecipe(def.presets[0].recipe);
}
