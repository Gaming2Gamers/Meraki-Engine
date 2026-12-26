import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

/**
 * 33. Home Depot Storm, Seismic & Standby Power Department (`const_storm_seismic_retro_v1`)
 *   - kind = 0: 24kW Whole-Home Standby Generator & 200A NEMA-3R Automatic Transfer Switch on Hurricane Pad
 *   - kind = 1: Simpson HD3B Seismic Hold-Down, 5/8" Anchor Rod & H2.5AZ Hurricane Truss Strap Cutaway
 *   - kind = 2: Cat-5 Corrugated Aluminum Hurricane Window Storm Shutters & Doorway Flood Barrier Kit
 */
export function buildStormSeismicRetroAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_storm_seismic_retro_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 1) {
    // Simpson HD3B Seismic Hold-Down & H2.5AZ Hurricane Truss Strap Structural Framing Cutaway
    const baseW = 1.04;
    const baseD = 0.56;
    // Poured concrete stem-wall footing block + chamfered sill ledge
    b.addBox('masonry', '#949aa1', baseW, 0.22, baseD, 0, 0.11, 0);
    b.addBox('masonry', '#7d838a', baseW + 0.08, 0.05, baseD + 0.08, 0, 0.025, 0);

    // Pressure-treated 2x6 borate green-tinted sill plate + 3"x3" heavy seismic plate washers
    b.addBox('wood', '#8e9870', 0.94, 0.042, 0.14, 0, 0.241, 0);
    for (const ax of [-0.34, 0.34]) {
      b.addBox('metal', '#b9c2cc', 0.076, 0.012, 0.076, ax, 0.268, 0);
      b.addCylinder('metal', '#9aa3ad', 0.011, 0.011, 0.09, 10, ax, 0.295, 0);
      b.addCylinder('metal', '#dce3ea', 0.020, 0.020, 0.022, 6, ax, 0.285, 0);
    }

    // Double 2x4 corner post + 2 intermediate studs + double top plate
    const wallH = 1.18;
    for (const sx of [-0.42, -0.38, -0.02, 0.38]) {
      b.addBox('wood', '#d7b37f', 0.038, wallH, 0.092, sx, 0.262 + wallH * 0.5, 0);
    }
    // Double top plates
    b.addBox('wood', '#c89e68', 0.96, 0.038, 0.096, 0, 0.262 + wallH + 0.019, 0);
    b.addBox('wood', '#d4aa74', 0.96, 0.038, 0.096, 0, 0.262 + wallH + 0.057, 0);

    // Partial green ZIP OSB shear-wall corner gusset cutaway on right half
    b.addBox('wood', '#4b7c47', 0.48, 0.78, 0.016, 0.21, 0.68, -0.056);
    b.addBox('matte', '#181d24', 0.038, 0.78, 0.018, -0.02, 0.68, -0.057); // ZIP seam flashing tape

    // Heavy Galvanized Simpson HD3B Seismic Hold-Down Bracket bolted to double corner stud + 5/8" anchor rod!
    const hdX = -0.335;
    b.addBox('metal', '#c4cdd6', 0.010, 0.36, 0.078, hdX - 0.02, 0.50, 0.008); // vertical flange against stud
    b.addBox('metal', '#b8c1cb', 0.076, 0.014, 0.078, hdX + 0.018, 0.335, 0.008); // horizontal seat plate
    // Dual triangular gusset ribs
    for (const gz of [-0.028, 0.042]) {
      b.addBox('metal', '#aeb8c2', 0.056, 0.22, 0.008, hdX + 0.01, 0.45, gz, 0, 0, -0.22);
    }
    // 5/8" high-strength threaded anchor rod passing from concrete footing up through hold-down seat + hex nut
    b.addCylinder('metal', '#96a0aa', 0.009, 0.009, 0.36, 10, hdX + 0.024, 0.28, 0.008);
    b.addCylinder('metal', '#e2e8f0', 0.018, 0.018, 0.022, 6, hdX + 0.024, 0.355, 0.008);
    // 6 SDS structural hex-head lag screws into double stud
    for (let s = 0; s < 5; s++) {
      b.addCylinder(
        'metal',
        '#d4a64a',
        0.008,
        0.008,
        0.018,
        6,
        hdX - 0.012,
        0.38 + s * 0.058,
        0.008,
        0,
        0,
        Math.PI * 0.5,
      );
    }

    // Two pitched 2x6 rafters + Galvanized Simpson H2.5AZ Hurricane Twist Ties locking rafters to top plates!
    const topY = 0.262 + wallH + 0.076;
    for (const rx of [-0.26, 0.22]) {
      b.addBox('wood', '#cfa36b', 0.040, 0.138, 0.68, rx, topY + 0.13, 0.02, -0.42, 0, 0);
      // H2.5AZ Hurricane Twist Strap bridging double top plate to rafter cheek
      b.addBox('metal', '#cfd7df', 0.036, 0.12, 0.008, rx + 0.024, topY - 0.03, 0.050);
      b.addBox('metal', '#c4cdd6', 0.008, 0.14, 0.042, rx + 0.024, topY + 0.075, 0.032, -0.38, 0, 0);
      // Simpson LSTA24 flat strap tie across top-to-stud joint
      b.addBox('metal', '#c2cbd4', 0.034, 0.26, 0.006, rx, topY - 0.11, 0.050);
    }

    sockets.push(
      makeSocket('retro_stud_plug', 'wall_framing_plate', 'plug', 'Seismic Hold-Down Stud Tie', 'Simpson HD3B / IRC Braced Wall', [0, 0.24, 0], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('retro_truss_plug', 'roof_truss_bearing', 'plug', 'H2.5AZ Hurricane Truss Tie', 'ASCE 7 Uplift Connector', [0, topY, 0], [0, 1, 0], 'const_house_roof_truss_v1'),
    );
    vrmAnchors.push({
      id: 'seismic_cutaway_inspect',
      role: 'interact_point',
      label: 'Inspect HD3B Hold-Down & H2.5AZ Strap',
      position: [0, 0.95, 0.58],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    });
  } else if (kind === 2) {
    // Cat-5 Corrugated Galvanized Hurricane Window Storm Shutters & Doorway Flood Barrier Kit
    const sw = 1.28;
    const sh = 1.32;
    // Upper & lower heavy extruded aluminum F/H-track headers
    b.addBox('metal', '#cfd6de', sw + 0.08, 0.055, 0.068, 0, sh + 0.16, -0.08);
    b.addBox('metal', '#cfd6de', sw + 0.08, 0.055, 0.068, 0, 0.19, -0.08);
    // 5 interlocking corrugated trapezoidal storm panels + 1 clear Lexan daylight storm panel in center!
    const panelCount = 5;
    const panW = sw / panelCount;
    for (let p = 0; p < panelCount; p++) {
      const px = -sw * 0.5 + panW * (p + 0.5);
      const isClearCenter = p === 2;
      const matKey = isClearCenter ? 'glass' : 'metal';
      const col = isClearCenter ? '#bae6fd' : p % 2 === 0 ? '#bfc8d2' : '#aeb8c2';
      b.addBox(matKey, col, panW * 0.44, sh - 0.02, 0.014, px - panW * 0.24, 0.19 + sh * 0.5, -0.095);
      b.addBox(matKey, col, panW * 0.44, sh - 0.02, 0.014, px + panW * 0.24, 0.19 + sh * 0.5, -0.065);
      b.addBox(matKey, col, panW * 0.26, sh - 0.02, 0.032, px, 0.19 + sh * 0.5, -0.080, 0, 0.52, 0);
      // Stainless wing-nut washer studs along top & bottom tracks
      b.addCylinder('metal', '#f8fafc', 0.012, 0.012, 0.028, 8, px, sh + 0.16, -0.04, Math.PI * 0.5, 0, 0);
      b.addBox('metal', '#e2e8f0', 0.034, 0.010, 0.008, px, sh + 0.16, -0.024);
      b.addCylinder('metal', '#f8fafc', 0.012, 0.012, 0.028, 8, px, 0.19, -0.04, Math.PI * 0.5, 0, 0);
      b.addBox('metal', '#e2e8f0', 0.034, 0.010, 0.008, px, 0.19, -0.024);
    }
    // HVHZ Miami-Dade impact certification badge plate
    b.addBox('matte', '#f97316', 0.18, 0.055, 0.012, -0.44, 0.88, -0.048);

    // Foreground: Quick-Lock Aluminum/EPDM Doorway Flood Dam Barrier + 2 Woven Flood Sandbags
    b.addBox('metal', '#222830', 1.08, 0.28, 0.048, 0, 0.14, 0.18);
    b.addBox('matte', '#eab308', 1.04, 0.042, 0.054, 0, 0.265, 0.18); // high-vis yellow flood crest seal
    b.addBox('matte', '#111827', 1.10, 0.028, 0.085, 0, 0.014, 0.18); // EPDM bottom compression gasket
    for (const sx of [-0.52, 0.52]) {
      b.addBox('metal', '#94a3b8', 0.052, 0.30, 0.072, sx, 0.15, 0.18); // jamb compression clamp posts
      b.addBox('matte', '#dc2626', 0.07, 0.024, 0.03, sx, 0.31, 0.18); // cam lock handles
    }
    // Two woven polypropylene emergency sandbags in front
    b.addBevelBox('matte', '#c8b28a', 0.44, 0.11, 0.24, 0.03, -0.26, 0.055, 0.35, 0, 0.08, 0);
    b.addBevelBox('matte', '#bfa77e', 0.44, 0.11, 0.24, 0.03, 0.24, 0.055, 0.34, 0, -0.06, 0);

    sockets.push(
      makeSocket('shutter_win_plug', 'window_rough_opening', 'plug', 'Cat-5 Window Storm Header Track', 'HVHZ DP-65 Storm Panel Mount', [0, 0.85, -0.11], [0, 0, -1], 'const_house_kit_v1'),
      makeSocket('flood_door_plug', 'door_rough_opening', 'plug', 'Doorway Flood Barrier Sill Clamp', '36-in Jamb Flood Seal', [0, 0.14, 0.18], [0, 0, -1], 'const_entry_door_v1'),
    );
  } else {
    // kind = 0: 24kW Air-Cooled Whole-Home Standby Generator & 200A NEMA-3R Automatic Transfer Switch
    const padW = 1.32;
    const padD = 0.82;
    // Precast hurricane-rated concrete equipment pad + 4 vibration isolator feet
    b.addBox('masonry', '#989ea4', padW, 0.085, padD, -0.12, 0.0425, 0);
    b.addBox('masonry', '#7f868e', padW + 0.06, 0.025, padD + 0.06, -0.12, 0.0125, 0);

    const gw = 1.18;
    const gh = 0.74;
    const gd = 0.64;
    const gx = -0.14;
    // Dark charcoal steel base skid frame
    b.addBox('matte', '#1e242c', gw + 0.02, 0.065, gd + 0.02, gx, 0.115, 0);
    // Main acoustic bisque/tan powder-coated steel body + hinged clamshell top canopy
    b.addBevelBox('matte', '#d8d2c5', gw, gh - 0.14, gd, 0.022, gx, 0.145 + (gh - 0.14) * 0.5, 0);
    b.addBevelBox('matte', '#e4dfd4', gw + 0.02, 0.13, gd + 0.02, 0.024, gx, 0.145 + gh - 0.06, 0);
    // Dark charcoal accent beltline, recessed key latches & front brand badge
    b.addBox('matte', '#222830', gw + 0.012, 0.032, gd + 0.012, gx, 0.68, 0);
    b.addBox('matte', '#f97316', 0.24, 0.065, 0.014, gx, 0.52, gd * 0.5 + 0.008);
    b.addBox('metal', '#cbd2d9', 0.045, 0.045, 0.016, gx - 0.36, 0.62, gd * 0.5 + 0.008);
    b.addBox('metal', '#cbd2d9', 0.045, 0.045, 0.016, gx + 0.36, 0.62, gd * 0.5 + 0.008);
    // Right-side LED Ready/Auto status bar (green ready indicator!)
    b.addBox('matte', '#181d24', 0.022, 0.09, 0.16, gx + gw * 0.5 + 0.006, 0.64, 0.12);
    b.addBox('emissive', '#22c55e', 0.024, 0.028, 0.11, gx + gw * 0.5 + 0.009, 0.64, 0.12);

    // Left intake & right exhaust acoustic louver grilles
    for (const side of [-1, 1]) {
      const lx = gx + side * (gw * 0.5 + 0.005);
      b.addBox('matte', '#242a33', 0.014, 0.38, 0.40, lx, 0.42, -0.04);
      for (let lv = 0; lv < 7; lv++) {
        b.addBox('metal', '#525b66', 0.020, 0.018, 0.36, lx + side * 0.004, 0.27 + lv * 0.05, -0.04, 0, 0, side * 0.32);
      }
    }

    // Companion Unistrut Pedestal Frame holding the 200A NEMA-3R Automatic Transfer Switch (ATS) + Whip & Gas Flex!
    const tx = 0.72;
    for (const pz of [-0.16, 0.16]) {
      b.addBox('metal', '#7e8791', 0.042, 1.24, 0.042, tx + 0.08, 0.62, pz);
      b.addBox('metal', '#5f6770', 0.12, 0.016, 0.12, tx + 0.08, 0.008, pz);
    }
    b.addBox('metal', '#8d96a0', 0.03, 0.045, 0.42, tx + 0.06, 1.08, 0);
    b.addBox('metal', '#8d96a0', 0.03, 0.045, 0.42, tx + 0.06, 0.62, 0);
    // 200A NEMA-3R Outdoor ATS Enclosure w/ rain-hood drip shield & lockable disconnect lever
    b.addBevelBox('metal', '#8b949e', 0.16, 0.56, 0.38, 0.008, tx - 0.02, 0.88, 0);
    b.addBox('metal', '#9aa3ad', 0.19, 0.03, 0.41, tx - 0.02, 1.165, 0); // NEMA-3R rain hood
    b.addBox('matte', '#dc2626', 0.03, 0.12, 0.032, tx - 0.02, 0.92, 0.20, 0.25, 0, 0); // 200A service disconnect throw
    b.addBox('emissive', '#22c55e', 0.024, 0.024, 0.014, tx - 0.102, 1.04, 0);

    // Liquid-tight electrical conduit + yellow/stainless natural gas flex whip connecting Generator <-> ATS
    b.addTube(
      'matte',
      '#4b5563',
      [
        [gx + gw * 0.5, 0.26, 0.14],
        [gx + gw * 0.5 + 0.16, 0.22, 0.14],
        [tx - 0.02, 0.34, 0.10],
        [tx - 0.02, 0.60, 0.08],
      ],
      0.018,
      18,
      8,
    );
    // Brass shutoff cock + corrugated yellow gas flex line
    b.addCylinder('metal', '#d4a64a', 0.022, 0.022, 0.18, 10, gx - gw * 0.5 - 0.09, 0.18, -0.16);
    b.addBox('matte', '#eab308', 0.07, 0.016, 0.024, gx - gw * 0.5 - 0.09, 0.28, -0.16);
    b.addTube(
      'matte',
      '#eab308',
      [
        [gx - gw * 0.5 - 0.09, 0.24, -0.16],
        [gx - gw * 0.5 - 0.06, 0.32, -0.04],
        [gx - gw * 0.5 + 0.02, 0.30, 0.04],
      ],
      0.014,
      14,
      8,
    );

    sockets.push(
      makeSocket('gen_pad_plug', 'foundation_slab_anchor', 'plug', 'Hurricane Generator Concrete Pad', '150-MPH Pad Anchor Grid', [gx, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('gen_ats_plug', 'electrical_service_wall', 'plug', '200A Automatic Transfer Switch Feeder', 'NEC 702 Whole-Home ATS', [tx + 0.08, 0.88, 0], [1, 0, 0], 'elec_service_panel_200a_v1'),
    );
    vrmAnchors.push({
      id: 'gen_ats_inspect',
      role: 'interact_point',
      label: 'Operate 24kW Standby Generator & 200A ATS',
      position: [0.1, 0.85, 0.72],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    });
  }

  b.flush(body, mats, dGeo, 'const_storm_seismic_retro');
  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

/**
 * 34. Home Depot Solar PV, Home Battery & EV Charging Aisle (`const_solar_ev_station_v1`)
 *   - kind = 0: Dual 420W Bifacial Monocrystalline Rooftop Solar PV Array on Tilted Racking w/ Microinverter
 *   - kind = 1: 11.4kW Hybrid Solar Inverter & 13.5 kWh LiFePO4 Wall-Mount Home Backup Battery
 *   - kind = 2: 48A Level-2 Wi-Fi Smart EV Wall Charger Pedestal w/ Coiled Cable & Holstered NACS/J1772 Wand
 */
export function buildSolarEvStationAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_solar_ev_station_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 1) {
    // 11.4kW Hybrid Solar String Inverter & 13.5 kWh LiFePO4 Home Backup Battery Wall Suite
    // Floor-standing mounting plinth + heavy steel wall channel backboard
    b.addBox('metal', '#1f242c', 1.18, 0.05, 0.36, 0, 0.025, 0);
    b.addBox('matte', '#2a313b', 1.12, 1.48, 0.045, 0, 0.76, -0.10);

    // Left: 13.5 kWh Sculpted LiFePO4 Home Backup Battery (`0.64m W × 1.12m H × 0.16m D`)
    const bx = -0.22;
    b.addBevelBox('matte', '#f4f6f8', 0.64, 1.12, 0.16, 0.022, bx, 0.64, 0.01);
    b.addBox('metal', '#1e242c', 0.65, 1.06, 0.12, bx, 0.64, -0.01); // dark aluminum heatsink side frame
    // Signature vertical glowing emerald state-of-charge (SOC) light bar on right bezel!
    b.addBox('emissive', '#10b981', 0.018, 0.86, 0.018, bx + 0.27, 0.64, 0.092);
    b.addBox('matte', '#0f172a', 0.16, 0.042, 0.012, bx - 0.16, 1.06, 0.092);

    // Right: 11.4kW Hybrid Split-Phase Solar Inverter + Rotary PV Rapid-Shutdown Disconnect + EMT Conduits
    const ix = 0.34;
    b.addBevelBox('matte', '#e5e9ef', 0.36, 0.54, 0.17, 0.016, ix, 1.08, 0.01);
    // Dark OLED telemetry display + solar flow LEDs
    b.addBox('matte', '#0f172a', 0.18, 0.11, 0.014, ix, 1.14, 0.098);
    b.addBox('emissive', '#38bdf8', 0.12, 0.018, 0.016, ix, 1.14, 0.100);
    // Lower black AC/DC wiring box & red-on-yellow rotary DC PV rapid-shutdown switch
    b.addBox('matte', '#1e242c', 0.34, 0.22, 0.15, ix, 0.70, 0.005);
    b.addCylinder('matte', '#facc15', 0.038, 0.038, 0.022, 16, ix, 0.70, 0.088, Math.PI * 0.5, 0, 0);
    b.addBox('matte', '#dc2626', 0.018, 0.058, 0.026, ix, 0.70, 0.102);

    // Dual galvanized EMT conduits connecting Battery <-> Inverter <-> 200A Panel
    b.addCylinder('metal', '#aeb7c2', 0.018, 0.018, 0.48, 10, ix - 0.08, 0.36, 0.01);
    b.addCylinder('metal', '#aeb7c2', 0.018, 0.018, 0.48, 10, ix + 0.08, 0.36, 0.01);
    b.addTube(
      'metal',
      '#aeb7c2',
      [
        [bx + 0.18, 0.14, 0.01],
        [bx + 0.28, 0.10, 0.01],
        [ix - 0.08, 0.12, 0.01],
      ],
      0.018,
      12,
      8,
    );

    sockets.push(
      makeSocket('solar_batt_wall_plug', 'electrical_service_wall', 'plug', '13.5kWh Battery & Hybrid Inverter Bus', '240V Split-Phase Solar Backfeed', [0, 0.78, -0.12], [0, 0, -1], 'elec_service_panel_200a_v1'),
    );
    vrmAnchors.push({
      id: 'solar_inverter_inspect',
      role: 'interact_point',
      label: 'Inspect Hybrid Solar Inverter & 13.5kWh LFP Battery',
      position: [0, 0.95, 0.65],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    });
  } else if (kind === 2) {
    // 48A Level-2 Wi-Fi Smart EV Wall Charger on Architectural Steel Pedestal w/ Coiled Cable & NACS/J1772 Wand
    b.addBox('metal', '#1e242c', 0.36, 0.032, 0.36, 0, 0.016, 0);
    for (const [ax, az] of [
      [-0.14, -0.14],
      [0.14, -0.14],
      [-0.14, 0.14],
      [0.14, 0.14],
    ]) {
      b.addCylinder('metal', '#cbd2d9', 0.011, 0.011, 0.035, 8, ax, 0.036, az);
    }
    // Vertical rectangular powder-coated pedestal column
    b.addBox('metal', '#28303a', 0.16, 1.34, 0.11, 0, 0.70, -0.04);

    // Sculpted Obsidian & Tempered-Glass 48A Smart EVSE Head Unit
    b.addBevelBox('matte', '#151a21', 0.28, 0.42, 0.12, 0.022, 0, 1.08, 0.04);
    b.addBevelBox('glass', '#bae6fd', 0.24, 0.38, 0.018, 0.014, 0, 1.08, 0.104);
    // Glowing electric-cyan charging pulse bar
    b.addBox('emissive', '#06b6d4', 0.018, 0.24, 0.016, 0, 1.11, 0.108);

    // Integrated aluminum J-hook cable saddle + 4 smooth hanging coils of 25-ft cold-flex EV cable!
    b.addBox('metal', '#94a3b8', 0.10, 0.055, 0.095, 0, 0.79, 0.05);
    for (let loop = 0; loop < 4; loop++) {
      const zOff = 0.042 + loop * 0.017;
      const rLoop = 0.155 + (loop % 2) * 0.008;
      b.addTorus('matte', '#111827', rLoop, 0.013, 8, 24, 0, 0.64, zOff);
    }

    // Center angled NACS / J1772 holster dock + ergonomic charging wand handle!
    b.addCylinder('metal', '#334155', 0.034, 0.038, 0.075, 14, 0, 0.94, 0.12, 0.45, 0, 0);
    b.addCylinder('matte', '#1f2937', 0.024, 0.026, 0.16, 12, 0, 0.89, 0.175, 0.82, 0, 0);
    b.addCylinder('metal', '#e2e8f0', 0.017, 0.017, 0.05, 12, 0, 0.95, 0.125, 0.45, 0, 0);
    // Cable lead from bottom of EVSE to wand
    b.addTube(
      'matte',
      '#111827',
      [
        [-0.06, 0.86, 0.04],
        [-0.14, 0.56, 0.11],
        [0.0, 0.46, 0.16],
        [0.08, 0.68, 0.19],
        [0.0, 0.83, 0.21],
      ],
      0.013,
      20,
      8,
    );

    sockets.push(
      makeSocket('ev_pedestal_plug', 'foundation_slab_anchor', 'plug', 'EV Charger Pedestal Base Plate', '4-Bolt Garage/Driveway Pad', [0, 0, 0], [0, -1, 0], 'const_house_foundation_v1'),
      makeSocket('ev_circuit_plug', 'electrical_service_wall', 'plug', '240V 60A Dedicated EV Feeder', 'NEC 625 Continuous Load Circuit', [0, 0.75, -0.10], [0, 0, -1], 'elec_service_panel_200a_v1'),
    );
    vrmAnchors.push({
      id: 'ev_wand_grip',
      role: 'hand_grip_r',
      label: 'Grip Level-2 EV Charging Wand',
      position: [0, 0.89, 0.18],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('hand_grip_r'),
    });
  } else {
    // kind = 0: Dual 420W Bifacial Monocrystalline Rooftop Solar PV Array on Tilted Unirac Racking (24° tilt)
    const tilt = 0.42; // ~24 deg
    const arrW = 2.14; // 2 panels side-by-side (1.04m each + mid-clamp gap)
    const panH = 1.68;

    // 4 Flashed hurricane-rated aluminum L-feet & Unirac black anodized mounting legs
    for (const lx of [-0.78, 0.78]) {
      // Front low foot & rear A-frame tilt strut tucked cleanly beneath rear rail
      b.addBox('metal', '#94a3b8', 0.09, 0.016, 0.14, lx, 0.008, 0.56);
      b.addBox('metal', '#222830', 0.042, 0.16, 0.042, lx, 0.088, 0.56);
      b.addBox('metal', '#94a3b8', 0.09, 0.016, 0.14, lx, 0.008, -0.56);
      b.addBox('metal', '#222830', 0.042, 0.58, 0.042, lx, 0.298, -0.56);
      // Diagonal wind brace strut beneath racking rails
      b.addBox('metal', '#334155', 0.030, 0.030, 1.14, lx, 0.19, 0, -0.22, 0, 0);
    }

    // Two full-width black-anodized extruded aluminum roof rails
    const midY = 0.46;
    for (const rOff of [-0.44, 0.44]) {
      const ry = midY - Math.sin(tilt) * rOff - 0.038;
      const rz = Math.cos(tilt) * rOff;
      b.addBox('metal', '#1e242c', arrW + 0.14, 0.042, 0.042, 0, ry, rz, tilt, 0, 0);
    }

    // Rear-mounted Enphase-style 240V AC Microinverter + Weatherproof PV Junction Combiner Box (tucked under backsheet)
    const underRearY = midY - Math.sin(tilt) * -0.36 - 0.055;
    const underRearZ = Math.cos(tilt) * -0.36 - 0.02;
    b.addBox('metal', '#9aa3ad', 0.22, 0.032, 0.16, -0.35, underRearY, underRearZ, tilt, 0, 0);
    b.addBox('matte', '#1e242c', 0.16, 0.048, 0.14, 0.35, underRearY - 0.008, underRearZ, tilt, 0, 0);

    // Two 420W All-Black Bifacial Monocrystalline N-Type PV Panels!
    for (const px of [-0.535, 0.535]) {
      const pw = 1.03;
      // Black-anodized 35mm aluminum perimeter frame
      b.addBox('metal', '#181d24', pw, 0.038, panH, px, midY, 0, tilt, 0, 0);
      // White/backsheet inner bed + deep midnight-indigo monocrystalline silicon cell matrix
      b.addBox('matte', '#0f1e38', pw - 0.048, 0.012, panH - 0.048, px, midY + 0.017 * Math.cos(tilt), 0.017 * Math.sin(tilt), tilt, 0, 0);
      // Crisp silver busbar grid lines (6 cell columns x 10 half-cut cell rows)
      for (let col = -2; col <= 2; col++) {
        b.addBox(
          'metal',
          '#cbd5e1',
          0.004,
          0.004,
          panH - 0.07,
          px + col * 0.165,
          midY + 0.023 * Math.cos(tilt),
          0.023 * Math.sin(tilt),
          tilt,
          0,
          0,
        );
      }
      for (let row = -4; row <= 4; row++) {
        const localZ = row * 0.165;
        const wy = midY - Math.sin(tilt) * localZ + 0.023 * Math.cos(tilt);
        const wz = Math.cos(tilt) * localZ + 0.023 * Math.sin(tilt);
        b.addBox('metal', '#94a3b8', pw - 0.07, 0.004, 0.004, px, wy, wz, tilt, 0, 0);
      }
      // Tempered anti-reflective solar glass laminate top sheet
      b.addBox(
        'glass',
        '#bae6fd',
        pw - 0.044,
        0.006,
        panH - 0.044,
        px,
        midY + 0.025 * Math.cos(tilt),
        0.025 * Math.sin(tilt),
        tilt,
        0,
        0,
      );
    }
    // Stainless mid-clamps & end-clamps locking panels to rails
    for (const rOff of [-0.44, 0.44]) {
      const ry = midY - Math.sin(tilt) * rOff + 0.022;
      const rz = Math.cos(tilt) * rOff;
      for (const cx of [-1.06, 0, 1.06]) {
        b.addBox('metal', '#cbd5e1', 0.028, 0.024, 0.04, cx, ry, rz, tilt, 0, 0);
      }
    }

    sockets.push(
      makeSocket('solar_roof_plug', 'roof_shingle_deck', 'plug', 'Flashed L-Foot Roof Racking Mount', '140-MPH Rooftop PV Rail System', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('solar_ac_plug', 'electrical_service_wall', 'plug', '240V Microinverter Trunk Feeder', 'NEC 690 Rapid-Shutdown AC Bus', [0, 0.48, -0.56], [0, 0, -1], 'elec_service_panel_200a_v1'),
    );
  }

  b.flush(body, mats, dGeo, 'const_solar_ev_station');
  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

/**
 * 35. Home Depot Smart Home, Security, Fire/CO & Seismic Shutoff Aisle (`const_smart_home_security_v1`)
 *   - kind = 0: Smart Thermostat, 2K Video Doorbell & Touchscreen Wi-Fi Smart Deadbolt Display Wall
 *   - kind = 1: 10-Year Smoke/CO Voice Alarm & Motorized Brass Ultrasonic/Seismic Main Water Shutoff Valve
 *   - kind = 2: 4K 8-Channel PoE Security NVR Recorder, IR Bullet Cameras & Articulated PTZ Dome
 */
export function buildSmartHomeSecurityAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_smart_home_security_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 1) {
    // 10-Year Photoelectric Smoke/CO Alarms + Forged Brass Motorized Seismic/Leak Main Water Shutoff Manifold
    b.addBox('wood', '#28303b', 0.78, 0.045, 0.44, 0, 0.0225, 0);
    b.addBox('matte', '#eceff3', 0.74, 0.82, 0.045, 0, 0.45, -0.14);

    // Right side: 3/4" Type-L Copper Main Water Riser + Forged Brass Motorized Seismic/Ultrasonic Valve!
    const vx = 0.18;
    b.addCylinder('metal', '#c87d55', 0.016, 0.016, 0.74, 12, vx, 0.42, 0.02); // vertical 3/4" copper main
    // Brass union hex nuts + forged brass valve body
    b.addCylinder('metal', '#d4a64a', 0.028, 0.028, 0.028, 6, vx, 0.31, 0.02);
    b.addCylinder('metal', '#d4a64a', 0.028, 0.028, 0.028, 6, vx, 0.53, 0.02);
    b.addCylinder('metal', '#c99738', 0.032, 0.032, 0.18, 14, vx, 0.42, 0.02);
    // Smart Ultrasonic + USGS 0.15g Seismic Motorized Actuator Head mounted forward on valve stem
    b.addBevelBox('matte', '#f8fafc', 0.13, 0.16, 0.12, 0.014, vx, 0.42, 0.10);
    b.addBox('matte', '#0284c7', 0.132, 0.032, 0.122, vx, 0.47, 0.10);
    b.addBox('emissive', '#22c55e', 0.045, 0.014, 0.012, vx, 0.42, 0.162);
    // Analog pressure gauge above valve
    b.addCylinder('metal', '#cbd5e1', 0.038, 0.038, 0.024, 18, vx + 0.08, 0.62, 0.04, Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#ffffff', 0.032, 0.032, 0.026, 18, vx + 0.08, 0.62, 0.042, Math.PI * 0.5, 0, 0);
    b.addBox('metal', '#d4a64a', 0.07, 0.018, 0.018, vx + 0.04, 0.62, 0.02);

    // Left side: Dual 10-Year Sealed Photoelectric Smoke & Carbon Monoxide Smart Voice Alarms + Floor Puck Leak Sensor
    for (const [ay, labelCol] of [
      [0.64, '#22c55e'],
      [0.34, '#38bdf8'],
    ] as const) {
      const ax = -0.18;
      b.addCylinder('matte', '#f8fafc', 0.074, 0.078, 0.038, 24, ax, ay, -0.095, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#cbd5e1', 0.056, 0.056, 0.042, 24, ax, ay, -0.092, Math.PI * 0.5, 0, 0); // stainless mesh bug/smoke screen
      b.addCylinder('matte', '#ffffff', 0.042, 0.042, 0.046, 20, ax, ay, -0.088, Math.PI * 0.5, 0, 0); // test/hush center button
      b.addTorus('emissive', labelCol, 0.046, 0.004, 8, 24, ax, ay, -0.068);
    }
    // Braided remote floor water-leak puck sensor resting on plinth
    b.addCylinder('matte', '#f8fafc', 0.044, 0.046, 0.022, 18, -0.16, 0.056, 0.09);
    b.addBox('emissive', '#38bdf8', 0.026, 0.008, 0.026, -0.16, 0.068, 0.09);

    sockets.push(
      makeSocket('smart_shutoff_plumb', 'plumbing_wet_wall', 'plug', '3/4-in Motorized Main Water Shutoff', 'USGS Seismic & Leak Auto-Valve', [vx, 0.42, 0.02], [0, -1, 0], 'const_plumbing_pipes_v1'),
      makeSocket('smart_alarm_elec', 'electrical_service_wall', 'plug', '120V Interconnected Smoke/CO Bus', 'UL-217 Hardwire + Battery Backup', [-0.18, 0.64, -0.16], [0, 0, -1], 'const_elec_roughin_v1'),
    );
  } else if (kind === 2) {
    // 4K 8-Channel PoE Security NVR Recorder + 2 Outdoor IR Bullet Cameras + Articulated PTZ Dome
    b.addBox('matte', '#1e242c', 0.84, 0.04, 0.48, 0, 0.02, 0);
    // 1U Brushed Dark-Steel 8-Channel 4K PoE NVR Chassis on lower shelf
    b.addBevelBox('metal', '#222830', 0.44, 0.068, 0.32, 0.006, -0.14, 0.075, 0.04);
    b.addBox('matte', '#0f172a', 0.42, 0.048, 0.012, -0.14, 0.075, 0.202);
    b.addBox('emissive', '#22c55e', 0.018, 0.010, 0.014, -0.30, 0.075, 0.204);
    b.addBox('emissive', '#38bdf8', 0.065, 0.010, 0.014, -0.22, 0.075, 0.204);

    // Rear riser display frame holding the outdoor IP66 cameras
    b.addBox('matte', '#e2e6ec', 0.78, 0.72, 0.048, 0, 0.40, -0.14);

    // Two 4K Color-Night-Vision Outdoor PoE Bullet Cameras on 3-Axis Ball Mounts
    for (const [cx, yaw] of [
      [-0.22, 0.22],
      [0.04, -0.14],
    ] as const) {
      const cy = 0.56;
      b.addCylinder('metal', '#f8fafc', 0.042, 0.046, 0.024, 16, cx, cy, -0.105, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#cbd5e1', 0.016, 0.016, 0.075, 10, cx, cy, -0.06, Math.PI * 0.5, 0, 0);
      // Camera barrel + weather sunshield hood + black optical bezel + sapphire glass lens
      b.addCylinder('matte', '#f8fafc', 0.038, 0.038, 0.16, 18, cx, cy, 0.03, Math.PI * 0.5 + 0.12, 0, yaw);
      b.addBox('matte', '#f1f5f9', 0.084, 0.012, 0.17, cx, cy + 0.04, 0.035, 0.12, -yaw, 0);
      b.addCylinder('matte', '#0f172a', 0.034, 0.034, 0.014, 18, cx - Math.sin(yaw) * 0.08, cy - 0.01, 0.11, Math.PI * 0.5 + 0.12, 0, yaw);
      b.addCylinder('glass', '#bae6fd', 0.018, 0.018, 0.016, 16, cx - Math.sin(yaw) * 0.082, cy - 0.01, 0.114, Math.PI * 0.5 + 0.12, 0, yaw);
    }

    // Right side: Gooseneck Wall-Arm Vandal-Resistant Smoked-Glass PTZ Security Dome Camera
    const dx = 0.27;
    const dy = 0.56;
    b.addBox('metal', '#f8fafc', 0.08, 0.11, 0.028, dx, dy, -0.105);
    b.addTube(
      'metal',
      '#e2e8f0',
      [
        [dx, dy, -0.09],
        [dx, dy + 0.04, 0.04],
        [dx, dy - 0.02, 0.09],
      ],
      0.018,
      12,
      10,
    );
    b.addCylinder('matte', '#f8fafc', 0.068, 0.072, 0.055, 20, dx, dy - 0.05, 0.09);
    b.addLathe(
      'glass',
      '#334155',
      [
        [0.001, -0.062],
        [0.042, -0.052],
        [0.058, -0.026],
        [0.062, 0.0],
      ],
      20,
      dx,
      dy - 0.076,
      0.09,
    );
    // Blue Cat6 PoE patch coil beside NVR
    b.addTorus('matte', '#2563eb', 0.085, 0.010, 8, 22, 0.24, 0.05, 0.07, Math.PI * 0.5, 0, 0);

    sockets.push(
      makeSocket('poe_nvr_elec', 'electrical_service_wall', 'plug', '4K PoE NVR & Cat6 Security Trunk', 'IEEE 802.3af PoE Camera Bus', [0, 0.40, -0.16], [0, 0, -1], 'const_elec_roughin_v1'),
    );
  } else {
    // kind = 0: Smart Home Control Wall (Glass-Dial Thermostat + 2K Video Doorbell + Touchscreen Smart Deadbolt)
    b.addBox('wood', '#242a33', 0.88, 0.042, 0.34, 0, 0.021, 0);
    // Framed drywall & Craftsman wood door-jamb cutaway kiosk (`0.84m W × 1.12m H`)
    b.addBox('matte', '#eae6df', 0.54, 1.10, 0.075, -0.14, 0.59, -0.02);
    // Simulated mahogany door edge stile on right side for the Touchscreen Smart Deadbolt!
    b.addBox('wood', '#7c4427', 0.28, 1.10, 0.056, 0.27, 0.59, -0.02);
    b.addBox('matte', '#f8f6f2', 0.055, 1.12, 0.095, 0.13, 0.59, -0.02); // white Craftsman door casing trim

    // 1. Machined Brushed-Steel & Obsidian Glass-Dial Smart HVAC Thermostat (72°F glowing ring!)
    const tx = -0.20;
    const ty = 0.78;
    b.addCylinder('matte', '#f8fafc', 0.068, 0.068, 0.012, 24, tx, ty, 0.022, Math.PI * 0.5, 0, 0); // trim plate
    b.addCylinder('metal', '#cbd5e1', 0.048, 0.050, 0.028, 24, tx, ty, 0.036, Math.PI * 0.5, 0, 0); // rotary stainless bezel
    b.addCylinder('matte', '#090d16', 0.043, 0.043, 0.030, 24, tx, ty, 0.038, Math.PI * 0.5, 0, 0); // black glass face
    b.addTorus('emissive', '#38bdf8', 0.032, 0.0035, 8, 24, tx, ty, 0.054); // cool-mode halo
    b.addCylinder('glass', '#e0f2fe', 0.044, 0.044, 0.005, 24, tx, ty, 0.054, Math.PI * 0.5, 0, 0);

    // 2. 2K HDR Wired/Battery Video Doorbell on Door Casing Trim
    const bx = 0.13;
    const by = 0.66;
    b.addBevelBox('matte', '#181d24', 0.048, 0.128, 0.028, 0.008, bx, by, 0.042);
    b.addCylinder('glass', '#38bdf8', 0.013, 0.013, 0.008, 16, bx, by + 0.032, 0.057, Math.PI * 0.5, 0, 0); // wide-angle camera lens
    b.addTorus('emissive', '#38bdf8', 0.013, 0.003, 8, 20, bx, by - 0.028, 0.057); // glowing chime button ring

    // 3. ANSI Grade-1 Touchscreen Wi-Fi Smart Deadbolt + Brushed Brass Lever on Mahogany Door Stile!
    const lx = 0.28;
    const ly = 0.62;
    b.addBevelBox('metal', '#222830', 0.072, 0.165, 0.026, 0.008, lx, ly + 0.12, 0.022);
    b.addBox('matte', '#090d16', 0.056, 0.095, 0.008, lx, ly + 0.135, 0.036); // capacitive glass keypad
    b.addBox('emissive', '#f8fafc', 0.040, 0.055, 0.004, lx, ly + 0.135, 0.039); // backlit keypad digits glow
    b.addCylinder('metal', '#d4a64a', 0.016, 0.016, 0.018, 14, lx, ly + 0.07, 0.036, Math.PI * 0.5, 0, 0); // keyway cylinder
    // Extended hardened steel 1" deadbolt throw on door edge + lower passage lever
    b.addBox('metal', '#dce3ea', 0.032, 0.026, 0.018, 0.418, ly + 0.10, -0.02);
    b.addCylinder('metal', '#d4a64a', 0.030, 0.030, 0.016, 16, lx, ly - 0.07, 0.016, Math.PI * 0.5, 0, 0);
    b.addBox('metal', '#e2bb63', 0.11, 0.020, 0.022, lx - 0.035, ly - 0.07, 0.045);

    // 4. Compact White Matter / Thread Whole-Home Chime Hub plugged into lower GFCI wall outlet
    b.addBox('matte', '#f8fafc', 0.078, 0.122, 0.012, tx, 0.34, 0.022);
    b.addBevelBox('matte', '#ffffff', 0.068, 0.068, 0.032, 0.010, tx, 0.34, 0.040);
    b.addBox('emissive', '#10b981', 0.024, 0.006, 0.006, tx, 0.34, 0.057);

    sockets.push(
      makeSocket('smart_therm_elec', 'electrical_service_wall', 'plug', '24VAC Thermostat & Matter Hub Bus', '24VAC R/C/W/Y Heat-Pump Control', [tx, ty, -0.06], [0, 0, -1], 'const_hvac_unit_v1'),
      makeSocket('smart_lock_door', 'door_rough_opening', 'plug', 'ANSI Grade-1 Smart Deadbolt Bore', '2-1/8 in Cross-Bore Smart Lock', [lx, ly + 0.10, -0.05], [0, 0, -1], 'const_entry_door_v1'),
    );
    vrmAnchors.push({
      id: 'smart_thermostat_touch',
      role: 'interact_point',
      label: 'Dial Smart Thermostat & Touchscreen Deadbolt',
      position: [0, 0.78, 0.54],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    });
  }

  b.flush(body, mats, dGeo, 'const_smart_home_security');
  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

/**
 * 36. Home Depot Garden Center, Raised Planters & Patio Pergola Aisle (`const_garden_patio_center_v1`)
 *   - kind = 0: 4ft×2ft Dovetail Cedar Raised Garden Planter Bed w/ Lattice Trellis & Heirloom Tomato Plants
 *   - kind = 1: 10ft×8ft Western Red Cedar Patio Pergola w/ Galvanized Post Bases & 2700K Edison String Lights
 *   - kind = 2: Rolling Galvanized Garden Center Nursery Cart w/ Potted Evergreen Shrubs, Terracotta Pots & Mulch
 */
export function buildGardenPatioCenterAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_garden_patio_center_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 1) {
    // 10ft × 8ft (2.6m × 2.1m studio footprint) Western Red Cedar Patio Pergola w/ Simpson Post Bases & Edison String Lights
    const pw = 2.46;
    const pd = 1.96;
    const ph = 2.28;
    const cedar = '#a86840';
    const cedarLight = '#bd794d';

    // 4 6x6 Western Red Cedar Posts anchored in matte-black galvanized Simpson ABU66 post bases!
    for (const [px, pz] of [
      [-pw * 0.5, -pd * 0.5],
      [pw * 0.5, -pd * 0.5],
      [-pw * 0.5, pd * 0.5],
      [pw * 0.5, pd * 0.5],
    ]) {
      // Concrete pier footing pad + matte-black powder-coated steel post base + hex bolts
      b.addBox('masonry', '#8f959c', 0.26, 0.06, 0.26, px, 0.03, pz);
      b.addBox('metal', '#1f242c', 0.165, 0.16, 0.165, px, 0.14, pz);
      b.addCylinder('metal', '#cbd5e1', 0.012, 0.012, 0.185, 8, px, 0.15, pz, 0, 0, Math.PI * 0.5);
      // 6x6 Cedar vertical post
      b.addBox('wood', cedar, 0.14, ph - 0.06, 0.14, px, 0.06 + (ph - 0.06) * 0.5, pz);
      // Diagonal 4x4 knee braces along X and Z
      const sx = px < 0 ? 1 : -1;
      const sz = pz < 0 ? 1 : -1;
      b.addBox('wood', cedarLight, 0.52, 0.085, 0.085, px + sx * 0.22, ph - 0.30, pz, 0, 0, sx * 0.76);
      b.addBox('wood', cedarLight, 0.085, 0.085, 0.52, px, ph - 0.30, pz + sz * 0.22, -sz * 0.76, 0, 0);
    }

    // Double 2x8 Carrying Header Beams along front (+Z) and back (-Z) with notched overhang tails
    for (const bz of [-pd * 0.5, pd * 0.5]) {
      for (const zOff of [-0.088, 0.088]) {
        b.addBox('wood', cedarLight, pw + 0.64, 0.175, 0.042, 0, ph - 0.04, bz + zOff);
      }
    }

    // 7 Notched 2x6 Main Rafters spanning front-to-back (+Z/-Z) + 7 Top Shade Purlin Slats along X
    for (let r = 0; r < 7; r++) {
      const rx = -pw * 0.5 - 0.12 + (r / 6) * (pw + 0.24);
      b.addBox('wood', cedar, 0.042, 0.14, pd + 0.58, rx, ph + 0.09, 0);
    }
    for (let s = 0; s < 7; s++) {
      const sz = -pd * 0.5 - 0.10 + (s / 6) * (pd + 0.20);
      b.addBox('wood', cedarLight, pw + 0.56, 0.038, 0.045, 0, ph + 0.178, sz);
    }

    // Warm 2700K Cafe Edison String Lights draped across two catenary spans under the rafters!
    for (const lz of [-0.45, 0.45]) {
      const pts: Array<[number, number, number]> = [];
      for (let k = 0; k <= 8; k++) {
        const u = k / 8;
        const x = -pw * 0.48 + u * pw * 0.96;
        const sag = Math.sin(u * Math.PI) * 0.16;
        pts.push([x, ph - 0.06 - sag, lz]);
        if (k > 0 && k < 8) {
          b.addCylinder('matte', '#181d24', 0.012, 0.010, 0.032, 8, x, ph - 0.075 - sag, lz);
          b.addLathe(
            'emissive',
            '#ffe39e',
            [
              [0.001, -0.048],
              [0.020, -0.034],
              [0.022, -0.014],
              [0.010, 0.0],
            ],
            12,
            x,
            ph - 0.09 - sag,
            lz,
          );
        }
      }
      b.addTube('matte', '#181d24', pts, 0.0045, 24, 6);
    }

    sockets.push(
      makeSocket('pergola_pad_plug', 'foundation_slab_anchor', 'plug', 'Simpson ABU66 Post Anchor Grid', 'Patio Slab / Footing Anchor', [0, 0, 0], [0, -1, 0], 'const_house_foundation_v1'),
      makeSocket('pergola_deck_plug', 'deck_ledger_board', 'plug', 'Patio Pergola Deck Rim Tie', 'Exterior Porch / Patio Mate', [0, 0.08, -pd * 0.5], [0, 0, -1], 'const_house_porch_deck_v1'),
    );
    vrmAnchors.push({
      id: 'pergola_patio_stand',
      role: 'look_target',
      label: 'Under Cedar Pergola Canopy',
      position: [0, 1.55, 0],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('look_target'),
    });
  } else if (kind === 2) {
    // Rolling Hot-Dip Galvanized Garden Center Nursery Cart loaded w/ Potted Shrubs, Terracotta Pots & Mulch Bags
    const cw = 1.24;
    const cd = 0.68;
    // 4 Heavy swivel pneumatic nursery casters + galvanized tubular base chassis
    for (const [wx, wz] of [
      [-cw * 0.44, -cd * 0.40],
      [cw * 0.44, -cd * 0.40],
      [-cw * 0.44, cd * 0.40],
      [cw * 0.44, cd * 0.40],
    ]) {
      b.addCylinder('matte', '#1e242c', 0.075, 0.075, 0.044, 16, wx, 0.075, wz, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#cbd5e1', 0.036, 0.036, 0.048, 12, wx, 0.075, wz, Math.PI * 0.5, 0, 0);
      b.addBox('metal', '#9aa3ad', 0.045, 0.09, 0.065, wx, 0.135, wz);
      // Corner upright galvanized posts
      b.addCylinder('metal', '#b8c1cb', 0.016, 0.016, 1.02, 10, wx, 0.69, wz);
    }
    // Lower deck & upper nursery shelf trays + arched push handle on left
    for (const sy of [0.19, 0.74]) {
      b.addBox('metal', '#aeb8c2', cw, 0.042, cd, 0, sy, 0);
      b.addBox('metal', '#8d96a0', cw - 0.04, 0.014, cd - 0.04, 0, sy - 0.012, 0);
    }
    b.addTube(
      'metal',
      '#b8c1cb',
      [
        [-cw * 0.44, 0.92, -cd * 0.40],
        [-cw * 0.56, 0.98, -cd * 0.34],
        [-cw * 0.56, 0.98, cd * 0.34],
        [-cw * 0.44, 0.92, cd * 0.40],
      ],
      0.015,
      16,
      8,
    );

    // Lower Deck: Stacked 2-Cu.Ft. Red Cedar Mulch & Organic Potting Mix Bags + Nested Terracotta Pots!
    for (let layer = 0; layer < 2; layer++) {
      for (const bx of [-0.28, 0.18]) {
        const isSoil = (layer + (bx > 0 ? 1 : 0)) % 2 === 0;
        b.addBevelBox(
          'matte',
          isSoil ? '#166534' : '#9a3412',
          0.42,
          0.11,
          0.52,
          0.028,
          bx - 0.06,
          0.265 + layer * 0.11,
          0,
          0,
          (layer - 0.5) * 0.05,
          0,
        );
        b.addBox('matte', '#fef08a', 0.22, 0.012, 0.24, bx - 0.06, 0.322 + layer * 0.11, 0);
      }
    }
    // Nested Lathe-Turned Fired Clay Terracotta Planters on right side of lower deck
    for (let stack = 0; stack < 3; stack++) {
      b.addLathe(
        'masonry',
        '#c2633e',
        [
          [0.001, 0],
          [0.075, 0],
          [0.105, 0.16],
          [0.116, 0.165],
          [0.116, 0.195],
          [0.098, 0.195],
          [0.070, 0.015],
        ],
        18,
        0.46,
        0.21 + stack * 0.055,
        0.06,
      );
    }

    // Upper Shelf: 4 Potted Evergreen Boxwood & Flowering Nursery Shrubs + Classic Galvanized Watering Can!
    const plantSpots: Array<[number, number, string, string]> = [
      [-0.36, -0.14, '#c2633e', '#15803d'],
      [-0.36, 0.16, '#1f2937', '#166534'],
      [0.02, -0.14, '#c2633e', '#16a34a'],
      [0.02, 0.16, '#1f2937', '#15803d'],
    ];
    plantSpots.forEach(([px, pz, potHex, leafHex], idx) => {
      b.addLathe(
        'matte',
        potHex,
        [
          [0.001, 0],
          [0.072, 0],
          [0.098, 0.17],
          [0.106, 0.19],
          [0.092, 0.19],
        ],
        16,
        px,
        0.76,
        pz,
      );
      b.addCylinder('masonry', '#3b281c', 0.088, 0.088, 0.02, 14, px, 0.935, pz);
      // Multi-lobe organic shrub crown (varied deterministic offsets via hash01)
      for (let c = 0; c < 5; c++) {
        const ang = (c / 5) * Math.PI * 2 + hash01(idx * 11 + c, recipe.seed) * 0.5;
        const rad = c === 0 ? 0 : 0.048;
        const lx = px + Math.cos(ang) * rad;
        const lz = pz + Math.sin(ang) * rad;
        const ly = 1.04 + (c === 0 ? 0.055 : 0) + hash01(c + 3, recipe.seed) * 0.025;
        b.addLathe(
          'matte',
          c % 2 === 0 ? leafHex : '#22c55e',
          [
            [0.002, -0.075],
            [0.064, -0.04],
            [0.076, 0.01],
            [0.052, 0.06],
            [0.002, 0.08],
          ],
          14,
          lx,
          ly,
          lz,
        );
      }
      if (idx === 2) {
        // Marigold / geranium blooms
        for (const [fx, fz] of [
          [-0.03, 0.03],
          [0.04, -0.02],
          [0.0, 0.04],
        ]) {
          b.addCylinder('matte', '#f97316', 0.018, 0.014, 0.018, 10, px + fx, 1.15, pz + fz);
        }
      }
    });

    // Classic Hot-Dip Galvanized Steel Watering Can w/ Brass Rose Spout on right end of upper shelf
    const wx = 0.40;
    b.addCylinder('metal', '#bfc8d2', 0.085, 0.092, 0.21, 18, wx, 0.865, 0.02);
    b.addTube(
      'metal',
      '#bfc8d2',
      [
        [wx, 0.81, -0.06],
        [wx, 0.94, -0.18],
        [wx, 1.03, -0.24],
      ],
      0.014,
      12,
      8,
    );
    b.addCone('metal', '#d4a64a', 0.034, 0.042, 14, wx, 1.045, -0.255, -0.85, 0, 0);
    b.addTorus('metal', '#aeb8c2', 0.075, 0.010, 8, 18, wx, 0.95, 0.05, 0, Math.PI * 0.5, 0);

    sockets.push(
      makeSocket('nursery_cart_plug', 'deck_ledger_board', 'plug', 'Garden Center Nursery Cart Bay', 'Patio / Porch Landscaping Mate', [0, 0, 0], [0, -1, 0], 'const_house_porch_deck_v1'),
    );
    vrmAnchors.push({
      id: 'nursery_cart_grip',
      role: 'hand_grip_l',
      label: 'Push Galvanized Garden Nursery Cart',
      position: [-cw * 0.56, 0.98, 0],
      rotationEuler: [0, Math.PI * 0.5, 0],
      kinematicConstraint: getDefaultKinematicConstraint('hand_grip_l'),
    });
  } else {
    // kind = 0: 4ft × 2ft (1.24m × 0.64m) Elevated Dovetail Western Red Cedar Raised Planter Bed w/ Lattice Trellis & Heirloom Tomatoes!
    const bw = 1.24;
    const bd = 0.64;
    const cedar = '#ad6c42';
    const cedarTrim = '#965a34';

    // 4 Corner 4x4 Cedar Legs (front legs 0.80m, rear trellis posts 1.56m!) + Lower Cedar Slat Tool Shelf
    for (const [lx, lz, isRear] of [
      [-bw * 0.5, -bd * 0.5, true],
      [bw * 0.5, -bd * 0.5, true],
      [-bw * 0.5, bd * 0.5, false],
      [bw * 0.5, bd * 0.5, false],
    ] as const) {
      const h = isRear ? 1.56 : 0.80;
      b.addBox('metal', '#1f242c', 0.092, 0.025, 0.092, lx, 0.0125, lz); // rubber/steel rot-guard foot cap
      b.addBox('wood', cedarTrim, 0.084, h - 0.025, 0.084, lx, 0.025 + (h - 0.025) * 0.5, lz);
      // Decorative pyramid post cap
      b.addCone('wood', cedar, 0.068, 0.042, 4, lx, h + 0.021, lz, 0, Math.PI * 0.25, 0);
    }

    // Lower slatted storage shelf at y = 0.18m
    b.addBox('wood', cedarTrim, bw, 0.036, 0.042, 0, 0.18, -bd * 0.5 + 0.04);
    b.addBox('wood', cedarTrim, bw, 0.036, 0.042, 0, 0.18, bd * 0.5 - 0.04);
    for (let s = 0; s < 5; s++) {
      const sz = -bd * 0.36 + (s / 4) * bd * 0.72;
      b.addBox('wood', cedar, bw - 0.08, 0.022, 0.078, 0, 0.205, sz);
    }

    // Dovetail Cedar Planter Trough Box (y = 0.44m to 0.78m, 3 stacked tongue-and-groove cedar planks per side!)
    b.addBox('wood', '#7c4c2c', bw - 0.06, 0.032, bd - 0.06, 0, 0.455, 0); // planter bed floor
    for (let p = 0; p < 3; p++) {
      const py = 0.51 + p * 0.108;
      const shade = p % 2 === 0 ? cedar : '#ba774b';
      b.addBox('wood', shade, bw - 0.04, 0.102, 0.032, 0, py, bd * 0.5 - 0.018);
      b.addBox('wood', shade, bw - 0.04, 0.102, 0.032, 0, py, -bd * 0.5 + 0.018);
      b.addBox('wood', shade, 0.032, 0.102, bd - 0.04, -bw * 0.5 + 0.018, py, 0);
      b.addBox('wood', shade, 0.032, 0.102, bd - 0.04, bw * 0.5 - 0.018, py, 0);
    }
    // Wide mitered cedar top cap ledge around trough perimeter
    b.addBox('wood', cedarTrim, bw + 0.06, 0.028, 0.075, 0, 0.785, bd * 0.5 - 0.01);
    b.addBox('wood', cedarTrim, bw + 0.06, 0.028, 0.075, 0, 0.785, -bd * 0.5 + 0.01);
    b.addBox('wood', cedarTrim, 0.075, 0.028, bd - 0.04, -bw * 0.5 + 0.01, 0.785, 0);
    b.addBox('wood', cedarTrim, 0.075, 0.028, bd - 0.04, bw * 0.5 - 0.01, 0.785, 0);

    // Rear Cedar Climbing Trellis Grid (y = 0.80m to 1.54m at z = -bd * 0.5)
    b.addBox('wood', cedarTrim, bw, 0.048, 0.038, 0, 1.53, -bd * 0.5);
    for (let vx = -4; vx <= 4; vx++) {
      b.addBox('wood', cedar, 0.022, 0.72, 0.016, vx * 0.125, 1.16, -bd * 0.5);
    }
    for (let hy = 0; hy < 4; hy++) {
      b.addBox('wood', cedar, bw - 0.08, 0.022, 0.018, 0, 0.92 + hy * 0.165, -bd * 0.5 + 0.004);
    }

    // Rich Dark Organic Potting Loam Soil Bed + 3 Staked Heirloom Tomato Vines w/ Ripe Red Tomatoes & Front Herb Row!
    b.addBox('masonry', '#3d291a', bw - 0.09, 0.055, bd - 0.09, 0, 0.735, 0);
    for (const tx of [-0.38, 0.0, 0.38]) {
      // Bamboo/cedar tomato stake + lush green vine foliage climbing toward trellis + ripe red heirloom tomatoes!
      b.addCylinder('wood', '#cfa36b', 0.010, 0.012, 0.68, 8, tx, 1.08, -0.10);
      for (let tier = 0; tier < 4; tier++) {
        const ly = 0.84 + tier * 0.145;
        const rLeaf = 0.125 - tier * 0.016;
        b.addLathe(
          'matte',
          tier % 2 === 0 ? '#15803d' : '#16a34a',
          [
            [0.002, -0.055],
            [rLeaf, -0.02],
            [rLeaf * 1.08, 0.02],
            [0.002, 0.06],
          ],
          12,
          tx + (tier % 2 === 0 ? 0.02 : -0.02),
          ly,
          -0.08,
        );
      }
      // 3 Ripe red heirloom tomatoes per vine!
      for (const [ox, oy, oz] of [
        [-0.065, 0.90, -0.02],
        [0.070, 1.02, -0.03],
        [-0.045, 1.15, -0.04],
      ]) {
        b.addLathe(
          'matte',
          '#dc2626',
          [
            [0.001, -0.024],
            [0.024, -0.014],
            [0.027, 0.004],
            [0.018, 0.020],
            [0.001, 0.024],
          ],
          12,
          tx + ox,
          oy,
          oz,
        );
      }
    }
    // Front companion row of compact emerald sweet-basil & rosemary herb mounds
    for (let h = -2; h <= 2; h++) {
      b.addLathe(
        'matte',
        h % 2 === 0 ? '#22c55e' : '#15803d',
        [
          [0.002, -0.04],
          [0.065, -0.015],
          [0.072, 0.02],
          [0.002, 0.055],
        ],
        12,
        h * 0.21,
        0.79,
        0.14,
      );
    }

    sockets.push(
      makeSocket('planter_deck_plug', 'deck_ledger_board', 'plug', 'Cedar Raised Bed Porch/Patio Rail', 'Exterior Deck / Patio Placement', [0, 0.44, -bd * 0.5], [0, 0, -1], 'const_house_porch_deck_v1'),
      makeSocket('planter_pad_plug', 'foundation_slab_anchor', 'plug', 'Raised Planter Foot Pad', '4-Post Patio Grounding', [0, 0, 0], [0, -1, 0], 'const_house_foundation_v1'),
    );
    vrmAnchors.push({
      id: 'garden_bed_tend',
      role: 'interact_point',
      label: 'Tend Heirloom Tomatoes & Herbs',
      position: [0, 0.85, 0.62],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    });
  }

  b.flush(body, mats, dGeo, 'const_garden_patio_center');
  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}
