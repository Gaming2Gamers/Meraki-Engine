import * as THREE from 'three';
import {
  getMuzzleSpec,
  getOpticSpec,
  getUnderbarrelSpec,
  WEAPON_SPECS,
  WeaponId,
} from '../customAssets/weapons/weaponMath';
import { buildWeaponVrmAnchors } from '../customAssets/weapons/weaponSockets';
import { getDefaultKinematicConstraint } from './vrmKinematics';
import {
  ProceduralRecipe,
  VrmAnchor,
  VrmAnchorRole,
  VrmGripPose,
  VrmHumanoidBoneName,
} from '../types/recipe';

export interface VrmSocketSummary {
  total: number;
  hasHandGrip: boolean;
  hasSeat: boolean;
  hasActionSocket: boolean;
  hasStowSocket: boolean;
  bones: VrmHumanoidBoneName[];
  usageClass:
    | 'weapon'
    | 'edible'
    | 'handheld_tool'
    | 'instrument'
    | 'electronics'
    | 'appliance'
    | 'seating'
    | 'table_surface'
    | 'vehicle_or_mount'
    | 'interactive_architecture'
    | 'botanical'
    | 'prop';
}

function r3(v: number): number {
  return Number((Number.isFinite(v) ? v : 0).toFixed(3));
}

function p3(x: number, y: number, z: number): [number, number, number] {
  return [r3(x), r3(y), r3(z)];
}

/**
 * Returns the canonical VRM 1.0 humanoid bone binding for any VRM anchor role.
 */
export function getDefaultVrmBoneForRole(role: VrmAnchorRole): VrmHumanoidBoneName | undefined {
  switch (role) {
    case 'hand_grip_r':
      return 'rightHand';
    case 'hand_grip_l':
    case 'mag_grab':
      return 'leftHand';
    case 'sit_bone':
    case 'passenger_sit_bone':
      return 'hips';
    case 'foot_rest_l':
      return 'leftFoot';
    case 'foot_rest_r':
      return 'rightFoot';
    case 'shoulder_weld':
      return 'rightShoulder';
    case 'strap_mount':
    case 'holster_mount':
      return 'chest';
    case 'look_target':
    case 'ads_eye':
    case 'mouth_bite':
      return 'head';
    case 'interact_point':
      return 'rightHand';
    case 'carry_center':
      return 'chest';
    case 'muzzle_tip':
    default:
      return undefined;
  }
}

export function getDefaultGripPoseForRole(role: VrmAnchorRole): VrmGripPose {
  switch (role) {
    case 'sit_bone':
    case 'passenger_sit_bone':
      return 'seated';
    case 'shoulder_weld':
      return 'mount';
    case 'holster_mount':
    case 'strap_mount':
      return 'stow';
    case 'ads_eye':
    case 'look_target':
      return 'sightline';
    case 'muzzle_tip':
      return 'muzzle';
    case 'interact_point':
      return 'button_poke';
    case 'carry_center':
      return 'cradle';
    case 'mouth_bite':
      return 'pinch';
    case 'mag_grab':
      return 'power_grip';
    case 'hand_grip_l':
    case 'hand_grip_r':
    default:
      return 'power_grip';
  }
}

function defaultLabelForAnchor(a: VrmAnchor): string {
  if (a.label) return a.label;
  switch (a.role) {
    case 'hand_grip_r':
      return 'Right Hand Grip';
    case 'hand_grip_l':
      return 'Left Hand Grip';
    case 'sit_bone':
      return a.occupant ? `VRM Seat (${a.occupant})` : 'VRM Primary Seat';
    case 'passenger_sit_bone':
      return a.occupant ? `Passenger Seat (${a.occupant})` : 'VRM Passenger Seat';
    case 'foot_rest_l':
      return 'Left Foot Rest';
    case 'foot_rest_r':
      return 'Right Foot Rest';
    case 'strap_mount':
      return 'Strap / Sling Anchor';
    case 'look_target':
      return 'VRM Eye Look Target';
    case 'shoulder_weld':
      return 'Shoulder Stock Weld';
    case 'holster_mount':
      return 'Holster / Stow Mount';
    case 'ads_eye':
      return 'ADS Sightline';
    case 'muzzle_tip':
      return 'Muzzle / Emitter Tip';
    case 'mag_grab':
      return 'Magazine / Core Grab';
    case 'mouth_bite':
      return 'Bite / Eat Target';
    case 'interact_point':
      return 'Interactive Control Point';
    case 'carry_center':
      return 'Two-Hand Carry Center';
  }
}

/**
 * Enriches an array of VRM anchors with canonical VRM 1.0 humanoid bone bindings, labels, and grip poses.
 */
export function enrichVrmAnchors(anchors: VrmAnchor[]): VrmAnchor[] {
  return anchors.map((a) => {
    const gripPose = a.gripPose ?? getDefaultGripPoseForRole(a.role);
    return {
      ...a,
      vrmBone: a.vrmBone ?? getDefaultVrmBoneForRole(a.role),
      label: defaultLabelForAnchor(a),
      gripPose,
      kinematicConstraint:
        a.kinematicConstraint ?? getDefaultKinematicConstraint(a.role, gripPose),
    };
  });
}

function measureLocalBox(assetRoot?: THREE.Object3D | null): {
  min: THREE.Vector3;
  max: THREE.Vector3;
  size: THREE.Vector3;
  center: THREE.Vector3;
} {
  const box = new THREE.Box3();
  if (assetRoot) {
    assetRoot.updateMatrixWorld(true);
    assetRoot.traverse((obj) => {
      if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.visible && mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        if (mesh.geometry.boundingBox) {
          const b = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
          box.union(b);
        }
      }
    });
  }
  if (box.isEmpty()) {
    box.min.set(-0.2, 0, -0.2);
    box.max.set(0.2, 0.4, 0.2);
  }
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  return { min: box.min, max: box.max, size, center };
}

export function classifyUsageCategory(
  recipe: ProceduralRecipe,
  categoryHint?: string,
): VrmSocketSummary['usageClass'] {
  const cid = (recipe.customAssetId ?? '').toLowerCase();
  const name = recipe.name.toLowerCase();
  const cat = (categoryHint ?? '').toLowerCase();

  if (cid === 'arch_dice_tower_vault_v1') {
    return 'interactive_architecture';
  }
  if (cid === 'tool_cordless_drill_v1' || cid === 'aircraft_quadcopter_drone_v1') {
    return 'handheld_tool';
  }
  if (cid === 'hk_washer_dryer_v1' || cid === 'appliance_espresso_machine_v1') {
    return 'appliance';
  }
  if (cid === 'elec_solar_power_station_v1') {
    return 'electronics';
  }
  if (cid.startsWith('const_')) {
    if (
      cid === 'const_miter_saw_v1' ||
      cid === 'const_paint_station_v1' ||
      cid === 'const_hardware_organizer_v1' ||
      cid === 'const_jobsite_safety_v1' ||
      cid === 'const_tool_chest_v1' ||
      cid === 'const_air_compressor_v1' ||
      cid === 'const_drywall_tile_station_v1' ||
      cid === 'const_lawn_pressure_washer_v1'
    ) {
      return 'handheld_tool';
    }
    if (cid === 'const_elec_roughin_v1' || cid === 'const_smart_home_security_v1') {
      return 'electronics';
    }
    if (
      cid === 'const_hvac_unit_v1' ||
      cid === 'const_cement_mixer_v1' ||
      cid === 'const_water_heater_v1' ||
      cid === 'const_kitchen_appliances_v1' ||
      cid === 'const_lighting_ceiling_fan_v1' ||
      cid === 'const_storm_seismic_retro_v1' ||
      cid === 'const_solar_ev_station_v1' ||
      cid === 'const_crawlspace_sump_v1' ||
      cid === 'const_house_appliance_suite_v1' ||
      cid === 'const_house_bath_shower_suite_v1' ||
      cid.startsWith('const_appliance_') ||
      cid === 'const_house_vanity_sink_v1' ||
      cid === 'const_house_laundry_station_v1' ||
      cid === 'const_house_gym_equipment_v1'
    ) {
      return 'appliance';
    }
    if (
      cid === 'const_house_media_hearth_set_v1' ||
      cid === 'const_house_patio_pergola_v1' ||
      cid === 'const_house_bed_suite_v1' ||
      cid === 'const_house_toilet_bidet_v1'
    ) {
      return 'seating';
    }
    if (
      cid === 'const_workbench_sawhorse_v1' ||
      cid === 'const_kitchen_cabinet_v1' ||
      cid === 'const_garage_rack_shelving_v1' ||
      cid === 'const_house_dresser_wardrobe_v1' ||
      cid === 'const_house_office_bookcase_v1'
    ) {
      return 'table_surface';
    }
    return 'interactive_architecture';
  }
  if (cid.startsWith('wpn_') || cat.includes('weapon') || cat.includes('armory')) {
    return 'weapon';
  }
  if (
    cid.startsWith('fruit_') ||
    cid.startsWith('veg_') ||
    cid.startsWith('food_') ||
    cid.startsWith('pizza_') ||
    cid.startsWith('dish_') ||
    cid.startsWith('holiday_') ||
    cid.includes('bread') ||
    cid.includes('bagel') ||
    cid.includes('loaf') ||
    cid === 'fish_trophy_species_v1' ||
    cat.includes('fruit') ||
    cat.includes('vegetable') ||
    cat.includes('food') ||
    cat.includes('bakery')
  ) {
    return 'edible';
  }
  if (cid.startsWith('inst_') || cid.startsWith('keytar_') || cat.includes('instrument') || cat.includes('synth')) {
    return 'instrument';
  }
  if (
    cid === 'robo_golden_gp162_chassis_v1' ||
    cid === 'gp162_rear_drivetrain' ||
    cid === 'gp162_front_frame_basket'
  ) {
    return 'vehicle_or_mount';
  }
  if (cid === 'gp162_stadium_seat_rigging') {
    return 'seating';
  }
  if (cid === 'gp162_battery_charger_pack' || cid === 'gp162_nvr2_joystick_pod') {
    return 'handheld_tool';
  }
  if (
    cid.includes('pcb_') ||
    cid.startsWith('elec_') ||
    cid.startsWith('pc_') ||
    cid.startsWith('maker_') ||
    cid === 'med_davinci_robot_v1' ||
    cat.includes('electronics') ||
    cat.includes('electrical')
  ) {
    return 'electronics';
  }
  if (
    cid.startsWith('appliance_') ||
    cid.includes('oven') ||
    cid.includes('toaster') ||
    cid === 'hk_vacuum_cleaner_v1' ||
    cid === 'hk_iron_board_v1' ||
    cat.includes('appliance')
  ) {
    return 'appliance';
  }
  if (
    cid.startsWith('seat_') ||
    cid === 'med_hospital_bed_v1' ||
    cid === 'med_wheelchair_v1' ||
    cid === 'med_dentist_chair_v1' ||
    cat.includes('seating')
  ) {
    return 'seating';
  }
  if (cid.startsWith('table_') || cat.includes('table')) {
    return 'table_surface';
  }
  if (
    cid.startsWith('emg_') ||
    cid.startsWith('frame_') ||
    cid.startsWith('ctrl_') ||
    cid.startsWith('hk_') ||
    cid.startsWith('med_') ||
    cid.includes('keypad') ||
    cid.includes('luminaire') ||
    cid.startsWith('lumina_') ||
    cid === 'fish_rod_pole_v1' ||
    cid === 'fish_reel_unit_v1' ||
    cid === 'boat_oar_paddle_v1' ||
    cid === 'safety_life_vest_v1' ||
    cat.includes('housekeeping') ||
    cat.includes('medical') ||
    cat.includes('emergency') ||
    cat.includes('vehicle controls') ||
    cat.includes('photo frame')
  ) {
    return 'handheld_tool';
  }
  if (
    cid.startsWith('aircraft_') ||
    cid.startsWith('eng_') ||
    cid === 'tire_wheel' ||
    cid === 'hub_upright' ||
    cid === 'chassis_frame' ||
    cid === 'suspension_corner' ||
    cid === 'steering_rack' ||
    cid === 'big_brake_kit' ||
    cid === 'locking_diff_axle' ||
    cid === 'crate_engine' ||
    cid === 'exhaust_headers' ||
    cid === 'racing_radiator' ||
    cid === 'racing_seat' ||
    cid === 'steering_cockpit' ||
    cid === 'stinger_bumper' ||
    cid === 'transmission_drivetrain' ||
    cid === 'fuel_power_pack' ||
    cid === 'forced_induction_plumbing' ||
    cid === 'underbody_armor_sway' ||
    cid === 'race_dashboard' ||
    cid === 'lighting_windshield' ||
    cid === 'body_shell_panels' ||
    cid === 'aero_rear_bumper' ||
    cid === 'offroad_trim_kit' ||
    cid.includes('vehicle') ||
    cid.includes('vtol') ||
    cid.includes('heli') ||
    cid.includes('moto') ||
    cid.includes('tractor') ||
    cid.includes('excavator') ||
    cid.includes('b747') ||
    cid.includes('cow') ||
    cid.includes('horse') ||
    cid.includes('trex') ||
    cid.includes('brachio') ||
    cid === 'boat_fishing_skiff_v1' ||
    cid === 'boat_sailboat_v1' ||
    cid === 'boat_gaming2gamers_yacht_v1' ||
    recipe.family === 'creature_ik' ||
    cat.includes('vehicle') ||
    cat.includes('aviation') ||
    cat.includes('aerospace') ||
    cat.includes('rotorcraft') ||
    cat.includes('motorcycle') ||
    cat.includes('heavy equipment') ||
    cat.includes('livestock')
  ) {
    return 'vehicle_or_mount';
  }
  if (
    cid.includes('planter') ||
    cid.includes('apple_tree') ||
    cid === 'apple_harvest_crate' ||
    cat.includes('botanical')
  ) {
    return 'botanical';
  }
  if (
    cid.includes('elevator') ||
    cid.includes('stair') ||
    cid.includes('lighthouse') ||
    cid.includes('tower') ||
    cid.includes('torii') ||
    cat.includes('architecture')
  ) {
    return 'interactive_architecture';
  }
  return 'prop';
}

/**
 * Universal VRM 1.0 Socket Resolver for ALL usable objects in Meraki Genesis Forge ∞.
 *
 * Guarantees that:
 *  1. All 14 weapons receive exact, geometry-matched, attachment-aware sockets (grips, shoulder weld,
 *     ADS eye, muzzle tip, magazine grab, and holster/sling mount).
 *  2. Any asset with hand-authored builder anchors (seats, tables, vehicles, emergency kits, controls)
 *     preserves its exact anchors and enriches them with VRM 1.0 humanoid bone metadata + missing
 *     role companions (e.g., `mouth_bite` on fruits/veggies/foods, `interact_point` on appliances/keypads).
 *  3. Every remaining usable asset (47 vegetables, 8 foods/dishes, 38 fruits, keytar, oven, keypad,
 *     luminaire, PCB, planters, trees, traversal structures, vehicle parts, parametric families) gets
 *     bounding-box-fitted ergonomic VRM sockets automatically — zero dead/unusable exports!
 */
export function resolveUniversalVrmAnchors(
  recipe: ProceduralRecipe,
  assetRoot?: THREE.Object3D | null,
  existingAnchors?: VrmAnchor[],
  categoryHint?: string,
): VrmAnchor[] {
  const cid = recipe.customAssetId ?? '';

  // 1. Exact per-weapon, attachment-aware VRM sockets for all 14 Armory & Sanctuary weapons
  if (recipe.family === 'custom_asset' && cid && WEAPON_SPECS.some((w) => w.id === cid)) {
    const hasDetailedWeaponSockets =
      existingAnchors &&
      existingAnchors.some(
        (a) => a.role === 'holster_mount' || a.role === 'muzzle_tip' || a.role === 'shoulder_weld',
      );
    if (hasDetailedWeaponSockets) {
      return enrichVrmAnchors(existingAnchors);
    }
    const gp = recipe.geometryParams;
    const opticId = getOpticSpec(gp.opticIdx ?? 0).id;
    const muzzleId = getMuzzleSpec(gp.muzzleIdx ?? 0).id;
    const underbarrelId = getUnderbarrelSpec(gp.underbarrelIdx ?? 0).id;
    return enrichVrmAnchors(
      buildWeaponVrmAnchors(cid as WeaponId, { opticId, muzzleId, underbarrelId }),
    );
  }

  const base = existingAnchors && existingAnchors.length > 0
    ? existingAnchors.map((a) => ({ ...a }))
    : (recipe.vrmAnchors ?? []).map((a) => ({ ...a }));

  const { min, max, size, center } = measureLocalBox(assetRoot);
  const usageClass = classifyUsageCategory(recipe, categoryHint);
  const maxSpan = Math.max(size.x, size.y, size.z, 0.05);

  // 2. Edible Fruits, Vegetables, Food & Bakery, Culinary Dishes -> ensure hand grip + mouth_bite!
  if (usageClass === 'edible') {
    const out = [...base];
    const hasGripR = out.some((a) => a.role === 'hand_grip_r');
    const hasGripL = out.some((a) => a.role === 'hand_grip_l');
    const hasBite = out.some((a) => a.role === 'mouth_bite');
    const isLargeOrPlatter =
      size.x > 0.22 ||
      size.z > 0.22 ||
      cid.includes('dish_') ||
      cid.includes('watermelon') ||
      cid.includes('pumpkin') ||
      cid.includes('loaf');

    if (!hasGripR) {
      out.push({
        id: 'edible_hand_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: isLargeOrPlatter ? 'Right Rim / Carry Grip' : 'Right Hand Bite Grip',
        gripPose: isLargeOrPlatter ? 'cradle' : maxSpan < 0.08 ? 'pinch' : 'open_palm',
        position: p3(
          isLargeOrPlatter ? center.x + size.x * 0.44 : center.x + Math.min(0.035, size.x * 0.28),
          min.y + size.y * 0.42,
          center.z,
        ),
        rotationEuler: [0, 0, 0],
      });
    }
    if (isLargeOrPlatter && !hasGripL) {
      out.push({
        id: 'edible_hand_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Left Rim / Carry Grip',
        gripPose: 'cradle',
        position: p3(center.x - size.x * 0.44, min.y + size.y * 0.42, center.z),
        rotationEuler: [0, 0, 0],
      });
    }
    if (!hasBite) {
      out.push({
        id: 'edible_mouth_bite',
        role: 'mouth_bite',
        vrmBone: 'head',
        label: 'VRM Eat / Bite Point',
        gripPose: 'pinch',
        position: p3(center.x, min.y + size.y * 0.74, center.z + size.z * 0.28),
        rotationEuler: [0, 0, 0],
      });
    }
    return enrichVrmAnchors(out);
  }

  // 3. Instruments & Keytar Synth -> neck mod grip (L), keybed playing hand (R), shoulder strap
  if (usageClass === 'instrument') {
    if (base.length >= 2) return enrichVrmAnchors(base);
    return enrichVrmAnchors([
      ...base,
      {
        id: 'keytar_neck_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Mod-Wheel & Pitch Neck Grip (L)',
        gripPose: 'power_grip',
        position: p3(min.x + size.x * 0.18, center.y + size.y * 0.12, center.z),
        rotationEuler: [0, 0, 0.2],
      },
      {
        id: 'keytar_keys_hand_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Keybed Playing Hand (R)',
        gripPose: 'open_palm',
        position: p3(max.x - size.x * 0.28, center.y + size.y * 0.08, center.z + size.z * 0.24),
        rotationEuler: [-0.25, 0, 0],
      },
      {
        id: 'keytar_shoulder_strap',
        role: 'strap_mount',
        vrmBone: 'chest',
        label: 'Performance Shoulder Strap Anchor',
        gripPose: 'stow',
        position: p3(center.x, max.y - size.y * 0.12, center.z - size.z * 0.15),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'keytar_look_target',
        role: 'look_target',
        vrmBone: 'head',
        label: 'Keybed / OLED Sightline',
        gripPose: 'sightline',
        position: p3(center.x + size.x * 0.06, center.y + size.y * 0.22, center.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 4. Electronics & PCBs -> ESD-safe opposite edge pinch grips + debug header probe point
  if (usageClass === 'electronics') {
    const out = [...base];
    if (!out.some((a) => a.role === 'hand_grip_l')) {
      out.push({
        id: 'pcb_esd_edge_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'ESD-Safe Board Edge Pinch (L)',
        gripPose: 'pinch',
        position: p3(min.x + size.x * 0.04, center.y, center.z),
        rotationEuler: [0, 0, 0],
      });
    }
    if (!out.some((a) => a.role === 'hand_grip_r')) {
      out.push({
        id: 'pcb_esd_edge_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'ESD-Safe Board Edge Pinch (R)',
        gripPose: 'pinch',
        position: p3(max.x - size.x * 0.04, center.y, center.z),
        rotationEuler: [0, 0, 0],
      });
    }
    if (!out.some((a) => a.role === 'interact_point')) {
      out.push({
        id: 'pcb_probe_header',
        role: 'interact_point',
        vrmBone: 'rightHand',
        label: 'Oscilloscope / USB-C Probe Point',
        gripPose: 'button_poke',
        position: p3(center.x, max.y, max.z - size.z * 0.12),
        rotationEuler: [0, 0, 0],
      });
    }
    return enrichVrmAnchors(out);
  }

  // 5. Appliances & Culinary (Oven, Toaster) -> door/lever interact + carry handles
  if (usageClass === 'appliance') {
    const out = [...base];
    if (!out.some((a) => a.role === 'interact_point')) {
      out.push({
        id: 'appliance_control_interact',
        role: 'interact_point',
        vrmBone: 'rightHand',
        label: cid.includes('oven') ? 'Oven Control Dial & Door Handle' : 'Toast Carriage Lever',
        gripPose: 'button_poke',
        position: p3(center.x + size.x * 0.22, min.y + size.y * 0.72, max.z),
        rotationEuler: [0, 0, 0],
      });
    }
    if (!out.some((a) => a.role === 'hand_grip_r')) {
      out.push({
        id: 'appliance_handle_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: cid.includes('oven') ? 'Oven Door Pull Bar' : 'Appliance Carry Side (R)',
        gripPose: 'power_grip',
        position: p3(center.x, min.y + size.y * 0.56, max.z + 0.02),
        rotationEuler: [0, 0, 0],
      });
    }
    return enrichVrmAnchors(out);
  }

  // 6. Security Keypad Lock & Luminaire & Weapon Attachment Kits & Handheld Tools
  if (usageClass === 'handheld_tool' || cid.includes('attachments_kit')) {
    if (base.length > 0) return enrichVrmAnchors(base);
    if (cid.includes('keypad')) {
      return enrichVrmAnchors([
        {
          id: 'keypad_pin_interact',
          role: 'interact_point',
          vrmBone: 'rightHand',
          label: 'PIN Matrix Key Entry',
          gripPose: 'button_poke',
          position: p3(center.x, min.y + size.y * 0.58, max.z + 0.01),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'keypad_lever_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Mortise Door Lever (R)',
          gripPose: 'power_grip',
          position: p3(center.x + size.x * 0.28, min.y + size.y * 0.28, max.z + 0.04),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'keypad_look_target',
          role: 'look_target',
          vrmBone: 'head',
          label: 'OLED Lock Status Readout',
          gripPose: 'sightline',
          position: p3(center.x, min.y + size.y * 0.78, max.z),
          rotationEuler: [0, 0, 0],
        },
      ]);
    }
    if (cid.includes('luminaire')) {
      return enrichVrmAnchors([
        {
          id: 'luminaire_switch_interact',
          role: 'interact_point',
          vrmBone: 'rightHand',
          label: 'Dimmer & Power Switch',
          gripPose: 'button_poke',
          position: p3(center.x, min.y + Math.min(1.15, size.y * 0.42), max.z + 0.01),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'luminaire_carry_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Fixture Stem Grip (R)',
          gripPose: 'power_grip',
          position: p3(center.x, min.y + size.y * 0.5, center.z),
          rotationEuler: [0, 0, 0],
        },
      ]);
    }
    return enrichVrmAnchors([
      {
        id: 'tool_hand_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Primary Tool Grip (R)',
        gripPose: 'power_grip',
        position: p3(center.x + size.x * 0.16, center.y, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'tool_hand_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Support Grip (L)',
        gripPose: 'open_palm',
        position: p3(center.x - size.x * 0.16, center.y, center.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 7. Interactive Architecture & Traversal (Elevator, Staircase, Lighthouse, Radio Tower, Torii)
  if (usageClass === 'interactive_architecture') {
    if (base.length > 0) return enrichVrmAnchors(base);
    const interactY = Math.min(max.y - 0.15, Math.max(min.y + 0.25, 1.12));
    return enrichVrmAnchors([
      {
        id: 'arch_interact_primary',
        role: 'interact_point',
        vrmBone: 'rightHand',
        label: cid.includes('elevator')
          ? 'Elevator Call / COP Panel'
          : cid.includes('stair')
            ? 'Stair Handrail Entry'
            : 'Control / Access Point',
        gripPose: 'button_poke',
        position: p3(center.x + size.x * 0.22, interactY, max.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'arch_handrail_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Safety Handrail / Grab Bar (R)',
        gripPose: 'power_grip',
        position: p3(max.x - size.x * 0.1, Math.min(max.y, 1.02), center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'arch_look_target',
        role: 'look_target',
        vrmBone: 'head',
        label: 'Focal Inspection Sightline',
        gripPose: 'sightline',
        position: p3(center.x, Math.min(max.y, 1.6), center.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 8. Botanicals & Living Plants (Flower Planter, Apple Tree)
  if (usageClass === 'botanical') {
    const out = [...base];
    const isTree = size.y > 1.5 || cid.includes('tree');
    if (!out.some((a) => a.role === 'interact_point')) {
      out.push({
        id: isTree ? 'tree_fruit_harvest_point' : 'planter_water_prune_point',
        role: 'interact_point',
        vrmBone: 'rightHand',
        label: isTree ? 'Branch Fruit Harvest Reach' : 'Watering & Pruning Reach',
        gripPose: 'pinch',
        position: p3(center.x + size.x * 0.22, Math.min(max.y - 0.08, isTree ? 1.48 : max.y * 0.85), max.z * 0.65),
        rotationEuler: [0, 0, 0],
      });
    }
    if (!isTree && !out.some((a) => a.role === 'hand_grip_r')) {
      out.push(
        {
          id: 'planter_rim_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Planter Rim Carry Grip (R)',
          gripPose: 'cradle',
          position: p3(max.x, min.y + size.y * 0.45, center.z),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'planter_rim_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Planter Rim Carry Grip (L)',
          gripPose: 'cradle',
          position: p3(min.x, min.y + size.y * 0.45, center.z),
          rotationEuler: [0, 0, 0],
        },
      );
    }
    return enrichVrmAnchors(out);
  }

  // 9. Preserve rich hand-authored sockets (vehicles, seats, tables, emergency kits, controls, cow)
  if (base.length > 0) {
    return enrichVrmAnchors(base);
  }

  // 10. Seating fallback (if recipe didn't already attach sit_bone)
  if (usageClass === 'seating') {
    const seatY = Math.max(0.32, Math.min(0.76, min.y + size.y * 0.48));
    return enrichVrmAnchors([
      {
        id: 'primary_sit_bone',
        role: 'sit_bone',
        occupant: 'rider',
        vrmBone: 'hips',
        label: 'VRM Primary Seat',
        gripPose: 'seated',
        position: p3(center.x, seatY, center.z + size.z * 0.04),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'seat_arm_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Left Armrest / Side Grip',
        gripPose: 'open_palm',
        position: p3(min.x + size.x * 0.08, seatY + 0.18, center.z + size.z * 0.08),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'seat_arm_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Right Armrest / Side Grip',
        gripPose: 'open_palm',
        position: p3(max.x - size.x * 0.08, seatY + 0.18, center.z + size.z * 0.08),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 11. Tables & Surfaces fallback
  if (usageClass === 'table_surface') {
    return enrichVrmAnchors([
      {
        id: 'table_edge_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Left Tabletop Lift Edge',
        gripPose: 'cradle',
        position: p3(min.x + size.x * 0.05, max.y - 0.03, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'table_edge_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Right Tabletop Lift Edge',
        gripPose: 'cradle',
        position: p3(max.x - size.x * 0.05, max.y - 0.03, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'table_surface_center',
        role: 'carry_center',
        vrmBone: 'chest',
        label: 'Tabletop Work Surface Center',
        gripPose: 'open_palm',
        position: p3(center.x, max.y, center.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 12. Vehicles, Aircraft, Motorcycles, Rideable Creatures & Mechanical Sub-Parts fallback
  if (usageClass === 'vehicle_or_mount') {
    const isLargeMount = maxSpan >= 1.45;
    if (isLargeMount) {
      return enrichVrmAnchors([
        {
          id: 'mount_sit_bone',
          role: 'sit_bone',
          occupant: 'rider',
          vrmBone: 'hips',
          label: 'VRM Rider / Pilot Seat',
          gripPose: 'seated',
          position: p3(center.x, min.y + size.y * 0.62, center.z),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mount_hand_grip_l',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Left Control / Rein Grip',
          gripPose: 'power_grip',
          position: p3(center.x - Math.min(0.28, size.x * 0.25), min.y + size.y * 0.72, center.z + size.z * 0.16),
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'mount_hand_grip_r',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Right Control / Rein Grip',
          gripPose: 'power_grip',
          position: p3(center.x + Math.min(0.28, size.x * 0.25), min.y + size.y * 0.72, center.z + size.z * 0.16),
          rotationEuler: [0, 0, 0],
        },
      ]);
    }
    return enrichVrmAnchors([
      {
        id: 'part_mechanic_grip_l',
        role: 'hand_grip_l',
        vrmBone: 'leftHand',
        label: 'Mechanic Left Lift Grip',
        gripPose: 'power_grip',
        position: p3(min.x + size.x * 0.12, center.y, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'part_mechanic_grip_r',
        role: 'hand_grip_r',
        vrmBone: 'rightHand',
        label: 'Mechanic Right Lift Grip',
        gripPose: 'power_grip',
        position: p3(max.x - size.x * 0.12, center.y, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'part_inspect_point',
        role: 'interact_point',
        vrmBone: 'rightHand',
        label: 'Assembly Bolt / Inspection Point',
        gripPose: 'button_poke',
        position: p3(center.x, max.y - size.y * 0.15, max.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 13. Biome Terrain family -> standing landmark / look target (not a handheld prop)
  if (recipe.family === 'biome_terrain') {
    return enrichVrmAnchors([
      {
        id: 'terrain_stand_point',
        role: 'foot_rest_l',
        vrmBone: 'leftFoot',
        label: 'Avatar Terrain Spawn Landmark',
        gripPose: 'mount',
        position: p3(center.x, max.y, center.z),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'terrain_look_target',
        role: 'look_target',
        vrmBone: 'head',
        label: 'Vista Sightline',
        gripPose: 'sightline',
        position: p3(center.x, max.y + 1.2, center.z),
        rotationEuler: [0, 0, 0],
      },
    ]);
  }

  // 14. Universal Parametric / Everyday Prop fallback -> bounding-box fitted grab & interact sockets
  const isTwoHandSize = maxSpan >= 0.36;
  const out: VrmAnchor[] = [
    {
      id: 'prop_hand_grip_r',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: isTwoHandSize ? 'Right Carry / Control Grip' : 'Primary Hand Grip (R)',
      gripPose: isTwoHandSize ? 'power_grip' : 'open_palm',
      position: p3(
        isTwoHandSize ? max.x - size.x * 0.08 : center.x + Math.min(0.06, size.x * 0.3),
        center.y,
        center.z,
      ),
      rotationEuler: [0, 0, 0],
    },
  ];
  if (isTwoHandSize) {
    out.push({
      id: 'prop_hand_grip_l',
      role: 'hand_grip_l',
      vrmBone: 'leftHand',
      label: 'Left Carry / Support Grip',
      gripPose: 'power_grip',
      position: p3(min.x + size.x * 0.08, center.y, center.z),
      rotationEuler: [0, 0, 0],
    });
  }
  if (recipe.family === 'cad_hard_surface') {
    out.push({
      id: 'cad_panel_interact',
      role: 'interact_point',
      vrmBone: 'rightHand',
      label: 'Front Panel Dial / Switch',
      gripPose: 'button_poke',
      position: p3(center.x, min.y + size.y * 0.65, max.z),
      rotationEuler: [0, 0, 0],
    });
  }
  return enrichVrmAnchors(out);
}

/**
 * Summarizes the resolved VRM sockets for HUD badges, Sanity Gate reporting, and ELYSIUM manifest export.
 */
export function summarizeVrmSocketCoverage(
  recipe: ProceduralRecipe,
  anchors: VrmAnchor[],
  categoryHint?: string,
): VrmSocketSummary {
  const boneSet = new Set<VrmHumanoidBoneName>();
  for (const a of anchors) {
    const b = a.vrmBone ?? getDefaultVrmBoneForRole(a.role);
    if (b) boneSet.add(b);
  }
  return {
    total: anchors.length,
    hasHandGrip: anchors.some((a) => a.role === 'hand_grip_r' || a.role === 'hand_grip_l'),
    hasSeat: anchors.some((a) => a.role === 'sit_bone' || a.role === 'passenger_sit_bone'),
    hasActionSocket: anchors.some(
      (a) =>
        a.role === 'muzzle_tip' ||
        a.role === 'ads_eye' ||
        a.role === 'mag_grab' ||
        a.role === 'mouth_bite' ||
        a.role === 'interact_point',
    ),
    hasStowSocket: anchors.some(
      (a) => a.role === 'holster_mount' || a.role === 'strap_mount' || a.role === 'shoulder_weld',
    ),
    bones: Array.from(boneSet),
    usageClass: classifyUsageCategory(recipe, categoryHint),
  };
}
