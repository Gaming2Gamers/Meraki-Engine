import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { tagInteractivePart } from '../../export/elysiumSchema';
import { AssetInteractiveBridge, GeneratedAssetHandle } from '../../families/types';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  HOUSE_DIMS,
  makeSocket,
} from './constructionCommon';
import { hash01 } from '../../utils/hash';
import {
  buildHouseRoomSchedule,
  clampStoryCount,
  clampWingMode,
  computeHouseBillOfMaterials,
  createInitialHouseRuntimeState,
  cycleRoomTypeForSlot,
  evaluateHouseDisasterTelemetry,
  evaluateLoadBearingStudStress,
  generateProceduralRoomOverrides,
  getHouseHeavyLoadSpec,
  getHouseRoomTemplate,
  HOUSE_DOOR_STYLE_LABELS,
  HOUSE_LOCK_STYLE_LABELS,
  HOUSE_PLAN_PRESETS,
  HOUSE_ROOM_TYPE_META,
  HOUSE_STAGE_LABELS,
  HOUSE_WINDOW_STYLE_LABELS,
  HOUSE_WING_MODE_LABELS,
  HouseActiveFloorView,
  HouseDoorStyle,
  HouseFireMode,
  HouseInspectZone,
  HouseLockStyle,
  HousePlacedHeavyItem,
  HousePlanPresetId,
  HouseRoomSlotSpec,
  HouseStoryCount,
  HouseStudStressTelemetry,
  HouseWindowStyle,
  HouseWingMode,
  resolveSmartSlotForRoomTemplate,
  resolveSmartUpperFloorSlotForHeavyItem,
  sampleDisasterKinematics,
  StormCategoryLevel,
} from './houseBuilderSim';
import {
  addCasedWindowAssembly,
  addFramedStudWall,
  addGableEndStudFraming,
  addTimberRoofTruss,
  BearingStudCollector,
  buildMultiFloorAndWingsGeometry,
  buildMultiFloorWalkableZones,
  buildUpperFloorHeavyItemsGeometry,
  HOUSE_STORY_PITCH_M,
} from './houseMultiFloorRooms';

/** Creates a positive-determinant wall plate with true rectangular CW aperture holes. */
function makeWallWithHolesGeo(
  width: number,
  height: number,
  thickness: number,
  openings: Array<{ cx: number; cy: number; w: number; h: number }>,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.lineTo(width * 0.5, 0);
  shape.lineTo(width * 0.5, height);
  shape.lineTo(-width * 0.5, height);
  shape.closePath();

  for (const op of openings) {
    const hole = new THREE.Path();
    hole.moveTo(op.cx - op.w * 0.5, op.cy - op.h * 0.5);
    hole.lineTo(op.cx - op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy - op.h * 0.5);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}


/**
 * MAIN HERO: Modular Stick-Built House Kit (`const_house_kit_v1`)
 * Supports 1–3 Stories, Floor-Plan Cutaway Isolation (`All | F1 | F2 | F3`), Modular East/Rear Wings,
 * 9 Procedural Furnished Room Types, Stage 1–5 Construction Tiers, Vinyl Windows/Smart Locks, and Live Disasters!
 */
export function buildModularHouseKitAsset(
  recipe: ProceduralRecipe,
  _materials: unknown,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const gp = recipe.geometryParams;
  const stage = Math.max(1, Math.min(5, Math.round(gp.stage ?? 5)));
  const style = Math.round(gp.style ?? 0); // 0=Modern Ranch, 1=Cutaway Framing & MEP, 2=Craftsman Board & Batten
  const isCutaway = style === 1 || stage < 5;

  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_kit_root';
  const body = new THREE.Group();
  body.name = 'const_house_kit_body';
  root.add(body);

  const W = HOUSE_DIMS.slabWidthM; // 6.4
  const D = HOUSE_DIMS.slabDepthM; // 5.2
  const slabH = HOUSE_DIMS.slabHeightM; // 0.16
  const wallH = HOUSE_DIMS.wallHeightM; // 2.44
  const rise = 1.56;

  const sidingCol = style === 2 ? '#4d6473' : '#e5e0d5';
  const trimCol = '#f8f6f2';
  const doorCol = style === 2 ? '#8c4b2d' : '#254a66';
  const deckCol = '#9b6b43';

  // Persistent Tier Hierarchy (repopulated cleanly in-place when stories, wings, rooms, or floor cutaways change!)
  const slabGroup = new THREE.Group();
  slabGroup.name = 'house_slab_tier';
  body.add(slabGroup);

  const frameGroup = new THREE.Group();
  frameGroup.name = 'house_framing_tier';
  body.add(frameGroup);

  const shellGroup = new THREE.Group();
  shellGroup.name = 'house_shell_tier';
  body.add(shellGroup);

  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'house_cutaway_wing';
  shellGroup.add(cutawayGroup);

  const roofOverloadGroup = new THREE.Group();
  roofOverloadGroup.name = 'house_roof_overload_panel';
  shellGroup.add(roofOverloadGroup);

  const mepGroup = new THREE.Group();
  mepGroup.name = 'house_mep_tier';
  body.add(mepGroup);

  const finishGroup = new THREE.Group();
  finishGroup.name = 'house_finish_tier';
  body.add(finishGroup);

  const dx = -0.5;
  const dz = D * 0.5 - 0.04;
  const dw = HOUSE_DIMS.doorWidthM;
  const dh = HOUSE_DIMS.doorHeightM;
  const doorPivotGroup = new THREE.Group();
  doorPivotGroup.name = 'house_front_door_pivot';
  doorPivotGroup.position.set(dx - dw * 0.5 + 0.02, slabH + 0.02, dz);
  tagInteractivePart(doorPivotGroup, {
    partId: 'house_front_entry_door',
    label: '36"×80" Hinged Craftsman Front Entry Door',
    roleSummary: 'Pre-hung exterior insulated Shaker entry door with 6-lite upper window and ANSI Grade-1 brass deadbolt.',
    materialSpec: 'Kiln-dried hardwood stiles/rails + brushed brass handleset',
    loadOrRatingSpec: 'IRC R311.2 36-in clear egress · R-5.2 insulated core',
    proceduralGeometryNote: 'True shape.holes window aperture hinged at left jamb pivot',
    realWorldMechanismNote: 'Swings inward 78° on 3 ball-bearing mortise butt hinges',
    joint: {
      jointId: 'house_front_door_hinge',
      kind: 'hinge',
      axis: [0, 1, 0],
      pivotLocal: [0, 0, 0],
      minLimit: 0,
      maxLimit: 1.43,
      currentValue: 0,
      dispatchActionId: 'door:toggle',
      actionLabel: 'Open / Close Entry Door',
    },
  });
  finishGroup.add(doorPivotGroup);

  const archWindowGroup = new THREE.Group();
  archWindowGroup.name = 'house_architectural_windows_and_doorbell';
  finishGroup.add(archWindowGroup);

  const retrofitGroup = new THREE.Group();
  retrofitGroup.name = 'house_seismic_storm_retrofit';

  const solarBatteryGroup = new THREE.Group();
  solarBatteryGroup.name = 'house_solar_battery_microgrid';
  if (gp.solarBatteryInstalled) {
    body.add(solarBatteryGroup);
  }

  const heavyLoadsGroup = new THREE.Group();
  heavyLoadsGroup.name = 'house_upper_heavy_loads';
  body.add(heavyLoadsGroup);

  // Additive vertex-colored stress-concentration aura shell (WebGPU Stage-06 safe — zero custom shaders)
  const studStressGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  let activeStudCollector = new BearingStudCollector();
  let currentRoomSchedule: HouseRoomSlotSpec[] = [];
  const externalUpperLoadsBuf: Array<{ x: number; z: number; floor: 2 | 3; massKg: number }> = [];
  const _extBox = new THREE.Box3();
  const _extCenter = new THREE.Vector3();
  const _rootInvM4 = new THREE.Matrix4();

  const dynamicArchGeos: THREE.BufferGeometry[] = [];

  /**
   * Rebuilds all multi-story (1–3F), modular East/Rear wing, floor-cutaway (`All | F1 | F2 | F3`),
   * room partition, 3D furniture, and architectural hardware geometry into unified tier batchers (`<= 17` draw calls).
   */
  const rebuildHouseArchitecture = (
    storyCount: HouseStoryCount,
    activeFloorView: HouseActiveFloorView,
    wingMode: HouseWingMode,
    roomOverrides: Record<string, import('./houseBuilderSim').HouseRoomType>,
    winStyle: HouseWindowStyle,
    lckStyle: HouseLockStyle,
    drStyle: HouseDoorStyle,
    includeCutawayWallWindow = !isCutaway,
    upperHeavyItems: readonly HousePlacedHeavyItem[] = [],
    extraOpts?: {
      patioPergolaInstalled?: boolean;
      atticLadderOpen?: boolean;
      yardLandscapeInstalled?: boolean;
    },
  ) => {
    for (const grp of [
      slabGroup,
      frameGroup,
      cutawayGroup,
      roofOverloadGroup,
      mepGroup,
      doorPivotGroup,
      archWindowGroup,
      retrofitGroup,
      solarBatteryGroup,
      heavyLoadsGroup,
    ]) {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]!);
      }
    }
    // Remove direct meshes on shellGroup while keeping cutawayGroup & roofOverloadGroup children intact
    for (let i = shellGroup.children.length - 1; i >= 0; i--) {
      const ch = shellGroup.children[i]!;
      if (ch !== cutawayGroup && ch !== roofOverloadGroup) {
        shellGroup.remove(ch);
      }
    }
    while (dynamicArchGeos.length > 0) {
      dynamicArchGeos.pop()?.dispose();
    }

    const hasEast = wingMode === 1 || wingMode === 3;
    const hasRear = wingMode === 2 || wingMode === 3;
    const showTopRoof = activeFloorView === 'all';
    const roomSchedule = buildHouseRoomSchedule(storyCount, wingMode, roomOverrides);
    currentRoomSchedule = roomSchedule;
    activeStudCollector = new BearingStudCollector();
    const hasCustomRoomOverrides = Object.keys(roomOverrides).length > 0;
    const f1WestRearType = roomSchedule.find((s) => s.slotId === 'f1_west_rear')?.roomType ?? 'bath';
    const f1EastRearType = roomSchedule.find((s) => s.slotId === 'f1_east_rear')?.roomType ?? 'kitchen';

    const slabBatch = new ConstructionBatcher();
    const frameBatch = new ConstructionBatcher();
    const shellBatch = new ConstructionBatcher();
    const cutawayBatch = new ConstructionBatcher();
    const roofOverloadBatch = new ConstructionBatcher();
    const mepBatch = new ConstructionBatcher();
    const finBatch = new ConstructionBatcher();

    // --- TIER 1: Concrete Slab, French-Drain Gravel Apron, Porch Deck & Masonry Chimney (uses ONLY masonry + wood when stage>=2 to save draw calls!) ---
    slabBatch.addBox('masonry', '#989ea4', W + 0.20, slabH, D + 0.20, 0, slabH * 0.5, 0);
    slabBatch.addBox('masonry', '#888f96', W + 0.24, 0.028, D + 0.24, 0, slabH - 0.022, 0);
    slabBatch.addBox('masonry', '#7f868d', W + 0.28, 0.035, D + 0.28, 0, 0.0175, 0);
    // Crushed river-gravel perimeter French-drain apron flush at y = 0..0.022m
    if (!hasRear) {
      slabBatch.addBox('masonry', '#6d7278', W + 0.64, 0.022, 0.18, 0, 0.011, -D * 0.5 - 0.22);
    }
    slabBatch.addBox('masonry', '#6d7278', 0.18, 0.022, D + 0.56, -W * 0.5 - 0.22, 0.011, 0);
    if (!hasEast) {
      slabBatch.addBox('masonry', '#6d7278', 0.18, 0.022, D + 0.56, W * 0.5 + 0.22, 0.011, 0);
    }
    for (let i = -3; i <= 3; i++) {
      if (stage >= 2) {
        frameBatch.addCylinder('metal', '#b0b8c0', 0.014, 0.014, 0.06, 6, i * 0.96, slabH + 0.02, D * 0.5 - 0.07);
        frameBatch.addCylinder('metal', '#b0b8c0', 0.014, 0.014, 0.06, 6, i * 0.96, slabH + 0.02, -D * 0.5 + 0.07);
      } else {
        slabBatch.addCylinder('metal', '#b0b8c0', 0.014, 0.014, 0.06, 6, i * 0.96, slabH + 0.02, D * 0.5 - 0.07);
        slabBatch.addCylinder('metal', '#b0b8c0', 0.014, 0.014, 0.06, 6, i * 0.96, slabH + 0.02, -D * 0.5 + 0.07);
      }
    }
    slabBatch.addBox('masonry', '#a2a8ae', 2.74, slabH * 0.92, 1.24, -0.5, slabH * 0.46, D * 0.5 + 0.62);
    slabBatch.addBox('masonry', '#949aa0', 1.62, slabH * 0.48, 0.34, -0.5, slabH * 0.24, D * 0.5 + 1.38);
    slabBatch.addBox('masonry', '#adb3b9', 1.68, 0.024, 0.38, -0.5, slabH * 0.48 + 0.01, D * 0.5 + 1.37);

    const isF1PlanCut = activeFloorView === 1;
    const f1FrontWallH = isF1PlanCut ? 0.88 : wallH;
    const f1EastWallH = isF1PlanCut && !hasEast ? 0.88 : wallH;

    if (stage >= 2) {
      for (let p = 0; p < 7; p++) {
        slabBatch.addBox('wood', p % 2 === 0 ? deckCol : '#8f603b', 2.64, 0.034, 0.162, -0.5, slabH + 0.01, D * 0.5 + 0.11 + p * 0.175);
      }
      // Front rim fascia board framing the porch deck planks
      slabBatch.addBox('wood', '#7d5230', 2.68, 0.055, 0.026, -0.5, slabH - 0.002, D * 0.5 + 1.235);
      for (const px of [-1.72, 0.72]) {
        const pz = D * 0.5 + 1.12;
        slabBatch.addBox('masonry', '#6e7378', 0.24, 0.58, 0.24, px, slabH + 0.29, pz);
        slabBatch.addBox('masonry', '#858b92', 0.28, 0.045, 0.28, px, slabH + 0.045, pz);
        slabBatch.addBox('wood', trimCol, 0.27, 0.045, 0.27, px, slabH + 0.59, pz);
        if (!isF1PlanCut) {
          const colShaftH = wallH - 0.88;
          slabBatch.addBox('wood', trimCol, 0.18, 0.05, 0.18, px, slabH + 0.635, pz);
          slabBatch.addBox('wood', trimCol, 0.14, colShaftH, 0.14, px, slabH + 0.60 + colShaftH * 0.5, pz);
          slabBatch.addBox('wood', trimCol, 0.175, 0.035, 0.175, px, slabH + wallH - 0.32, pz);
          slabBatch.addBox('wood', trimCol, 0.21, 0.05, 0.21, px, slabH + wallH - 0.28, pz);
        }
      }
      if (!isF1PlanCut) {
        slabBatch.addBox('wood', trimCol, 2.74, 0.15, 0.18, -0.5, slabH + wallH - 0.22, D * 0.5 + 1.12);
        // Stained cedar tongue-and-groove porch soffit planks beneath porch awning
        for (let sb = 0; sb < 5; sb++) {
          slabBatch.addBox('wood', sb % 2 === 0 ? '#a97447' : '#96643a', 2.66, 0.018, 0.22, -0.5, slabH + wallH - 0.185, D * 0.5 + 0.16 + sb * 0.235);
        }
      }
      for (const sx of [-1.72, 0.72]) {
        frameBatch.addBox('metal', '#222830', 0.035, 0.035, 1.04, sx, slabH + 0.90, D * 0.5 + 0.58);
        frameBatch.addBox('metal', '#222830', 0.03, 0.03, 1.04, sx, slabH + 0.14, D * 0.5 + 0.58);
        for (let k = 0; k < 5; k++) {
          frameBatch.addBox('metal', '#2c333c', 0.018, 0.76, 0.018, sx, slabH + 0.52, D * 0.5 + 0.18 + k * 0.19);
        }
      }
    }

    if (stage >= 3) {
      const chX = -W * 0.5 - 0.18;
      const chZ = 1.28;
      const isSingleStoryWithRoof = storyCount === 1 && showTopRoof;
      const chBaseH = isSingleStoryWithRoof ? wallH + rise + 0.42 : wallH;
      const brickCol = style === 2 ? '#6e7378' : '#8e4a3b';
      const brickAlt = style === 2 ? '#5a6066' : '#7b3e31';
      slabBatch.addBox('masonry', brickCol, 0.58, chBaseH, 0.72, chX, slabH + chBaseH * 0.5, chZ);
      slabBatch.addBox('masonry', brickAlt, 0.68, 1.35, 0.84, chX - 0.03, slabH + 0.675, chZ);
      slabBatch.addBox('masonry', '#b5babf', 0.72, 0.06, 0.88, chX - 0.03, slabH + 1.38, chZ);

      const maxVisF = activeFloorView === 'all' ? storyCount : (Math.min(storyCount, activeFloorView) as 1 | 2 | 3);
      const chTopY = showTopRoof
        ? slabH + (storyCount - 1) * HOUSE_STORY_PITCH_M + wallH + rise + 0.42
        : slabH + (maxVisF - 1) * HOUSE_STORY_PITCH_M + wallH + (maxVisF > 1 ? 0.25 : 0);

      if (isSingleStoryWithRoof) {
        slabBatch.addBox('masonry', brickAlt, 0.64, 0.10, 0.78, chX, chTopY - 0.08, chZ);
        slabBatch.addBox('masonry', '#b5babf', 0.68, 0.06, 0.82, chX, chTopY + 0.02, chZ);
        slabBatch.addCylinder('masonry', '#9b5946', 0.12, 0.12, 0.18, 12, chX, chTopY + 0.13, chZ);
      }
      if (showTopRoof) {
        frameBatch.addBox('metal', '#2a3038', 0.36, 0.035, 0.36, chX, chTopY + 0.30, chZ);
        for (const [cx, cz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
          frameBatch.addBox('metal', '#2a3038', 0.018, 0.18, 0.018, chX + cx, chTopY + 0.20, chZ + cz);
        }
      }
      if (stage >= 5) {
        const fpX = -W * 0.5 + 0.28;
        slabBatch.addBox('masonry', '#9ea4aa', 0.54, 0.10, 1.34, fpX + 0.12, slabH + 0.05, chZ);
        slabBatch.addBox('masonry', '#7d838a', 0.34, 1.08, 0.28, fpX, slabH + 0.64, chZ - 0.44);
        slabBatch.addBox('masonry', '#7d838a', 0.34, 1.08, 0.28, fpX, slabH + 0.64, chZ + 0.44);
        slabBatch.addBox('masonry', '#757b82', 0.34, 0.32, 1.16, fpX, slabH + 1.02, chZ);
        slabBatch.addBox('masonry', '#5d636a', 0.28, wallH - 1.24, 0.88, fpX - 0.02, slabH + 1.22 + (wallH - 1.24) * 0.5, chZ);
        slabBatch.addBevelBox('wood', '#7c4e29', 0.26, 0.085, 1.28, 0.01, fpX + 0.08, slabH + 1.22, chZ);
        finBatch.addBox('metal', '#1a1f26', 0.24, 0.62, 0.60, fpX - 0.04, slabH + 0.41, chZ);
      }
    }

    // --- TIER 2: Floor 1 2x4 Stud Framing ---
    if (stage >= 2) {
      addFramedStudWall(
        frameBatch,
        -1.35,
        slabH,
        D * 0.5 - 0.07,
        3.6,
        f1FrontWallH,
        0,
        isF1PlanCut
          ? undefined
          : {
              kind: 'door',
              cx: 0.85,
              w: HOUSE_DIMS.doorWidthM + 0.04,
              h: HOUSE_DIMS.doorHeightM + 0.03,
            },
        activeStudCollector,
        1,
      );
      addFramedStudWall(
        frameBatch,
        1.8,
        slabH,
        D * 0.5 - 0.07,
        2.7,
        f1FrontWallH,
        0,
        isF1PlanCut
          ? undefined
          : {
              kind: 'window',
              cx: -0.05,
              w: HOUSE_DIMS.windowWidthM,
              h: HOUSE_DIMS.windowHeightM,
            },
        activeStudCollector,
        1,
      );
      addFramedStudWall(
        frameBatch,
        0,
        slabH,
        -D * 0.5 + 0.07,
        W - 0.08,
        wallH,
        0,
        hasRear
          ? { kind: 'door', cx: 0.52, w: 1.44, h: 2.04 }
          : { kind: 'window', cx: -1.4, w: HOUSE_DIMS.windowWidthM, h: 0.96, sillY: 1.06 },
        activeStudCollector,
        1,
      );
      addFramedStudWall(
        frameBatch,
        -W * 0.5 + 0.07,
        slabH,
        0,
        D - 0.16,
        wallH,
        Math.PI * 0.5,
        {
          kind: 'window',
          cx: 0,
          w: 1.2,
          h: 1.15,
        },
        activeStudCollector,
        1,
      );
      if (!isCutaway) {
        addFramedStudWall(
          frameBatch,
          W * 0.5 - 0.07,
          slabH,
          0,
          D - 0.16,
          f1EastWallH,
          -Math.PI * 0.5,
          hasEast
            ? { kind: 'door', cx: 1.36, w: 0.92, h: 2.02 }
            : isF1PlanCut
              ? undefined
              : { kind: 'window', cx: 0, w: 1.2, h: 1.15 },
          activeStudCollector,
          1,
        );
      }
    }

    // --- TIER 3: Floor 1 Exterior Sheathing, Siding & Front Porch Awning ---
    if (stage >= 3) {
      const wt = HOUSE_DIMS.wallThicknessM;
      const sidShadow = style === 2 ? '#3b4e5a' : '#d6d0c4';
      const frontWallGeo = makeWallWithHolesGeo(
        W,
        f1FrontWallH,
        wt,
        isF1PlanCut
          ? []
          : [
              { cx: -0.5, cy: HOUSE_DIMS.doorHeightM * 0.5, w: HOUSE_DIMS.doorWidthM, h: HOUSE_DIMS.doorHeightM },
              { cx: 1.75, cy: HOUSE_DIMS.windowSillM + HOUSE_DIMS.windowHeightM * 0.5, w: HOUSE_DIMS.windowWidthM, h: HOUSE_DIMS.windowHeightM },
            ],
      );
      shellBatch.addGeo('matte', frontWallGeo, sidingCol, new THREE.Matrix4().makeTranslation(0, slabH, D * 0.5 - wt * 0.5));
      if (isF1PlanCut) {
        shellBatch.addBox('matte', trimCol, W + 0.06, 0.045, wt + 0.04, 0, slabH + f1FrontWallH + 0.02, D * 0.5 - wt * 0.5);
      }

      const backOpenings = hasRear
        ? [
            { cx: -1.95, cy: 1.06 + 0.48, w: 0.96, h: 0.96 },
            { cx: 0.52, cy: 1.02, w: 1.44, h: 2.04 },
          ]
        : [{ cx: -1.4, cy: 1.06 + 0.48, w: HOUSE_DIMS.windowWidthM, h: 0.96 }];
      const backWallGeo = makeWallWithHolesGeo(W, wallH, wt, backOpenings);
      shellBatch.addGeo('matte', backWallGeo, sidingCol, new THREE.Matrix4().makeTranslation(0, slabH, -D * 0.5 + wt * 0.5));

      const rightWallGeo = makeWallWithHolesGeo(D, wallH, wt, [
        { cx: 0, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.2, h: 1.15 },
      ]);
      shellBatch.addGeo(
        'matte',
        rightWallGeo,
        sidingCol,
        new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(-W * 0.5 + wt * 0.5, slabH, 0),
      );

      if (!isCutaway || hasEast) {
        const leftOpenings = hasEast
          ? [
              { cx: 1.36, cy: 1.01, w: 0.92, h: 2.02 },
              { cx: -1.15, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.04, h: 1.15 },
            ]
          : isF1PlanCut
            ? []
            : [{ cx: 0, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.2, h: 1.15 }];
        const leftWallGeo = makeWallWithHolesGeo(D, f1EastWallH, wt, leftOpenings);
        const lMat = new THREE.Matrix4().makeRotationY(-Math.PI * 0.5).setPosition(W * 0.5 - wt * 0.5, slabH, 0);
        const eastWallTarget = hasEast ? shellBatch : cutawayBatch;
        eastWallTarget.addGeo('matte', leftWallGeo, sidingCol, lMat);
        if (!hasEast) {
          cutawayBatch.addBox('matte', trimCol, 0.035, 0.09, D + 0.08, W * 0.5 + 0.015, slabH + 0.045, 0);
          if (isF1PlanCut) {
            cutawayBatch.addBox('matte', trimCol, wt + 0.04, 0.045, D + 0.06, W * 0.5 - wt * 0.5, slabH + f1EastWallH + 0.02, 0);
          }
        }
      }

      shellBatch.addBox('matte', trimCol, W + 0.08, 0.09, 0.035, 0, slabH + 0.045, D * 0.5 + 0.015);
      shellBatch.addBox('matte', trimCol, W + 0.08, 0.09, 0.035, 0, slabH + 0.045, -D * 0.5 - 0.015);
      shellBatch.addBox('matte', trimCol, 0.035, 0.09, D + 0.08, -W * 0.5 - 0.015, slabH + 0.045, 0);

      if (style === 2) {
        for (let bx = -W * 0.5 + 0.4; bx < W * 0.5 - 0.2; bx += 0.46) {
          if (!isF1PlanCut && (Math.abs(bx + 0.5) < 0.55 || Math.abs(bx - 1.75) < 0.68)) continue;
          shellBatch.addBox('matte', sidShadow, 0.038, f1FrontWallH - 0.09, 0.025, bx, slabH + f1FrontWallH * 0.5 + 0.04, D * 0.5 + 0.012);
        }
        for (let bx = -W * 0.5 + 0.4; bx < W * 0.5 - 0.2; bx += 0.46) {
          const inRearWin = hasRear ? Math.abs(bx + 1.95) < 0.56 : Math.abs(bx + 1.4) < 0.68;
          const inRearWing = hasRear && Math.abs(bx - 0.52) < 2.24;
          if (inRearWin || inRearWing) continue;
          shellBatch.addBox('matte', sidShadow, 0.038, wallH - 0.09, 0.025, bx, slabH + wallH * 0.5 + 0.04, -D * 0.5 - 0.012);
        }
        for (let bz = -D * 0.5 + 0.4; bz < D * 0.5 - 0.2; bz += 0.46) {
          if (Math.abs(bz) < 0.68) continue;
          shellBatch.addBox('matte', sidShadow, 0.025, wallH - 0.09, 0.038, -W * 0.5 - 0.012, slabH + wallH * 0.5 + 0.04, bz);
          if (!isCutaway && !hasEast) {
            cutawayBatch.addBox('matte', sidShadow, 0.025, f1EastWallH - 0.09, 0.038, W * 0.5 + 0.012, slabH + f1EastWallH * 0.5 + 0.04, bz);
          }
        }
      } else {
        for (let row = 0; row < 10; row++) {
          const ly = slabH + 0.22 + row * 0.22;
          if (ly > slabH + wallH - 0.08) break;
          const inDoor = ly < slabH + HOUSE_DIMS.doorHeightM + 0.05;
          const inWin = ly > slabH + HOUSE_DIMS.windowSillM - 0.05 && ly < slabH + HOUSE_DIMS.windowSillM + HOUSE_DIMS.windowHeightM + 0.05;
          const segCol = row % 2 === 0 ? sidingCol : sidShadow;
          if (ly <= slabH + f1FrontWallH - 0.08) {
            if (isF1PlanCut || (!inDoor && !inWin)) {
              shellBatch.addBox('matte', segCol, W - 0.04, 0.025, 0.022, 0, ly, D * 0.5 + 0.011);
            } else {
              shellBatch.addBox('matte', segCol, 2.22, 0.025, 0.022, -2.06, ly, D * 0.5 + 0.011);
              shellBatch.addBox('matte', segCol, 1.15, 0.025, 0.022, 0.56, ly, D * 0.5 + 0.011);
              if (inWin) {
                shellBatch.addBox('matte', segCol, 0.80, 0.025, 0.022, 2.78, ly, D * 0.5 + 0.011);
              } else {
                shellBatch.addBox('matte', segCol, 2.08, 0.025, 0.022, 2.14, ly, D * 0.5 + 0.011);
              }
            }
          }
          // Rear (-Z) horizontal lap-siding courses (trimmed cleanly around rear window and optional rear wing)
          if (!hasRear) {
            const inRearWinY = ly > slabH + 1.01 && ly < slabH + 2.07;
            if (inRearWinY) {
              shellBatch.addBox('matte', segCol, 1.12, 0.025, 0.022, -2.61, ly, -D * 0.5 - 0.011);
              shellBatch.addBox('matte', segCol, 3.88, 0.025, 0.022, 1.23, ly, -D * 0.5 - 0.011);
            } else {
              shellBatch.addBox('matte', segCol, W - 0.04, 0.025, 0.022, 0, ly, -D * 0.5 - 0.011);
            }
          }
          if (ly > slabH + HOUSE_DIMS.windowSillM - 0.05 && ly < slabH + HOUSE_DIMS.windowSillM + 1.15 + 0.05) {
            shellBatch.addBox('matte', segCol, 0.022, 0.025, 1.96, -W * 0.5 - 0.011, ly, -1.60);
            shellBatch.addBox('matte', segCol, 0.022, 0.025, 1.96, -W * 0.5 - 0.011, ly, 1.60);
          } else {
            shellBatch.addBox('matte', segCol, 0.022, 0.025, D - 0.04, -W * 0.5 - 0.011, ly, 0);
          }
          if (!isCutaway && !hasEast && ly <= slabH + f1EastWallH - 0.08) {
            if (!isF1PlanCut && ly > slabH + HOUSE_DIMS.windowSillM - 0.05 && ly < slabH + HOUSE_DIMS.windowSillM + 1.15 + 0.05) {
              cutawayBatch.addBox('matte', segCol, 0.022, 0.025, 1.96, W * 0.5 + 0.011, ly, -1.60);
              cutawayBatch.addBox('matte', segCol, 0.022, 0.025, 1.96, W * 0.5 + 0.011, ly, 1.60);
            } else {
              cutawayBatch.addBox('matte', segCol, 0.022, 0.025, D - 0.04, W * 0.5 + 0.011, ly, 0);
            }
          }
        }
      }

      for (const [cx, cz] of [
        [-W * 0.5, D * 0.5],
        [W * 0.5, D * 0.5],
        [-W * 0.5, -D * 0.5],
        [W * 0.5, -D * 0.5],
      ]) {
        if (isCutaway && cx > 0 && cz > 0) continue;
        const cornerH = isF1PlanCut && (cz > 0 || (cx > 0 && !hasEast)) ? 0.88 : wallH;
        const target = !isCutaway && cx > 0 && !hasEast ? cutawayBatch : shellBatch;
        target.addBox('matte', trimCol, 0.16, cornerH + 0.04, 0.16, cx, slabH + cornerH * 0.5, cz);
      }

      // Porch shed awning roof tucked cleanly beneath main wall eave / truss bottom chord (hidden in F1 dollhouse cutaway)
      if (!isF1PlanCut) {
        const porchRoofY = slabH + wallH - 0.14;
        shellBatch.addBox('matte', '#2d343d', 2.84, 0.075, 1.38, -0.5, porchRoofY, D * 0.5 + 0.62, 0.13, 0, 0);
        for (let sr = -4; sr <= 4; sr++) {
          shellBatch.addBox('matte', '#454e59', 0.028, 0.034, 1.36, -0.5 + sr * 0.31, porchRoofY + 0.045, D * 0.5 + 0.62, 0.13, 0, 0);
        }
        shellBatch.addBox('matte', trimCol, 2.86, 0.105, 0.04, -0.5, porchRoofY - 0.09, D * 0.5 + 1.29);
        shellBatch.addBox('matte', trimCol, 2.84, 0.045, 0.055, -0.5, porchRoofY + 0.10, D * 0.5 + 0.025);
      }
    }

    // --- TIER 4: Floor 1 MEP Rough-In ---
    if (stage >= 4) {
      mepBatch.addBox('metal', '#7e8690', 0.38, 0.72, 0.12, -2.55, slabH + 1.38, -D * 0.5 + 0.2);
      mepBatch.addCylinder('metal', '#aeb6be', 0.025, 0.025, 1.15, 8, -2.55, slabH + 2.24, -D * 0.5 + 0.2);
      mepBatch.addBox('metal', '#eab308', 4.6, 0.02, 0.02, -0.25, slabH + 2.22, -D * 0.5 + 0.2);
      for (const ox of [-1.8, -0.1, 1.4]) {
        mepBatch.addBox('metal', '#2563eb', 0.07, 0.11, 0.06, ox, slabH + 0.36, -D * 0.5 + 0.18);
      }
      const stackH = wallH - 0.10;
      mepBatch.addCylinder('metal', '#f1f5f9', 0.042, 0.042, stackH, 10, -2.1, slabH + stackH * 0.5, -0.58);
      mepBatch.addCylinder('metal', '#dc2626', 0.016, 0.016, 1.85, 8, -1.94, slabH + 0.92, -0.58);
      mepBatch.addCylinder('metal', '#2563eb', 0.016, 0.016, 1.85, 8, -1.86, slabH + 0.92, -0.58);

      const hvacPlenumY = slabH + (storyCount - 1) * HOUSE_STORY_PITCH_M + wallH + 0.26;
      if (showTopRoof) {
        mepBatch.addBox('metal', '#b8c0c8', 0.36, 0.24, 3.6, 0.4, hvacPlenumY, -0.4);
      }
      mepBatch.addBox('metal', '#6e7680', 0.72, 0.76, 0.72, -W * 0.5 - 0.55, 0.42, -1.25);
      mepBatch.addCylinder('metal', '#1e242c', 0.26, 0.26, 0.06, 16, -W * 0.5 - 0.55, 0.82, -1.25);
      mepBatch.addTorus('metal', '#b0b8c0', 0.22, 0.008, 6, 18, -W * 0.5 - 0.55, 0.855, -1.25, Math.PI * 0.5, 0, 0);
      mepBatch.addTorus('metal', '#b0b8c0', 0.13, 0.008, 6, 14, -W * 0.5 - 0.55, 0.855, -1.25, Math.PI * 0.5, 0, 0);
      mepBatch.addCylinder('metal', '#b87342', 0.012, 0.012, 0.36, 8, -W * 0.5 - 0.18, 0.30, -1.25, 0, 0, Math.PI * 0.5);
      mepBatch.addCylinder('metal', '#1e242c', 0.020, 0.020, 0.36, 8, -W * 0.5 - 0.18, 0.35, -1.25, 0, 0, Math.PI * 0.5);
    }

    // --- TIER 5: Hinged Front Door, Floor 1 Windows & Built-in Hearth / Kitchen / Bath ---
    if (stage >= 5) {
      if (!isF1PlanCut) {
        const doorBatch = new ConstructionBatcher();
        const cxLocal = dw * 0.5 - 0.02;
        if (drStyle === 1) {
          doorBatch.addBox('wood', doorCol, dw - 0.02, dh - 0.03, 0.05, cxLocal, (dh - 0.03) * 0.5, 0);
          const panelCol = style === 2 ? '#6f381f' : '#1b374d';
          for (const pxOff of [-0.17, 0.17]) {
            doorBatch.addBox('wood', panelCol, 0.24, 0.28, 0.066, cxLocal + pxOff, 1.66, 0);
            doorBatch.addBox('wood', panelCol, 0.24, 0.52, 0.066, cxLocal + pxOff, 1.12, 0);
            doorBatch.addBox('wood', panelCol, 0.24, 0.46, 0.066, cxLocal + pxOff, 0.48, 0);
          }
          doorBatch.addTorus('metal', lckStyle === 0 ? '#d4a64a' : '#cbd5e1', 0.038, 0.008, 8, 16, cxLocal, 1.48, 0.036);
        } else if (drStyle === 2) {
          const modernSlab = makeWallWithHolesGeo(dw - 0.02, dh - 0.03, 0.052, [
            { cx: -0.02, cy: 1.04, w: 0.52, h: 1.54 },
          ]);
          doorBatch.addGeo('wood', modernSlab, '#1f2937', new THREE.Matrix4().makeTranslation(cxLocal, 0, 0));
          doorBatch.addBox('glass', '#dbeafe', 0.51, 1.53, 0.022, cxLocal - 0.02, 1.04, 0);
          for (const barY of [0.66, 1.04, 1.42]) {
            doorBatch.addBox('metal', '#374151', 0.52, 0.016, 0.056, cxLocal - 0.02, barY, 0);
          }
        } else {
          const doorSlabGeo = makeWallWithHolesGeo(dw - 0.02, dh - 0.03, 0.05, [
            { cx: 0, cy: 1.46, w: 0.54, h: 0.50 },
          ]);
          doorBatch.addGeo('wood', doorSlabGeo, doorCol, new THREE.Matrix4().makeTranslation(cxLocal, 0, 0));
          doorBatch.addBox('wood', style === 2 ? '#6f381f' : '#1b374d', dw - 0.26, 0.62, 0.068, cxLocal, 0.50, 0);
          doorBatch.addBox('wood', doorCol, dw - 0.16, 0.042, 0.088, cxLocal, 1.15, 0.018);
          doorBatch.addBox('wood', trimCol, 0.026, 0.50, 0.052, cxLocal - 0.09, 1.46, 0);
          doorBatch.addBox('wood', trimCol, 0.026, 0.50, 0.052, cxLocal + 0.09, 1.46, 0);
          doorBatch.addBox('wood', trimCol, 0.54, 0.024, 0.052, cxLocal, 1.46, 0);
          doorBatch.addBox('glass', '#bae6fd', 0.53, 0.49, 0.018, cxLocal, 1.46, 0);
        }

        if (lckStyle === 0) {
          doorBatch.addBox('metal', '#d4a64a', dw - 0.08, 0.13, 0.056, cxLocal, 0.09, 0);
          doorBatch.addBox('metal', '#d4a64a', 0.052, 0.22, 0.064, cxLocal + 0.34, 0.94, 0);
          doorBatch.addBox('metal', '#e2bb63', 0.115, 0.022, 0.086, cxLocal + 0.30, 0.92, 0);
          doorBatch.addCylinder('metal', '#d4a64a', 0.026, 0.026, 0.074, 14, cxLocal + 0.34, 1.12, 0, Math.PI * 0.5, 0, 0);
        } else {
          doorBatch.addBox('metal', '#181d24', 0.068, 0.155, 0.036, cxLocal + 0.34, 1.13, 0.034);
          doorBatch.addBox('metal', '#272f3a', 0.064, 0.145, 0.038, cxLocal + 0.34, 1.13, -0.032);
          doorBatch.addBox('emissive', '#38bdf8', 0.048, 0.082, 0.008, cxLocal + 0.34, 1.145, 0.053);
          doorBatch.addCylinder('metal', '#cbd5e1', 0.018, 0.018, 0.022, 12, cxLocal + 0.34, 1.08, 0.048, Math.PI * 0.5, 0, 0);
          doorBatch.addBox('metal', '#cbd5e1', 0.052, 0.052, 0.062, cxLocal + 0.34, 0.93, 0);
          doorBatch.addBox('metal', '#dce3ea', 0.12, 0.020, 0.088, cxLocal + 0.295, 0.93, 0);
        }
        doorBatch.flush(doorPivotGroup, mats, dynamicArchGeos, 'house_front_door');
      }

      const wtLocal = HOUSE_DIMS.wallThicknessM;
      if (!isF1PlanCut) {
        addCasedWindowAssembly(
          finBatch,
          1.75,
          slabH + HOUSE_DIMS.windowSillM + HOUSE_DIMS.windowHeightM * 0.5,
          D * 0.5 - wtLocal * 0.5,
          HOUSE_DIMS.windowWidthM,
          HOUSE_DIMS.windowHeightM,
          0,
          trimCol,
          winStyle,
        );
      }
      addCasedWindowAssembly(
        finBatch,
        hasRear ? -1.95 : -1.4,
        slabH + 1.06 + 0.48,
        -D * 0.5 + wtLocal * 0.5,
        hasRear ? 0.96 : HOUSE_DIMS.windowWidthM,
        0.96,
        Math.PI,
        trimCol,
        winStyle,
      );
      addCasedWindowAssembly(
        finBatch,
        -W * 0.5 + wtLocal * 0.5,
        slabH + HOUSE_DIMS.windowSillM + 0.575,
        0,
        1.2,
        1.15,
        -Math.PI * 0.5,
        trimCol,
        winStyle,
      );
      if (hasEast) {
        // Cased interior doorway connecting Floor 1 into East Wing + rear-east side window
        finBatch.addBox('matte', trimCol, wtLocal + 0.05, 0.08, 1.06, W * 0.5, slabH + 2.04, 1.36);
        finBatch.addBox('matte', trimCol, wtLocal + 0.05, 2.04, 0.075, W * 0.5, slabH + 1.02, 1.36 - 0.49);
        finBatch.addBox('matte', trimCol, wtLocal + 0.05, 2.04, 0.075, W * 0.5, slabH + 1.02, 1.36 + 0.49);
        addCasedWindowAssembly(finBatch, W * 0.5 - wtLocal * 0.5, slabH + HOUSE_DIMS.windowSillM + 0.575, -1.15, 1.04, 1.15, Math.PI * 0.5, trimCol, winStyle);
      } else if (includeCutawayWallWindow && !isF1PlanCut) {
        addCasedWindowAssembly(
          finBatch,
          W * 0.5 - wtLocal * 0.5,
          slabH + HOUSE_DIMS.windowSillM + 0.575,
          0,
          1.2,
          1.15,
          Math.PI * 0.5,
          trimCol,
          winStyle,
        );
      }

      if (lckStyle === 2 && !isF1PlanCut) {
        const dbX = dx + dw * 0.5 + 0.135;
        const dbY = slabH + 1.24;
        const dbZ = D * 0.5 + 0.032;
        finBatch.addBevelBox('metal', '#14181f', 0.052, 0.128, 0.032, 0.006, dbX, dbY, dbZ);
        finBatch.addCylinder('glass', '#0f172a', 0.015, 0.015, 0.012, 14, dbX, dbY + 0.028, dbZ + 0.016, Math.PI * 0.5, 0, 0);
        finBatch.addTorus('emissive', '#38bdf8', 0.013, 0.0035, 8, 16, dbX, dbY - 0.024, dbZ + 0.018);
      }

      finBatch.addBox('wood', '#b58856', W - 0.28, 0.028, D - 0.28, 0, slabH + 0.014, 0);
      if (!isF1PlanCut) {
        finBatch.addBox('matte', trimCol, dw + 0.20, 0.11, 0.055, dx, slabH + dh + 0.045, D * 0.5 + 0.018);
        finBatch.addBox('matte', trimCol, 0.095, dh + 0.04, 0.048, dx - dw * 0.5 - 0.048, slabH + dh * 0.5 + 0.02, D * 0.5 + 0.016);
        finBatch.addBox('matte', trimCol, 0.095, dh + 0.04, 0.048, dx + dw * 0.5 + 0.048, slabH + dh * 0.5 + 0.02, D * 0.5 + 0.016);
        finBatch.addBox('metal', '#545b64', dw + 0.06, 0.032, 0.16, dx, slabH + 0.016, D * 0.5 - 0.02);
        // Woven coir porch welcome mat & matte charcoal architectural boxwood planter beside front entry
        finBatch.addBox('wood', '#a5794c', 0.76, 0.016, 0.44, dx, slabH + 0.035, D * 0.5 + 0.34);
        finBatch.addBevelBox('matte', '#2a3038', 0.32, 0.36, 0.32, 0.012, -1.24, slabH + 0.205, D * 0.5 + 0.28);
        finBatch.addSphere('matte', '#3b5e3c', 0.19, 12, 10, -1.24, slabH + 0.49, D * 0.5 + 0.28);

        const lx = 0.24;
        const ly = slabH + 1.58;
        const lz = D * 0.5 + 0.08;
        finBatch.addBox('matte', trimCol, 0.15, 0.24, 0.035, lx, ly, D * 0.5 + 0.018);
        finBatch.addBox('metal', '#1f242c', 0.13, 0.035, 0.14, lx, ly + 0.10, lz + 0.02);
        finBatch.addBox('emissive', '#ffe9a8', 0.09, 0.14, 0.09, lx, ly + 0.01, lz + 0.02);
        finBatch.addBox('metal', '#1f242c', 0.11, 0.025, 0.11, lx, ly - 0.07, lz + 0.02);
        finBatch.addCylinder('matte', trimCol, 0.085, 0.085, 0.018, 14, -0.5, slabH + wallH - 0.20, D * 0.5 + 0.62);
        finBatch.addCylinder('emissive', '#fff3cc', 0.065, 0.065, 0.02, 14, -0.5, slabH + wallH - 0.208, D * 0.5 + 0.62);
        finBatch.addCylinder('metal', '#d4a64a', 0.22, 0.20, 0.042, 20, 0.35, slabH + wallH - 0.052, 0.85);
        finBatch.addCylinder('emissive', '#fff1c2', 0.18, 0.18, 0.032, 20, 0.35, slabH + wallH - 0.074, 0.85);
      }

      const fpX = -W * 0.5 + 0.28;
      const chZ = 1.28;
      finBatch.addBox('metal', '#222830', 0.22, 0.03, 0.44, fpX + 0.02, slabH + 0.14, chZ);
      finBatch.addCylinder('wood', '#6d452a', 0.048, 0.044, 0.42, 10, fpX + 0.03, slabH + 0.20, chZ, Math.PI * 0.5, 0.12, 0);
      finBatch.addCylinder('wood', '#5c3922', 0.042, 0.040, 0.38, 10, fpX + 0.05, slabH + 0.26, chZ - 0.02, Math.PI * 0.48, -0.18, 0);
      finBatch.addBevelBox('emissive', '#ff7b29', 0.16, 0.055, 0.36, 0.015, fpX + 0.03, slabH + 0.15, chZ);

      // Floor 1 Chef Shaker Kitchen (with 36" Chamfered Stainless French-Door Fridge, Routed Ogee Counters, Canopy Range Hood & Optional Waterfall Island!)
      if (f1EastRearType === 'kitchen' || f1EastRearType === 'kitchen_island') {
        const kX = hasRear ? 1.88 : storyCount >= 2 ? 0.92 : 1.18;
        const kW = hasRear ? 1.12 : storyCount >= 2 ? 1.24 : 1.84;
        finBatch.addBox('wood', '#eae5dc', kW, 0.88, 0.62, kX, slabH + 0.44, -D * 0.5 + 0.46);
        for (let cd = -1; cd <= 1; cd++) {
          finBatch.addRoutedShakerDoor('wood', '#e8e2d8', '#d2cbc0', kW * 0.28, 0.62, 0.025, 0.045, kX + cd * (kW * 0.31), slabH + 0.40, -D * 0.5 + 0.78);
          finBatch.addBox('metal', '#2a3038', 0.12, 0.018, 0.025, kX + cd * (kW * 0.31), slabH + 0.74, -D * 0.5 + 0.798);
        }
        finBatch.addRoutedOgeeSlab('matte', '#eceff3', kW + 0.06, 0.050, 0.66, 0.012, kX, slabH + 0.90, -D * 0.5 + 0.46);
        finBatch.addBox('matte', '#f4f6f9', kW + 0.06, 0.48, 0.025, kX, slabH + 1.16, -D * 0.5 + 0.15);
        finBatch.addBox('metal', '#cbd2d9', Math.min(0.50, kW * 0.42), 0.055, 0.42, kX - kW * 0.18, slabH + 0.93, -D * 0.5 + 0.46);
        finBatch.addTube(
          'metal',
          '#cbd2d9',
          [
            [kX - kW * 0.18, slabH + 0.93, -D * 0.5 + 0.24],
            [kX - kW * 0.18, slabH + 1.16, -D * 0.5 + 0.24],
            [kX - kW * 0.18, slabH + 1.24, -D * 0.5 + 0.34],
            [kX - kW * 0.18, slabH + 1.15, -D * 0.5 + 0.42],
          ],
          0.012,
          14,
          8,
        );
        // Flush glass cooktop + enameled Dutch oven pot + chamfered stainless canopy range hood & flue
        const cookX = kX + kW * 0.24;
        finBatch.addBox('matte', '#111827', Math.min(0.52, kW * 0.38), 0.014, 0.42, cookX, slabH + 0.932, -D * 0.5 + 0.46);
        finBatch.addCylinder('matte', '#9f2d20', 0.105, 0.095, 0.11, 14, cookX, slabH + 0.994, -D * 0.5 + 0.46);
        finBatch.addCylinder('matte', '#b43425', 0.108, 0.108, 0.018, 14, cookX, slabH + 1.056, -D * 0.5 + 0.46);
        finBatch.addCylinder('metal', '#d4a64a', 0.016, 0.016, 0.018, 10, cookX, slabH + 1.072, -D * 0.5 + 0.46);
        finBatch.addChamferBox('metal', '#cfd6de', Math.min(0.56, kW * 0.42), 0.08, 0.44, 0.006, cookX, slabH + 1.62, -D * 0.5 + 0.38);
        finBatch.addBox('metal', '#b8c1cc', 0.24, wallH - 1.68, 0.24, cookX, slabH + 1.66 + (wallH - 1.68) * 0.5, -D * 0.5 + 0.28);
        if (!hasRear) {
          finBatch.addBox('wood', '#eae5dc', kW * 0.46, 0.68, 0.34, kX - kW * 0.25, slabH + 1.76, -D * 0.5 + 0.32);
          finBatch.addRoutedShakerDoor('wood', '#f2ede4', '#ded8cc', kW * 0.44, 0.62, 0.022, 0.046, kX - kW * 0.25, slabH + 1.76, -D * 0.5 + 0.50);
          finBatch.addRoutedCrownMolding('wood', '#f7f4ee', kW * 0.50, 0.048, 0.036, kX - kW * 0.25, slabH + 2.124, -D * 0.5 + 0.502);
          // 36" Chamfered Stainless French-Door Refrigerator w/ Water/Ice Dispenser beside bathroom wet-wall
          const frX = -0.10;
          const frZ = -D * 0.5 + 0.50;
          finBatch.addBevelBox('metal', '#cdd5df', 0.74, 1.78, 0.68, 0.012, frX, slabH + 0.89, frZ);
          finBatch.addChamferBox('metal', '#e2e8f0', 0.35, 1.04, 0.03, 0.005, frX - 0.185, slabH + 1.24, frZ + 0.35);
          finBatch.addChamferBox('metal', '#e2e8f0', 0.35, 1.04, 0.03, 0.005, frX + 0.185, slabH + 1.24, frZ + 0.35);
          finBatch.addChamferBox('metal', '#e2e8f0', 0.72, 0.66, 0.03, 0.005, frX, slabH + 0.36, frZ + 0.35);
          finBatch.addBox('metal', '#94a3b8', 0.018, 0.62, 0.035, frX - 0.035, slabH + 1.24, frZ + 0.38);
          finBatch.addBox('metal', '#94a3b8', 0.018, 0.62, 0.035, frX + 0.035, slabH + 1.24, frZ + 0.38);
          finBatch.addBox('metal', '#94a3b8', 0.52, 0.018, 0.035, frX, slabH + 0.60, frZ + 0.38);
          finBatch.addBox('matte', '#1e293b', 0.13, 0.22, 0.018, frX - 0.185, slabH + 1.18, frZ + 0.365);
        }

        if (f1EastRearType === 'kitchen_island') {
          const islX = storyCount >= 2 ? 0.82 : 1.08;
          const islW = storyCount >= 2 ? 1.26 : 1.62;
          const islD = 0.62;
          const islZ = -0.78;
          const baseY = slabH + 0.028;
          // Deep navy CNC-routed Shaker island base + brass pulls
          finBatch.addBox('wood', '#223247', islW - 0.08, 0.86, islD - 0.08, islX, baseY + 0.43, islZ - 0.03);
          for (const px of [-islW * 0.24, islW * 0.24]) {
            finBatch.addRoutedShakerDoor('wood', '#283b54', '#1a2738', islW * 0.36, 0.64, 0.022, 0.046, islX + px, baseY + 0.43, islZ - islD * 0.5 + 0.014);
            finBatch.addBox('metal', '#d4a64a', 0.16, 0.02, 0.025, islX + px, baseY + 0.72, islZ - islD * 0.5 - 0.004);
          }
          // Routed Ogee Calacatta quartz waterfall top + chamfered floor-to-counter vertical waterfall end slabs
          finBatch.addRoutedOgeeSlab('matte', '#f6f8fb', islW, 0.052, islD + 0.08, 0.013, islX, baseY + 0.885, islZ);
          finBatch.addChamferBox('matte', '#f6f8fb', 0.048, 0.91, islD + 0.08, 0.005, islX - islW * 0.5 + 0.024, baseY + 0.455, islZ);
          finBatch.addChamferBox('matte', '#f6f8fb', 0.048, 0.91, islD + 0.08, 0.005, islX + islW * 0.5 - 0.024, baseY + 0.455, islZ);
          // Flush induction cooktop glass inset + walnut butcher-block prep board on island
          finBatch.addBox('matte', '#1e293b', 0.46, 0.012, 0.32, islX - islW * 0.16, baseY + 0.914, islZ - 0.04);
          finBatch.addChamferBox('wood', '#8c5830', 0.32, 0.022, 0.24, 0.004, islX + islW * 0.24, baseY + 0.922, islZ - 0.02);
          // Upholstered cognac leather counter barstools along +Z breakfast overhang
          const stoolCount = storyCount >= 2 ? 2 : 3;
          for (let s = 0; s < stoolCount; s++) {
            const sx = islX + (stoolCount === 3 ? (s - 1) * 0.48 : (s - 0.5) * 0.54);
            const sz = islZ + islD * 0.5 + 0.18;
            finBatch.addBox('wood', '#9a5b32', 0.32, 0.055, 0.30, sx, baseY + 0.63, sz);
            finBatch.addBox('wood', '#844b26', 0.30, 0.20, 0.045, sx, baseY + 0.75, sz + 0.12);
            for (const [lx, lz] of [[-0.12, -0.11], [0.12, -0.11], [-0.12, 0.11], [0.12, 0.11]]) {
              finBatch.addBox('metal', '#1f242c', 0.026, 0.60, 0.026, sx + lx, baseY + 0.31, sz + lz);
            }
          }
          // Twin warm brushed-brass dome pendant lights suspended cleanly from ceiling canopy down over the island
          if (!isF1PlanCut) {
            const ceilUndersideY = slabH + wallH - 0.024;
            const cordBottomY = baseY + 1.90;
            const cordH = Math.max(0.18, ceilUndersideY - cordBottomY);
            for (const lx of [-islW * 0.26, islW * 0.26]) {
              finBatch.addCylinder('metal', '#1f242c', 0.036, 0.036, 0.016, 12, islX + lx, ceilUndersideY - 0.008, islZ);
              finBatch.addCylinder('metal', '#1f242c', 0.005, 0.005, cordH, 8, islX + lx, cordBottomY + cordH * 0.5, islZ);
              finBatch.addCylinder('metal', '#d4a64a', 0.04, 0.14, 0.13, 14, islX + lx, baseY + 1.84, islZ);
              finBatch.addCylinder('emissive', '#ffe8ad', 0.11, 0.11, 0.04, 14, islX + lx, baseY + 1.77, islZ);
            }
          }
        }
      }

      if (f1WestRearType === 'bath') {
        finBatch.addBox('matte', '#f8fafc', 0.40, 0.41, 0.58, -1.95, slabH + 0.205, -1.72);
        finBatch.addChamferBox('matte', '#f8fafc', 0.38, 0.36, 0.19, 0.008, -1.95, slabH + 0.56, -1.98);
        finBatch.addBox('wood', '#3d4856', 0.74, 0.80, 0.48, -1.15, slabH + 0.40, -D * 0.5 + 0.40);
        finBatch.addRoutedShakerDoor('wood', '#465363', '#313b47', 0.33, 0.64, 0.022, 0.042, -1.33, slabH + 0.40, -D * 0.5 + 0.65);
        finBatch.addRoutedShakerDoor('wood', '#465363', '#313b47', 0.33, 0.64, 0.022, 0.042, -0.97, slabH + 0.40, -D * 0.5 + 0.65);
        finBatch.addRoutedOgeeSlab('matte', '#f8fafc', 0.78, 0.042, 0.51, 0.011, -1.15, slabH + 0.82, -D * 0.5 + 0.40);
        finBatch.addCylinder('metal', '#cbd2d9', 0.012, 0.012, 0.16, 8, -1.15, slabH + 0.90, -D * 0.5 + 0.24);
        finBatch.addBox('metal', '#e2e8f0', 0.62, 0.68, 0.018, -1.15, slabH + 1.34, -D * 0.5 + 0.16);
        finBatch.addBevelBox('matte', '#f8fafc', 0.74, 0.46, 1.36, 0.012, -W * 0.5 + 0.52, slabH + 0.23, -1.62);
        finBatch.addBox('matte', '#e2e8f0', 0.56, 0.05, 1.18, -W * 0.5 + 0.52, slabH + 0.445, -1.62);
        // Frameless tempered-glass tub/shower splash screen, chrome rain showerhead & wall towel bar
        finBatch.addBox('glass', '#cde8f6', 0.018, 1.32, 0.62, -W * 0.5 + 0.88, slabH + 1.12, -1.98);
        finBatch.addCylinder('metal', '#cbd5e1', 0.012, 0.012, 1.38, 8, -W * 0.5 + 0.20, slabH + 1.24, -1.62);
        finBatch.addCylinder('metal', '#e2e8f0', 0.11, 0.11, 0.018, 14, -W * 0.5 + 0.34, slabH + 1.94, -1.62);
        finBatch.addBox('metal', '#cbd5e1', 0.02, 0.02, 0.52, -0.64, slabH + 1.12, -1.24);
        finBatch.addBox('matte', '#f1f5f9', 0.045, 0.36, 0.44, -0.66, slabH + 0.94, -1.24);
      }
    }

    // --- MULTI-STORY (F2/F3), STAIRWELLS, MODULAR EAST/REAR WINGS, ROOF & 12 ROOM PROGRAMS ---
    buildMultiFloorAndWingsGeometry({
      stage,
      style,
      storyCount,
      activeFloorView,
      wingMode,
      roomSchedule,
      hasCustomRoomOverrides,
      windowStyle: winStyle,
      isCutaway,
      includeCutawayWallWindow,
      patioPergolaInstalled: Boolean(extraOpts?.patioPergolaInstalled),
      atticLadderOpen: Boolean(extraOpts?.atticLadderOpen),
      yardLandscapeInstalled: Boolean(extraOpts?.yardLandscapeInstalled),
      studCollector: activeStudCollector,
      slabBatch,
      frameBatch,
      shellBatch,
      cutawayBatch,
      roofOverloadBatch,
      mepBatch,
      finBatch,
    });

    slabBatch.flush(slabGroup, mats, dynamicArchGeos, 'house_slab');
    frameBatch.flush(frameGroup, mats, dynamicArchGeos, 'house_framing');
    if (stage >= 2) {
      const { bearingMesh, glowMesh } = activeStudCollector.buildMeshes(
        mats.wood,
        studStressGlowMat,
        dynamicArchGeos,
      );
      if (bearingMesh) frameGroup.add(bearingMesh);
      if (glowMesh) frameGroup.add(glowMesh);
    }
    shellBatch.flush(shellGroup, mats, dynamicArchGeos, 'house_shell');
    cutawayBatch.flush(cutawayGroup, mats, dynamicArchGeos, 'house_cutaway');
    roofOverloadBatch.flush(roofOverloadGroup, mats, dynamicArchGeos, 'house_roof_overload');
    mepBatch.flush(mepGroup, mats, dynamicArchGeos, 'house_mep');
    finBatch.flush(archWindowGroup, mats, dynamicArchGeos, 'house_finish_and_windows');

    if (upperHeavyItems.length > 0) {
      const heavyBatch = new ConstructionBatcher();
      const maxVisF =
        activeFloorView === 'all' ? storyCount : (Math.min(storyCount, activeFloorView) as 1 | 2 | 3);
      buildUpperFloorHeavyItemsGeometry(heavyBatch, upperHeavyItems, maxVisF);
      heavyBatch.flush(heavyLoadsGroup, mats, dynamicArchGeos, 'house_upper_heavy');
    }

    // Rebuild Seismic & Hurricane Retrofit Kit (H2.5AZ straps placed at top story eave + generator outside rear wall)
    const retroBatch = new ConstructionBatcher();
    const topEaveY = slabH + (storyCount - 1) * HOUSE_STORY_PITCH_M + wallH + 0.02;
    for (const [cx, cz] of [
      [-W * 0.5 + 0.14, D * 0.5 - 0.14],
      [W * 0.5 - 0.14, D * 0.5 - 0.14],
      [-W * 0.5 + 0.14, -D * 0.5 + 0.14],
      [W * 0.5 - 0.14, -D * 0.5 + 0.14],
    ]) {
      retroBatch.addBox('metal', '#cbd5e1', 0.085, 0.36, 0.085, cx, slabH + 0.19, cz);
      retroBatch.addCylinder('metal', '#f8fafc', 0.016, 0.016, 0.42, 8, cx, slabH + 0.21, cz);
    }
    if (showTopRoof) {
      for (let i = 0; i < 7; i++) {
        const tz = -D * 0.5 + 0.15 + (i / 6) * (D - 0.3);
        for (const side of [-1, 1]) {
          retroBatch.addBox('metal', '#dce3ea', 0.048, 0.22, 0.055, side * (W * 0.5 - 0.06), topEaveY, tz);
        }
      }
    }
    retroBatch.addBox('metal', '#cfd6de', HOUSE_DIMS.windowWidthM + 0.24, 0.055, 0.055, 1.75, slabH + HOUSE_DIMS.windowSillM + HOUSE_DIMS.windowHeightM + 0.09, D * 0.5 + 0.035);
    const genX = -2.45;
    const genZ = -D * 0.5 - 0.46;
    retroBatch.addBox('metal', '#949aa1', 1.24, 0.08, 0.72, genX, 0.04, genZ);
    retroBatch.addBevelBox('metal', '#d6d1c4', 1.14, 0.70, 0.62, 0.02, genX, 0.43, genZ);
    retroBatch.addBox('metal', '#222830', 1.16, 0.05, 0.64, genX, 0.76, genZ);
    retroBatch.addBox('metal', '#8b949e', 0.36, 0.52, 0.15, -2.55, slabH + 1.38, -D * 0.5 - 0.08);
    retroBatch.addCylinder('metal', '#aeb7c2', 0.024, 0.024, 0.82, 8, -2.55, 0.96, -D * 0.5 - 0.10);
    retroBatch.flush(retrofitGroup, mats, dynamicArchGeos, 'house_retrofit');
    retrofitGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.ignoreCollider = true;
    });

    // Rebuild 4.2kW Rooftop Solar PV Array (elevated onto top story roof) + Ground-Floor 13.5 kWh Home Battery
    const solarBatch = new ConstructionBatcher();
    if (showTopRoof) {
      const pvPitch = Math.atan2(rise, W * 0.5);
      const pvHalfSpan = W * 0.5 + 0.42;
      const pvSlopeX = -pvHalfSpan * 0.44;
      const pvSlopeY = slabH + (storyCount - 1) * HOUSE_STORY_PITCH_M + wallH + rise * 0.5 + 0.19;
      for (const rowOff of [-0.56, 0.52]) {
        const dxPv = Math.cos(pvPitch) * rowOff;
        const dyPv = Math.sin(pvPitch) * rowOff;
        for (const pz of [-1.52, 0, 1.52]) {
          solarBatch.addBox('metal', '#cbd5e1', 1.02, 0.042, 1.42, pvSlopeX + dxPv, pvSlopeY + dyPv, pz, 0, 0, pvPitch);
          solarBatch.addBox('metal', '#0f1b33', 0.96, 0.048, 1.36, pvSlopeX + dxPv - Math.sin(pvPitch) * 0.008, pvSlopeY + dyPv + Math.cos(pvPitch) * 0.008, pz, 0, 0, pvPitch);
        }
      }
    }
    const battZ = hasRear ? -D * 0.5 - 2.6 - 0.09 : -D * 0.5 - 0.09;
    const battX = hasRear ? 0.52 : -1.45;
    solarBatch.addBevelBox('metal', '#f1f5f9', 0.72, 1.12, 0.16, 0.018, battX, slabH + 0.98, battZ);
    solarBatch.addBox('metal', '#1e293b', 0.64, 1.02, 0.02, battX, slabH + 0.98, battZ - 0.075);
    solarBatch.addBox('metal', '#10b981', 0.024, 0.78, 0.025, battX + 0.29, slabH + 0.98, battZ - 0.082);
    solarBatch.flush(solarBatteryGroup, mats, dynamicArchGeos, 'house_solar_battery');
    solarBatteryGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.ignoreCollider = true;
    });
  };

  // Rising Hydrostatic Storm-Surge / Flash-Flood Water Sheet (`floodWaterMesh`, mounted on demand)
  const floodGeo = new THREE.BoxGeometry(9.2, 1.0, 8.2);
  dGeo.push(floodGeo);
  const floodMat = new THREE.MeshPhysicalMaterial({
    color: '#0284c7',
    roughness: 0.14,
    metalness: 0.06,
    transparent: true,
    opacity: 0.44,
    clearcoat: 0.9,
    depthWrite: false,
  });
  const floodWaterMesh = new THREE.Mesh(floodGeo, floodMat);
  floodWaterMesh.name = 'house_flood_surge_water';
  floodWaterMesh.userData.ignoreCollider = true;

  // Multi-Zone Thermal Fire Plume Group (`kitchen` | `attic` | `wildfire`, mounted on demand)
  const firePlumeGroup = new THREE.Group();
  firePlumeGroup.name = 'house_fire_plumes';
  const fireMat = new THREE.MeshStandardMaterial({
    color: '#ff4d00',
    vertexColors: true,
    emissive: new THREE.Color('#ff3d00'),
    emissiveIntensity: 1.45,
    roughness: 0.3,
    metalness: 0.0,
  });
  const buildFlameCluster = (name: string, points: Array<[number, number, number, number]>) => {
    const fb = new ConstructionBatcher();
    for (let i = 0; i < points.length; i++) {
      const [fx, fy, fz, sc] = points[i]!;
      fb.addCone('emissive', i % 2 === 0 ? '#ff6a00' : '#ffb703', 0.22 * sc, 0.72 * sc, 8, fx, fy + 0.34 * sc, fz);
      fb.addCone('emissive', '#dc2626', 0.15 * sc, 0.48 * sc, 7, fx + 0.08 * sc, fy + 0.24 * sc, fz - 0.06 * sc);
    }
    const g = new THREE.Group();
    g.name = name;
    fb.flush(g, { ...mats, emissive: fireMat }, dGeo, name);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.ignoreCollider = true;
    });
    return g;
  };
  const kitchenFireCluster = buildFlameCluster('fire_kitchen', [
    [0.75, slabH + 0.92, -D * 0.5 + 0.46, 0.95],
    [0.42, slabH + 0.92, -D * 0.5 + 0.48, 0.75],
  ]);
  const atticFireCluster = buildFlameCluster('fire_attic', [
    [-0.6, slabH + wallH + 0.25, -0.8, 1.35],
    [0.2, slabH + wallH + 0.45, 0.2, 1.55],
    [-0.4, slabH + wallH + 0.30, 1.1, 1.25],
  ]);
  const wildfireCluster = buildFlameCluster('fire_wildfire', [
    [-W * 0.5 - 0.55, 0.05, 1.6, 1.55],
    [-W * 0.5 - 0.45, 0.05, -1.5, 1.45],
    [W * 0.5 + 0.50, 0.05, 1.4, 1.50],
    [1.6, 0.05, -D * 0.5 - 0.55, 1.40],
  ]);

  // Dynamic Wind-Slanted Hurricane Rain Curtain (`THREE.LineSegments`, WebGPU-safe, zero collider impact)
  const RAIN_COUNT = 136;
  const rainSeeds: Array<{ x: number; y: number; z: number; len: number }> = [];
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainSeeds.push({
      x: (hash01(i * 3 + 1, recipe.seed + 71) - 0.5) * 9.2,
      y: 0.2 + hash01(i * 3 + 2, recipe.seed + 73) * 5.0,
      z: (hash01(i * 3 + 3, recipe.seed + 79) - 0.45) * 8.4,
      len: 0.28 + hash01(i * 5, recipe.seed + 83) * 0.22,
    });
  }
  const rainPositions = new Float32Array(RAIN_COUNT * 6);
  const rainGeo = new THREE.BufferGeometry();
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainGeo.setAttribute('position', rainPosAttr);
  dGeo.push(rainGeo);
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.58,
  });
  const stormRainLines = new THREE.LineSegments(rainGeo, rainMat);
  stormRainLines.name = 'house_hurricane_rain_curtain';
  stormRainLines.visible = false;
  stormRainLines.frustumCulled = false;
  stormRainLines.userData.ignoreCollider = true;
  root.add(stormRainLines);

  // Expose 12 complementary PartSockets matching every Home Depot aisle!
  const sockets: PartSocket[] = [
    makeSocket('house_slab_sock', 'foundation_slab_anchor', 'receptacle', 'Concrete Slab Anchor Perimeter', 'ASTM C33 Slab & J-Bolt Grid', [0, slabH, 0], [0, 1, 0], 'const_house_foundation_v1'),
    makeSocket('house_wall_sock', 'wall_framing_plate', 'receptacle', 'Top/Bottom Framing Plate Rail', 'IRC 2x4 @ 16" OC Stud Plate', [W * 0.5 - 0.07, slabH, 0], [1, 0, 0], 'const_house_wall_panel_v1'),
    makeSocket('house_door_sock', 'door_rough_opening', 'receptacle', 'Front Entry Door Rough Opening', '36"×80" Pre-Hung Jamb Rough-In', [-0.5, slabH + 1.01, D * 0.5 - 0.07], [0, 0, 1], 'const_entry_door_v1'),
    makeSocket('house_win_sock', 'window_rough_opening', 'receptacle', 'Front Window Rough Opening', '48"×48" Flanged Window Sill', [1.75, slabH + 1.53, D * 0.5 - 0.07], [0, 0, 1], 'const_window_unit_v1'),
    makeSocket('house_truss_sock', 'roof_truss_bearing', 'receptacle', 'Double Top-Plate Truss Bearing', 'Hurricane-Tie Timber Truss Rail', [0, slabH + wallH, 0], [0, 1, 0], 'const_house_roof_truss_v1'),
    makeSocket('house_roof_sock', 'roof_shingle_deck', 'receptacle', 'Roof Sheathing Shingle Plane', '6:12 Pitch Roofing Deck', [-1.8, slabH + wallH + 0.9, 0], [0, 1, 0], 'const_roof_shingles_v1'),
    makeSocket('house_gutter_sock', 'gutter_fascia_edge', 'receptacle', 'Eaves Fascia Gutter Hanger', '5" K-Style Aluminum Fascia Rail', [-W * 0.5 - 0.4, slabH + wallH - 0.14, 0], [-1, 0, 0], 'const_roof_shingles_v1'),
    makeSocket('house_porch_sock', 'deck_ledger_board', 'receptacle', 'Front Rim-Joist Deck Ledger', 'Simpson 2x8 Exterior Ledger', [-0.5, slabH, D * 0.5], [0, 0, 1], 'const_house_porch_deck_v1'),
    makeSocket('house_elec_sock', 'electrical_service_wall', 'receptacle', '200A Utility Service Wall', 'NEC 200A Load Center & Romex Bay', [-2.55, slabH + 1.38, -D * 0.5 + 0.2], [0, 0, 1], 'elec_service_panel_200a_v1'),
    makeSocket('house_plumb_sock', 'plumbing_wet_wall', 'receptacle', 'Kitchen/Bath Wet Wall Stack', '3" PVC DWV + PEX-A Manifold Bay', [-2.0, slabH + 0.9, -0.58], [0, 0, 1], 'const_plumbing_pipes_v1'),
    makeSocket('house_hvac_sock', 'hvac_plenum_duct', 'receptacle', 'Attic HVAC Supply Plenum', 'Galvanized 14"×10" Trunk Duct', [0.4, slabH + wallH + 0.28, -0.4], [0, 1, 0], 'const_hvac_unit_v1'),
    makeSocket('house_floor_sock', 'subfloor_joist_bay', 'receptacle', 'Interior Finished Subfloor Bay', '3/4" Tongue-and-Groove Deck', [0.6, slabH + 0.02, 0.4], [0, 1, 0], 'const_flooring_tile_v1'),
    makeSocket('house_rebar_dowel_sock', 'rebar_dowel_splice', 'receptacle', 'Slab #4 Vertical Rebar Dowel Grid', 'ASTM A615 #4 Rebar Starter Splice', [-W * 0.5 + 0.1, slabH, 0], [0, 1, 0], 'const_house_cmu_wall_v1'),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'house_entry_look',
      role: 'look_target',
      label: 'Front Entry Porch Approach',
      position: [0, 1.5, D * 0.5 + 2.4],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('look_target'),
    },
    {
      id: 'house_interior_stand',
      role: 'interact_point',
      label: 'Kitchen Counter Workstation',
      position: [0.75, slabH + 0.92, -D * 0.5 + 0.9],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  // Live Interactive Runtime State & Studio HUD Bridge (`house_builder`)
  const initialStories = clampStoryCount(gp.stories);
  const initialWingMode = clampWingMode(gp.wingMode);
  const rt = createInitialHouseRuntimeState(stage, style, {
    windowStyle: Math.round(gp.windowStyle ?? 0) as HouseWindowStyle,
    lockStyle: Math.round(gp.lockStyle ?? 0) as HouseLockStyle,
    doorStyle: Math.round(gp.doorStyle ?? 0) as HouseDoorStyle,
    solarBatteryInstalled: Boolean(gp.solarBatteryInstalled),
    patioPergolaInstalled: Boolean(gp.patioPergolaInstalled),
    atticLadderOpen: Boolean(gp.atticLadderOpen),
    yardLandscapeInstalled: Boolean(gp.yardLandscapeInstalled),
    storyCount: initialStories,
    wingMode: initialWingMode,
  });

  const scanExternalUpperLoads = (): boolean => {
    const prevLen = externalUpperLoadsBuf.length;
    externalUpperLoadsBuf.length = 0;
    const parent = root.parent;
    if (!parent || rt.storyCount < 2) {
      return prevLen !== 0;
    }
    root.updateWorldMatrix(true, false);
    _rootInvM4.copy(root.matrixWorld).invert();
    const minUpperY = slabH + HOUSE_STORY_PITCH_M * 0.55;
    for (let i = 0; i < parent.children.length; i++) {
      const sib = parent.children[i]!;
      if (sib === root || !sib.visible || sib.userData?.isContextHelper) continue;
      _extBox.setFromObject(sib);
      if (_extBox.isEmpty()) continue;
      _extBox.getCenter(_extCenter);
      const localBottom = _extCenter.set(_extCenter.x, _extBox.min.y, _extCenter.z).applyMatrix4(_rootInvM4);
      if (localBottom.y >= minUpperY) {
        const fl: 2 | 3 =
          rt.storyCount >= 3 && localBottom.y >= slabH + HOUSE_STORY_PITCH_M * 1.55 ? 3 : 2;
        const massKg = Math.max(180, Number(sib.userData?.massKg) || 560);
        externalUpperLoadsBuf.push({
          x: localBottom.x,
          z: localBottom.z,
          floor: fl,
          massKg,
        });
      }
    }
    return prevLen !== externalUpperLoadsBuf.length || externalUpperLoadsBuf.length > 0;
  };

  let latestStudTelemetry: HouseStudStressTelemetry = evaluateLoadBearingStudStress([], []);
  const refreshStudStress = (pulse01 = 1.0) => {
    latestStudTelemetry = evaluateLoadBearingStudStress(
      activeStudCollector.records,
      rt.upperFloorHeavyItems,
      {
        storyCount: rt.storyCount,
        wingMode: rt.wingMode,
        roomSchedule: currentRoomSchedule,
        externalUpperLoads: externalUpperLoadsBuf,
        seismicStormRetrofit: rt.seismicStormRetrofit,
      },
    );
    activeStudCollector.applyStressSamples(latestStudTelemetry.perStud, pulse01);
  };

  let baseBodyPos: THREE.Vector3 | null = null;
  const syncArchitectureAndZones = () => {
    if (rt.activeFloorView !== 'all' && rt.activeFloorView > rt.storyCount) {
      rt.activeFloorView = rt.storyCount;
    }
    rebuildHouseArchitecture(
      rt.storyCount,
      rt.activeFloorView,
      rt.wingMode,
      rt.roomOverrides,
      rt.windowStyle,
      rt.lockStyle,
      rt.doorStyle,
      !isCutaway && rt.targetCutawayPct < 10,
      rt.upperFloorHeavyItems,
      {
        patioPergolaInstalled: rt.patioPergolaInstalled,
        atticLadderOpen: rt.atticLadderOpen,
        yardLandscapeInstalled: rt.yardLandscapeInstalled,
      },
    );
    scanExternalUpperLoads();
    refreshStudStress(1.0);
    atticFireCluster.position.y = (rt.storyCount - 1) * HOUSE_STORY_PITCH_M;
    floodWaterMesh.scale.x = rt.wingMode === 1 || rt.wingMode === 3 ? 1.38 : 1;
    floodWaterMesh.scale.z = rt.wingMode === 2 || rt.wingMode === 3 ? 1.34 : 1;
    if (baseBodyPos) {
      root.userData.walkableZones = buildMultiFloorWalkableZones(
        rt.storyCount,
        rt.wingMode,
        baseBodyPos.x,
        baseBodyPos.y,
        baseBodyPos.z,
      );
    }
  };
  syncArchitectureAndZones();

  const applyStageVisibility = () => {
    const effStage = Math.min(stage, rt.activeStage);
    if (rt.stressXrayEnabled) {
      frameGroup.visible = effStage >= 2;
      shellGroup.visible = false;
      mepGroup.visible = false;
      finishGroup.visible = false;
      heavyLoadsGroup.visible = true;
    } else {
      frameGroup.visible = effStage >= 2 && (rt.inspectZone === 'all' || rt.inspectZone === 'framing');
      shellGroup.visible = effStage >= 3 && (rt.inspectZone === 'all' || rt.inspectZone === 'envelope');
      mepGroup.visible = effStage >= 4 && (rt.inspectZone === 'all' || rt.inspectZone === 'mep');
      finishGroup.visible = effStage >= 5 && (rt.inspectZone === 'all' || rt.inspectZone === 'finishes');
      heavyLoadsGroup.visible =
        rt.upperFloorHeavyItems.length > 0 &&
        (rt.inspectZone === 'all' || rt.inspectZone === 'framing' || rt.inspectZone === 'finishes');
    }
    const showSolar =
      !rt.stressXrayEnabled && rt.solarBatteryInstalled && effStage >= 3 && rt.activeFloorView === 'all';
    if (showSolar && !solarBatteryGroup.parent) {
      body.add(solarBatteryGroup);
    } else if (!showSolar && solarBatteryGroup.parent) {
      body.remove(solarBatteryGroup);
    }
    if (rt.seismicStormRetrofit && !retrofitGroup.parent) {
      body.add(retrofitGroup);
    } else if (!rt.seismicStormRetrofit && retrofitGroup.parent) {
      body.remove(retrofitGroup);
    }
  };

  const syncFireVisibility = () => {
    while (firePlumeGroup.children.length > 0) {
      firePlumeGroup.remove(firePlumeGroup.children[0]!);
    }
    if (rt.fireMode === 'kitchen') {
      firePlumeGroup.add(kitchenFireCluster);
    } else if (rt.fireMode === 'attic') {
      firePlumeGroup.add(atticFireCluster);
    } else if (rt.fireMode === 'wildfire') {
      firePlumeGroup.add(wildfireCluster);
    }
    if (rt.fireMode !== 'none' && !firePlumeGroup.parent) {
      body.add(firePlumeGroup);
    } else if (rt.fireMode === 'none' && firePlumeGroup.parent) {
      body.remove(firePlumeGroup);
    }
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: () => {
      const effStage = Math.min(stage, rt.activeStage);
      const bom = computeHouseBillOfMaterials(effStage, style, rt.seismicStormRetrofit, {
        windowStyle: rt.windowStyle,
        lockStyle: rt.lockStyle,
        doorStyle: rt.doorStyle,
        solarBatteryInstalled: rt.solarBatteryInstalled,
        patioPergolaInstalled: rt.patioPergolaInstalled,
        atticLadderOpen: rt.atticLadderOpen,
        yardLandscapeInstalled: rt.yardLandscapeInstalled,
        storyCount: rt.storyCount,
        wingMode: rt.wingMode,
        roomOverrides: rt.roomOverrides,
      });
      const disaster = evaluateHouseDisasterTelemetry(
        effStage,
        rt.quakeMagnitude,
        rt.stormCategory,
        rt.seismicStormRetrofit,
        rt.lightsOn,
        {
          fireMode: rt.fireMode,
          floodDepthM: rt.floodDepthM,
          solarBatteryInstalled: rt.solarBatteryInstalled,
          simTimeSec: rt.simTimeSec,
          storyCount: rt.storyCount,
          wingMode: rt.wingMode,
          roomOverrides: rt.roomOverrides,
        },
      );
      const combinedSafetyPct = Math.max(
        disaster.safetyUtilizationPct,
        latestStudTelemetry.activeUpperLoadCount > 0 ? latestStudTelemetry.studUtilizationPct : 0,
      );
      let combinedStatus = disaster.structuralStatus;
      if (combinedStatus === 'NOMINAL') {
        if (latestStudTelemetry.stressGrade === 'CRITICAL_GLOW') {
          combinedStatus = latestStudTelemetry.studUtilizationPct >= 100 ? 'CRITICAL_OVERSTRESS' : 'WARNING_DRIFT';
        } else if (
          latestStudTelemetry.stressGrade === 'CONCENTRATED_ORANGE' ||
          latestStudTelemetry.stressGrade === 'ELASTIC_AMBER'
        ) {
          combinedStatus = 'ELASTIC_LOAD';
        }
      }

      return {
        kind: 'house_builder',
        activeStage: bom.stage,
        stageLabel: bom.stageLabel,
        styleLabel: bom.styleLabel,
        storyCount: bom.storyCount,
        activeFloorView: rt.activeFloorView,
        wingMode: bom.wingMode,
        wingModeLabel: bom.wingModeLabel,
        activePlanPreset: rt.activePlanPreset,
        activeRoomTemplate: rt.activeRoomTemplate,
        lastStampedSlotId: rt.lastStampedSlotId,
        roomCount: bom.roomCount,
        roomSchedule: bom.roomSchedule,
        windowStyle: bom.windowStyle,
        windowStyleLabel: bom.windowStyleLabel,
        lockStyle: bom.lockStyle,
        lockStyleLabel: bom.lockStyleLabel,
        doorStyle: bom.doorStyle,
        doorStyleLabel: bom.doorStyleLabel,
        cutawayPct: Math.round(rt.targetCutawayPct),
        frontDoorOpen: rt.frontDoorOpen,
        lightsOn: rt.lightsOn,
        inspectZone: rt.inspectZone,
        floorAreaSqFt: bom.floorAreaSqFt,
        studCount2x4: bom.studCount2x4,
        sheathingAndDrywallSheets: bom.sheathingAndDrywallSheets,
        concreteBags80Lb: bom.concreteBags80Lb,
        shingleBundles: bom.shingleBundles,
        romexAndPexFeet: bom.romexAndPexFeet,
        activeSocketsCount: bom.activeSocketsCount,
        totalEstimatedUsd: bom.totalEstimatedUsd,
        quakeMagnitude: disaster.quakeMagnitude,
        stormCategory: disaster.stormCategory,
        fireMode: disaster.fireMode,
        floodDepthM: disaster.floodDepthM,
        seismicStormRetrofit: disaster.seismicStormRetrofit,
        solarBatteryInstalled: disaster.solarBatteryInstalled,
        patioPergolaInstalled: rt.patioPergolaInstalled,
        atticLadderOpen: rt.atticLadderOpen,
        yardLandscapeInstalled: rt.yardLandscapeInstalled,
        pgaG: disaster.pgaG,
        baseShearKn: disaster.baseShearKn,
        shearCapacityKn: disaster.shearCapacityKn,
        interStoryDriftPct: disaster.interStoryDriftPct,
        windSpeedMph: disaster.windSpeedMph,
        windPressurePsf: disaster.windPressurePsf,
        roofUpliftLbs: disaster.roofUpliftLbs,
        trussTieCapacityLbs: disaster.trussTieCapacityLbs,
        safetyUtilizationPct: combinedSafetyPct,
        roofDetached01: Number(rt.roofDetached01.toFixed(2)),
        structuralStatus: combinedStatus,
        gridOnline: disaster.gridOnline,
        powerStatusLabel: disaster.powerStatusLabel,
        solarKw: disaster.solarKw,
        batterySocPct: disaster.batterySocPct,
        houseLoadKw: disaster.houseLoadKw,
        waterMainStatus: disaster.waterMainStatus,
        fireAlarmStatus: disaster.fireAlarmStatus,
        engineeringAdvisory:
          latestStudTelemetry.stressedStudCount > 0 &&
          disaster.quakeMagnitude === 0 &&
          disaster.stormCategory === 0 &&
          disaster.fireMode === 'none' &&
          disaster.floodDepthM === 0
            ? latestStudTelemetry.stressAdvisory
            : disaster.engineeringAdvisory,
        stressXrayEnabled: rt.stressXrayEnabled,
        peakStudStressPsi: latestStudTelemetry.peakStressPsi,
        studUtilizationPct: latestStudTelemetry.studUtilizationPct,
        stressedStudCount: latestStudTelemetry.stressedStudCount,
        criticalStudCount: latestStudTelemetry.criticalStudCount,
        upperHeavyMassKg: latestStudTelemetry.totalUpperHeavyMassKg,
        upperHeavyLbs: latestStudTelemetry.totalUpperHeavyLbs,
        studStressGrade: latestStudTelemetry.stressGrade,
        studStressAdvisory: latestStudTelemetry.stressAdvisory,
        upperFloorHeavyItems: rt.upperFloorHeavyItems.map((it) => ({
          uid: it.uid,
          itemId: it.itemId,
          label: it.label,
          floor: it.floor,
          slotId: it.slotId,
          zoneLabel: it.zoneLabel,
          massKg: it.massKg,
        })),
        bomItems: bom.items.map((it) => ({
          skuCategory: it.skuCategory,
          itemLabel: it.itemLabel,
          quantity: it.quantity,
          unit: it.unit,
          lineTotalUsd: it.lineTotalUsd,
        })),
        lastEvent: rt.lastEvent,
      };
    },
    dispatchAction: (action, payload) => {
      if (action === 'house_set_stage') {
        const next = Math.max(1, Math.min(stage, Number(payload) || stage));
        rt.activeStage = next;
        rt.inspectZone = 'all';
        rt.lastEvent = `Viewing ${HOUSE_STAGE_LABELS[next]}`;
        applyStageVisibility();
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_stories') {
        const nextStories = clampStoryCount(Number(payload));
        rt.storyCount = nextStories;
        if (rt.activeFloorView !== 'all' && rt.activeFloorView > nextStories) {
          rt.activeFloorView = nextStories;
        }
        rt.activePlanPreset = 'custom';
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent = `Configured ${nextStories}-story architectural framing (${HOUSE_WING_MODE_LABELS[rt.wingMode]})`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_floor_view') {
        if (payload === 'all') {
          rt.activeFloorView = 'all';
        } else {
          const fl = clampStoryCount(Number(payload));
          rt.activeFloorView = Math.min(rt.storyCount, fl) as 1 | 2 | 3;
        }
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent =
          rt.activeFloorView === 'all'
            ? 'Showing full multi-story roof & facade'
            : `Floor ${rt.activeFloorView} architectural plan cutaway active`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_wing_mode') {
        rt.wingMode = clampWingMode(Number(payload));
        rt.activePlanPreset = 'custom';
        syncArchitectureAndZones();
        rt.lastEvent = `Footprint updated: ${HOUSE_WING_MODE_LABELS[rt.wingMode]}`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_east_wing') {
        rt.wingMode = (rt.wingMode ^ 1) as HouseWingMode;
        rt.activePlanPreset = 'custom';
        syncArchitectureAndZones();
        const hasEast = (rt.wingMode & 1) !== 0;
        rt.lastEvent = hasEast
          ? 'Added East Wing (+Garage / Sunroom & 2F Walk-Out Terrace)'
          : 'Removed East Wing addition';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_rear_wing') {
        rt.wingMode = (rt.wingMode ^ 2) as HouseWingMode;
        rt.activePlanPreset = 'custom';
        syncArchitectureAndZones();
        const hasRear = (rt.wingMode & 2) !== 0;
        rt.lastEvent = hasRear
          ? 'Added Rear Wing (+Dining / Suite Addition)'
          : 'Removed Rear Wing addition';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_apply_plan_preset') {
        const presetId = payload as HousePlanPresetId;
        const preset = HOUSE_PLAN_PRESETS[presetId];
        if (preset) {
          rt.storyCount = preset.storyCount;
          rt.wingMode = preset.wingMode;
          rt.activeFloorView = 'all';
          rt.roomOverrides = { ...preset.roomOverrides };
          rt.activePlanPreset = preset.id;
          rt.activeRoomTemplate = null;
          rt.lastStampedSlotId = null;
          syncArchitectureAndZones();
          applyStageVisibility();
          rt.lastEvent = `Loaded architectural plan: ${preset.label}`;
          return { toast: rt.lastEvent };
        }
      }
      if (action === 'house_apply_room_template') {
        // Payload format: "<templateId>", "<templateId>@<slotId>", or "<templateId>@auto:<floor>"
        const raw = String(payload || '').trim();
        const [tplPart, targetPart] = raw.split('@');
        const tpl = getHouseRoomTemplate(tplPart ?? '');
        if (tpl) {
          let explicitSlot: string | null = null;
          let targetFloor: number = rt.activeFloorView !== 'all' ? rt.activeFloorView : 1;
          if (targetPart) {
            if (targetPart.startsWith('auto:')) {
              targetFloor = Number(targetPart.slice(5)) || targetFloor;
            } else {
              explicitSlot = targetPart;
            }
          }
          const slotId = resolveSmartSlotForRoomTemplate(
            tpl.id,
            targetFloor,
            rt.storyCount,
            rt.wingMode,
            explicitSlot,
          );
          rt.roomOverrides = {
            ...rt.roomOverrides,
            [slotId]: tpl.roomType,
          };
          rt.activePlanPreset = 'custom';
          rt.activeRoomTemplate = tpl.id;
          rt.lastStampedSlotId = slotId;
          syncArchitectureAndZones();
          const updatedSlot = buildHouseRoomSchedule(rt.storyCount, rt.wingMode, rt.roomOverrides).find(
            (s) => s.slotId === slotId,
          );
          const zoneText = updatedSlot ? `${updatedSlot.zoneLabel} (${updatedSlot.areaSqFt} sq ft)` : slotId;
          rt.lastEvent = `Placed ${tpl.title} preset → ${zoneText}`;
          return { toast: rt.lastEvent };
        }
      }
      if (action === 'house_cycle_room') {
        const slotId = String(payload || '');
        const schedule = buildHouseRoomSchedule(rt.storyCount, rt.wingMode, rt.roomOverrides);
        const curSlot = schedule.find((s) => s.slotId === slotId);
        if (curSlot) {
          const nextType = cycleRoomTypeForSlot(slotId, curSlot.roomType);
          rt.roomOverrides = {
            ...rt.roomOverrides,
            [slotId]: nextType,
          };
          rt.activePlanPreset = 'custom';
          rt.lastStampedSlotId = slotId;
          syncArchitectureAndZones();
          rt.lastEvent = `F${curSlot.floor} ${curSlot.zoneLabel} → ${HOUSE_ROOM_TYPE_META[nextType].label}`;
          return { toast: rt.lastEvent };
        }
      }
      if (action === 'house_randomize_rooms') {
        rt.layoutGenCounter += 1;
        rt.roomOverrides = generateProceduralRoomOverrides(
          rt.storyCount,
          rt.wingMode,
          recipe.seed + rt.layoutGenCounter * 97,
        );
        rt.activePlanPreset = 'custom';
        rt.activeRoomTemplate = null;
        rt.lastStampedSlotId = null;
        syncArchitectureAndZones();
        rt.lastEvent = `Generated bespoke room layout #${rt.layoutGenCounter} (${rt.storyCount}F · ${HOUSE_WING_MODE_LABELS[rt.wingMode]})`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_window_style') {
        const next = Math.max(0, Math.min(2, Math.round(Number(payload) || 0))) as HouseWindowStyle;
        rt.windowStyle = next;
        syncArchitectureAndZones();
        rt.lastEvent = `Installed ${HOUSE_WINDOW_STYLE_LABELS[next]} across all rough openings`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_lock_style') {
        const next = Math.max(0, Math.min(2, Math.round(Number(payload) || 0))) as HouseLockStyle;
        rt.lockStyle = next;
        syncArchitectureAndZones();
        rt.lastEvent = `Fitted ${HOUSE_LOCK_STYLE_LABELS[next]} on front entry`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_door_style') {
        const next = Math.max(0, Math.min(2, Math.round(Number(payload) || 0))) as HouseDoorStyle;
        rt.doorStyle = next;
        syncArchitectureAndZones();
        rt.lastEvent = `Installed ${HOUSE_DOOR_STYLE_LABELS[next]} slab`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_cutaway') {
        const pct = Math.max(0, Math.min(100, Number(payload) || 0));
        const wasClosed = rt.targetCutawayPct < 10;
        const nowClosed = pct < 10;
        rt.targetCutawayPct = pct;
        rt.currentCutawayPct = pct;
        if (!isCutaway) {
          if (wasClosed !== nowClosed) {
            syncArchitectureAndZones();
          }
          const c01 = Math.max(0, Math.min(1, pct / 100));
          cutawayGroup.visible = c01 < 0.52;
          cutawayGroup.position.set(c01 * 3.1, c01 * 2.2, 0);
        }
        rt.lastEvent = pct > 5 ? `Roof & side wall cutaway peeled ${Math.round(pct)}%` : 'Exterior envelope sealed closed';
        return;
      }
      if (action === 'house_toggle_door' || action === 'door:toggle') {
        rt.frontDoorOpen = !rt.frontDoorOpen;
        rt.lastEvent = rt.frontDoorOpen
          ? `Swung open 36"×80" ${HOUSE_DOOR_STYLE_LABELS[rt.doorStyle]}`
          : 'Latched front entry door';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_lights') {
        rt.lightsOn = !rt.lightsOn;
        rt.lastEvent = rt.lightsOn ? '2700K porch, hearth & interior lights ON' : 'House lighting switched OFF';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_zone') {
        const zone = (payload as HouseInspectZone) || 'all';
        rt.inspectZone = zone;
        rt.lastEvent = zone === 'all' ? 'Showing all house construction tiers' : `Isolated ${zone.toUpperCase()} tier`;
        applyStageVisibility();
        return;
      }
      if (action === 'house_set_quake') {
        const mag = Math.max(0, Math.min(9.5, Number(payload) || 0));
        rt.quakeMagnitude = mag <= 0.5 ? 0 : Number(mag.toFixed(1));
        rt.lastEvent =
          rt.quakeMagnitude > 0
            ? `Seismic Shake-Table active: M ${rt.quakeMagnitude.toFixed(1)} earthquake`
            : 'Seismic Shake-Table stopped — ground stable';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_storm') {
        const cat = Math.max(0, Math.min(5, Math.round(Number(payload) || 0))) as StormCategoryLevel;
        rt.stormCategory = cat;
        stormRainLines.visible = cat > 0;
        rt.lastEvent =
          cat > 0
            ? `Category ${cat} Hurricane wind & rain active`
            : 'Storm cleared — calm ambient weather';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_fire') {
        const nextMode = (payload as HouseFireMode) || 'none';
        rt.fireMode =
          nextMode === 'kitchen' || nextMode === 'attic' || nextMode === 'wildfire' ? nextMode : 'none';
        syncFireVisibility();
        rt.lastEvent =
          rt.fireMode === 'none'
            ? 'Fire extinguished — thermal envelope nominal'
            : `Fire scenario active: ${rt.fireMode.toUpperCase()} thermal load`;
        return { toast: rt.lastEvent };
      }
      if (action === 'house_set_flood') {
        const depth = Math.max(0, Math.min(1.6, Number(payload) || 0));
        rt.floodDepthM = depth < 0.05 ? 0 : Number(depth.toFixed(2));
        if (rt.floodDepthM > 0 && !floodWaterMesh.parent) {
          root.add(floodWaterMesh);
        } else if (rt.floodDepthM <= 0 && floodWaterMesh.parent) {
          root.remove(floodWaterMesh);
        }
        rt.lastEvent =
          rt.floodDepthM > 0
            ? `Hydrostatic flood surge active: ${rt.floodDepthM.toFixed(1)}m water depth`
            : 'Flood waters receded — dry slab';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_place_heavy_item') {
        // Payload format: "<itemId>", "<itemId>@2", "<itemId>@3", or "<itemId>@<slotId>"
        const raw = String(payload || '').trim();
        const [itemPart, targetPart] = raw.split('@');
        const spec = getHouseHeavyLoadSpec(itemPart ?? '');
        if (spec) {
          let preferredFloor: 2 | 3 = rt.activeFloorView === 3 ? 3 : 2;
          let explicitSlot: string | null = null;
          if (targetPart === '3') {
            preferredFloor = 3;
          } else if (targetPart === '2') {
            preferredFloor = 2;
          } else if (targetPart) {
            explicitSlot = targetPart;
            preferredFloor = targetPart.startsWith('f3_') ? 3 : 2;
          }
          if (rt.storyCount < preferredFloor) {
            rt.storyCount = preferredFloor;
            rt.activePlanPreset = 'custom';
          }
          const placement = resolveSmartUpperFloorSlotForHeavyItem(
            spec.id,
            preferredFloor,
            rt.storyCount,
            rt.wingMode,
            explicitSlot,
            rt.upperFloorHeavyItems.length,
          );
          rt.heavyItemCounter += 1;
          rt.upperFloorHeavyItems = [
            ...rt.upperFloorHeavyItems,
            {
              uid: `heavy_${rt.heavyItemCounter}`,
              itemId: spec.id,
              label: spec.shortLabel,
              floor: placement.floor,
              slotId: placement.slotId,
              zoneLabel: placement.zoneLabel,
              x: placement.x,
              z: placement.z,
              massKg: spec.massKg,
            },
          ];
          rt.stressXrayEnabled = true;
          syncArchitectureAndZones();
          applyStageVisibility();
          rt.lastEvent = `Placed ${spec.title} (${spec.weightLbs.toLocaleString()} lb) on ${placement.zoneLabel} · ${latestStudTelemetry.stressedStudCount} load-bearing studs glowing (${latestStudTelemetry.peakStressPsi} PSI peak)`;
          return { toast: rt.lastEvent };
        }
      }
      if (action === 'house_remove_heavy_item') {
        const uid = String(payload || '').trim();
        if (uid) {
          rt.upperFloorHeavyItems = rt.upperFloorHeavyItems.filter((it) => it.uid !== uid);
        } else if (rt.upperFloorHeavyItems.length > 0) {
          rt.upperFloorHeavyItems = rt.upperFloorHeavyItems.slice(0, -1);
        }
        if (rt.upperFloorHeavyItems.length === 0) {
          rt.stressXrayEnabled = false;
        }
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent =
          rt.upperFloorHeavyItems.length > 0
            ? `Removed upper-floor heavy load · ${latestStudTelemetry.stressedStudCount} stressed studs active`
            : 'Cleared upper-floor heavy loads — 2×4 SPF studs returned to nominal stress';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_clear_heavy_items') {
        rt.upperFloorHeavyItems = [];
        rt.stressXrayEnabled = false;
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent = 'Cleared all upper-floor heavy loads — 2×4 SPF studs returned to nominal stress';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_stress_xray') {
        if (payload === '1' || payload === 'true') {
          rt.stressXrayEnabled = true;
        } else if (payload === '0' || payload === 'false') {
          rt.stressXrayEnabled = false;
        } else {
          rt.stressXrayEnabled = !rt.stressXrayEnabled;
        }
        applyStageVisibility();
        rt.lastEvent = rt.stressXrayEnabled
          ? 'Framing Stress X-Ray ON — exterior shell peeled to expose color-graded load-bearing studs'
          : 'Framing Stress X-Ray OFF — full architectural envelope restored';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_retrofit') {
        rt.seismicStormRetrofit = !rt.seismicStormRetrofit;
        refreshStudStress(1.0);
        applyStageVisibility();
        rt.lastEvent = rt.seismicStormRetrofit
          ? 'Installed Simpson HD3B Hold-Downs, H2.5AZ Straps & 24kW Standby Gen + ATS'
          : 'Removed Seismic & Hurricane Retrofit Kit';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_solar') {
        rt.solarBatteryInstalled = !rt.solarBatteryInstalled;
        applyStageVisibility();
        rt.lastEvent = rt.solarBatteryInstalled
          ? 'Installed 4.2kW Rooftop Solar PV + 13.5 kWh LiFePO4 Battery Microgrid'
          : 'Removed Rooftop Solar & Home Battery';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_patio_pergola') {
        rt.patioPergolaInstalled = !rt.patioPergolaInstalled;
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent = rt.patioPergolaInstalled
          ? 'Installed Backyard Western Red Cedar Pergola, Stacked-Stone 4-Burner BBQ Island & Patio Dining Set'
          : 'Removed Backyard Cedar Pergola & BBQ Kitchen';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_attic_ladder') {
        rt.atticLadderOpen = !rt.atticLadderOpen;
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent = rt.atticLadderOpen
          ? 'Dropped Fold-Down 3-Section Pine Attic Access Ladder & OSB Attic Catwalk Decking'
          : 'Folded & latched Attic Access Hatch flush into ceiling';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_toggle_yard_landscape') {
        rt.yardLandscapeInstalled = !rt.yardLandscapeInstalled;
        syncArchitectureAndZones();
        applyStageVisibility();
        rt.lastEvent = rt.yardLandscapeInstalled
          ? 'Installed Cedar Privacy Wing Fences, Stacked-Stone Boxwood Planters, Stepping Pavers & Post Mailbox'
          : 'Cleared Exterior Yard Fencing & Landscape Planters';
        return { toast: rt.lastEvent };
      }
      if (action === 'house_reset') {
        const fresh = createInitialHouseRuntimeState(stage, style, {
          windowStyle: Math.round(gp.windowStyle ?? 0) as HouseWindowStyle,
          lockStyle: Math.round(gp.lockStyle ?? 0) as HouseLockStyle,
          doorStyle: Math.round(gp.doorStyle ?? 0) as HouseDoorStyle,
          solarBatteryInstalled: Boolean(gp.solarBatteryInstalled),
          patioPergolaInstalled: Boolean(gp.patioPergolaInstalled),
          atticLadderOpen: Boolean(gp.atticLadderOpen),
          yardLandscapeInstalled: Boolean(gp.yardLandscapeInstalled),
          storyCount: initialStories,
          wingMode: initialWingMode,
        });
        rt.activeStage = stage;
        rt.storyCount = fresh.storyCount;
        rt.activeFloorView = 'all';
        rt.wingMode = fresh.wingMode;
        rt.activePlanPreset = fresh.activePlanPreset;
        rt.activeRoomTemplate = null;
        rt.lastStampedSlotId = null;
        rt.roomOverrides = { ...fresh.roomOverrides };
        rt.windowStyle = fresh.windowStyle;
        rt.lockStyle = fresh.lockStyle;
        rt.doorStyle = fresh.doorStyle;
        rt.targetCutawayPct = style === 1 ? 100 : 0;
        rt.frontDoorOpen = false;
        rt.lightsOn = true;
        rt.inspectZone = 'all';
        rt.quakeMagnitude = 0;
        rt.stormCategory = 0;
        rt.fireMode = 'none';
        rt.floodDepthM = 0;
        rt.roofDetached01 = 0;
        rt.seismicStormRetrofit = false;
        rt.solarBatteryInstalled = fresh.solarBatteryInstalled;
        rt.patioPergolaInstalled = fresh.patioPergolaInstalled;
        rt.atticLadderOpen = fresh.atticLadderOpen;
        rt.yardLandscapeInstalled = fresh.yardLandscapeInstalled;
        rt.upperFloorHeavyItems = [];
        rt.stressXrayEnabled = false;
        rt.heavyItemCounter = 0;
        stormRainLines.visible = false;
        if (floodWaterMesh.parent) root.remove(floodWaterMesh);
        roofOverloadGroup.position.set(0, 0, 0);
        roofOverloadGroup.rotation.set(0, 0, 0);
        syncArchitectureAndZones();
        syncFireVisibility();
        mats.emissive.emissiveIntensity = 1.85;
        applyStageVisibility();
        rt.lastEvent = 'Reset house to default Move-In Ready state';
        return { toast: rt.lastEvent };
      }
    },
    handlePointerHit: (hit) => {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur === doorPivotGroup) {
          rt.frontDoorOpen = !rt.frontDoorOpen;
          rt.lastEvent = rt.frontDoorOpen ? 'Front entry door swung open (78°)' : 'Front entry door closed';
          return { handled: true, toast: rt.lastEvent };
        }
        cur = cur.parent;
      }
    },
    handleKeyDown: (key) => {
      if (key.toLowerCase() === 'e') {
        rt.frontDoorOpen = !rt.frontDoorOpen;
        rt.lastEvent = rt.frontDoorOpen ? 'Entry door opened (78°)' : 'Entry door latched';
        return { handled: true, toast: rt.lastEvent };
      }
    },
  };

  const handle = finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (dt, _elapsed, explodeM) => {
      if (!baseBodyPos) {
        baseBodyPos = body.position.clone();
      }
      const safeDt = Math.min(0.1, Math.max(0.001, dt));
      rt.simTimeSec += safeDt;

      // Smooth exponential damping on front entry door & cutaway peel!
      const targetDoorRad = rt.frontDoorOpen ? 1.36 : 0;
      rt.currentDoorAngleRad = THREE.MathUtils.damp(rt.currentDoorAngleRad, targetDoorRad, 8.5, safeDt);
      doorPivotGroup.rotation.y = rt.currentDoorAngleRad;

      rt.currentCutawayPct = THREE.MathUtils.damp(rt.currentCutawayPct, rt.targetCutawayPct, 14.0, safeDt);
      if (!isCutaway) {
        const c01 = Math.max(0, Math.min(1, rt.currentCutawayPct / 100));
        cutawayGroup.visible = c01 < 0.52;
        cutawayGroup.position.set(c01 * 3.1, c01 * 2.2, 0);
        cutawayGroup.scale.setScalar(1);
        cutawayGroup.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.userData.ignoreCollider = c01 > 0.02;
          }
        });
      }

      // Live Seismic, Hurricane, Fire, Flood & Overload Roof-Panel Detachment Kinematics
      const effStage = Math.min(stage, rt.activeStage);
      const disaster = evaluateHouseDisasterTelemetry(
        effStage,
        rt.quakeMagnitude,
        rt.stormCategory,
        rt.seismicStormRetrofit,
        rt.lightsOn,
        {
          fireMode: rt.fireMode,
          floodDepthM: rt.floodDepthM,
          solarBatteryInstalled: rt.solarBatteryInstalled,
          simTimeSec: rt.simTimeSec,
          storyCount: rt.storyCount,
          wingMode: rt.wingMode,
          roomOverrides: rt.roomOverrides,
        },
      );

      // Overload detachable roof panel (>100% capacity peels/lifts upper roof deck; retrofit snaps it back!)
      rt.roofDetached01 = THREE.MathUtils.damp(
        rt.roofDetached01,
        disaster.targetRoofDetach01,
        5.5,
        safeDt,
      );
      if (rt.roofDetached01 > 0.004 && rt.activeFloorView === 'all') {
        const flutter = 0.045 * Math.sin(rt.simTimeSec * 13.5) * rt.roofDetached01;
        roofOverloadGroup.position.set(
          -rt.roofDetached01 * 0.44,
          rt.roofDetached01 * 0.62 + Math.abs(flutter) * 0.5,
          rt.roofDetached01 * 0.14,
        );
        roofOverloadGroup.rotation.set(
          -rt.roofDetached01 * 0.14,
          rt.roofDetached01 * 0.08,
          rt.roofDetached01 * 0.36 + flutter,
        );
      } else {
        roofOverloadGroup.position.set(0, 0, 0);
        roofOverloadGroup.rotation.set(0, 0, 0);
      }

      // Flood water surface swell & ripple
      if (rt.floodDepthM > 0) {
        if (!floodWaterMesh.parent) root.add(floodWaterMesh);
        const swell = rt.floodDepthM + 0.022 * Math.sin(rt.simTimeSec * 2.8);
        floodWaterMesh.scale.y = Math.max(0.05, swell);
        floodWaterMesh.position.set(0, swell * 0.5, 0.25);
      } else if (floodWaterMesh.parent) {
        root.remove(floodWaterMesh);
      }

      // Animated fire plume flicker
      if (rt.fireMode !== 'none') {
        syncFireVisibility();
        const fScaleY = 0.92 + 0.18 * Math.sin(rt.simTimeSec * 19.3) + 0.08 * Math.cos(rt.simTimeSec * 29.7);
        const fScaleXZ = 0.96 + 0.08 * Math.cos(rt.simTimeSec * 15.1);
        firePlumeGroup.scale.set(fScaleXZ, fScaleY, fScaleXZ);
        fireMat.emissiveIntensity = 1.25 + 0.45 * Math.sin(rt.simTimeSec * 23.0);
      } else if (firePlumeGroup.parent) {
        body.remove(firePlumeGroup);
      }

      let roofUpliftM = 0;
      if (rt.quakeMagnitude > 0 || rt.stormCategory > 0) {
        const kin = sampleDisasterKinematics(disaster, rt.simTimeSec);
        body.position.set(
          baseBodyPos.x + kin.groundDx,
          Math.max(0, baseBodyPos.y + kin.groundDy),
          baseBodyPos.z + kin.groundDz,
        );
        const swayZ = kin.rackingShearRad + kin.windLeanRad;
        const swayX = kin.rackingPitchRad;
        frameGroup.rotation.set(swayX, 0, swayZ);
        heavyLoadsGroup.rotation.set(swayX, 0, swayZ);
        shellGroup.rotation.set(swayX * 1.08, 0, swayZ * 1.08);
        solarBatteryGroup.rotation.set(swayX * 1.08, 0, swayZ * 1.08);
        mepGroup.rotation.set(swayX, 0, swayZ);
        finishGroup.rotation.set(swayX, 0, swayZ);
        roofUpliftM = kin.roofUpliftM;

        if (rt.stormCategory > 0) {
          stormRainLines.visible = true;
          const vx = kin.rainWindSlopeX;
          for (let i = 0; i < RAIN_COUNT; i++) {
            const s = rainSeeds[i];
            let py = s.y - kin.rainFallSpeedMps * safeDt;
            let px = s.x + kin.rainFallSpeedMps * vx * safeDt;
            if (py < 0.08) {
              py += 5.1;
              px -= 5.1 * vx * 0.45;
            }
            if (px > 4.8) px -= 9.6;
            if (px < -4.8) px += 9.6;
            s.x = px;
            s.y = py;
            const bIdx = i * 6;
            rainPositions[bIdx] = px;
            rainPositions[bIdx + 1] = py;
            rainPositions[bIdx + 2] = s.z;
            rainPositions[bIdx + 3] = px - s.len * vx;
            rainPositions[bIdx + 4] = py + s.len;
            rainPositions[bIdx + 5] = s.z - s.len * 0.14;
          }
          rainPosAttr.needsUpdate = true;
        } else {
          stormRainLines.visible = false;
        }
      } else {
        body.position.copy(baseBodyPos);
        frameGroup.rotation.set(0, 0, 0);
        heavyLoadsGroup.rotation.set(0, 0, 0);
        shellGroup.rotation.set(0, 0, 0);
        solarBatteryGroup.rotation.set(0, 0, 0);
        mepGroup.rotation.set(0, 0, 0);
        finishGroup.rotation.set(0, 0, 0);
        stormRainLines.visible = false;
      }

      // Real-time tributary load-bearing stud stress concentration glow & external upper-floor asset tracking
      const extChanged = scanExternalUpperLoads();
      if (extChanged || latestStudTelemetry.stressedStudCount > 0) {
        const pulse01 = 0.86 + 0.14 * Math.sin(rt.simTimeSec * 5.2);
        if (extChanged) {
          refreshStudStress(pulse01);
        } else {
          activeStudCollector.applyStressSamples(latestStudTelemetry.perStud, pulse01);
        }
      }

      // Utility Outage Brownout vs Solar + 13.5kWh Battery + 24kW Standby Gen Failover
      if (!rt.lightsOn) {
        mats.emissive.emissiveIntensity = 0.08;
      } else if (disaster.effectiveLightsPowered) {
        mats.emissive.emissiveIntensity = disaster.gridOnline
          ? 1.95
          : 1.84 + 0.12 * Math.sin(rt.simTimeSec * 8.5);
      } else {
        mats.emissive.emissiveIntensity =
          0.07 + (Math.sin(rt.simTimeSec * 21.0) > 0.9 ? 0.34 : 0);
      }

      frameGroup.position.y = explodeM * 0.35;
      heavyLoadsGroup.position.y = explodeM * 0.35;
      shellGroup.position.y = explodeM * 0.95 + roofUpliftM;
      solarBatteryGroup.position.y = explodeM * 1.15 + roofUpliftM;
      mepGroup.position.y = explodeM * 1.4;
      finishGroup.position.y = explodeM * 1.85;
    },
    true,
    interactiveBridge,
  );
  baseBodyPos = body.position.clone();

  // Attach grounded multi-floor & sloped-staircase WalkableZones for 1.70m VRM Avatar & First-Person Walkthrough!
  root.userData.walkableZones = buildMultiFloorWalkableZones(
    rt.storyCount,
    rt.wingMode,
    baseBodyPos.x,
    baseBodyPos.y,
    baseBodyPos.z,
  );

  const prevDispose = handle.dispose;
  handle.dispose = () => {
    prevDispose();
    while (dynamicArchGeos.length > 0) {
      dynamicArchGeos.pop()?.dispose();
    }
    studStressGlowMat.dispose();
    rainMat.dispose();
    floodMat.dispose();
    fireMat.dispose();
  };
  return handle;
}

/** Sub-Part 1: Concrete Slab Foundation & Rebar Footing Pad */
export function buildHouseFoundationSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_foundation_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const w = 3.2;
  const d = 2.6;
  b.addBox('masonry', '#989ea4', w, 0.16, d, 0, 0.08, 0);
  // Perimeter rebar cage & gravel sub-base cutaway strip
  b.addBox('masonry', '#77716a', w + 0.18, 0.06, d + 0.18, 0, 0.03, 0);
  for (let i = -3; i <= 3; i++) {
    b.addCylinder('metal', '#a35634', 0.012, 0.012, d - 0.12, 6, i * 0.44, 0.165, 0, Math.PI * 0.5, 0, 0);
  }
  for (let j = -2; j <= 2; j++) {
    b.addCylinder('metal', '#a35634', 0.012, 0.012, w - 0.12, 6, 0, 0.185, j * 0.48, 0, 0, Math.PI * 0.5);
  }
  for (const [bx, bz] of [
    [-1.4, -1.1],
    [0, -1.1],
    [1.4, -1.1],
    [-1.4, 1.1],
    [0, 1.1],
    [1.4, 1.1],
  ]) {
    b.addCylinder('metal', '#d0d6dc', 0.014, 0.014, 0.12, 8, bx, 0.22, bz);
  }
  b.flush(body, mats, dGeo, 'house_foundation');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('found_plug', 'foundation_slab_anchor', 'plug', 'Concrete Footing & J-Bolt Grid', 'ASTM C33 Slab & J-Bolt Grid', [0, 0.16, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('found_rebar_dowel', 'rebar_dowel_splice', 'receptacle', 'Foundation #4 Rebar Starter Dowels', 'ASTM A615 #4 Vertical Rebar Splice Grid', [0, 0.22, 0], [0, 1, 0], 'const_house_cmu_wall_v1'),
  ]);
}

/** Sub-Part 2: 8-ft Modular 2x4 Framed Stud Wall Panel */
export function buildHouseWallPanelSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const variant = Math.round(recipe.geometryParams.variant ?? 1); // 0=Solid, 1=Window, 2=Door
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_wall_panel_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  addFramedStudWall(
    b,
    0,
    0,
    0,
    HOUSE_DIMS.panelWidthM,
    HOUSE_DIMS.wallHeightM,
    0,
    variant === 1
      ? { kind: 'window', cx: 0, w: 1.02, h: 1.12, sillY: 0.9 }
      : variant === 2
        ? { kind: 'door', cx: 0, w: 0.92, h: 2.04 }
        : undefined,
  );
  // Half-sheet OSB sheathing peek on left edge to emphasize construction craft
  b.addBox('wood', '#b9935a', 0.42, HOUSE_DIMS.wallHeightM - 0.02, 0.015, -HOUSE_DIMS.panelWidthM * 0.5 + 0.21, HOUSE_DIMS.wallHeightM * 0.5, 0.055);
  b.flush(body, mats, dGeo, 'house_wall_panel');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('wall_plug', 'wall_framing_plate', 'plug', '2x4 Bottom Plate Snap Edge', 'IRC 2x4 @ 16" OC Stud Plate', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('wall_top_flange', 'roof_truss_bearing', 'flange', 'Double Top Plate Truss Bearing', 'Hurricane-Tie Timber Truss Rail', [0, HOUSE_DIMS.wallHeightM, 0], [0, 1, 0], 'const_house_roof_truss_v1'),
  ]);
}

/** Sub-Part 3: Fink W-Web Timber Roof Truss Module */
export function buildHouseRoofTrussSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const pitchIdx = Math.round(recipe.geometryParams.pitch ?? 0); // 0=6:12, 1=8:12 steep, 2=twin pair
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_roof_truss_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const span = 5.4;
  const rise = pitchIdx === 1 ? 1.85 : 1.38;
  if (pitchIdx === 2) {
    addTimberRoofTruss(b, 0, 0, -0.45, span, rise, '#cda46d', 0);
    addTimberRoofTruss(b, 0, 0, 0.45, span, rise, '#cda46d', 0);
    // Lateral purlin brace ties
    b.addBox('wood', '#b58d58', 0.06, 0.06, 0.92, -1.2, rise * 0.55, 0);
    b.addBox('wood', '#b58d58', 0.06, 0.06, 0.92, 1.2, rise * 0.55, 0);
  } else {
    addTimberRoofTruss(b, 0, 0, 0, span, rise, '#cda46d', 0);
  }
  b.flush(body, mats, dGeo, 'house_truss');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('truss_plug', 'roof_truss_bearing', 'plug', 'Truss Heel Hurricane-Tie Seat', 'Hurricane-Tie Timber Truss Rail', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('truss_roof_flange', 'roof_shingle_deck', 'flange', 'Top Chord Sheathing Plane', '6:12 Pitch Roofing Deck', [-1.2, rise * 0.55, 0], [0, 1, 0], 'const_roof_shingles_v1'),
  ]);
}

/** Sub-Part 4: Pressure-Treated Porch Deck, Joists & Railing Module */
export function buildHousePorchDeckSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const matStyle = Math.round(recipe.geometryParams.finish ?? 0); // 0=Cedar, 1=Grey Composite, 2=Covered
  const deckHex = matStyle === 1 ? '#7d858e' : '#a87143';
  const railHex = matStyle === 1 ? '#262b33' : '#f4f1eb';
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_porch_deck_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const w = 2.6;
  const d = 1.6;
  // Rim joists & 4 support posts
  b.addBox('wood', '#8c6943', w, 0.18, 0.05, 0, 0.16, -d * 0.5 + 0.025);
  b.addBox('wood', '#8c6943', w, 0.18, 0.05, 0, 0.16, d * 0.5 - 0.025);
  for (let j = 0; j < 5; j++) {
    b.addBox('wood', '#9a744b', 0.04, 0.16, d - 0.06, -w * 0.5 + 0.08 + j * 0.61, 0.16, 0);
  }
  for (let p = 0; p < 8; p++) {
    b.addBox('wood', deckHex, w + 0.04, 0.036, 0.175, 0, 0.27, -d * 0.5 + 0.10 + p * 0.20);
  }
  // Railing posts & balusters along left, right, front (leaving center stair entry!)
  for (const sx of [-1.22, 1.22]) {
    b.addBox('wood', railHex, 0.10, 1.05, 0.10, sx, 0.78, -d * 0.5 + 0.08);
    b.addBox('wood', railHex, 0.10, 1.05, 0.10, sx, 0.78, d * 0.5 - 0.08);
    b.addBox('wood', railHex, 0.08, 0.06, d - 0.14, sx, 1.24, 0);
    for (let k = -3; k <= 3; k++) {
      b.addBox('metal', '#2a2f38', 0.022, 0.88, 0.022, sx, 0.76, k * 0.20);
    }
  }
  if (matStyle === 2) {
    // Covered porch overhead beam posts
    for (const sx of [-1.22, 1.22]) {
      b.addBox('wood', railHex, 0.11, 1.25, 0.11, sx, 1.88, d * 0.5 - 0.08);
    }
    b.addBox('matte', '#39404a', w + 0.24, 0.08, d + 0.18, 0, 2.52, 0.04, 0.12, 0, 0);
  }
  b.flush(body, mats, dGeo, 'house_porch');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('porch_plug', 'deck_ledger_board', 'plug', 'Rear 2x8 Rim-Joist Ledger', 'Simpson 2x8 Exterior Ledger', [0, 0.18, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** Sub-Part 5: Stick-Built Interior Staircase (Oak Treads, 2x12 Notched Stringers & Floating Steel) */
export function buildHouseStairsSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Finished Oak & Iron Balusters, 1=2x12 Rough Stringers, 2=Modern Floating Monostringer
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_stairs_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const steps = 10;
  const stepRise = 0.205;
  const stepRun = 0.265;
  const stairW = 1.04;
  const totalRise = steps * stepRise;
  const totalRun = steps * stepRun;
  const startZ = totalRun * 0.5; // bottom step at +Z, climbing toward -Z

  // Helper to build a true notched 2x12 sawtooth stringer shape with flush level base at y = 0
  const makeStringerShape = () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    for (let i = 0; i < steps; i++) {
      const x0 = i * stepRun;
      const y0 = i * stepRise;
      if (i > 0) s.lineTo(x0, y0);
      s.lineTo(x0, y0 + stepRise);
      s.lineTo(x0 + stepRun, y0 + stepRise);
    }
    s.lineTo(totalRun, totalRise - 0.24);
    s.lineTo(0.28, 0);
    s.closePath();
    return s;
  };

  if (kind === 1) {
    // Rough-Framed 2x12 Notched SPF Stringers (3 stringers) + temporary OSB treads
    const strShape = makeStringerShape();
    for (const sx of [-stairW * 0.45, 0, stairW * 0.45]) {
      b.addExtrude('wood', '#d1aa76', strShape, 0.038, sx, 0, startZ, 0, Math.PI * 0.5, 0);
    }
    for (let i = 0; i < steps; i++) {
      const z = startZ - (i + 0.5) * stepRun;
      const y = (i + 1) * stepRise + 0.012;
      b.addBox('wood', i % 2 === 0 ? '#c49b62' : '#bc9358', stairW, 0.024, stepRun + 0.018, 0, y, z);
    }
    // Ledger header board at top landing
    b.addBox('wood', '#b58c56', stairW + 0.08, 0.24, 0.044, 0, totalRise - 0.12, -totalRun * 0.5 - 0.02);
  } else if (kind === 2) {
    // Modern Floating Black Steel Monostringer + Thick Walnut Treads + Glass Balustrade
    const slopeLen = Math.hypot(totalRun, totalRise);
    const slopeAng = Math.atan2(totalRise, totalRun);
    // Central tubular steel spine beam + floor/top anchor plates
    b.addBox('metal', '#1f242c', 0.16, 0.18, slopeLen, 0, totalRise * 0.5 - 0.06, 0, slopeAng, 0, 0);
    b.addBox('metal', '#2a3038', 0.34, 0.02, 0.32, 0, 0.01, startZ - 0.12);
    b.addBox('metal', '#2a3038', 0.34, 0.22, 0.025, 0, totalRise - 0.11, -totalRun * 0.5);
    for (let i = 0; i < steps; i++) {
      const z = startZ - (i + 0.5) * stepRun;
      const y = (i + 1) * stepRise;
      // Steel saddle cradle under each floating tread
      b.addBox('metal', '#2a3038', 0.42, 0.014, 0.18, 0, y - 0.032, z);
      b.addBox('metal', '#1f242c', 0.12, 0.07, 0.12, 0, y - 0.07, z);
      // Thick beveled dark walnut floating tread
      b.addBevelBox('wood', '#6d452a', stairW, 0.056, stepRun + 0.03, 0.006, 0, y, z);
    }
    // Sleek glass & matte black architectural railing on +X side
    const railX = stairW * 0.5 + 0.02;
    b.addBox('metal', '#1f242c', 0.045, 0.045, slopeLen + 0.12, railX, totalRise * 0.5 + 0.94, 0, slopeAng, 0, 0);
    for (const [pz, py] of [
      [startZ - 0.10, stepRise + 0.48],
      [0, totalRise * 0.5 + 0.48],
      [-totalRun * 0.5 + 0.10, totalRise + 0.44],
    ]) {
      b.addBox('metal', '#1f242c', 0.038, 0.94, 0.038, railX, py, pz);
    }
    b.addBox('glass', '#cde8f6', 0.014, 0.78, slopeLen - 0.12, railX, totalRise * 0.5 + 0.48, 0, slopeAng, 0, 0);
  } else {
    // Finished Craftsman Oak Staircase: Painted White Skirt Stringers, White Risers, Oak Treads, Newels & Iron Balusters!
    const strShape = makeStringerShape();
    for (const sx of [-stairW * 0.5 - 0.018, stairW * 0.5 + 0.018]) {
      b.addExtrude('matte', '#f4f2ec', strShape, 0.036, sx, 0, startZ, 0, Math.PI * 0.5, 0);
    }
    for (let i = 0; i < steps; i++) {
      const zFront = startZ - i * stepRun;
      const zMid = zFront - stepRun * 0.5;
      const yTop = (i + 1) * stepRise;
      // Crisp painted white riser board
      b.addBox('matte', '#f6f5f1', stairW, stepRise, 0.022, 0, yTop - stepRise * 0.5, zFront - 0.011);
      // Warm solid oak bullnose tread overhanging riser by 2.5cm
      b.addBevelBox('wood', '#b98954', stairW + 0.02, 0.034, stepRun + 0.032, 0.005, 0, yTop + 0.017, zMid + 0.012);
    }
    // Craftsman chamfered box newel posts (bottom & top), wrought-iron balusters & sloped oak handrail on +X side
    const railX = stairW * 0.5 - 0.03;
    const slopeLen = Math.hypot(totalRun, totalRise);
    const slopeAng = Math.atan2(totalRise, totalRun);
    // Starting newel post + pyramidal cap
    b.addBox('wood', '#9f6e3c', 0.11, 1.12, 0.11, railX, 0.56, startZ - 0.05);
    b.addBox('wood', '#8a5d30', 0.135, 0.038, 0.135, railX, 1.135, startZ - 0.05);
    // Landing newel post
    b.addBox('wood', '#9f6e3c', 0.11, 1.06, 0.11, railX, totalRise + 0.53, -totalRun * 0.5 + 0.05);
    b.addBox('wood', '#8a5d30', 0.135, 0.038, 0.135, railX, totalRise + 1.075, -totalRun * 0.5 + 0.05);
    // Sloped oak handrail connecting newels
    b.addBox('wood', '#9f6e3c', 0.068, 0.052, slopeLen + 0.06, railX, totalRise * 0.5 + 1.04, 0, slopeAng, 0, 0);
    // Satin-black square iron balusters (2 per tread!)
    for (let i = 1; i < steps; i++) {
      const bz = startZ - i * stepRun - 0.08;
      const treadY = (i + 1) * stepRise + 0.03;
      const railY = totalRise * (i / steps) + 1.02;
      const bh = Math.max(0.2, railY - treadY);
      b.addBox('metal', '#222830', 0.016, bh, 0.016, railX, treadY + bh * 0.5, bz);
      b.addBox('metal', '#2a3038', 0.032, 0.024, 0.032, railX, treadY + 0.012, bz); // cast iron shoe
    }
  }

  b.flush(body, mats, dGeo, 'house_stairs');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('stairs_plug', 'subfloor_joist_bay', 'plug', 'First-Floor Subfloor Base Anchor', '3/4" Tongue-and-Groove Deck', [0, 0, startZ - 0.1], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('stairs_top_flange', 'wall_framing_plate', 'flange', 'Upper Landing Rim-Joist Header', 'IRC 2x4 @ 16" OC Stud Plate', [0, totalRise, -totalRun * 0.5], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** Sub-Part 6: Masonry Stacked-Stone Hearth Fireplace, Cast-Iron Wood Stove & Linear Gas Fireplace */
export function buildHouseFireplaceSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Stacked-Stone Hearth, 1=Cast-Iron Wood Stove, 2=Linear Glass Gas Fireplace
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_fireplace_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 1) {
    // Freestanding Matte Cast-Iron Wood-Burning Parlour Stove on Slate Hearth Pad
    b.addBevelBox('masonry', '#47505a', 0.98, 0.048, 0.94, 0.008, 0, 0.024, 0);
    // 4 curved cast-iron cabriole legs
    for (const [lx, lz] of [[-0.26, -0.22], [0.26, -0.22], [-0.26, 0.22], [0.26, 0.22]]) {
      b.addBox('metal', '#20252d', 0.055, 0.18, 0.055, lx, 0.13, lz, lz > 0 ? -0.14 : 0.14, 0, lx > 0 ? 0.14 : -0.14);
    }
    // Firebox body with true arched/rectangular viewing window aperture!
    b.addBox('metal', '#1e232a', 0.62, 0.48, 0.48, 0, 0.44, -0.02);
    b.addBevelBox('metal', '#272d36', 0.68, 0.045, 0.54, 0.008, 0, 0.69, -0.02); // stepped stove top cooktop
    b.addBox('metal', '#272d36', 0.52, 0.03, 0.14, 0, 0.21, 0.27); // front ash lip fender
    // Cast-iron door frame around glowing fire + ceramic glass
    const doorGeo = makeWallWithHolesGeo(0.46, 0.32, 0.036, [{ cx: 0, cy: 0.16, w: 0.32, h: 0.20 }]);
    b.addGeo('metal', doorGeo, '#2a3038', new THREE.Matrix4().makeTranslation(0, 0.28, 0.235));
    b.addBox('glass', '#fed7aa', 0.31, 0.19, 0.012, 0, 0.44, 0.238);
    b.addCylinder('wood', '#6b4226', 0.036, 0.034, 0.32, 10, 0, 0.39, 0.08, 0, 0, Math.PI * 0.48);
    b.addBevelBox('emissive', '#ff7b29', 0.28, 0.07, 0.18, 0.014, 0, 0.35, 0.08);
    // Coiled spring brass door handle + 6" black double-wall stove flue pipe & damper key
    b.addCylinder('metal', '#d4a64a', 0.012, 0.012, 0.08, 10, 0.20, 0.44, 0.27);
    b.addCylinder('metal', '#1b2027', 0.078, 0.078, 1.18, 18, 0, 1.29, -0.06);
    b.addCylinder('metal', '#d4a64a', 0.008, 0.008, 0.18, 8, 0.06, 1.05, -0.06, 0, 0, Math.PI * 0.5);
  } else if (kind === 2) {
    // Modern Architectural 60" Linear Recessed Glass Gas Fireplace Wall
    b.addBox('masonry', '#374151', 1.76, 1.46, 0.42, 0, 0.73, 0);
    // True wide linear firebox cutout!
    const faceGeo = makeWallWithHolesGeo(1.82, 1.48, 0.08, [{ cx: 0, cy: 0.58, w: 1.34, h: 0.42 }]);
    b.addGeo('masonry', faceGeo, '#4b5563', new THREE.Matrix4().makeTranslation(0, 0, 0.21));
    b.addBox('metal', '#111827', 1.38, 0.46, 0.28, 0, 0.58, 0.05); // black reflective firebox interior
    b.addBevelBox('wood', '#8c5a32', 1.68, 0.075, 0.22, 0.008, 0, 1.04, 0.26); // floating walnut mantel
    // Crushed fire-glass ribbon burner & warm linear flame glow + tempered glass front
    for (let f = -5; f <= 5; f++) {
      b.addCone('emissive', f % 2 === 0 ? '#fb923c' : '#fde047', 0.036, 0.14 + (Math.abs(f) % 3) * 0.03, 8, f * 0.105, 0.46, 0.10);
    }
    b.addBox('emissive', '#f97316', 1.22, 0.025, 0.10, 0, 0.39, 0.10);
    b.addBox('glass', '#e0f2fe', 1.33, 0.41, 0.014, 0, 0.58, 0.23);
  } else {
    // Traditional Stacked-Stone Masonry Hearth Fireplace w/ True Recessed Firebox, Oak Mantel & Chimney Breast
    b.addBevelBox('masonry', '#9ca3af', 1.72, 0.12, 0.88, 0.01, 0, 0.06, 0.10); // raised hearthstone slab
    // Main masonry firebox surround with TRUE rectangular firebox aperture
    const surroundGeo = makeWallWithHolesGeo(1.56, 1.28, 0.56, [{ cx: 0, cy: 0.46, w: 0.88, h: 0.72 }]);
    b.addGeo('masonry', surroundGeo, '#7c828a', new THREE.Matrix4().makeTranslation(0, 0.12, -0.06));
    // Firebrick rear/side liner inside the hole + cast-iron grate + split oak logs + glowing embers!
    b.addBox('masonry', '#4b362c', 0.90, 0.76, 0.10, 0, 0.50, -0.30);
    b.addBox('metal', '#1f242c', 0.64, 0.04, 0.30, 0, 0.18, -0.08);
    for (const gx of [-0.24, -0.08, 0.08, 0.24]) {
      b.addBox('metal', '#1f242c', 0.022, 0.09, 0.32, gx, 0.22, -0.08);
    }
    b.addCylinder('wood', '#6e4528', 0.055, 0.05, 0.54, 10, 0, 0.27, -0.08, 0, 0.08, Math.PI * 0.5);
    b.addCylinder('wood', '#5a371f', 0.048, 0.045, 0.48, 10, 0.02, 0.34, -0.05, 0, -0.16, Math.PI * 0.48);
    b.addBevelBox('emissive', '#ff7b29', 0.52, 0.065, 0.22, 0.016, 0, 0.20, -0.08);
    // Heavy hand-hewn oak mantel beam & corbel brackets + upper stone chimney breast + flue collar
    b.addBevelBox('wood', '#7c4e29', 1.74, 0.11, 0.28, 0.01, 0, 1.44, 0.22);
    b.addBox('wood', '#694020', 0.11, 0.16, 0.20, -0.62, 1.32, 0.22);
    b.addBox('wood', '#694020', 0.11, 0.16, 0.20, 0.62, 1.32, 0.22);
    b.addBox('masonry', '#6e747c', 1.16, 0.96, 0.46, 0, 1.96, -0.11);
    b.addCylinder('metal', '#2a3038', 0.11, 0.11, 0.14, 16, 0, 2.50, -0.11);
  }

  b.flush(body, mats, dGeo, 'house_fireplace');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('fireplace_slab_plug', 'foundation_slab_anchor', 'plug', 'Masonry Hearth Footing Pad', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('fireplace_wall_flange', 'wall_framing_plate', 'flange', 'Chimney Chase Framing Tie', 'IRC 2x4 @ 16" OC Stud Plate', [0, 1.2, -0.32], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** Sub-Part 7: Modular 1-Car Attached Garage Bay Wing (Exposes `door_rough_opening` for 8×7 Garage Door!) */
export function buildHouseGarageBaySubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Finished Sided & Shingled 1-Car Garage Wing, 1=Open 2x4 Stick-Framed Garage Bay
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_garage_bay_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const gw = 3.66; // 12 ft wide single-bay garage
  const gd = 5.2; // matches HOUSE_DIMS.slabDepthM (17 ft)
  const slabH = HOUSE_DIMS.slabHeightM;
  const wallH = HOUSE_DIMS.wallHeightM;
  const rise = 1.08;
  const wt = HOUSE_DIMS.wallThicknessM;

  // Poured concrete garage floor slab with sloped driveway apron lip
  b.addBox('masonry', '#989ea4', gw + 0.14, slabH, gd + 0.14, 0, slabH * 0.5, 0);
  b.addBox('masonry', '#8a9096', HOUSE_DIMS.garageW + 0.12, slabH * 0.55, 0.28, 0, slabH * 0.275, gd * 0.5 + 0.18);

  // 2x4 @ 16" OC Stick Framing: Front 8x7 Garage Portal w/ Double 2x12 LVL Header, Rear Window Wall & Outer Side Wall
  addFramedStudWall(b, 0, slabH, gd * 0.5 - 0.07, gw - 0.08, wallH, 0, {
    kind: 'door',
    cx: 0,
    w: HOUSE_DIMS.garageW + 0.04,
    h: HOUSE_DIMS.garageH + 0.02,
  });
  // Heavy laminated LVL garage door header beam
  b.addBox('wood', '#b8884e', HOUSE_DIMS.garageW + 0.32, 0.22, 0.10, 0, slabH + HOUSE_DIMS.garageH + 0.13, gd * 0.5 - 0.07);
  addFramedStudWall(b, 0, slabH, -gd * 0.5 + 0.07, gw - 0.08, wallH, 0, {
    kind: 'window',
    cx: 0,
    w: 1.18,
    h: 0.96,
    sillY: 1.08,
  });
  addFramedStudWall(b, gw * 0.5 - 0.07, slabH, 0, gd - 0.16, wallH, -Math.PI * 0.5, {
    kind: 'window',
    cx: 0,
    w: 1.18,
    h: 0.96,
    sillY: 1.08,
  });
  // 5 Fink W-web timber garage roof trusses + 16" OC gable end stud framing
  for (let i = 0; i < 5; i++) {
    const tz = -gd * 0.5 + 0.18 + (i / 4) * (gd - 0.36);
    addTimberRoofTruss(b, 0, slabH + wallH, tz, gw + 0.06, rise, '#cda46d', 0.28);
  }
  addGableEndStudFraming(b, 0, slabH + wallH, -gd * 0.5 + 0.14, gw + 0.06, rise);
  addGableEndStudFraming(b, 0, slabH + wallH, gd * 0.5 - 0.14, gw + 0.06, rise);

  if (kind === 0) {
    // Finished Clapboard Siding, White Trim Jambs around 8x7 Garage Opening, Windows & Shingled Gable Roof!
    const sidingHex = '#e5e0d5';
    const trimHex = '#f8f6f2';
    const roofHex = '#3a3f47';

    const frontGeo = makeWallWithHolesGeo(gw, wallH, wt, [
      { cx: 0, cy: HOUSE_DIMS.garageH * 0.5, w: HOUSE_DIMS.garageW, h: HOUSE_DIMS.garageH },
    ]);
    b.addGeo('matte', frontGeo, sidingHex, new THREE.Matrix4().makeTranslation(0, slabH, gd * 0.5 - wt * 0.5));
    // Crisp white garage portal casing jambs & overhead lintel trim + Twin coach sconces
    b.addBox('matte', trimHex, HOUSE_DIMS.garageW + 0.22, 0.11, 0.06, 0, slabH + HOUSE_DIMS.garageH + 0.055, gd * 0.5 + 0.015);
    for (const sx of [-1, 1]) {
      b.addBox('matte', trimHex, 0.10, HOUSE_DIMS.garageH, 0.06, sx * (HOUSE_DIMS.garageW * 0.5 + 0.05), slabH + HOUSE_DIMS.garageH * 0.5, gd * 0.5 + 0.015);
      // Warm exterior garage coach sconce
      const lx = sx * (HOUSE_DIMS.garageW * 0.5 + 0.32);
      b.addBox('metal', '#1f242c', 0.11, 0.18, 0.11, lx, slabH + 1.72, gd * 0.5 + 0.06);
      b.addBox('emissive', '#ffe9a8', 0.075, 0.12, 0.075, lx, slabH + 1.72, gd * 0.5 + 0.07);
    }

    const backGeo = makeWallWithHolesGeo(gw, wallH, wt, [{ cx: 0, cy: 1.56, w: 1.18, h: 0.96 }]);
    b.addGeo('matte', backGeo, sidingHex, new THREE.Matrix4().makeTranslation(0, slabH, -gd * 0.5 + wt * 0.5));
    b.addBox('glass', '#9fd0ec', 1.12, 0.90, 0.02, 0, slabH + 1.56, -gd * 0.5 + wt * 0.5);

    const sideGeo = makeWallWithHolesGeo(gd, wallH, wt, [{ cx: 0, cy: 1.56, w: 1.18, h: 0.96 }]);
    const sMat = new THREE.Matrix4().makeRotationY(-Math.PI * 0.5).setPosition(gw * 0.5 - wt * 0.5, slabH, 0);
    b.addGeo('matte', sideGeo, sidingHex, sMat);
    b.addBox('glass', '#9fd0ec', 0.02, 0.90, 1.12, gw * 0.5 - wt * 0.5, slabH + 1.56, 0);

    // Gable triangles & shingled roof slopes
    const gable = new THREE.Shape();
    gable.moveTo(-gw * 0.5, 0);
    gable.lineTo(gw * 0.5, 0);
    gable.lineTo(0, rise);
    gable.closePath();
    b.addExtrude('matte', sidingHex, gable, wt, 0, slabH + wallH, gd * 0.5 - wt * 0.5);
    b.addExtrude('matte', sidingHex, gable, wt, 0, slabH + wallH, -gd * 0.5 + wt * 0.5);

    const halfSpan = gw * 0.5 + 0.34;
    const slopeLen = Math.hypot(halfSpan, rise + 0.14);
    const pitch = Math.atan2(rise, gw * 0.5);
    const roofMidY = slabH + wallH + rise * 0.5 + 0.06;
    b.addBox('matte', roofHex, slopeLen, 0.085, gd + 0.56, -halfSpan * 0.48, roofMidY, 0, 0, 0, pitch);
    b.addBox('matte', roofHex, slopeLen, 0.085, gd + 0.56, halfSpan * 0.48, roofMidY, 0, 0, 0, -pitch);
    b.addBox('metal', '#545d68', 0.24, 0.08, gd + 0.58, 0, slabH + wallH + rise + 0.10, 0);
  }

  b.flush(body, mats, dGeo, 'house_garage_bay');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('garage_house_tie', 'wall_framing_plate', 'plug', 'House Side-Wall Framing Tie', 'IRC 2x4 @ 16" OC Stud Plate', [-gw * 0.5, slabH, 0], [-1, 0, 0], 'const_house_kit_v1'),
    makeSocket('garage_slab_tie', 'foundation_slab_anchor', 'plug', 'Garage Slab Dowel Joint', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('garage_door_opening_sock', 'door_rough_opening', 'receptacle', '8×7 Overhead Garage Door Portal', '36"×80" Pre-Hung Jamb Rough-In', [0, slabH + HOUSE_DIMS.garageH * 0.5, gd * 0.5 - 0.06], [0, 0, 1], 'const_garage_door_v1'),
  ]);
}
