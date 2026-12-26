import * as THREE from 'three';
import {
  AovModeId,
  ColorGradeId,
  CycloramaPresetId,
  StageLightingOverrides,
  StudioLightingPresetId,
} from '../types/recipe';
import type { PmremGeneratorLike } from '../xr/passiveXr';

export interface DirectionalLightSpec {
  position: [number, number, number];
  color: number;
  intensity: number;
}

export interface StudioLightingPresetSpec {
  id: StudioLightingPresetId;
  label: string;
  description: string;
  key: DirectionalLightSpec;
  fill: DirectionalLightSpec;
  rim: DirectionalLightSpec;
  hemi: {
    skyColor: number;
    groundColor: number;
    intensity: number;
  };
  environmentStyle: 'softbox' | 'overcast';
  environmentIntensity: number;
  contactShadowMultiplier: number;
}

export const STUDIO_LIGHTING_PRESETS: readonly StudioLightingPresetSpec[] = [
  {
    id: 'cinematic_3point',
    label: '3-Point Cinematic',
    description: 'Warm 45° key light, cool slate fill & crisp edge rim',
    key: { position: [3.4, 5.2, 3.8], color: 0xfff1df, intensity: 2.75 },
    fill: { position: [-4.2, 2.8, 2.2], color: 0xbcd8ff, intensity: 0.92 },
    rim: { position: [-1.3, 3.6, -4.4], color: 0xffe6c7, intensity: 1.65 },
    hemi: { skyColor: 0xd8e8ff, groundColor: 0x242830, intensity: 0.6 },
    environmentStyle: 'softbox',
    environmentIntensity: 1.0,
    contactShadowMultiplier: 1.0,
  },
  {
    id: 'dramatic_rim',
    label: 'Dramatic Rim',
    description: 'Low side-key with intense silhouette rim & deep shadow troughs',
    key: { position: [4.9, 2.1, 1.1], color: 0xffd6ad, intensity: 1.15 },
    fill: { position: [-4.6, 1.7, 2.6], color: 0x4d73b8, intensity: 0.24 },
    rim: { position: [-0.9, 4.1, -4.8], color: 0x9ad8ff, intensity: 4.4 },
    hemi: { skyColor: 0x6988b8, groundColor: 0x0a0d14, intensity: 0.22 },
    environmentStyle: 'softbox',
    environmentIntensity: 0.58,
    contactShadowMultiplier: 1.22,
  },
  {
    id: 'soft_overcast',
    label: 'Soft Overcast',
    description: 'Broad diffused overhead studio dome & even wrap fill',
    key: { position: [1.1, 7.2, 1.9], color: 0xf7f9fc, intensity: 1.45 },
    fill: { position: [-3.9, 5.3, 3.5], color: 0xe9f0fa, intensity: 1.22 },
    rim: { position: [2.4, 4.9, -3.5], color: 0xe2eaf5, intensity: 0.85 },
    hemi: { skyColor: 0xf4f7fb, groundColor: 0x9097a4, intensity: 1.42 },
    environmentStyle: 'overcast',
    environmentIntensity: 1.22,
    contactShadowMultiplier: 0.65,
  },
  {
    id: 'golden_studio',
    label: 'Warm Golden Key',
    description: 'Low golden-hour directional key paired with cool twilight fill',
    key: { position: [5.2, 2.5, 3.0], color: 0xffb969, intensity: 3.25 },
    fill: { position: [-4.2, 3.5, 1.8], color: 0x7aa6eb, intensity: 0.78 },
    rim: { position: [-2.5, 2.9, -4.2], color: 0xffcf94, intensity: 2.15 },
    hemi: { skyColor: 0xffdcb5, groundColor: 0x1e2636, intensity: 0.52 },
    environmentStyle: 'softbox',
    environmentIntensity: 0.94,
    contactShadowMultiplier: 1.08,
  },
] as const;

export function getStudioLightingPreset(id?: StudioLightingPresetId): StudioLightingPresetSpec {
  return STUDIO_LIGHTING_PRESETS.find((preset) => preset.id === id) ?? STUDIO_LIGHTING_PRESETS[0];
}

/**
 * Tanner Helland correlated color temperature (2700K..8500K) to sRGB hex integer.
 */
export function kelvinToHexColor(kelvin: number): number {
  const temp = Math.max(1000, Math.min(40000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (cr << 16) | (cg << 8) | cb;
}

/**
 * Derives clean spherical key angles & base slider defaults from the active lighting preset.
 */
export function getPresetLightingDefaults(id?: StudioLightingPresetId): Required<StageLightingOverrides> {
  const spec = getStudioLightingPreset(id);
  const [kx, ky, kz] = spec.key.position;
  const dist = Math.hypot(kx, ky, kz) || 1;
  const elev = Math.round((Math.asin(Math.max(-1, Math.min(1, ky / dist))) * 180) / Math.PI);
  let az = Math.round((Math.atan2(kx, kz) * 180) / Math.PI);
  if (az < 0) az += 360;
  const warmth =
    spec.id === 'golden_studio'
      ? 3600
      : spec.id === 'dramatic_rim'
        ? 4200
        : spec.id === 'soft_overcast'
          ? 6400
          : 5200;
  return {
    keyElevationDeg: Math.max(10, Math.min(85, elev)),
    keyAzimuthDeg: az,
    keyIntensity: spec.key.intensity,
    keyWarmthK: warmth,
    fillIntensity: spec.fill.intensity,
    rimIntensity: spec.rim.intensity,
    envIntensity: spec.environmentIntensity,
    shadowSoftness: spec.id === 'soft_overcast' ? 6.5 : 3.2,
    shadowIntensity: spec.id === 'soft_overcast' ? 0.65 : 0.92,
    shadowMapSize: 2048,
    shadowBias: -0.0005,
    contactShadowOpacity: 0.56,
  };
}

export interface StudioRig {
  contextRoot: THREE.Group;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  cycloramaMesh: THREE.Mesh;
  floorGrid: THREE.GridHelper;
  contactShadowMesh: THREE.Mesh;
  envTexture: THREE.Texture;
  applyCyclorama: (preset: CycloramaPresetId, scene: THREE.Scene) => void;
  applyLightingPreset: (
    preset: StudioLightingPresetId,
    scene: THREE.Scene,
    overrides?: StageLightingOverrides,
  ) => void;
  setStudioBackdropVisible: (visible: boolean, scene: THREE.Scene, preset: CycloramaPresetId) => void;
  applyColorGrade: (grade: ColorGradeId, renderer: THREE.WebGLRenderer | unknown, canvas: HTMLCanvasElement) => void;
  fitToAssetBounds: (maxExtent: number, scene: THREE.Scene) => void;
  dispose: () => void;
}

/**
 * Builds a high-contrast procedural Studio Softbox environment scene for PMREMGenerator:
 * Dark obsidian reflection walls paired with high-intensity overhead & side rectangular softbox strips
 * so thin-film chrome, optical glass, and lacquer pop with crisp specular edges.
 */
function buildStudioSoftboxEnvScene(): THREE.Scene {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x06080c);

  // Deep obsidian studio shell with subtle slate horizon gradient for rich metallic reflection contrast
  const roomGeo = new THREE.BoxGeometry(18, 12, 18);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x0a0d14, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  const addSoftbox = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number,
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const c = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Overhead hero silk softbox (diffused outer halo + hot daylight core for smooth clearcoat roll-off)
  addSoftbox(11.2, 4.4, [0, 5.45, 0.5], [0, 0, 0], 0xf3f6fb, 1.65);
  addSoftbox(8.4, 2.3, [0, 5.35, 0.5], [0, 0, 0], 0xfff8ee, 4.45);

  // Key right vertical softbox (outer wrap + intense warm specular bevel ribbon)
  addSoftbox(4.2, 7.4, [7.2, 2.3, 4.4], [0, 0.6, 0], 0xffe9d2, 1.75);
  addSoftbox(2.1, 6.2, [7.0, 2.3, 4.3], [0, 0.6, 0], 0xfff0de, 5.4);

  // Cool sky-blue left fill softbox (outer wrap + crisp cool temperature contrast core)
  addSoftbox(4.4, 6.8, [-7.4, 2.1, 3.5], [0, 0.6, 0], 0xb9dcff, 1.45);
  addSoftbox(2.3, 5.6, [-7.2, 2.1, 3.4], [0, 0.6, 0], 0xd2e9ff, 3.85);

  // High-contrast rear rim strip + 45° front-corner glass/faucet catchlight kicker
  addSoftbox(10.5, 1.5, [0, 3.8, -7.4], [0, 0.4, 0], 0xffffff, 5.9);
  addSoftbox(1.6, 4.8, [3.2, 2.4, 7.4], [0, 0.8, 0], 0xfff7ec, 2.65);

  // Architectural horizon bounce band & warm travertine floor bounce card
  addSoftbox(16.0, 1.1, [0, 0.35, -8.2], [0, 0.35, 0], 0x242c3a, 1.15);
  addSoftbox(10.0, 10.0, [0, -5.4, 0], [0, 0, 0], 0x33302c, 1.15);

  return envScene;
}

/**
 * Builds a broad, even Soft Overcast Studio dome for PMREMGenerator so metallic and glossy
 * materials receive smooth sky-wrap reflections instead of hard specular strips.
 */
function buildOvercastDomeEnvScene(): THREE.Scene {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x9da7b5);

  const domeGeo = new THREE.SphereGeometry(12, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({ color: 0xbac3d0, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const addDiffuser = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number,
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const c = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Giant overhead diffused silk canopy
  addDiffuser(14.0, 14.0, [0, 6.2, 0], [0, 0, 0], 0xf7f9fc, 1.85);
  // Broad wrap side bounce cards
  addDiffuser(12.0, 7.0, [7.2, 2.4, 0], [0, 0.8, 0], 0xebf0f7, 1.35);
  addDiffuser(12.0, 7.0, [-7.2, 2.4, 0], [0, 0.8, 0], 0xe6edf7, 1.3);
  addDiffuser(12.0, 7.0, [0, 2.4, 7.2], [0, 0.8, 0], 0xeef2f7, 1.25);
  addDiffuser(12.0, 7.0, [0, 2.4, -7.2], [0, 0.8, 0], 0xe6ecf5, 1.25);
  // Soft neutral matte studio floor bounce
  addDiffuser(14.0, 14.0, [0, -5.8, 0], [0, 0, 0], 0x5c636f, 0.95);

  return envScene;
}

function disposeTempScene(tempScene: THREE.Scene): void {
  tempScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
}

function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.03, size / 2, size / 2, size * 0.495);
  grad.addColorStop(0.0, 'rgba(5, 7, 12, 0.72)');
  grad.addColorStop(0.34, 'rgba(6, 9, 15, 0.46)');
  grad.addColorStop(0.64, 'rgba(8, 11, 18, 0.18)');
  grad.addColorStop(0.86, 'rgba(8, 11, 18, 0.045)');
  grad.addColorStop(1.0, 'rgba(8, 11, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a seamless 360° infinite curved studio cyclorama bowl (zero corner seams at any orbit angle).
 */
function buildCycloramaGeometry(): THREE.BufferGeometry {
  const flatRadius = 18.0;
  const curveR = 14.0;
  const wallTopY = 42.0;
  const curveSegs = 20;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.002),
    new THREE.Vector2(flatRadius, -0.002),
  ];

  for (let i = 1; i <= curveSegs; i++) {
    const t = (i / curveSegs) * (Math.PI / 2);
    const r = flatRadius + Math.sin(t) * curveR;
    const y = (1 - Math.cos(t)) * curveR - 0.002;
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(flatRadius + curveR, wallTopY));

  const geo = new THREE.LatheGeometry(pts, 64);
  // Flip faces inward so the interior of the bowl faces the studio camera
  const index = geo.getIndex();
  if (index) {
    const arr = index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

export function createStudioRig(
  scene: THREE.Scene,
  pmrem: PmremGeneratorLike,
  isSoftwareGl: boolean,
): StudioRig {
  const contextRoot = new THREE.Group();
  contextRoot.name = 'StudioContextRoot';
  scene.add(contextRoot);

  // High-Contrast Studio Softbox + Soft Overcast Dome PMREM Environments
  const softboxEnvScene = buildStudioSoftboxEnvScene();
  const softboxEnvRt = pmrem.fromScene(softboxEnvScene, 0.02);
  const softboxEnvTexture = softboxEnvRt.texture;
  disposeTempScene(softboxEnvScene);

  const overcastEnvScene = buildOvercastDomeEnvScene();
  const overcastEnvRt = pmrem.fromScene(overcastEnvScene, 0.04);
  const overcastEnvTexture = overcastEnvRt.texture;
  disposeTempScene(overcastEnvScene);

  scene.environment = softboxEnvTexture;

  // 3-Point Warm/Cool Studio Rig (only 1 shadow caster for crisp performance)
  const keyLight = new THREE.DirectionalLight(0xfff1df, 2.75);
  keyLight.position.set(3.4, 5.2, 3.8);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 16;
  const d = 2.6;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.radius = 3.2;
  keyLight.shadow.intensity = 0.92;
  contextRoot.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xbcd8ff, 0.92);
  fillLight.position.set(-4.2, 2.8, 2.2);
  contextRoot.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffe6c7, 1.65);
  rimLight.position.set(-1.3, 3.6, -4.4);
  contextRoot.add(rimLight);

  const hemiLight = new THREE.HemisphereLight(0xd8e8ff, 0x242830, 0.6);
  contextRoot.add(hemiLight);

  // Seamless Infinite Cyclorama Backdrop
  const cycGeo = buildCycloramaGeometry();
  const cycMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.92,
    metalness: 0.02,
  });
  const cycloramaMesh = new THREE.Mesh(cycGeo, cycMat);
  cycloramaMesh.name = 'StudioCyclorama';
  cycloramaMesh.receiveShadow = true;
  contextRoot.add(cycloramaMesh);

  // Wide Metric Scale Lot & Studio Floor Grid (0.50m cells across 28m base, auto-scaled for large lots)
  const floorGrid = new THREE.GridHelper(28, 56, 0x3b4252, 0x222731);
  floorGrid.position.y = 0.001;
  (floorGrid.material as THREE.Material).transparent = true;
  (floorGrid.material as THREE.Material).opacity = 0.48;
  contextRoot.add(floorGrid);

  // Radial Contact Shadow Grounding Disc
  const contactTex = createRadialContactShadowTexture();
  const contactGeo = new THREE.PlaneGeometry(2.4, 2.4);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const contactShadowMesh = new THREE.Mesh(contactGeo, contactMat);
  contactShadowMesh.position.y = 0.003;
  contactShadowMesh.renderOrder = 1;
  contextRoot.add(contactShadowMesh);

  let activeStageScale = 1.0;
  let activeCyclorama: CycloramaPresetId = 'dark_broadcast';
  let activeLightingPreset: StudioLightingPresetId = 'cinematic_3point';
  let activeOverrides: StageLightingOverrides | undefined;
  let baseContactShadowOpacity = 0.62;
  let currentShadowMapSize: 1024 | 2048 | 4096 = 2048;

  const syncFogForScale = (targetScene: THREE.Scene) => {
    if (targetScene.fog instanceof THREE.Fog) {
      // Keep the entire hero object and surrounding yard 100% fog-free while blending only the far cyclorama horizon
      targetScene.fog.near = 26 * activeStageScale;
      targetScene.fog.far = 54 * activeStageScale;
    }
  };

  const syncLightingToStage = (targetScene: THREE.Scene) => {
    const spec = getStudioLightingPreset(activeLightingPreset);
    const ov = activeOverrides;
    const s = activeStageScale;

    if (ov?.keyElevationDeg !== undefined || ov?.keyAzimuthDeg !== undefined) {
      const defaults = getPresetLightingDefaults(activeLightingPreset);
      const dist = Math.hypot(...spec.key.position) * s;
      const elevRad = (Math.max(10, Math.min(85, ov.keyElevationDeg ?? defaults.keyElevationDeg)) * Math.PI) / 180;
      const azRad = (((ov.keyAzimuthDeg ?? defaults.keyAzimuthDeg) % 360) * Math.PI) / 180;
      const horiz = dist * Math.cos(elevRad);
      keyLight.position.set(horiz * Math.sin(azRad), dist * Math.sin(elevRad), horiz * Math.cos(azRad));
    } else {
      keyLight.position.set(spec.key.position[0] * s, spec.key.position[1] * s, spec.key.position[2] * s);
    }

    keyLight.color.setHex(
      ov?.keyWarmthK !== undefined ? kelvinToHexColor(ov.keyWarmthK) : spec.key.color,
    );
    keyLight.intensity = ov?.keyIntensity !== undefined ? ov.keyIntensity : spec.key.intensity;

    fillLight.position.set(spec.fill.position[0] * s, spec.fill.position[1] * s, spec.fill.position[2] * s);
    fillLight.color.setHex(spec.fill.color);
    fillLight.intensity = ov?.fillIntensity !== undefined ? ov.fillIntensity : spec.fill.intensity;

    rimLight.position.set(spec.rim.position[0] * s, spec.rim.position[1] * s, spec.rim.position[2] * s);
    rimLight.color.setHex(spec.rim.color);
    rimLight.intensity = ov?.rimIntensity !== undefined ? ov.rimIntensity : spec.rim.intensity;

    // Preserve lighting preset character while adding a subtle floor-bounce lift on bright cycloramas
    const cycloramaBounceLift =
      activeCyclorama === 'bright_editorial'
        ? 0.2
        : activeCyclorama === 'outdoor_sky'
          ? 0.18
          : activeCyclorama === 'neutral_studio'
            ? 0.08
            : 0.0;
    hemiLight.color.setHex(spec.hemi.skyColor);
    hemiLight.groundColor.setHex(spec.hemi.groundColor);
    hemiLight.intensity = spec.hemi.intensity + cycloramaBounceLift;

    targetScene.environment =
      spec.environmentStyle === 'overcast' ? overcastEnvTexture : softboxEnvTexture;
    if ('environmentIntensity' in targetScene) {
      (targetScene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        ov?.envIntensity !== undefined ? ov.envIntensity : spec.environmentIntensity;
    }

    contactMat.opacity =
      ov?.contactShadowOpacity !== undefined
        ? Math.max(0, Math.min(1, ov.contactShadowOpacity))
        : Math.min(0.85, Math.max(0.18, baseContactShadowOpacity * spec.contactShadowMultiplier));

    // Apply advanced PCF shadow softness, darkness, bias & map resolution
    keyLight.shadow.radius =
      ov?.shadowSoftness !== undefined
        ? Math.max(0.5, Math.min(12, ov.shadowSoftness))
        : spec.id === 'soft_overcast'
          ? 6.5
          : 3.2;
    keyLight.shadow.intensity =
      ov?.shadowIntensity !== undefined
        ? Math.max(0.1, Math.min(1.25, ov.shadowIntensity))
        : spec.id === 'soft_overcast'
          ? 0.65
          : 0.92;
    keyLight.shadow.bias = ov?.shadowBias !== undefined ? ov.shadowBias : -0.0005;

    const desiredMapSize = ov?.shadowMapSize ?? 2048;
    if (!isSoftwareGl && desiredMapSize !== currentShadowMapSize) {
      currentShadowMapSize = desiredMapSize;
      keyLight.shadow.mapSize.set(desiredMapSize, desiredMapSize);
      if (keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }
    }

    keyLight.shadow.camera.near = Math.max(0.5, 0.5 * s);
    keyLight.shadow.camera.far = Math.max(20, 24 * s);
    const fd = Math.max(2.8, 2.8 * s);
    keyLight.shadow.camera.left = -fd;
    keyLight.shadow.camera.right = fd;
    keyLight.shadow.camera.top = fd;
    keyLight.shadow.camera.bottom = -fd;
    keyLight.shadow.camera.updateProjectionMatrix();
  };

  const applyCyclorama = (preset: CycloramaPresetId, targetScene: THREE.Scene) => {
    activeCyclorama = preset;
    const mat = cycloramaMesh.material as THREE.MeshStandardMaterial;
    if (preset === 'bright_editorial') {
      targetScene.background = new THREE.Color(0xeaecef);
      targetScene.fog = new THREE.Fog(0xeaecef, 26, 54);
      mat.color.setHex(0xe8eaee);
      baseContactShadowOpacity = 0.42;
      (floorGrid.material as THREE.Material).opacity = 0.28;
    } else if (preset === 'neutral_studio') {
      targetScene.background = new THREE.Color(0x4b515c);
      targetScene.fog = new THREE.Fog(0x4b515c, 26, 54);
      mat.color.setHex(0x525864);
      baseContactShadowOpacity = 0.5;
      (floorGrid.material as THREE.Material).opacity = 0.36;
    } else if (preset === 'outdoor_sky') {
      targetScene.background = new THREE.Color(0x96c0e4);
      targetScene.fog = new THREE.Fog(0x96c0e4, 26, 54);
      mat.color.setHex(0x7c8a7a);
      baseContactShadowOpacity = 0.48;
      (floorGrid.material as THREE.Material).opacity = 0.28;
    } else {
      // dark_broadcast
      targetScene.background = new THREE.Color(0x0f1218);
      targetScene.fog = new THREE.Fog(0x0f1218, 26, 54);
      mat.color.setHex(0x151922);
      baseContactShadowOpacity = 0.62;
      (floorGrid.material as THREE.Material).opacity = 0.42;
    }
    syncLightingToStage(targetScene);
    syncFogForScale(targetScene);
  };

  const applyLightingPreset = (
    preset: StudioLightingPresetId,
    targetScene: THREE.Scene,
    overrides?: StageLightingOverrides,
  ) => {
    activeLightingPreset = preset;
    activeOverrides = overrides;
    syncLightingToStage(targetScene);
  };

  const setStudioBackdropVisible = (
    visible: boolean,
    targetScene: THREE.Scene,
    preset: CycloramaPresetId,
  ) => {
    cycloramaMesh.visible = visible;
    floorGrid.visible = visible;
    contactShadowMesh.visible = visible;
    if (visible) {
      applyCyclorama(preset, targetScene);
    } else {
      targetScene.background = null;
      targetScene.fog = null;
    }
  };

  const fitToAssetBounds = (maxExtent: number, targetScene: THREE.Scene) => {
    // Expand cyclorama, contact shadow skirt, lot grid, lighting rig & horizon fog smoothly for houses, lots, vehicles & aircraft
    const s = maxExtent > 2.2 ? Math.max(1.4, maxExtent / 1.85) : 1.0;
    activeStageScale = s;
    cycloramaMesh.scale.setScalar(s);
    // Scale the 2.4m base radial contact-shadow disc to hug the exact footprint of small props and full houses alike
    const contactScale = Math.max(0.65, (Math.max(0.8, maxExtent) * 1.42) / 2.4);
    contactShadowMesh.scale.setScalar(contactScale);
    // Snap floorGrid scale to integer multiples so 0.50m lot-grid snap lines stay exact in world meters
    floorGrid.scale.setScalar(Math.max(1, Math.round(s)));
    syncLightingToStage(targetScene);
    syncFogForScale(targetScene);
  };

  const applyColorGrade = (
    grade: ColorGradeId,
    renderer: THREE.WebGLRenderer | unknown,
    canvas: HTMLCanvasElement,
  ) => {
    const r = renderer as { toneMapping?: THREE.ToneMapping; toneMappingExposure?: number };
    if (grade === 'agx') {
      r.toneMapping = THREE.AgXToneMapping;
      r.toneMappingExposure = 1.08;
      canvas.style.filter = 'none';
    } else if (grade === 'aces_filmic') {
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      canvas.style.filter = 'none';
    } else if (grade === 'velvia') {
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.12;
      canvas.style.filter = 'saturate(1.32) contrast(1.08)';
    } else {
      // noir
      r.toneMapping = THREE.AgXToneMapping;
      r.toneMappingExposure = 1.02;
      canvas.style.filter = 'grayscale(1) contrast(1.24)';
    }
  };

  applyCyclorama('dark_broadcast', scene);

  return {
    contextRoot,
    keyLight,
    fillLight,
    rimLight,
    hemiLight,
    cycloramaMesh,
    floorGrid,
    contactShadowMesh,
    envTexture: softboxEnvTexture,
    applyCyclorama,
    applyLightingPreset,
    setStudioBackdropVisible,
    applyColorGrade,
    fitToAssetBounds,
    dispose: () => {
      softboxEnvRt.dispose();
      overcastEnvRt.dispose();
      cycGeo.dispose();
      cycMat.dispose();
      contactTex.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      floorGrid.geometry.dispose();
      (floorGrid.material as THREE.Material).dispose();
    },
  };
}

/**
 * Generates a high-contrast UV Checkerboard texture for the AOV UV Inspector.
 */
function createUvCheckerTexture(): THREE.CanvasTexture {
  const size = 512;
  const cells = 16;
  const step = size / cells;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const alt = (x + y) % 2 === 0;
      ctx.fillStyle = alt ? '#e4e8f0' : '#222834';
      ctx.fillRect(x * step, y * step, step, step);
      if (x % 4 === 0 && y % 4 === 0) {
        ctx.fillStyle = '#e59a38';
        ctx.fillRect(x * step + 4, y * step + 4, 8, 8);
      }
    }
  }
  ctx.strokeStyle = '#e59a38';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cleanly manages 1-click AOV Debug Overrides on assetRoot without mutating export materials.
 */
export class AovOverrideManager {
  private originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private normalMat = new THREE.MeshNormalMaterial({ flatShading: false });
  private wireMat = new THREE.MeshBasicMaterial({ color: 0xe59a38, wireframe: true });
  private depthMat = new THREE.MeshDepthMaterial();
  private uvTex: THREE.CanvasTexture;
  private uvMat: THREE.MeshBasicMaterial;
  private roughnessCache = new Map<THREE.Material, THREE.MeshBasicMaterial>();

  constructor() {
    this.uvTex = createUvCheckerTexture();
    this.uvMat = new THREE.MeshBasicMaterial({ map: this.uvTex });
  }

  public restore(assetRoot: THREE.Group): void {
    assetRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const orig = this.originalMaterials.get(mesh);
        if (orig) {
          mesh.material = orig;
        }
      }
    });
    this.originalMaterials.clear();
  }

  public apply(assetRoot: THREE.Group, mode: AovModeId): void {
    this.restore(assetRoot);
    if (mode === 'beauty' || mode === 'colliders') return;

    assetRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && !obj.userData.isDialProxy) {
        const mesh = obj as THREE.Mesh;
        this.originalMaterials.set(mesh, mesh.material);

        if (mode === 'normals') {
          mesh.material = this.normalMat;
        } else if (mode === 'wireframe') {
          mesh.material = this.wireMat;
        } else if (mode === 'uv_checker') {
          mesh.material = this.uvMat;
        } else if (mode === 'linear_depth') {
          mesh.material = this.depthMat;
        } else if (mode === 'roughness') {
          const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          let rMat = this.roughnessCache.get(orig);
          if (!rMat) {
            const std = orig as THREE.MeshStandardMaterial;
            const rVal = typeof std.roughness === 'number' ? std.roughness : 0.5;
            rMat = new THREE.MeshBasicMaterial({
              color: std.roughnessMap ? 0xffffff : new THREE.Color(rVal, rVal, rVal),
              map: std.roughnessMap ?? null,
            });
            this.roughnessCache.set(orig, rMat);
          }
          mesh.material = rMat;
        }
      }
    });
  }

  public dispose(): void {
    this.normalMat.dispose();
    this.wireMat.dispose();
    this.depthMat.dispose();
    this.uvTex.dispose();
    this.uvMat.dispose();
    this.roughnessCache.forEach((m) => m.dispose());
    this.roughnessCache.clear();
  }
}
