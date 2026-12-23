import * as THREE from 'three';
import { foleySynth } from '../../audio/foleySynth';
import { AssetInteractiveOverlayState } from '../../families/types';
import { VrmAnchor } from '../../types/recipe';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import {
  buildProceduralPhotoFrame,
  FrameFinishPreset,
} from './frameBuilder';
import {
  clampFrameAspect,
  FrameArchetypeId,
  PhotoFitMode,
  PhotoPaperLook,
} from './framePhotoMath';
import {
  HOUSEHOLD_SAMPLE_NAMES,
  photoFrameStore,
} from './photoFrameStore';

interface PhotoFrameBlueprint {
  id: FrameArchetypeId;
  shortLabel: string;
  name: string;
  styleTag: string;
  description: string;
  seed: number;
  massKg: number;
  defaultAspect: number;
  defaultMatScale: number;
  defaultGlassSheen: number;
  finishes: FrameFinishPreset[];
}

const WOOD_FINISHES: FrameFinishPreset[] = [
  {
    id: 'warm_walnut',
    label: 'Warm American Walnut',
    style: 'wood',
    frameHex: '#63412b',
    accentHex: '#c8a45c',
    matHex: '#f5f1e6',
    backingHex: '#2c2725',
    roughness: 0.46,
    metalness: 0.04,
    clearcoat: 0.22,
  },
  {
    id: 'natural_oak',
    label: 'Scandinavian White Oak',
    style: 'wood',
    frameHex: '#c4a47b',
    accentHex: '#d4b88a',
    matHex: '#f8f5ec',
    backingHex: '#342f2c',
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.12,
  },
  {
    id: 'matte_espresso',
    label: 'Gallery Matte Black Ash',
    style: 'wood',
    frameHex: '#25282e',
    accentHex: '#b89b5e',
    matHex: '#faf8f3',
    backingHex: '#1f2228',
    roughness: 0.54,
    metalness: 0.06,
    clearcoat: 0.1,
  },
  {
    id: 'brushed_brass',
    label: 'Brushed Champagne Brass',
    style: 'metal',
    frameHex: '#c9aa68',
    accentHex: '#dfc180',
    matHex: '#f7f4ec',
    backingHex: '#252325',
    roughness: 0.26,
    metalness: 0.86,
    clearcoat: 0.25,
  },
];

const BAROQUE_FINISHES: FrameFinishPreset[] = [
  {
    id: 'antique_gold',
    label: 'Antique Gold Leaf',
    style: 'gilded',
    frameHex: '#b88f3d',
    accentHex: '#d6af58',
    matHex: '#f5efe1',
    backingHex: '#2e241d',
    roughness: 0.3,
    metalness: 0.84,
    clearcoat: 0.3,
  },
  {
    id: 'burnished_silver',
    label: 'Burnished Museum Silver',
    style: 'gilded',
    frameHex: '#aeb4bd',
    accentHex: '#cfd5de',
    matHex: '#f6f5f2',
    backingHex: '#262930',
    roughness: 0.28,
    metalness: 0.86,
    clearcoat: 0.28,
  },
  {
    id: 'aged_bronze',
    label: 'Venetian Aged Bronze',
    style: 'gilded',
    frameHex: '#5d4732',
    accentHex: '#9c7849',
    matHex: '#f2eadc',
    backingHex: '#241e19',
    roughness: 0.36,
    metalness: 0.78,
    clearcoat: 0.22,
  },
];

const ACRYLIC_FINISHES: FrameFinishPreset[] = [
  {
    id: 'crystal_brass',
    label: 'Crystal Acrylic & Brass Pins',
    style: 'acrylic',
    frameHex: '#e6f2fa',
    accentHex: '#d1b068',
    matHex: '#ffffff',
    backingHex: '#e6f2fa',
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
  },
  {
    id: 'crystal_steel',
    label: 'Crystal Acrylic & Brushed Steel',
    style: 'acrylic',
    frameHex: '#eef5fb',
    accentHex: '#cbd2dc',
    matHex: '#ffffff',
    backingHex: '#eef5fb',
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
  },
  {
    id: 'smoked_obsidian',
    label: 'Smoked Edge & Matte Black Pins',
    style: 'acrylic',
    frameHex: '#6a788a',
    accentHex: '#2a303a',
    matHex: '#ffffff',
    backingHex: '#6a788a',
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
  },
];

const PHOTO_FRAME_BLUEPRINTS: PhotoFrameBlueprint[] = [
  {
    id: 'frame_tabletop_portrait',
    shortLabel: 'Tabletop Photo Frame',
    name: 'Classic Household Tabletop Photo Frame',
    styleTag: 'Tabletop Easel',
    description:
      'Cozy freestanding household picture frame with hinged rear velvet easel kickstand, stepped mitered moulding, beveled cream matboard, and auto-sized uploaded photo printing.',
    seed: 16001,
    massKg: 0.85,
    defaultAspect: 0.8,
    defaultMatScale: 1.0,
    defaultGlassSheen: 0.55,
    finishes: WOOD_FINISHES,
  },
  {
    id: 'frame_gallery_matted',
    shortLabel: 'Gallery Art Frame',
    name: 'Museum Conservation Matted Art Frame',
    styleTag: 'Wall Gallery',
    description:
      'Architectural hardwood art frame with wide acid-free 45° beveled conservation matboard, anti-reflective museum glazing, and rear brass D-ring hanging wire.',
    seed: 16002,
    massKg: 2.1,
    defaultAspect: 0.8,
    defaultMatScale: 1.15,
    defaultGlassSheen: 0.45,
    finishes: [WOOD_FINISHES[2], WOOD_FINISHES[1], WOOD_FINISHES[0], WOOD_FINISHES[3]],
  },
  {
    id: 'frame_ornate_baroque',
    shortLabel: 'Ornate Heritage Frame',
    name: 'Ornate Gilded Baroque Art Frame',
    styleTag: 'Heirloom Gilt',
    description:
      'Sculpted museum-grade Baroque frame with raised corner acanthus cartouches, inner gilded lip fillet, and classic portrait matting for timeless wall art.',
    seed: 16003,
    massKg: 3.4,
    defaultAspect: 0.8,
    defaultMatScale: 0.85,
    defaultGlassSheen: 0.5,
    finishes: BAROQUE_FINISHES,
  },
  {
    id: 'frame_canvas_floater',
    shortLabel: 'Canvas Floater Frame',
    name: 'Modern Shadow-Gap Gallery Floater Frame',
    styleTag: 'Canvas Floater',
    description:
      'Contemporary L-channel wood floater frame creating a crisp 10mm dark shadow reveal around a deep-edge stretched gallery photo canvas.',
    seed: 16004,
    massKg: 1.9,
    defaultAspect: 1.33,
    defaultMatScale: 0,
    defaultGlassSheen: 0,
    finishes: [WOOD_FINISHES[0], WOOD_FINISHES[2], WOOD_FINISHES[1], WOOD_FINISHES[3]],
  },
  {
    id: 'frame_oval_heirloom',
    shortLabel: 'Oval Portrait Frame',
    name: 'Victorian Heirloom Oval Portrait Frame',
    styleTag: 'Oval Easel',
    description:
      'Classic elliptical mantelpiece family portrait frame with gilded inner fillet, top crest medallion, oval conservation matboard, and hinged rear easel stand.',
    seed: 16005,
    massKg: 0.78,
    defaultAspect: 0.78,
    defaultMatScale: 0.9,
    defaultGlassSheen: 0.6,
    finishes: [BAROQUE_FINISHES[0], WOOD_FINISHES[0], BAROQUE_FINISHES[1]],
  },
  {
    id: 'frame_collage_triptych',
    shortLabel: '3-Photo Collage Frame',
    name: 'Household 3-Opening Triptych Memory Frame',
    styleTag: '3-Photo Collage',
    description:
      'Wide household family collage frame featuring three independent recessed beveled photo apertures cut into one continuous museum matboard—upload up to 3 separate photos.',
    seed: 16006,
    massKg: 2.35,
    defaultAspect: 0.76,
    defaultMatScale: 1.0,
    defaultGlassSheen: 0.5,
    finishes: [WOOD_FINISHES[1], WOOD_FINISHES[0], WOOD_FINISHES[2]],
  },
  {
    id: 'frame_shadow_box',
    shortLabel: 'Deep Shadow Box Frame',
    name: 'Deep Linen Keepsake Shadow Box Frame',
    styleTag: 'Shadow Box',
    description:
      'Deep 56mm architectural keepsake shadow box with woven linen pinboard backing and elevated foam-mounted photo print floating cleanly behind recessed glass.',
    seed: 16007,
    massKg: 2.2,
    defaultAspect: 0.85,
    defaultMatScale: 1.1,
    defaultGlassSheen: 0.55,
    finishes: [WOOD_FINISHES[0], WOOD_FINISHES[2], WOOD_FINISHES[1]],
  },
  {
    id: 'frame_acrylic_magnetic',
    shortLabel: 'Magnetic Acrylic Block',
    name: 'Frameless Freestanding Magnetic Acrylic Block',
    styleTag: 'Acrylic Block',
    description:
      'Modern thick beveled crystal-clear magnetic acrylic tabletop photo block held by four turned metallic corner standoffs for a crisp borderless household print.',
    seed: 16008,
    massKg: 0.95,
    defaultAspect: 0.8,
    defaultMatScale: 0,
    defaultGlassSheen: 0.75,
    finishes: ACRYLIC_FINISHES,
  },
];

function createPhotoFrameDefinition(bp: PhotoFrameBlueprint): CustomParametricAssetDefinition {
  const presets = bp.finishes.map((fin, idx) => ({
    id: `${bp.id}_${fin.id}`,
    label: fin.label,
    recipe: makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${fin.id}`,
      name: `${bp.shortLabel} (${fin.label})`,
      seed: bp.seed + idx * 17,
      geometryParams: {
        finishStyle: idx,
        sizeScale: 1.0,
        matWidthScale: bp.defaultMatScale,
        photoAspect: bp.defaultAspect,
        glassSheen: bp.defaultGlassSheen,
      },
      baseColor: fin.frameHex,
      accentColor: fin.accentHex,
      roughness: fin.roughness,
      metalness: fin.metalness,
      clearcoat: fin.clearcoat,
      colliderStrategy: 'convex_hull',
      massKg: bp.massKg,
      foleyProfile: fin.style === 'wood' ? 'hollow_wood' : 'glass_clink',
      vrmAnchors: [
        {
          id: `${bp.id}_look_center`,
          role: 'look_target',
          position: [0, 0.16, 0.02],
          rotationEuler: [0, 0, 0],
        },
      ],
    }),
  }));

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Art & Photo Frames',
    description: bp.description,
    sliders: [
      {
        key: 'finishStyle',
        label: 'Frame Finish',
        min: 0,
        max: bp.finishes.length - 1,
        step: 1,
      },
      {
        key: 'sizeScale',
        label: 'Frame Size',
        min: 0.7,
        max: 1.65,
        step: 0.05,
        unit: 'x',
      },
      {
        key: 'photoAspect',
        label: 'Photo Aspect (Auto-Sized)',
        min: 0.55,
        max: 1.85,
        step: 0.01,
      },
      {
        key: 'matWidthScale',
        label: 'Mat Border Width',
        min: 0,
        max: 1.6,
        step: 0.05,
        unit: 'x',
      },
      {
        key: 'glassSheen',
        label: 'Glass Reflection',
        min: 0,
        max: 1.0,
        step: 0.05,
      },
    ],
    presets,
    generate(recipe, _materials, isSoftwareGl) {
      const finIdx = Math.max(
        0,
        Math.min(bp.finishes.length - 1, Math.round(recipe.geometryParams.finishStyle ?? 0)),
      );
      const finish = bp.finishes[finIdx] ?? bp.finishes[0];
      const sizeScale = recipe.geometryParams.sizeScale ?? 1.0;
      const matWidthScale = recipe.geometryParams.matWidthScale ?? bp.defaultMatScale;
      const photoAspect = clampFrameAspect(recipe.geometryParams.photoAspect ?? bp.defaultAspect);
      const glassSheen = recipe.geometryParams.glassSheen ?? bp.defaultGlassSheen;

      const built = buildProceduralPhotoFrame({
        archetype: bp.id,
        seed: recipe.seed,
        finish,
        sizeScale,
        matWidthScale,
        photoAspect,
        glassSheen,
        isSoftwareGl,
      });

      built.applyExplode(recipe.constructionTiers.explodeM);

      // Keep frame texture in sync whenever user uploads or adjusts household photo settings!
      const unsubscribe = photoFrameStore.subscribe(() => {
        built.refreshPhotoTextures();
      });

      const vrmAnchors: VrmAnchor[] = [
        {
          id: 'frame_look_center',
          role: 'look_target',
          position: [0, built.dims.outerH * 0.5, 0.02],
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'frame_hand_grip_r',
          role: 'hand_grip_r',
          position: [built.dims.outerW * 0.5, built.dims.outerH * 0.5, 0],
          rotationEuler: [0, -Math.PI * 0.5, 0],
        },
      ];

      const buildOverlayState = (): AssetInteractiveOverlayState => {
        const st = photoFrameStore.getState();
        const activeSlot = Math.min(st.activeSlot, built.slotCount - 1);
        const slotData = photoFrameStore.getSlot(activeSlot);
        const eff = photoFrameStore.getEffectiveDimensions(activeSlot);
        return {
          kind: 'photo_frame',
          frameName: bp.shortLabel,
          styleTag: bp.styleTag,
          slotCount: built.slotCount,
          activeSlot,
          hasUploadedPhoto: Boolean(slotData.fileName),
          fileName: slotData.fileName,
          sampleName: HOUSEHOLD_SAMPLE_NAMES[slotData.sampleIndex],
          photoDimensionsLabel: `${eff.effectiveW}×${eff.effectiveH}px`,
          printSizeLabel: built.dims.printSizeLabel,
          orientation: built.dims.orientation,
          fitMode: st.fitMode,
          paperLook: st.paperLook,
          rotationDeg: slotData.rotationQuarterTurns * 90,
        };
      };

      return {
        root: built.root,
        vrmAnchors,
        needsContinuousLoop: false,
        interactiveBridge: {
          getState: () => buildOverlayState(),
          dispatchAction: (action, payload) => {
            if (action === 'frame_select_slot' && payload !== undefined) {
              const slotIdx = Math.max(0, Math.min(built.slotCount - 1, Number(payload)));
              photoFrameStore.setActiveSlot(slotIdx);
              return { toast: `Selected Photo Slot ${slotIdx + 1}` };
            }
            if (action === 'frame_set_fit' && payload) {
              photoFrameStore.setFitMode(payload as PhotoFitMode);
              built.refreshPhotoTextures();
              return {
                toast:
                  payload === 'auto_frame'
                    ? 'Auto-Size Frame matched to photo proportions'
                    : payload === 'border_fit'
                      ? 'Switched to White Household Photo Border'
                      : 'Switched to Full-Bleed Center Crop',
              };
            }
            if (action === 'frame_set_look' && payload) {
              photoFrameStore.setPaperLook(payload as PhotoPaperLook);
              built.refreshPhotoTextures();
              const labels: Record<string, string> = {
                home_print: 'Warm Household Lustre Print',
                original: 'True Original Gallery Print',
                vintage_film: 'Nostalgic 35mm Vintage Film',
                heirloom_bw: 'Heirloom Silver-Gelatin B&W',
              };
              return { toast: `Photo look: ${labels[payload] ?? payload}` };
            }
            if (action === 'frame_rotate_90') {
              const activeSlot = Math.min(photoFrameStore.getState().activeSlot, built.slotCount - 1);
              photoFrameStore.rotateSlot90(activeSlot);
              built.refreshPhotoTextures();
              foleySynth.triggerImpact(1.4, bp.massKg, recipe.audioParams);
              return { toast: 'Rotated photo 90° clockwise' };
            }
            if (action === 'frame_cycle_sample') {
              const activeSlot = Math.min(photoFrameStore.getState().activeSlot, built.slotCount - 1);
              const name = photoFrameStore.cycleSample(activeSlot);
              built.refreshPhotoTextures();
              foleySynth.triggerImpact(1.2, bp.massKg, recipe.audioParams);
              return { toast: `Loaded household sample: "${name}"` };
            }
            if (action === 'frame_clear_photo') {
              const activeSlot = Math.min(photoFrameStore.getState().activeSlot, built.slotCount - 1);
              photoFrameStore.clearUploadedPhoto(activeSlot);
              built.refreshPhotoTextures();
              return { toast: 'Reset slot to built-in household photo' };
            }
            if (action === 'frame_refresh_texture') {
              built.refreshPhotoTextures();
              return undefined;
            }
            return undefined;
          },
          handlePointerHit: (hit) => {
            const slotAttr = hit.object.userData?.photoSlot;
            if (typeof slotAttr === 'number') {
              if (built.slotCount > 1 && photoFrameStore.getState().activeSlot !== slotAttr) {
                photoFrameStore.setActiveSlot(slotAttr);
                return {
                  handled: true,
                  toast: `Selected Collage Slot ${slotAttr + 1} — upload a photo in the Frame Studio card!`,
                };
              }
              const slotData = photoFrameStore.getSlot(slotAttr);
              if (!slotData.fileName) {
                const name = photoFrameStore.cycleSample(slotAttr);
                built.refreshPhotoTextures();
                foleySynth.triggerImpact(1.2, bp.massKg, recipe.audioParams);
                return {
                  handled: true,
                  toast: `Sample photo: "${name}" — click Upload Photo to add your own!`,
                };
              }
              return {
                handled: true,
                toast: `Showing "${slotData.fileName}" (${built.dims.printSizeLabel})`,
              };
            }
            return { handled: false };
          },
        },
        update: (_dt, _elapsed, explodeM) => {
          built.applyExplode(explodeM);
        },
        dispose: () => {
          unsubscribe();
          built.disposables.forEach((d) => d.dispose());
        },
      };
    },
    generateThreeModuleBody(recipe) {
      const s = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.7, 1.65);
      const asp = clampFrameAspect(recipe.geometryParams.photoAspect ?? bp.defaultAspect);
      const w = (0.28 * s * Math.sqrt(asp)).toFixed(3);
      const h = (0.28 * s / Math.sqrt(asp)).toFixed(3);
      return `
  const outer = new THREE.Mesh(new THREE.BoxGeometry(${w}, ${h}, ${(0.026 * s).toFixed(3)}), primaryMat);
  outer.position.y = ${(Number(h) * 0.5).toFixed(3)};
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(${(Number(w) * 0.78).toFixed(3)}, ${(Number(h) * 0.78).toFixed(3)}), secondaryMat);
  photo.position.set(0, ${(Number(h) * 0.5).toFixed(3)}, ${(0.014 * s).toFixed(3)});
  root.add(outer, photo);`;
    },
  };
}

export const PHOTO_FRAME_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  PHOTO_FRAME_BLUEPRINTS.map(createPhotoFrameDefinition);

export const PHOTO_FRAME_ASSET_IDS: readonly string[] = PHOTO_FRAME_BLUEPRINTS.map((b) => b.id);
