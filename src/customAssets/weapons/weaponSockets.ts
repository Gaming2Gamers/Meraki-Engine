import { VrmAnchor } from '../../types/recipe';
import {
  MuzzleAttachmentId,
  OpticAttachmentId,
  UnderbarrelAttachmentId,
  WeaponId,
} from './weaponMath';

export interface WeaponSocketBuildOptions {
  opticId?: OpticAttachmentId;
  muzzleId?: MuzzleAttachmentId;
  underbarrelId?: UnderbarrelAttachmentId;
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function v3(x: number, y: number, z: number): [number, number, number] {
  return [round3(x), round3(y), round3(z)];
}

/**
 * Computes exact optic sightline height above the Picatinny rail mount point
 * so VRM / VR Aim-Down-Sights (`ads_eye`) aligns cleanly with Iron, Red Dot, ACOG 4x, or Thermal FLIR.
 */
function opticSightHeightOffset(opticId?: OpticAttachmentId): number {
  switch (opticId) {
    case 'reflex_red_dot':
      return 0.044;
    case 'acog_4x':
      return 0.048;
    case 'thermal_10x':
      return 0.056;
    case 'iron_sights':
    default:
      return 0.032;
  }
}

/**
 * Exact, geometry-matched, attachment-aware VRM 1.0 socket generator for all 14 Armory & Sanctuary weapons.
 * Coordinates are in ungrounded weapon local space (before `offsetVrmAnchors` applies `groundOffset`),
 * matching `firearmBuilder.ts` and `sanctuaryBuilder.ts` millimeter-for-millimeter.
 */
export function buildWeaponVrmAnchors(
  weaponId: WeaponId,
  opts: WeaponSocketBuildOptions = {},
): VrmAnchor[] {
  const suppExt = opts.muzzleId === 'tactical_suppressor' ? 0.175 : 0;
  const opticH = opticSightHeightOffset(opts.opticId);
  const hasForegrip = opts.underbarrelId === 'vertical_foregrip';
  const hasEmp = opts.underbarrelId === 'emp_launcher_40mm';

  switch (weaponId) {
    case 'wpn_scar_tactical': {
      const Y = 0.25;
      const foreY = hasForegrip ? Y - 0.088 : hasEmp ? Y - 0.068 : Y - 0.022;
      const foreZ = hasForegrip ? 0.145 : hasEmp ? 0.165 : 0.175;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Trigger Pistol Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.102, -0.136),
          rotationEuler: [0.22, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: hasForegrip ? 'Vertical Foregrip (L)' : hasEmp ? '40mm EMP Tube Grip (L)' : 'Handguard Support Grip (L)',
          gripPose: hasForegrip ? 'pistol' : 'rifle_foregrip',
          position: v3(0, foreY, foreZ),
          rotationEuler: hasForegrip ? [0.1, 0, 0] : [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Buttstock Shoulder Weld',
          gripPose: 'mount',
          position: v3(0, Y - 0.015, -0.474),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Optic ADS Sightline',
          gripPose: 'sightline',
          position: v3(0, Y + 0.065 + opticH, -0.18),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: opts.muzzleId === 'tactical_suppressor' ? 'Suppressor Muzzle Origin' : 'Flash Hider Muzzle Origin',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.022, 0.515 + suppExt),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'STANAG Magazine Reload Grab',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.138, 0.048),
          rotationEuler: [0.12, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Back Tactical Sling Mount',
          gripPose: 'stow',
          position: v3(-0.024, Y + 0.015, -0.06),
          rotationEuler: [0, Math.PI * 0.5, 0.55],
        },
      ];
    }

    case 'wpn_fy71_battle': {
      const Y = 0.25;
      const foreY = hasForegrip ? Y - 0.092 : hasEmp ? Y - 0.07 : Y - 0.022;
      const foreZ = hasForegrip ? 0.2 : hasEmp ? 0.21 : 0.215;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Bakelite Pistol Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.104, -0.132),
          rotationEuler: [0.24, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: hasForegrip ? 'Foregrip (L)' : 'Bakelite Handguard Grip (L)',
          gripPose: hasForegrip ? 'pistol' : 'rifle_foregrip',
          position: v3(0, foreY, foreZ),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Steel Buttplate Shoulder Weld',
          gripPose: 'mount',
          position: v3(0, Y - 0.044, -0.474),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Optic ADS Sightline',
          gripPose: 'sightline',
          position: v3(0, Y + 0.064 + opticH, -0.2),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Barrel Muzzle Origin',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.016, 0.565 + suppExt),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: '7.62mm Banana Mag Reload Grab',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.145, 0.088),
          rotationEuler: [0.25, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Back Sling Mount',
          gripPose: 'stow',
          position: v3(-0.025, Y, -0.05),
          rotationEuler: [0, Math.PI * 0.5, 0.55],
        },
      ];
    }

    case 'wpn_dsg1_sniper': {
      const Y = 0.24;
      const foreY = hasForegrip ? Y - 0.095 : Y - 0.028;
      const foreZ = hasForegrip ? 0.145 : 0.22;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Thumbhole Precision Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.096, -0.225),
          rotationEuler: [0.2, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Precision Forend Support (L)',
          gripPose: 'rifle_foregrip',
          position: v3(0, foreY, foreZ),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Sniper Buttpad Shoulder Weld',
          gripPose: 'mount',
          position: v3(0, Y - 0.03, -0.592),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Sniper Scope Eye Relief',
          gripPose: 'sightline',
          position: v3(0, Y + 0.062 + opticH, -0.3),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Match Barrel Muzzle Origin',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.02, 0.82 + suppExt),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: '.338 Lapua Box Mag Grab',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.095, -0.02),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Back Long-Rifle Sling',
          gripPose: 'stow',
          position: v3(-0.026, Y + 0.01, -0.08),
          rotationEuler: [0, Math.PI * 0.5, 0.58],
        },
      ];
    }

    case 'wpn_fn_p90_sg1': {
      const Y = 0.22;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'P90 Thumbhole Trigger Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.042, 0.058),
          rotationEuler: [0.18, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: hasForegrip ? 'Front Foregrip (L)' : 'P90 Forward Thumbhole Grip (L)',
          gripPose: hasForegrip ? 'pistol' : 'rifle_foregrip',
          position: v3(0, hasForegrip ? Y - 0.115 : Y - 0.042, 0.175),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Bullpup Buttpad Shoulder Weld',
          gripPose: 'mount',
          position: v3(0, Y - 0.02, -0.255),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Top Rail Sightline',
          gripPose: 'sightline',
          position: v3(0, Y + 0.128 + opticH, -0.04),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'PDW Barrel Muzzle Origin',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.025, 0.405 + suppExt),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Top 50-rd Horizontal Mag Grab',
          gripPose: 'pinch',
          position: v3(0, Y + 0.095, -0.08),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Single-Point Tactical Chest Sling',
          gripPose: 'stow',
          position: v3(-0.024, Y + 0.01, -0.04),
          rotationEuler: [0, Math.PI * 0.5, 0.45],
        },
      ];
    }

    case 'wpn_gauss_mk4': {
      const Y = 0.25;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Gauss Trigger Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.1, -0.04),
          rotationEuler: [0.22, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: hasForegrip ? 'Rail Foregrip (L)' : 'Accelerator Forend Grip (L)',
          gripPose: hasForegrip ? 'pistol' : 'rifle_foregrip',
          position: v3(0, hasForegrip ? Y - 0.11 : Y - 0.046, 0.195),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Railgun Recoil Buttpad',
          gripPose: 'mount',
          position: v3(0, Y - 0.01, -0.398),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Railgun Optic Sightline',
          gripPose: 'sightline',
          position: v3(0, Y + 0.079 + opticH, -0.14),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Electromagnetic Rail Muzzle',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.022, 0.725 + suppExt),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Rear Rail Slug Mag Grab',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.112, -0.24),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Heavy Back Sling Mount',
          gripPose: 'stow',
          position: v3(-0.035, Y, -0.06),
          rotationEuler: [0, Math.PI * 0.5, 0.58],
        },
      ];
    }

    case 'wpn_rpg7v_launcher': {
      const Y = 0.26;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Forward Trigger Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.085, 0.085),
          rotationEuler: [0.18, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Rear Stabilizer Pistol Grip (L)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.085, -0.14),
          rotationEuler: [0.15, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Over-Shoulder Tube Rest',
          gripPose: 'mount',
          position: v3(0, Y - 0.036, -0.26),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Launcher Sightline',
          gripPose: 'sightline',
          position: v3(0.035, Y + 0.038 + opticH, -0.08),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'PG-7V Warhead Launch Axis',
          gripPose: 'muzzle',
          position: v3(0, Y, 0.82),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'PG-7V Warhead Front Load Grab',
          gripPose: 'power_grip',
          position: v3(0, Y, 0.56),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Over-Back Launcher Sling',
          gripPose: 'stow',
          position: v3(-0.04, Y, -0.06),
          rotationEuler: [0, Math.PI * 0.5, 0.62],
        },
      ];
    }

    case 'wpn_singularity_cannon': {
      const Y = 0.26;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Heavy Cannon Rear Grip (R)',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.11, -0.14),
          rotationEuler: [0.18, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Containment Shroud Support Grip (L)',
          gripPose: 'rifle_foregrip',
          position: v3(0, Y - 0.09, 0.18),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Power Drum Shoulder Brace',
          gripPose: 'mount',
          position: v3(0, Y - 0.012, -0.398),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Singularity Emitter Aperture',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.015, 0.68),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Naquadah Singularity Core Grab',
          gripPose: 'pinch',
          position: v3(0, Y + 0.015, 0.16),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Heavy Back Magnetic Harness',
          gripPose: 'stow',
          position: v3(-0.05, Y, -0.08),
          rotationEuler: [0, Math.PI * 0.5, 0.6],
        },
      ];
    }

    case 'wpn_matok_staff': {
      const Y = 0.22;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Rear Staff Trigger Collar (R)',
          gripPose: 'power_grip',
          position: v3(0, Y, -0.24),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Forward Staff Shaft Grip (L)',
          gripPose: 'power_grip',
          position: v3(0, Y, 0.22),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Almond Plasma Emitter Tip',
          gripPose: 'muzzle',
          position: v3(0, Y, 0.76),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Liquid Naquadah Core Cell',
          gripPose: 'pinch',
          position: v3(0, Y, 0.56),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Diagonal Back Staff Harness',
          gripPose: 'stow',
          position: v3(-0.025, Y, -0.02),
          rotationEuler: [0, Math.PI * 0.5, 0.72],
        },
      ];
    }

    case 'wpn_particle_magnum': {
      const Y = 0.22;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Contoured Leather Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.082, -0.058),
          rotationEuler: [0.28, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Two-Handed Cupped Support (L)',
          gripPose: 'pistol',
          position: v3(-0.022, Y - 0.092, -0.045),
          rotationEuler: [0.26, 0.15, 0],
        },
        {
          id: 'ads_eye',
          role: 'ads_eye',
          vrmBone: 'head',
          label: 'Sidearm Iron Sightline',
          gripPose: 'sightline',
          position: v3(0, Y + 0.064, -0.14),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Particle Emitter Muzzle',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.032, 0.4),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Break-Action Particle Cell Grab',
          gripPose: 'pinch',
          position: v3(0, Y + 0.016, 0.085),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'hips',
          label: 'Right Hip Quick-Draw Holster',
          gripPose: 'stow',
          position: v3(-0.022, Y - 0.01, 0.04),
          rotationEuler: [Math.PI * 0.45, 0, 0],
        },
      ];
    }

    case 'wpn_anti_replicator': {
      const Y = 0.25;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'ARG Pistol Trigger Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.098, -0.11),
          rotationEuler: [0.22, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Forward Emitter Shroud Grip (L)',
          gripPose: 'rifle_foregrip',
          position: v3(0, Y - 0.045, 0.18),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'shoulder_weld',
          role: 'shoulder_weld',
          vrmBone: 'rightShoulder',
          label: 'Stabilizer Stock Weld',
          gripPose: 'mount',
          position: v3(0, Y - 0.015, -0.34),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Disruptor Wave Aperture',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.018, 0.59),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mag_grab',
          role: 'mag_grab',
          vrmBone: 'leftHand',
          label: 'Disruptor Capacitor Pack',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.08, 0.04),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Tactical Back Sling Mount',
          gripPose: 'stow',
          position: v3(-0.028, Y, -0.04),
          rotationEuler: [0, Math.PI * 0.5, 0.52],
        },
      ];
    }

    case 'wpn_zatniktel': {
      const Y = 0.22;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Serpent Coil Grip (R)',
          gripPose: 'pistol',
          position: v3(0, Y - 0.042, -0.048),
          rotationEuler: [0.32, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Serpent Arc Emitter',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.022, 0.295),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'hips',
          label: 'Hip Belt Holster Mount',
          gripPose: 'stow',
          position: v3(-0.02, Y - 0.01, 0.02),
          rotationEuler: [Math.PI * 0.4, 0, 0],
        },
      ];
    }

    case 'wpn_astral_kintsugi_staff': {
      const Y = 0.24;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Braided Kintsugi Shaft Grip (R)',
          gripPose: 'power_grip',
          position: v3(0, Y + 0.004, -0.14),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Upper Casting Support Grip (L)',
          gripPose: 'power_grip',
          position: v3(0, Y - 0.008, 0.16),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Astral Crystal Focus Emitter',
          gripPose: 'muzzle',
          position: v3(0, Y, 0.6),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'chest',
          label: 'Back Staff Sling Mount',
          gripPose: 'stow',
          position: v3(-0.022, Y, -0.02),
          rotationEuler: [0, Math.PI * 0.5, 0.72],
        },
      ];
    }

    case 'wpn_kintsugi_odachi': {
      const Y = 0.24;
      return [
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Upper Tsuka Hilt Grip (R)',
          gripPose: 'power_grip',
          position: v3(0, Y + 0.002, -0.165),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Lower Pommel Tsuka Grip (L)',
          gripPose: 'power_grip',
          position: v3(0, Y + 0.002, -0.355),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'muzzle_tip',
          role: 'muzzle_tip',
          label: 'Kissaki Blade Tip / Slash Arc',
          gripPose: 'muzzle',
          position: v3(0, Y + 0.062, 0.91),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'hips',
          label: 'Saya Waist Obi / Back Mount',
          gripPose: 'stow',
          position: v3(0.018, Y - 0.072, 0.085),
          rotationEuler: [0, 0, 0.22],
        },
      ];
    }

    case 'wpn_astral_codex_grimoire': {
      return [
        {
          id: 'hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Open Tome Palm Cradle (L)',
          gripPose: 'cradle',
          position: v3(0, 0.145, -0.02),
          rotationEuler: [-0.25, 0, 0],
        },
        {
          id: 'hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Page-Turn & Spell Cast Hand (R)',
          gripPose: 'open_palm',
          position: v3(0.095, 0.22, 0.04),
          rotationEuler: [0, -0.3, 0],
        },
        {
          id: 'look_target',
          role: 'look_target',
          vrmBone: 'head',
          label: 'Codex Reading Sightline',
          gripPose: 'sightline',
          position: v3(0, 0.23, 0.02),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'holster_mount',
          role: 'holster_mount',
          vrmBone: 'hips',
          label: 'Belt Chain Grimoire Clasp',
          gripPose: 'stow',
          position: v3(-0.08, 0.16, 0),
          rotationEuler: [0, 0, 0],
        },
      ];
    }
  }
}
