import * as THREE from 'three';
import { foleySynth } from '../../audio/foleySynth';
import { AssetInteractiveOverlayState } from '../../families/types';
import { VrmAnchor } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildProceduralFirearm } from './firearmBuilder';
import { buildProceduralSanctuaryWeapon } from './sanctuaryBuilder';
import {
  WEAPON_SKIN_SPECS,
  WeaponSkinId,
  getWearConditionInfo,
  getWeaponSkinSpec,
} from './weaponSkins';
import {
  buildFirearmAttachmentKitDisplay,
  buildSanctuaryAttachmentKitDisplay,
} from './weaponAttachments';
import { buildWeaponVrmAnchors } from './weaponSockets';
import {
  applyWeaponCycleMode,
  applyWeaponEjectMag,
  applyWeaponFire,
  applyWeaponInsertMag,
  applyWeaponLoadRound,
  applyWeaponRackBolt,
  applyWeaponReload,
  applyWeaponToggleSafety,
  computeEffectiveWeaponStats,
  createInitialWeaponState,
  getMunitionSpec,
  getWeaponFieldStripParts,
  getWeaponMagNoun,
  getMuzzleSpec,
  getOpticSpec,
  getUnderbarrelSpec,
  MUNITION_SPECS,
  MUZZLE_SPECS,
  OPTIC_SPECS,
  SANCTUARY_ATTACHMENT_SPECS,
  SanctuaryAttachmentId,
  toggleSanctuaryAttachment,
  UNDERBARREL_SPECS,
  WEAPON_SPECS,
  WeaponSpec,
} from './weaponMath';

const WEAPON_PALETTES: Record<string, { base: string; accent: string }> = {
  wpn_scar_tactical: { base: '#9e8962', accent: '#c9a658' },
  wpn_fy71_battle: { base: '#2b303a', accent: '#7c4828' },
  wpn_dsg1_sniper: { base: '#2e343c', accent: '#d1a850' },
  wpn_fn_p90_sg1: { base: '#2d3238', accent: '#b88f46' },
  wpn_gauss_mk4: { base: '#46546a', accent: '#38bdf8' },
  wpn_rpg7v_launcher: { base: '#465246', accent: '#6b7e46' },
  wpn_singularity_cannon: { base: '#343c52', accent: '#8b5cf6' },
  wpn_matok_staff: { base: '#42362d', accent: '#ddb054' },
  wpn_particle_magnum: { base: '#6e573e', accent: '#d8a654' },
  wpn_anti_replicator: { base: '#6d7a8c', accent: '#22d3ee' },
  wpn_zatniktel: { base: '#4a3d2a', accent: '#d6a646' },
  wpn_astral_kintsugi_staff: { base: '#1a1b26', accent: '#e5b548' },
  wpn_kintsugi_odachi: { base: '#191a24', accent: '#e5b548' },
  wpn_astral_codex_grimoire: { base: '#211b2e', accent: '#eab949' },
};

function createWeaponAssetDefinition(spec: WeaponSpec): CustomParametricAssetDefinition {
  const palette = WEAPON_PALETTES[spec.id] ?? { base: '#2b303a', accent: '#d4a442' };
  const defOpticIdx = getOpticSpec(spec.defaultOptic).index;
  const defMuzzleIdx = getMuzzleSpec(spec.defaultMuzzle).index;
  const defUnderIdx = getUnderbarrelSpec(spec.defaultUnderbarrel).index;
  const defMunIdx = getMunitionSpec(spec.defaultMunition).index;

  const vrmAnchors: VrmAnchor[] = buildWeaponVrmAnchors(spec.id, {
    opticId: spec.defaultOptic,
    muzzleId: spec.defaultMuzzle,
    underbarrelId: spec.defaultUnderbarrel,
  });

  const skinSliders = [
    { key: 'skinIdx', label: 'Custom Skin Finish (0-8)', min: 0, max: WEAPON_SKIN_SPECS.length - 1, step: 1, defaultValue: 0, unit: '' },
    { key: 'skinWear', label: 'Skin Wear Float (FN-BS)', min: 0, max: 0.95, step: 0.01, defaultValue: 0.04, unit: '' },
  ];

  const sliders = spec.supportsFirearmAttachments
    ? [
        { key: 'opticIdx', label: 'Optic (Iron/Dot/4x/FLIR)', min: 0, max: 3, step: 1, defaultValue: defOpticIdx, unit: '' },
        { key: 'muzzleIdx', label: 'Muzzle (Flash/Suppressor)', min: 0, max: 1, step: 1, defaultValue: defMuzzleIdx, unit: '' },
        { key: 'underbarrelIdx', label: 'Underbarrel (Rail/Las/Grp/EMP)', min: 0, max: 3, step: 1, defaultValue: defUnderIdx, unit: '' },
        { key: 'munitionIdx', label: 'Ammo / Munition Type', min: 0, max: MUNITION_SPECS.length - 1, step: 1, defaultValue: defMunIdx, unit: '' },
        ...skinSliders,
      ]
    : [
        { key: 'munitionIdx', label: 'Energy / Core Variant', min: 0, max: MUNITION_SPECS.length - 1, step: 1, defaultValue: defMunIdx, unit: '' },
        ...skinSliders,
      ];

  const baseRecipe = makeCustomRecipe({
    customAssetId: spec.id,
    presetId: 'standard_issue',
    name: `${spec.shortLabel} (Standard)`,
    seed: spec.seed,
    geometryParams: {
      opticIdx: defOpticIdx,
      muzzleIdx: defMuzzleIdx,
      underbarrelIdx: defUnderIdx,
      munitionIdx: defMunIdx,
      skinIdx: 0,
      skinWear: 0.04,
    },
    materialPreset: spec.domain === 'sanctuary' ? 'carbon_kintsugi' : 'brushed_metal',
    baseColor: palette.base,
    accentColor: palette.accent,
    roughness: spec.domain === 'sanctuary' ? 0.28 : 0.36,
    metalness: spec.domain === 'sanctuary' ? 0.35 : 0.78,
    colliderStrategy: 'convex_hull',
    massKg: spec.massKg,
    foleyProfile: spec.domain === 'sanctuary' ? 'glass_clink' : 'metal_clang',
    baseFreqHz: spec.domain === 'sanctuary' ? 420 : 280,
    vrmAnchors,
  });

  const presets = [
    {
      id: 'standard_issue',
      label: 'Standard Issue',
      recipe: baseRecipe,
    },
    ...(spec.supportsFirearmAttachments
      ? [
          {
            id: 'stealth_ops',
            label: 'Stealth Cloak-Safe',
            recipe: makeCustomRecipe({
              customAssetId: spec.id,
              presetId: 'stealth_ops',
              name: `${spec.shortLabel} (Stealth Ops)`,
              seed: spec.seed + 11,
              geometryParams: {
                opticIdx: 3, // Thermal 10x
                muzzleIdx: 1, // Tactical Suppressor
                underbarrelIdx: 1, // Target Laser
                munitionIdx: defMunIdx,
              },
              materialPreset: 'brushed_metal',
              baseColor: '#22262e',
              accentColor: '#38bdf8',
              roughness: 0.32,
              metalness: 0.85,
              colliderStrategy: 'convex_hull',
              massKg: spec.massKg + 0.55,
              foleyProfile: 'metal_clang',
              vrmAnchors,
            }),
          },
          {
            id: 'assault_emp',
            label: 'Breacher + 40mm EMP',
            recipe: makeCustomRecipe({
              customAssetId: spec.id,
              presetId: 'assault_emp',
              name: `${spec.shortLabel} (EMP Breacher)`,
              seed: spec.seed + 23,
              geometryParams: {
                opticIdx: 2, // ACOG 4x
                muzzleIdx: 0, // Flash hider
                underbarrelIdx: 3, // 40mm EMP Launcher
                munitionIdx: 1, // Incendiary Tracers
              },
              materialPreset: 'brushed_metal',
              baseColor: palette.base,
              accentColor: '#0ea5e9',
              roughness: 0.38,
              metalness: 0.72,
              colliderStrategy: 'convex_hull',
              massKg: spec.massKg + 1.15,
              foleyProfile: 'metal_clang',
              vrmAnchors,
            }),
          },
        ]
      : [
          {
            id: 'overcharged',
            label: 'Overcharged Relic',
            recipe: makeCustomRecipe({
              customAssetId: spec.id,
              presetId: 'overcharged',
              name: `${spec.shortLabel} (Overcharged)`,
              seed: spec.seed + 17,
              geometryParams: {
                opticIdx: defOpticIdx,
                muzzleIdx: defMuzzleIdx,
                underbarrelIdx: defUnderIdx,
                munitionIdx: (defMunIdx + 1) % MUNITION_SPECS.length,
              },
              materialPreset: 'brushed_metal',
              baseColor: '#1f2330',
              accentColor: '#fbbf24',
              roughness: 0.24,
              metalness: 0.88,
              colliderStrategy: 'convex_hull',
              massKg: spec.massKg,
              foleyProfile: spec.domain === 'sanctuary' ? 'glass_clink' : 'metal_clang',
              vrmAnchors,
            }),
          },
        ]),
  ];

  return {
    id: spec.id,
    shortLabel: spec.shortLabel,
    name: spec.name,
    category: spec.domain === 'sanctuary' ? 'Sanctuary Armory' : 'Weapons & Firearms',
    description: `${spec.description} [${spec.searchKeywords}]`,
    sliders,
    presets,
    generate(recipe) {
      let state = createInitialWeaponState(spec);
      state.opticId = getOpticSpec(recipe.geometryParams.opticIdx ?? defOpticIdx).id;
      state.muzzleId = getMuzzleSpec(recipe.geometryParams.muzzleIdx ?? defMuzzleIdx).id;
      state.underbarrelId = getUnderbarrelSpec(recipe.geometryParams.underbarrelIdx ?? defUnderIdx).id;
      state.munitionId = getMunitionSpec(recipe.geometryParams.munitionIdx ?? defMunIdx).id;
      if (recipe.geometryParams.skinIdx !== undefined) {
        state.skinId = getWeaponSkinSpec(recipe.geometryParams.skinIdx).id;
      }
      if (recipe.geometryParams.skinWear !== undefined) {
        state.skinWear = Math.max(0, Math.min(1, recipe.geometryParams.skinWear));
      }

      const builtFirearm =
        spec.domain === 'firearm'
          ? buildProceduralFirearm({
              weaponId: spec.id,
              seed: recipe.seed,
              baseColorHex: recipe.materialParams.baseColor || palette.base,
              accentColorHex: recipe.materialParams.accentColor || palette.accent,
              opticId: state.opticId,
              muzzleId: state.muzzleId,
              underbarrelId: state.underbarrelId,
              munitionId: state.munitionId,
            })
          : null;

      const builtSanctuary =
        spec.domain === 'sanctuary'
          ? buildProceduralSanctuaryWeapon({
              weaponId: spec.id,
              seed: recipe.seed,
              baseColorHex: recipe.materialParams.baseColor || palette.base,
              accentColorHex: recipe.materialParams.accentColor || palette.accent,
              equippedAttachments: state.sanctuaryEquipped,
            })
          : null;

      const built = (builtFirearm ?? builtSanctuary)!;
      if (state.skinId !== 'factory_default' || state.skinWear >= 0.08) {
        built.applySkin?.(state.skinId as WeaponSkinId, state.skinWear, state.skinSeed);
      }

      const getOverlayState = (): AssetInteractiveOverlayState => {
        const eff = computeEffectiveWeaponStats(
          spec,
          getOpticSpec(state.opticId),
          getMuzzleSpec(state.muzzleId),
          getUnderbarrelSpec(state.underbarrelId),
          getMunitionSpec(state.munitionId),
          state.sanctuaryEquipped,
        );
        return {
          kind: 'weapon_armory',
          weaponName: spec.shortLabel,
          domain: spec.domain,
          classTag: spec.classTag,
          caliber: eff.munition.caliberNote || spec.caliber,
          rpm: spec.rpm,
          ammo: state.ammo,
          maxAmmo: state.maxAmmo,
          activeMode: spec.modes[state.modeIndex % spec.modes.length] ?? 'SEMI',
          modes: [...spec.modes],
          damage: eff.effectiveDamage,
          armorPen: eff.effectiveArmorPen,
          recoil: eff.effectiveRecoil,
          zoomX: eff.effectiveZoomX,
          cloakSafe: eff.cloakSafe,
          hasAltFireEmp: eff.hasAltFireEmp,
          supportsFirearmAttachments: spec.supportsFirearmAttachments,
          opticId: state.opticId,
          muzzleId: state.muzzleId,
          underbarrelId: state.underbarrelId,
          munitionId: state.munitionId,
          sanctuaryEquipped: [...state.sanctuaryEquipped],
          featureToggleLabel:
            spec.id === 'wpn_matok_staff'
              ? state.featureToggleOpen ? 'Close Emitter' : 'Open Emitter'
              : spec.id === 'wpn_kintsugi_odachi'
                ? state.featureToggleOpen ? 'Sheathe Blade' : 'Draw Odachi'
                : spec.id === 'wpn_astral_codex_grimoire'
                  ? state.featureToggleOpen ? 'Close Codex' : 'Open Codex'
                  : undefined,
          magInserted: state.magInserted,
          magNoun: getWeaponMagNoun(spec.id),
          safetyOn: state.safetyOn,
          chambered: state.chambered,
          muzzleVelocityMs: eff.muzzleVelocityMs,
          muzzleVelocityFps: eff.muzzleVelocityFps,
          muzzleEnergyJ: eff.muzzleEnergyJ,
          effectiveRangeM: eff.effectiveRangeM,
          barrelTwist: eff.barrelTwist,
          actionSystem: eff.actionSystem,
          isCasedFirearm: eff.isCasedFirearm,
          highlightedTier: state.highlightedTier,
          fieldStripParts: getWeaponFieldStripParts(spec.id),
          skinId: state.skinId,
          skinWear: state.skinWear,
          skinSeed: state.skinSeed,
          skinConditionCode: getWearConditionInfo(state.skinWear).code,
          skinConditionLabel: getWearConditionInfo(state.skinWear).label,
          skinCoatingNote: getWeaponSkinSpec(state.skinId as WeaponSkinId).coatingNote,
          modSummary: eff.modSummary,
          lastEvent: state.lastEvent,
        };
      };

      const dispatchAction = (action: string, payload?: string) => {
        if (action === 'wpn_fire') {
          state = applyWeaponFire(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(spec.domain === 'sanctuary' ? 2.4 : 3.2, spec.massKg, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_reload') {
          state = applyWeaponReload(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(1.4, spec.massKg, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_eject_mag') {
          state = applyWeaponEjectMag(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(0.95, spec.massKg * 0.4, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_insert_mag') {
          state = applyWeaponInsertMag(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(1.65, spec.massKg * 0.5, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_load_round') {
          state = applyWeaponLoadRound(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(0.55, 0.25, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_toggle_safety') {
          state = applyWeaponToggleSafety(state, spec);
          foleySynth.triggerImpact(0.45, 0.2, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_rack_bolt') {
          state = applyWeaponRackBolt(state, spec);
          built.root.userData.isAnimating = true;
          foleySynth.triggerImpact(1.85, spec.massKg * 0.6, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_highlight_tier') {
          const nextTier = !payload || state.highlightedTier === payload ? null : payload;
          state = { ...state, highlightedTier: nextTier };
          built.root.userData.isAnimating = true;
          const part = getWeaponFieldStripParts(spec.id).find((p) => p.tierName === nextTier);
          return { toast: part ? `Inspecting: ${part.label}` : 'Part highlight cleared' };
        }
        if (action === 'wpn_cycle_mode') {
          state = applyWeaponCycleMode(state, spec);
          foleySynth.triggerImpact(1.1, spec.massKg, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_toggle_feature') {
          state = {
            ...state,
            featureToggleOpen: !state.featureToggleOpen,
            lastEvent:
              spec.id === 'wpn_matok_staff'
                ? !state.featureToggleOpen ? 'Emitter petals open!' : 'Emitter petals sealed'
                : spec.id === 'wpn_kintsugi_odachi'
                  ? !state.featureToggleOpen ? 'Odachi drawn from saya!' : 'Blade sheathed in saya'
                  : !state.featureToggleOpen ? 'Astral Codex opened!' : 'Codex sealed',
          };
          foleySynth.triggerImpact(1.6, spec.massKg, recipe.audioParams);
          return { toast: state.lastEvent };
        }
        if (action === 'wpn_set_optic' && payload && builtFirearm) {
          state = { ...state, opticId: getOpticSpec(payload as typeof state.opticId).id };
          builtFirearm.updateAttachments(state.opticId, state.muzzleId, state.underbarrelId, state.munitionId);
          currentWeaponAnchors = buildWeaponVrmAnchors(spec.id, {
            opticId: state.opticId,
            muzzleId: state.muzzleId,
            underbarrelId: state.underbarrelId,
          });
          return { toast: `Optic: ${getOpticSpec(state.opticId).label}` };
        }
        if (action === 'wpn_set_muzzle' && payload && builtFirearm) {
          state = { ...state, muzzleId: getMuzzleSpec(payload as typeof state.muzzleId).id };
          builtFirearm.updateAttachments(state.opticId, state.muzzleId, state.underbarrelId, state.munitionId);
          currentWeaponAnchors = buildWeaponVrmAnchors(spec.id, {
            opticId: state.opticId,
            muzzleId: state.muzzleId,
            underbarrelId: state.underbarrelId,
          });
          return { toast: `Muzzle: ${getMuzzleSpec(state.muzzleId).label}` };
        }
        if (action === 'wpn_set_underbarrel' && payload && builtFirearm) {
          state = { ...state, underbarrelId: getUnderbarrelSpec(payload as typeof state.underbarrelId).id };
          builtFirearm.updateAttachments(state.opticId, state.muzzleId, state.underbarrelId, state.munitionId);
          currentWeaponAnchors = buildWeaponVrmAnchors(spec.id, {
            opticId: state.opticId,
            muzzleId: state.muzzleId,
            underbarrelId: state.underbarrelId,
          });
          return { toast: `Underbarrel: ${getUnderbarrelSpec(state.underbarrelId).label}` };
        }
        if (action === 'wpn_set_munition' && payload && builtFirearm) {
          state = { ...state, munitionId: getMunitionSpec(payload as typeof state.munitionId).id };
          builtFirearm.updateAttachments(state.opticId, state.muzzleId, state.underbarrelId, state.munitionId);
          return { toast: `Ammo: ${getMunitionSpec(state.munitionId).label}` };
        }
        if (action === 'wpn_toggle_sanctuary_att' && payload && builtSanctuary) {
          const attId = payload as SanctuaryAttachmentId;
          state = {
            ...state,
            sanctuaryEquipped: toggleSanctuaryAttachment(state.sanctuaryEquipped, attId),
          };
          builtSanctuary.syncSanctuaryAttachments(state.sanctuaryEquipped);
          const attSpec = SANCTUARY_ATTACHMENT_SPECS.find((s) => s.id === attId);
          return { toast: `${attSpec?.shortLabel ?? attId}: ${state.sanctuaryEquipped.includes(attId) ? 'Mounted' : 'Removed'}` };
        }
        if (action === 'wpn_set_skin' && payload) {
          const skinSpec = getWeaponSkinSpec(payload as WeaponSkinId);
          state = { ...state, skinId: skinSpec.id, lastEvent: `Finish: ${skinSpec.label}` };
          built.applySkin?.(skinSpec.id, state.skinWear, state.skinSeed);
          return { toast: `Skin: ${skinSpec.label}` };
        }
        if (action === 'wpn_set_wear' && payload !== undefined) {
          const parsed = Number.parseFloat(payload);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(0.95, parsed));
            const cond = getWearConditionInfo(clamped);
            state = {
              ...state,
              skinWear: clamped,
              lastEvent: `Wear: ${cond.label} (${clamped.toFixed(2)})`,
            };
            built.applySkin?.(state.skinId as WeaponSkinId, state.skinWear, state.skinSeed);
          }
          return undefined;
        }
        if (action === 'wpn_roll_skin_seed') {
          const nextSeed = state.skinSeed + 37;
          state = { ...state, skinSeed: nextSeed, lastEvent: `Pattern #${nextSeed % 1000}` };
          built.applySkin?.(state.skinId as WeaponSkinId, state.skinWear, state.skinSeed);
          return { toast: `Rolled Pattern #${nextSeed % 1000}` };
        }
        return undefined;
      };

      const isMagObject = (obj: THREE.Object3D | null | undefined): boolean => {
        let cur: THREE.Object3D | null | undefined = obj;
        while (cur) {
          if (cur.name === 'tier_magazine') return true;
          cur = cur.parent;
        }
        return false;
      };

      let currentWeaponAnchors = buildWeaponVrmAnchors(spec.id, {
        opticId: state.opticId,
        muzzleId: state.muzzleId,
        underbarrelId: state.underbarrelId,
      });

      return {
        root: built.root,
        get vrmAnchors() {
          return currentWeaponAnchors;
        },
        needsContinuousLoop: true,
        interactiveBridge: {
          getState: getOverlayState,
          dispatchAction,
          handlePointerHit: (hit) => {
            if (spec.domain === 'firearm' && isMagObject(hit?.object)) {
              const res = dispatchAction(state.magInserted ? 'wpn_eject_mag' : 'wpn_insert_mag');
              return { handled: true, toast: res?.toast };
            }
            const res = dispatchAction('wpn_fire');
            return { handled: true, toast: res?.toast };
          },
        },
        update: (dt, elapsed, explodeM) => {
          const safeDt = Math.max(dt, 0.016);
          state.recoilKick01 = THREE.MathUtils.damp(state.recoilKick01, 0, 14, safeDt);
          state.muzzleFlash01 = THREE.MathUtils.damp(state.muzzleFlash01, 0, 22, safeDt);
          state.reloadAnimTimer = Math.max(0, state.reloadAnimTimer - safeDt * 1.45);
          state.boltRackAnimTimer = Math.max(0, state.boltRackAnimTimer - safeDt * 2.1);
          built.applyExplode(explodeM);
          built.updateVisualState(
            safeDt,
            elapsed,
            state.recoilKick01,
            state.muzzleFlash01,
            state.featureToggleOpen,
            state.zatEscalation,
            state.magInserted,
            state.reloadAnimTimer,
            state.maxAmmo > 0 ? state.ammo / state.maxAmmo : 1,
            state.boltRackAnimTimer,
            state.shellEjectSeq,
            state.chambered,
            state.highlightedTier,
          );
        },
        dispose: () => {
          built.disposables.forEach((d) => d.dispose());
        },
      };
    },
    generateThreeModuleBody() {
      return `
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.48), primaryMat);
  receiver.position.set(0, 0.24, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.42, 16), secondaryMat);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.26, 0.36);
  root.add(receiver, barrel);`;
    },
  };
}

export const FIREARM_ATTACHMENT_KIT_SUBPART: CustomParametricAssetDefinition = {
  id: 'wpn_firearm_attachment_kit',
  shortLabel: 'Firearm Modular Attachments Kit',
  name: 'Firearm Modular Attachments (Optics, Muzzles, Underbarrels)',
  category: 'Weapons & Firearms',
  description:
    'Complete 4-slot attachment showcase tray: Tritium Iron Sights, Reflex Red Dot, Assault Scope 4x ACOG, Thermal Sniper 10x FLIR, Flash Hider, Tactical Suppressor, Target Laser, Vertical Foregrip, and 40mm EMP Grenade Launcher.',
  sliders: [],
  presets: [
    {
      id: 'full_kit',
      label: 'Full Modular Kit',
      recipe: makeCustomRecipe({
        customAssetId: 'wpn_firearm_attachment_kit',
        presetId: 'full_kit',
        name: 'Firearm Modular Attachments Kit',
        seed: 17050,
        geometryParams: {},
        materialPreset: 'brushed_metal',
        baseColor: '#222834',
        accentColor: '#d4a442',
        colliderStrategy: 'convex_hull',
        massKg: 2.6,
      }),
    },
  ],
  generate() {
    const disposables: Array<{ dispose: () => void }> = [];
    const root = buildFirearmAttachmentKitDisplay(disposables);
    const items = root.children.filter((c) => c.name.startsWith('att_'));
    const baseY = items.map((c) => c.position.y);
    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        const e = Math.min(explodeM, 0.35);
        items.forEach((c, i) => {
          c.position.y = baseY[i] + e * (0.25 + (i % 3) * 0.14);
        });
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody() {
    return `const tray = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.028, 0.56), primaryMat); tray.position.y = 0.014; root.add(tray);`;
  },
};

export const SANCTUARY_ATTACHMENT_KIT_SUBPART: CustomParametricAssetDefinition = {
  id: 'wpn_sanctuary_attachment_kit',
  shortLabel: 'Sanctuary Arcane Attachments Kit',
  name: 'Sanctuary Armory Modular Attachments (4 Arcane Mods)',
  category: 'Sanctuary Armory',
  description:
    'Complete Sanctuary Arcane attachment tray: Holo Astrolabe Sight, Kintsugi Mana Amplifier Muzzle, Cryo-Plasma Bayonet, and Sanctuary Hearth Lantern Charm.',
  sliders: [],
  presets: [
    {
      id: 'full_sanctuary_kit',
      label: 'Full Arcane Kit',
      recipe: makeCustomRecipe({
        customAssetId: 'wpn_sanctuary_attachment_kit',
        presetId: 'full_sanctuary_kit',
        name: 'Sanctuary Arcane Attachments Kit',
        seed: 17051,
        geometryParams: {},
        materialPreset: 'carbon_kintsugi',
        baseColor: '#1a1c26',
        accentColor: '#e5b548',
        colliderStrategy: 'convex_hull',
        massKg: 1.8,
      }),
    },
  ],
  generate() {
    const disposables: Array<{ dispose: () => void }> = [];
    const root = buildSanctuaryAttachmentKitDisplay(disposables);
    const items = root.children.filter((c) => c.name.startsWith('att_'));
    const baseY = items.map((c) => c.position.y);
    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        const e = Math.min(explodeM, 0.35);
        items.forEach((c, i) => {
          c.position.y = baseY[i] + e * (0.28 + (i % 2) * 0.16);
        });
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody() {
    return `const tray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.38), primaryMat); tray.position.y = 0.015; root.add(tray);`;
  },
};

export const WEAPON_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  ...WEAPON_SPECS.map(createWeaponAssetDefinition),
  FIREARM_ATTACHMENT_KIT_SUBPART,
  SANCTUARY_ATTACHMENT_KIT_SUBPART,
];

export const WEAPON_MAIN_ASSET_IDS: readonly string[] = WEAPON_SPECS.map((s) => s.id);
export const WEAPON_ATTACHMENT_OPTIONS_SUMMARY = {
  optics: OPTIC_SPECS.length,
  muzzles: MUZZLE_SPECS.length,
  underbarrels: UNDERBARREL_SPECS.length,
  munitions: MUNITION_SPECS.length,
  sanctuaryAttachments: SANCTUARY_ATTACHMENT_SPECS.length,
};
