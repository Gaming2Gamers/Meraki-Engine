import { ProceduralRecipe } from '../types/recipe';
import { AssetLifespanProfile } from './consumableLifespans';

export type FlammabilityClass =
  | 'non_combustible'
  | 'slow_burn'
  | 'flammable'
  | 'spoilage_sensitive';

export type WaterResistanceClass =
  | 'waterproof_ip67'
  | 'weather_resistant_ip55'
  | 'splash_safe'
  | 'indoor_dry'
  | 'washable_foodsafe'
  | 'living_outdoor';

export type EnergySourceKind =
  | 'electric_ac'
  | 'battery_dc'
  | 'fuel_combustion'
  | 'metabolic_food'
  | 'metabolic_living'
  | 'chemical_pressurized'
  | 'propellant_cartridge'
  | 'passive_none';

export type CarryClass =
  | 'pocket'
  | 'one_hand'
  | 'two_hand'
  | 'two_person'
  | 'rideable_or_wheeled'
  | 'fixed_or_heavy';

export type BuoyancyClass = 'floats' | 'neutral' | 'sinks';

export type EndOfLifePath =
  | 'compostable'
  | 'metal_recycle'
  | 'ewaste_certified'
  | 'reusable_heirloom'
  | 'natural_lifecycle'
  | 'mixed_recycle';

export interface ThermalSimSpec {
  idealAmbientRangeC: [number, number];
  activeOperatingTempC: number;
  damageOrSpoilTempC: number;
  specificHeatJPerKgK: number;
  thermalConductivityWPerMK: number;
  flammability: FlammabilityClass;
  waterResistance: WaterResistanceClass;
}

export interface EnergySimSpec {
  source: EnergySourceKind;
  idleWatts: number;
  activePeakWatts: number;
  storedEnergyLabel: string;
  energySummary: string;
  /** Present for food/produce items (kcal per standard serving) */
  kcalPerServing?: number;
}

export interface StructuralSimSpec {
  realWorldMassKg: number;
  carryClass: CarryClass;
  maxSafeLoadKg: number;
  buoyancy: BuoyancyClass;
  dropSurvivalM: number;
  structuralNote: string;
}

export interface AcousticSimSpec {
  idleDb: number;
  activePeakDb: number;
  audibleRadiusM: number;
  soundCharacter: string;
}

export interface EconomicSimSpec {
  unitCostUsd: [number, number];
  annualUpkeepUsd: number;
  carbonFootprintKgCo2e: number;
  recyclabilityPct: number;
  endOfLifePath: EndOfLifePath;
}

export interface AssetSimulationProfile {
  domainLabel: string;
  thermal: ThermalSimSpec;
  energy: EnergySimSpec;
  structural: StructuralSimSpec;
  acoustics: AcousticSimSpec;
  economics: EconomicSimSpec;
}

export type UsageIntensity = 'idle' | 'normal' | 'heavy';

export interface SimulationConditionInputs {
  /** Normalized lifecycle age: 0 = brand new / fresh, 1 = end of primary consumable life */
  ageProgress01: number;
  /** Simulated environment ambient temperature in Celsius (-20 to 50) */
  ambientTempC: number;
  /** Operational load / usage intensity */
  usage: UsageIntensity;
}

export interface SimulatedItemStatus {
  id: string;
  partName: string;
  remainingPct: number;
  status: 'good' | 'service_soon' | 'replace_now';
  effectiveLifespanHours: number;
}

export interface LiveSimulationReadout {
  elapsedHours: number;
  elapsedFormatted: string;
  overallHealthPct: number;
  wearRateMultiplier: number;
  thermalStatus: 'optimal' | 'cold_stress' | 'warm_stress' | 'critical';
  thermalStatusLabel: string;
  estimatedSurfaceTempC: number;
  activePowerWatts: number;
  activeNoiseDb: number;
  effectiveAudibleRadiusM: number;
  cumulativeUpkeepUsd: number;
  alertsCount: number;
  itemStatuses: SimulatedItemStatus[];
}

export function formatSimDuration(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return 'New (0 hrs)';
  if (hours < 24) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hrs`;
  const days = hours / 24;
  if (days < 14) return `${days < 3 ? days.toFixed(1) : Math.round(days)} days`;
  if (days < 60) return `${Math.round(days / 7)} wks`;
  if (days < 365) return `${Math.round(days / 30)} mos`;
  const years = days / 365;
  return `${years < 10 ? years.toFixed(1) : Math.round(years)} yrs`;
}

export function formatUsdRange([minUsd, maxUsd]: [number, number]): string {
  const fmt = (v: number) => {
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 10_000) return `$${Math.round(v / 1000)}k`;
    if (v < 10) return `$${v.toFixed(2)}`;
    return `$${Math.round(v).toLocaleString('en-US')}`;
  };
  return minUsd === maxUsd ? fmt(minUsd) : `${fmt(minUsd)}–${fmt(maxUsd)}`;
}

/**
 * Pure deterministic real-world Simulation Data resolver covering all 266 procedurals:
 * Thermodynamics, Energy/Metabolism, Structural Load & Carry, Acoustics (dB & radius),
 * and Economics / Sustainability.
 */
export function getAssetSimulationProfile(
  recipe: ProceduralRecipe,
  categoryHint?: string,
): AssetSimulationProfile {
  const id = (recipe.customAssetId ?? '').toLowerCase();
  const cat = (categoryHint ?? '').toLowerCase();
  const name = recipe.name.toLowerCase();
  const recipeMass = Math.max(0.01, Number(recipe.physicsParams?.massKg ?? 5));

  // --- 00A. INTERACTIVE DESK / SCIENTIFIC / PRINTING CALCULATOR ---
  if (id === 'elec_calculator_v1') {
    const arch = Math.round(recipe.geometryParams?.archetype ?? 0);
    const isVintage = arch === 2;
    const isSci = arch === 1;
    return {
      domainLabel: isVintage
        ? 'Electromechanical Printing Adding Machine'
        : isSci
          ? 'Scientific Engineering Calculator'
          : '12-Digit Dual-Power Solar Desk Calculator',
      thermal: {
        idealAmbientRangeC: [0, 40],
        activeOperatingTempC: isVintage ? 34 : 23,
        damageOrSpoilTempC: 60,
        specificHeatJPerKgK: 1200,
        thermalConductivityWPerMK: 0.22,
        flammability: 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: isVintage ? 'electric_ac' : 'battery_dc',
        idleWatts: isVintage ? 1.5 : 0.0001,
        activePeakWatts: isVintage ? 8.5 : 0.0005,
        storedEnergyLabel: isVintage ? '120V AC · VFD + Impact Printer' : 'Amorphous Solar + CR2032 (3V)',
        energySummary: isVintage
          ? 'Thermal/impact paper feed motor draws ~8W on subtotal print'
          : 'Micro-watt CMOS ASIC runs 5+ years on solar + 225 mAh coin cell',
      },
      structural: {
        realWorldMassKg: isVintage ? 1.42 : isSci ? 0.14 : 0.24,
        carryClass: isVintage ? 'two_hand' : 'pocket',
        maxSafeLoadKg: 1.5,
        buoyancy: 'sinks',
        dropSurvivalM: isVintage ? 0.6 : 1.4,
        structuralNote: 'Injection-molded ABS shell with elastomeric zebra LCD connector & rubber desk feet',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isVintage ? 66 : 42,
        audibleRadiusM: isVintage ? 14 : 3,
        soundCharacter: isVintage
          ? 'Tactile mechanical key clack + rapid receipt tape advance whirr'
          : 'Crisp silicone-dome tactile key click',
      },
      economics: {
        unitCostUsd: isVintage ? [65, 140] : isSci ? [18, 45] : [12, 32],
        annualUpkeepUsd: isVintage ? 14 : 1,
        carbonFootprintKgCo2e: isVintage ? 9.5 : 2.1,
        recyclabilityPct: 68,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  // --- 00B. ORIGINAL PRUSA MK4S 3D PRINTER & PRUSAMENT 1KG SPOOL ---
  if (id === 'maker_prusa_mk4s_v1') {
    const filIdx = Math.round(recipe.geometryParams?.filamentProfile ?? 0);
    const isPccf = filIdx === 2;
    const isPetg = filIdx === 1;
    return {
      domainLabel: 'Open-Frame i3 High-Flow FFF 3D Printer (Original Prusa MK4S)',
      thermal: {
        idealAmbientRangeC: [15, 35],
        activeOperatingTempC: isPccf ? 110 : isPetg ? 85 : 60,
        damageOrSpoilTempC: 305,
        specificHeatJPerKgK: 890,
        thermalConductivityWPerMK: 45,
        flammability: 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 8,
        activePeakWatts: 250,
        storedEnergyLabel: '24V 250W Delta PSU + Hardware Power Panic Supercap',
        energySummary: isPccf
          ? '~125W sustained @ 275/110°C PC-CF · 250W peak warm-up'
          : '~80W average @ 215/60°C PLA · Power Panic saves exact gcode line on AC blackout',
      },
      structural: {
        realWorldMassKg: 7.0,
        carryClass: 'two_hand',
        maxSafeLoadKg: 4.5,
        buoyancy: 'sinks',
        dropSurvivalM: 0.25,
        structuralNote: '6mm duralumin hex Z-arch bolted to twin 30×30 T-slot extrusions with 10mm hardened smooth rods',
      },
      acoustics: {
        idleDb: 26,
        activePeakDb: 48,
        audibleRadiusM: 9,
        soundCharacter: 'Trinamic stealthChop2 256-microstep hum + high-output 360° blower turbine whoosh',
      },
      economics: {
        unitCostUsd: [799, 1099],
        annualUpkeepUsd: 48,
        carbonFootprintKgCo2e: 42,
        recyclabilityPct: 82,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'maker_prusament_spool_v1') {
    return {
      domainLabel: 'Precision-Wound 1.75mm Thermoplastic Filament Spool (Prusament 1kg)',
      thermal: {
        idealAmbientRangeC: [10, 32],
        activeOperatingTempC: 22,
        damageOrSpoilTempC: 58,
        specificHeatJPerKgK: 1800,
        thermalConductivityWPerMK: 0.14,
        flammability: 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '1,000 g (±0.02 mm) 1.75 mm FFF Polymer (~330 m length)',
        energySummary: 'Passive thermoplastic feedstock melted by 24V 40W Nextruder heater cartridge at 215–275°C',
      },
      structural: {
        realWorldMassKg: 1.22,
        carryClass: 'one_hand',
        maxSafeLoadKg: 8.0,
        buoyancy: 'sinks',
        dropSurvivalM: 1.1,
        structuralNote: 'Twin honeycomb injection-molded polycarbonate flanges press-fit onto recycled paperboard core (220g tare)',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 34,
        audibleRadiusM: 2,
        soundCharacter: 'Soft filament unspool tick across honeycomb polycarbonate rim',
      },
      economics: {
        unitCostUsd: [29, 36],
        annualUpkeepUsd: 2,
        carbonFootprintKgCo2e: 3.4,
        recyclabilityPct: 78,
        endOfLifePath: 'mixed_recycle',
      },
    };
  }

  // --- 00B1b. MULTI-STUDIO EXPANSION PACK (ESPRESSO, DRONE, WASHER, DRILL, SOLAR STATION, D20 TOWER) ---
  if (id === 'appliance_espresso_machine_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isCopper = arch === 2;
    return {
      domainLabel: isCopper
        ? 'Heritage Copper & Brass Spring-Lever 9-Bar Espresso Machine'
        : 'Commercial E61 Dual-Boiler PID 9-Bar Espresso Machine & 58mm Portafilter',
      thermal: {
        idealAmbientRangeC: [12, 34],
        activeOperatingTempC: 93,
        damageOrSpoilTempC: 145,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: isCopper ? 310 : 18,
        flammability: 'non_combustible',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 35,
        activePeakWatts: 1450,
        storedEnergyLabel: '120V 15A GFCI · Dual Insulated Brew (0.75L 93°C) & Steam (1.8L 126°C) Boilers',
        energySummary: 'PID SSR pulses ~1,450W during dual-boiler recovery + 52W rotary/vibration 9-bar extraction pump',
      },
      structural: {
        realWorldMassKg: isCopper ? 24.0 : 22.5,
        carryClass: 'two_hand',
        maxSafeLoadKg: 18.0,
        buoyancy: 'sinks',
        dropSurvivalM: 0.2,
        structuralNote: '304 stainless / hammered copper body over welded steel chassis with 4.1 kg thermosyphon E61 brass grouphead',
      },
      acoustics: {
        idleDb: 28,
        activePeakDb: 64,
        audibleRadiusM: 12,
        soundCharacter: '9-bar pump hum + crisp dry-steam microfoam wand hiss into stainless pitcher',
      },
      economics: {
        unitCostUsd: isCopper ? [2650, 3490] : [2190, 2950],
        annualUpkeepUsd: 85,
        carbonFootprintKgCo2e: 112,
        recyclabilityPct: 88,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id === 'aircraft_quadcopter_drone_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isSar = arch === 0;
    const isFpv = arch === 2;
    return {
      domainLabel: isSar
        ? 'First Responder SAR Dual EO/FLIR Thermal Rescue Quadcopter UAV'
        : isFpv
          ? '5-Inch 6S Pierced Carbon-Fiber Freestyle & Inspection FPV Quadcopter'
          : 'Foldable Magnesium 4K 3-Axis Gimbal Cinema Quadcopter Drone',
      thermal: {
        idealAmbientRangeC: [-10, 40],
        activeOperatingTempC: 42,
        damageOrSpoilTempC: 78,
        specificHeatJPerKgK: 920,
        thermalConductivityWPerMK: 24,
        flammability: 'slow_burn',
        waterResistance: isSar ? 'weather_resistant_ip55' : 'indoor_dry',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 9,
        activePeakWatts: isFpv ? 680 : isSar ? 320 : 240,
        storedEnergyLabel: isFpv
          ? '6S 22.2V 1300mAh 120C LiPo (28.9 Wh)'
          : isSar
            ? '4S 15.4V 6000mAh Smart LiHV Pack (92.4 Wh · 42 min hover)'
            : '4S 15.4V 5000mAh Smart LiPo Pack (77.0 Wh · 43 min flight)',
        energySummary: '4 × FOC sinusoidal 3-phase ESCs driving high-efficiency brushless outrunners + 3-axis BLDC gimbal',
      },
      structural: {
        realWorldMassKg: isSar ? 1.45 : isFpv ? 0.68 : 0.92,
        carryClass: 'one_hand',
        maxSafeLoadKg: isSar ? 0.85 : 0.4,
        buoyancy: 'sinks',
        dropSurvivalM: isFpv ? 2.8 : 0.9,
        structuralNote: '3K twill carbon-fiber center deck & folding tubular arms with elastomer-isolated 3-axis gimbal',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isFpv ? 78 : 70,
        audibleRadiusM: 45,
        soundCharacter: 'Counter-rotating 4-propeller blade-vortex hum with crisp brushless ESC arming chime',
      },
      economics: {
        unitCostUsd: isSar ? [3200, 5400] : isFpv ? [420, 780] : [1399, 2199],
        annualUpkeepUsd: 110,
        carbonFootprintKgCo2e: 24,
        recyclabilityPct: 68,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'hk_washer_dryer_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isHeatPump = arch === 1;
    const isClinic = arch === 2;
    return {
      domainLabel: isClinic
        ? 'Clinical 75°C Ozone & Thermal Disinfection Front-Load Barrier Washer'
        : isHeatPump
          ? 'Inverter Direct-Drive Front-Load Washer & R290 Heat-Pump Dryer Combo'
          : '60°C Sanitize BLDC Direct-Drive Front-Load Washing Machine (1,200 RPM)',
      thermal: {
        idealAmbientRangeC: [5, 35],
        activeOperatingTempC: isClinic ? 75 : 60,
        damageOrSpoilTempC: 105,
        specificHeatJPerKgK: 620,
        thermalConductivityWPerMK: 22,
        flammability: 'non_combustible',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 4,
        activePeakWatts: 2100,
        storedEnergyLabel: '120/240V AC · 1,800W Incoloy Wash Heater + 300W 36-Pole BLDC Pancake Direct-Drive',
        energySummary: isHeatPump
          ? 'Closed-loop heat-pump condenser dries loads at ~750W (55% lower kWh than vented electric heaters)'
          : 'Direct-drive BLDC stator tumbles 10 kg linen at 48 RPM (90W) and extracts moisture at 1,200 RPM',
      },
      structural: {
        realWorldMassKg: isClinic ? 81.0 : isHeatPump ? 78.5 : 74.0,
        carryClass: 'two_person',
        maxSafeLoadKg: 45.0,
        buoyancy: 'sinks',
        dropSurvivalM: 0.08,
        structuralNote: 'Powder-coated steel cabinet, cast-iron tub counterweights, 3 friction dampers & tempered borosilicate porthole',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 71,
        audibleRadiusM: 16,
        soundCharacter: 'Rhythmic 48 RPM water slosh transitioning to smooth 1,200 RPM direct-drive turbine spin',
      },
      economics: {
        unitCostUsd: isClinic ? [1850, 2790] : isHeatPump ? [1499, 2199] : [899, 1349],
        annualUpkeepUsd: 55,
        carbonFootprintKgCo2e: 245,
        recyclabilityPct: 86,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'tool_cordless_drill_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isHammer = arch === 1;
    const is12v = arch === 2;
    return {
      domainLabel: isHammer
        ? '18V Heavy-Torque Brushless Hammer Drill-Driver (95 N·m · 32,000 BPM)'
        : is12v
          ? '12V Sub-Compact Brushless Maker & Electronics Assembly Driver (38 N·m)'
          : '20V Max Brushless 2-Speed Planetary Cordless Drill-Driver (70 N·m)',
      thermal: {
        idealAmbientRangeC: [-10, 42],
        activeOperatingTempC: 44,
        damageOrSpoilTempC: 88,
        specificHeatJPerKgK: 860,
        thermalConductivityWPerMK: 16,
        flammability: 'slow_burn',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 0,
        activePeakWatts: isHammer ? 850 : is12v ? 340 : 650,
        storedEnergyLabel: is12v
          ? '12V 3.0Ah Li-Ion Pack (36 Wh)'
          : '20V Max / 18V 5.0Ah 21700 Li-Ion Slide Pack (90 Wh)',
        energySummary: 'Hall-sensor brushless outrunner + MOSFET trigger PWM with electronic anti-kickback brake & LED worklight',
      },
      structural: {
        realWorldMassKg: isHammer ? 1.95 : is12v ? 1.08 : 1.68,
        carryClass: 'one_hand',
        maxSafeLoadKg: 14.0,
        buoyancy: 'sinks',
        dropSurvivalM: 2.0,
        structuralNote: 'PA6-GF30 glass-filled nylon clamshell with TPE overmold, sintered steel 3-stage planetary gearbox & 13mm metal chuck',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isHammer ? 84 : 76,
        audibleRadiusM: 22,
        soundCharacter: 'Crisp high-RPM planetary whirr with tactile ratcheting torque-clutch clicks & instant dynamic brake',
      },
      economics: {
        unitCostUsd: isHammer ? [199, 299] : is12v ? [119, 179] : [149, 229],
        annualUpkeepUsd: 24,
        carbonFootprintKgCo2e: 16,
        recyclabilityPct: 74,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'elec_solar_power_station_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isTriage = arch === 1;
    const is768 = arch === 2;
    return {
      domainLabel: isTriage
        ? 'First Responder 1536Wh LiFePO4 Medical & Comms Field UPS (<10ms Switchover)'
        : is768
          ? 'Marine & Camp 768Wh LiFePO4 Portable Power Cube + 110W Folding MPPT Solar'
          : '1536Wh Prismatic LiFePO4 Portable Power Station, 1800W Pure-Sine Inverter & 200W MPPT Solar',
      thermal: {
        idealAmbientRangeC: [-10, 42],
        activeOperatingTempC: 36,
        damageOrSpoilTempC: 68,
        specificHeatJPerKgK: 980,
        thermalConductivityWPerMK: 14,
        flammability: 'slow_burn',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 10,
        activePeakWatts: is768 ? 1000 : 1800,
        storedEnergyLabel: is768
          ? '768 Wh (25.6V 30Ah) LiFePO4 + 110W Monocrystalline MPPT Array'
          : '1,536 Wh (51.2V 30Ah 16S) Automotive LiFePO4 + 200W Bi-Fold MPPT Solar Array',
        energySummary: '92%-efficient bidirectional pure-sine inverter + 99% MPPT solar tracker, 100W USB-C PD & 24V regulated DC bus',
      },
      structural: {
        realWorldMassKg: isTriage ? 17.2 : is768 ? 10.4 : 16.8,
        carryClass: 'two_hand',
        maxSafeLoadKg: 45.0,
        buoyancy: 'sinks',
        dropSurvivalM: 0.65,
        structuralNote: 'UL94-V0 polycarbonate-ABS armor shell with dual integrated top handles & aluminum internal cell frame',
      },
      acoustics: {
        idleDb: 22,
        activePeakDb: 46,
        audibleRadiusM: 7,
        soundCharacter: 'Whisper-quiet PWM thermostatic cooling fans ramping only above 600W inverter or fast-charge load',
      },
      economics: {
        unitCostUsd: is768 ? [549, 799] : [1099, 1599],
        annualUpkeepUsd: 18,
        carbonFootprintKgCo2e: is768 ? 82 : 148,
        recyclabilityPct: 81,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'arch_dice_tower_vault_v1') {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isBasalt = arch === 1;
    const isCrystal = arch === 2;
    return {
      domainLabel: isCrystal
        ? '3D-Printed Translucent Crystal Baffle Dice Tower & Polyhedral D20 Tray'
        : isBasalt
          ? 'Carved Obsidian Basalt & Kintsugi Gold Reliquary D20 Dice Tower'
          : 'Heirloom American Walnut, Brass-Baffle & Crimson Velvet D20 Dice Tower',
      thermal: {
        idealAmbientRangeC: [5, 38],
        activeOperatingTempC: 22,
        damageOrSpoilTempC: isCrystal ? 62 : 120,
        specificHeatJPerKgK: isBasalt ? 840 : 1650,
        thermalConductivityWPerMK: isBasalt ? 1.9 : 0.17,
        flammability: isBasalt ? 'non_combustible' : 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: 'Gravity-Driven 3 × 32° Alternating Baffle Cascade (~2.4 J Gravitational Drop)',
        energySummary: 'Three opposing brass-lipped baffles chaotic-tumble polyhedral dice across ≥3 axis inversions per roll',
      },
      structural: {
        realWorldMassKg: isBasalt ? 1.85 : isCrystal ? 0.62 : 1.35,
        carryClass: 'one_hand',
        maxSafeLoadKg: 5.0,
        buoyancy: isCrystal || isBasalt ? 'sinks' : 'floats',
        dropSurvivalM: 0.9,
        structuralNote: 'Finger-jointed hardwood / resin keep with neodymium-latched folding velvet tray & side polyhedral vault',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 58,
        audibleRadiusM: 6,
        soundCharacter: 'Satisfying triple wooden/brass baffle clatter followed by a damped velvet tray landing thud',
      },
      economics: {
        unitCostUsd: isCrystal ? [28, 65] : isBasalt ? [110, 220] : [85, 175],
        annualUpkeepUsd: 3,
        carbonFootprintKgCo2e: 2.8,
        recyclabilityPct: 85,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  // --- 00B2. GOLDEN TECHNOLOGIES GP161 / GP162 POWER CHAIR & 24V ROBOTIC CHASSIS + 5 SUB-PARTS ---
  if (id === 'robo_golden_gp162_chassis_v1') {
    const varMode = Math.round(Number(recipe.geometryParams?.variantMode ?? 0));
    const isGp161 = varMode === 2;
    const isRover = varMode === 0;
    const exactMassKg = isRover ? 50.8 : isGp161 ? 51.3 : 58.5;
    return {
      domainLabel: isRover
        ? 'Golden GP162 24V 50A Differential-Drive Robotic Rover Chassis (PG Drives nVR2 + 360° LiDAR Deck)'
        : isGp161
          ? 'Golden LiteRider Envy Lite GP161 Rear-Wheel-Drive Power Chair (250 lb Cap · 2×12V 18Ah)'
          : 'Golden LiteRider Envy GP162 Rear-Wheel-Drive Power Chair (300 lb Cap · 2×12V 22Ah)',
      thermal: {
        idealAmbientRangeC: [5, 38],
        activeOperatingTempC: 34,
        damageOrSpoilTempC: 68,
        specificHeatJPerKgK: 560,
        thermalConductivityWPerMK: 28,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 11,
        activePeakWatts: 1200,
        storedEnergyLabel: isGp161
          ? '24V DC (2 × 12V 18Ah VRLA AGM/Gel · 432 Wh) · Off-Board XLR Charger'
          : '24V DC (2 × 12V 22Ah VRLA AGM/Gel · 528 Wh) · Off-Board XLR Charger',
        energySummary: isGp161
          ? 'PG Drives nVR2 50A Remote · 3.5 mph · 7.25 mi range · Thermal Rollback & under-handle main breaker'
          : 'PG Drives nVR2 50A Remote · 3.5 mph · 15.5 mi range · Thermal Rollback & under-handle main breaker',
      },
      structural: {
        realWorldMassKg: exactMassKg,
        carryClass: 'rideable_or_wheeled',
        maxSafeLoadKg: isGp161 ? 113.4 : 136.1,
        buoyancy: 'sinks',
        dropSurvivalM: 0.15,
        structuralNote:
          '5-part tool-less split tubular steel frame (28.5" turning radius, 2.5" clearance, 6° max incline, 1.5" max curb) with permanently sealed wheel bearings',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 52,
        audibleRadiusM: 10,
        soundCharacter: 'Quiet 24V brushed worm-gear transaxle hum with crisp electromagnetic parking brake click',
      },
      economics: {
        unitCostUsd: isRover ? [1950, 3200] : isGp161 ? [1649, 2099] : [1899, 2399],
        annualUpkeepUsd: 95,
        carbonFootprintKgCo2e: 145,
        recyclabilityPct: 84,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (
    id === 'gp162_rear_drivetrain' ||
    id === 'gp162_front_frame_basket' ||
    id === 'gp162_battery_charger_pack' ||
    id === 'gp162_nvr2_joystick_pod' ||
    id === 'gp162_stadium_seat_rigging'
  ) {
    const isRear = id === 'gp162_rear_drivetrain';
    const isFront = id === 'gp162_front_frame_basket';
    const isBatt = id === 'gp162_battery_charger_pack';
    const isJoy = id === 'gp162_nvr2_joystick_pod';
    const subMassKg = isRear
      ? Math.round(Number(recipe.geometryParams?.wheelSizeMode ?? 0)) === 1
        ? 13.8
        : 16.3
      : isFront
        ? Math.round(Number(recipe.geometryParams?.frameFinishMode ?? 0)) === 1
          ? 15.65
          : 16.8
        : isBatt
          ? Math.round(Number(recipe.geometryParams?.capacityMode ?? 0)) === 1
            ? 11.34
            : 15.0
          : isJoy
            ? 1.1
            : 10.43;
    return {
      domainLabel: isRear
        ? 'Golden GP161/GP162 24V Rear Transaxle, Electromagnetic Brakes & Flat-Free Drive Wheels'
        : isFront
          ? 'Golden GP161/GP162 Tubular Steel Front Frame, Under-Seat Basket & 6" Casters'
          : isBatt
            ? 'Golden GP161/GP162 24V VRLA AGM/Gel Battery Pack, Breaker & Off-Board XLR Charger'
            : isJoy
              ? 'PG Drives Technology nVR2 50A Remote Joystick Controller (20 V/m EMI)'
              : 'Golden GP161/GP162 17"×16" Black Vinyl Stadium Seat, Flip-Up Arms & Safety Flag',
      thermal: {
        idealAmbientRangeC: [5, 38],
        activeOperatingTempC: isBatt || isRear || isJoy ? 34 : 22,
        damageOrSpoilTempC: isBatt ? 55 : 68,
        specificHeatJPerKgK: isFront ? 500 : 780,
        thermalConductivityWPerMK: isFront || isRear ? 32 : 8,
        flammability: isFront || isRear ? 'non_combustible' : 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: isRear || isBatt || isJoy ? 'battery_dc' : 'passive_none',
        idleWatts: isJoy ? 4 : isBatt ? 2 : 0,
        activePeakWatts: isRear || isBatt ? 1200 : isJoy ? 15 : 0,
        storedEnergyLabel: isBatt
          ? '2 × 12V 18Ah (432 Wh) or 22Ah (528 Wh) Sealed VRLA AGM/Gel + 24V Off-Board XLR Charger'
          : isRear
            ? '24V Dual-Motor Transaxle + Fail-Safe Electromagnetic Parking Brakes'
            : isJoy
              ? '24V PG Drives nVR2 50A Bus · Yellow T-Connector & 3-Pin XLR Charge Port'
              : 'Passive Tool-Less Mechanical Sub-Assembly',
        energySummary: isBatt
          ? '12h initial conditioning charge · 6–8h daily overnight charge on unswitched 120V AC outlet'
          : isRear || isJoy
            ? '24V 50A PG Drives nVR2 closed-loop traction & fail-safe brake circuit'
            : 'Tool-less split-frame mobility & robotic chassis structural module',
      },
      structural: {
        realWorldMassKg: subMassKg,
        carryClass: isJoy ? 'one_hand' : 'two_hand',
        maxSafeLoadKg: isFront || isRear ? 136.1 : isBatt ? 40 : isJoy ? 8 : 136.1,
        buoyancy: 'sinks',
        dropSurvivalM: isJoy || isBatt ? 0.35 : 0.5,
        structuralNote: isFront
          ? '5-year warranted welded tubular steel frame & 2-position center seat post (17mm lock nut + 8mm Allen bolt)'
          : isRear
            ? 'Die-cast gearbox transaxle with permanently sealed wheel bearings & foam-filled flat-free tires'
            : isBatt
              ? 'Quick-drop ABS battery case with top lift handle, push-to-reset main breaker & 2 shipping Deactivate Blocks'
              : isJoy
                ? 'Sealed non-user-serviceable nVR2 remote housing with 10-LED battery/fault array & 5-LED speed bar'
                : '17"×16" black vinyl stadium seat (23 lbs with arms) with 360° swivel lock & 4mm/5mm/14mm adjustable armrests',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isRear ? 52 : isJoy ? 64 : 34,
        audibleRadiusM: isJoy ? 14 : 6,
        soundCharacter: isRear
          ? 'Smooth 24V worm-gear drive hum & crisp parking brake solenoid snap'
          : isJoy
            ? 'Electronic piezo horn & nVR2 lock-sequence status beeps'
            : 'Solid mechanical detent click during tool-less assembly',
      },
      economics: {
        unitCostUsd: isRear ? [420, 680] : isFront ? [380, 560] : isBatt ? [220, 360] : isJoy ? [290, 460] : [260, 390],
        annualUpkeepUsd: isBatt ? 65 : 18,
        carbonFootprintKgCo2e: Math.round(subMassKg * 2.6),
        recyclabilityPct: isFront || isRear ? 88 : 76,
        endOfLifePath: isRear || isBatt || isJoy ? 'ewaste_certified' : 'metal_recycle',
      },
    };
  }

  // --- 00A2. MEDICAL & HEALTHCARE EQUIPMENT SUBSYSTEM ---
  if (id.startsWith('med_') || cat.includes('medical')) {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isDaVinci = id === 'med_davinci_robot_v1';
    if (isDaVinci) {
      return {
        domainLabel:
          arch === 1
            ? 'IEC 80601-2-77 Multi-Arm Robotic Operating Suite (da Vinci Xi)'
            : arch === 2
              ? 'da Vinci Surgeon Master Console & 3D HD Firefly Vision Cart'
              : 'da Vinci Xi 4-Arm Patient-Side Surgical Robot Cart',
        thermal: {
          idealAmbientRangeC: [18, 24],
          activeOperatingTempC: 39,
          damageOrSpoilTempC: 55,
          specificHeatJPerKgK: 580,
          thermalConductivityWPerMK: 24,
          flammability: 'non_combustible',
          waterResistance: 'splash_safe',
        },
        energy: {
          source: 'electric_ac',
          idleWatts: 380,
          activePeakWatts: 1200,
          storedEnergyLabel: '120/240V AC Isolated OR Mains · Internal UPS Battery Backup',
          energySummary: 'IEC 60601-1 & IEC 80601-2-77 medical robotic isolated mains with redundant servo drive & UPS',
        },
        structural: {
          realWorldMassKg: recipeMass,
          carryClass: 'fixed_or_heavy',
          maxSafeLoadKg: 180,
          buoyancy: 'sinks',
          dropSurvivalM: 0.1,
          structuralNote: 'Counterbalanced cast-aluminum mobile robotic chassis with 7-DOF titanium EndoWrist manipulators',
        },
        acoustics: {
          idleDb: 34,
          activePeakDb: 48,
          audibleRadiusM: 6,
          soundCharacter: 'Whisper-quiet harmonic-drive brushless servo hum & cooling fan whisper',
        },
        economics: {
          unitCostUsd: [1800000, 2500000],
          annualUpkeepUsd: 165000,
          carbonFootprintKgCo2e: 4850,
          recyclabilityPct: 78,
          endOfLifePath: 'ewaste_certified',
        },
      };
    }

    const isBed = id === 'med_hospital_bed_v1';
    const isChair = id === 'med_dentist_chair_v1' && arch !== 1;
    const isWheelchair = id === 'med_wheelchair_v1' && arch !== 1;
    const isCrutches = id === 'med_wheelchair_v1' && arch === 1;
    const isIv = id === 'med_iv_drip_v1';
    const isDisplay = id === 'med_clinical_displays_v1';
    const isBp = id === 'med_bp_thermometer_v1' && arch === 0;
    const isPowered = isBed || isChair || (isIv && arch === 1) || isDisplay;

    return {
      domainLabel: isBed
        ? 'IEC 60601 Articulated Hospital & ICU Bed'
        : isChair
          ? 'Hydraulic Dental Operatory Chair & LED Unit'
          : isWheelchair
            ? 'ISO 7176 Manual Folding Wheelchair'
            : isCrutches
              ? 'Anodized Aluminum Underarm Crutches Pair'
              : isIv
                ? 'Rolling 5-Caster IV Saline Infusion Stand'
                : isDisplay
                  ? 'Clinical Radiograph Lightbox & Snellen Optometry Display'
                  : isBp
                    ? 'Aneroid Sphygmomanometer Blood Pressure Cuff'
                    : id === 'med_diagnostics_v1'
                      ? 'Clinical Physical Exam Diagnostic Instrument'
                      : id === 'med_syringe_vial_v1'
                        ? 'ISO 7886 Luer-Lock Syringe & Multi-Dose Vaccine Vial'
                        : id === 'med_pharmacy_ppe_v1'
                          ? 'Clinical Pharmacy & Surgical PPE Supply'
                          : 'ISO/ANSI Clinical First Aid & Wound Care Kit',
      thermal: {
        idealAmbientRangeC: [15, 30],
        activeOperatingTempC: isChair ? 36 : isDisplay ? 34 : isBed ? 28 : 22,
        damageOrSpoilTempC: id === 'med_syringe_vial_v1' ? 35 : id === 'med_pharmacy_ppe_v1' ? 45 : 70,
        specificHeatJPerKgK: isBed || isChair || isWheelchair ? 620 : 1250,
        thermalConductivityWPerMK: isBed || isWheelchair || isIv ? 18 : 0.35,
        flammability: isBed || isChair || isWheelchair ? 'non_combustible' : 'slow_burn',
        waterResistance: isBed || isChair || isIv ? 'splash_safe' : 'indoor_dry',
      },
      energy: {
        source: isPowered ? 'electric_ac' : id === 'med_diagnostics_v1' && arch === 1 ? 'battery_dc' : 'passive_none',
        idleWatts: isBed ? 12 : isChair ? 18 : isDisplay ? 16 : isIv && arch === 1 ? 6 : 0,
        activePeakWatts: isBed ? 280 : isChair ? 420 : isDisplay ? 28 : isIv && arch === 1 ? 24 : 0,
        storedEnergyLabel: isBed
          ? '120V AC · 24V DC Linear Actuators + Backup SLA'
          : isChair
            ? '120V AC · Hydraulic Lift + 32,000 Lux LED Operatory Lamp'
            : isDisplay
              ? '120V AC · 6500K Flicker-Free Radiograph LED Backlight'
              : 'Manual Clinical Operation (Zero Mains Power)',
        energySummary: isPowered
          ? 'IEC 60601-1 hospital-grade isolated mains power with low leakage current (<100 µA)'
          : 'Zero external power required; ready for instant bedside, clinic, or field deployment',
      },
      structural: {
        realWorldMassKg: recipeMass,
        carryClass: isBed || isChair ? 'fixed_or_heavy' : isWheelchair ? 'two_person' : isIv || isDisplay ? 'two_hand' : 'one_hand',
        maxSafeLoadKg: isBed ? 225 : isChair ? 200 : isWheelchair ? 136 : isCrutches ? 136 : isIv ? 12 : 2,
        buoyancy: 'sinks',
        dropSurvivalM: isBed || isChair ? 0.25 : id === 'med_bp_thermometer_v1' && arch === 2 ? 0.3 : 1.2,
        structuralNote:
          isBed || isChair
            ? 'Antimicrobial powder-coated tubular steel chassis with medical-grade sealed vinyl upholstery'
            : 'Hospital-grade 316L stainless steel, borosilicate glass, or medical ABS polymer',
      },
      acoustics: {
        idleDb: isDisplay ? 18 : 0,
        activePeakDb: isBed || isChair ? 52 : isIv && arch === 1 ? 44 : 36,
        audibleRadiusM: isBed || isChair ? 8 : 3,
        soundCharacter: isBed || isChair
          ? 'Quiet damped electric/hydraulic clinical actuator hum'
          : isIv
            ? 'Soft rhythmic saline droplet cadence inside drip chamber'
            : 'Whisper-quiet clinical instrument handling',
      },
      economics: {
        unitCostUsd: isBed
          ? [2400, 9500]
          : isChair
            ? [4200, 14000]
            : isWheelchair
              ? [220, 1400]
              : isIv
                ? [95, 1100]
                : isDisplay
                  ? [140, 480]
                  : [8, 185],
        annualUpkeepUsd: isBed || isChair ? 260 : isWheelchair || isIv ? 45 : 12,
        carbonFootprintKgCo2e: isBed || isChair ? 280 : isWheelchair ? 42 : 3.5,
        recyclabilityPct: isBed || isChair || isWheelchair || isIv ? 82 : 45,
        endOfLifePath: isPowered ? 'ewaste_certified' : 'metal_recycle',
      },
    };
  }

  // --- 00B. HOUSEKEEPING & CLEANING SUBSYSTEM ---
  if (id.startsWith('hk_') || cat.includes('housekeeping')) {
    const arch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const isVac = id === 'hk_vacuum_cleaner_v1';
    const isVacStick = isVac && arch === 1;
    const isVacRobot = isVac && arch === 2;
    const isIron = id === 'hk_iron_board_v1';
    const isIronSteamer = isIron && arch === 2;
    const isMop = id === 'hk_mop_bucket_v1';
    const isCaddy = id === 'hk_cleaning_caddy_v1';
    const isTrash = id === 'hk_laundry_trash_v1';
    const isPushBroom = id === 'hk_broom_dustpan_v1' && arch === 1;
    return {
      domainLabel: isVacRobot
        ? 'Autonomous LiDAR Robotic Vacuum'
        : isVacStick
          ? 'Cordless Stick Multi-Cyclone Vacuum'
          : isVac
            ? 'Bagless Dual-Cyclone Upright Vacuum'
            : isIronSteamer
              ? 'Standing Garment Boiler Steamer'
              : isIron
                ? 'Garment Steam Iron & Pressing Rig'
                : isMop
                  ? 'Wet Floor Spin-Mop & Wringer Assembly'
                  : isCaddy
                    ? 'Surface Sanitation & Trigger-Spray Caddy'
                    : isTrash
                      ? 'Household Step-Can & Dual Recycling Station'
                      : isPushBroom
                        ? 'Heavy Shop Push Broom (3/4"-5 ACME Brace)'
                        : 'Floor Sweeping Broom & Dustpan Tool',
      thermal: {
        idealAmbientRangeC: [5, 42],
        activeOperatingTempC: isIronSteamer ? 100 : isIron ? 205 : isVacRobot ? 42 : isVacStick ? 50 : isVac ? 58 : 22,
        damageOrSpoilTempC: isIron ? 280 : isVac ? 95 : 70,
        specificHeatJPerKgK: isIron ? 490 : 1350,
        thermalConductivityWPerMK: isIron ? 38 : 0.25,
        flammability: isIron ? 'non_combustible' : 'slow_burn',
        waterResistance: isMop || isCaddy ? 'waterproof_ip67' : isTrash ? 'splash_safe' : 'indoor_dry',
      },
      energy: {
        source: isVacRobot || isVacStick ? 'battery_dc' : isVac || isIron ? 'electric_ac' : 'passive_none',
        idleWatts: isVacRobot ? 3.5 : isVacStick ? 0.5 : isVac ? 2 : isIron ? 15 : 0,
        activePeakWatts: isIronSteamer ? 1500 : isIron ? 1800 : isVacRobot ? 55 : isVacStick ? 420 : isVac ? 1400 : 0,
        storedEnergyLabel: isIronSteamer
          ? '120V · 1500W Upright Boiler (1.8 L Tank)'
          : isIron
            ? '120V · 1800W Resistive Soleplate Boiler'
            : isVacRobot
              ? '14.4V 5200 mAh Li-Ion · 120 min SLAM Run'
              : isVacStick
                ? '25.2V Li-Ion Pack · 45 min Brushless Cyclone'
                : isVac
                  ? '120V · 1400W Dual-Cyclone Brushless Motor'
                  : 'Human-Powered Ergonomic Mechanical Cleaning',
        energySummary: isIronSteamer
          ? '45s heat-up to 100°C continuous steam · 38 g/min plume'
          : isIron
            ? 'Rapid 35s heat-up to 205°C · 45 g/min continuous steam output'
            : isVacRobot
              ? '360° Class-1 LiDAR SLAM · 4,000 Pa quiet robotic suction'
              : isVacStick
                ? '185 AW cordless suction · 99.97% sealed HEPA filtration'
                : isVac
                  ? '24 kPa sealed suction · 99.97% HEPA H13 particulate capture'
                  : 'Zero standby electricity; low-effort mechanical leverage',
      },
      structural: {
        realWorldMassKg: Number(recipeMass.toFixed(2)),
        carryClass: recipeMass >= 6 ? 'two_hand' : 'one_hand',
        maxSafeLoadKg: isTrash ? 25 : isIron ? 18 : 12,
        buoyancy: isMop || isCaddy ? 'floats' : 'sinks',
        dropSurvivalM: isVac || isIron ? 0.9 : 1.8,
        structuralNote: isIron
          ? 'Tubular steel X-frame rated for 18 kg downward pressing force'
          : isVac
            ? 'Impact-resistant ABS & polycarbonate cyclone canister'
            : isPushBroom
              ? 'Kiln-dried hardwood block with twin steel diagonal braces & 3/4"-5 ACME collar'
              : 'Reinforced polypropylene, stainless steel & kiln-dried hardwood',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isVacRobot ? 62 : isVacStick ? 68 : isVac ? 72 : isIron ? 54 : isTrash ? 58 : 48,
        audibleRadiusM: isVacRobot ? 14 : isVac ? 28 : 9,
        soundCharacter: isVacRobot
          ? 'Quiet hub-wheel drive & smooth LiDAR turret servo whirr'
          : isVac
            ? 'Steady high-RPM cyclone airflow whine & brushroll hum'
            : isIron
              ? 'Pressurized burst-of-steam hiss through soleplate vents'
              : 'Soft bristle sweep, pedal latch click, or wringer slosh',
      },
      economics: {
        unitCostUsd: isVacRobot ? [280, 780] : isVac ? [120, 480] : isIron ? [55, 165] : [22, 95],
        annualUpkeepUsd: isVac ? 28 : isCaddy ? 36 : 12,
        carbonFootprintKgCo2e: isVac ? 38 : isIron ? 22 : 8.5,
        recyclabilityPct: isTrash ? 86 : 74,
        endOfLifePath: isVac || isIron ? 'ewaste_certified' : 'metal_recycle',
      },
    };
  }

  // --- 0A. ELECTRICIAN · THERMAL-MAGNETIC CIRCUIT BREAKER ---
  if (id === 'elec_circuit_breaker_v1') {
    const is2Pole = Math.round(recipe.geometryParams?.poles ?? 1) >= 2;
    const ratedAmps = Math.max(15, Math.min(60, Math.round(recipe.geometryParams?.amperage ?? 20)));
    const voltage = is2Pole ? 240 : 120;
    const peakW = ratedAmps * voltage;
    return {
      domainLabel: `Thermal-Magnetic Branch Breaker (${is2Pole ? '2-Pole' : '1-Pole'})`,
      thermal: {
        idealAmbientRangeC: [-10, 40],
        activeOperatingTempC: 34,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 1050,
        thermalConductivityWPerMK: 0.35,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 1.2,
        activePeakWatts: peakW,
        storedEnergyLabel: `${ratedAmps}A · ${voltage}V AC · 10 kA AIC`,
        energySummary: `Protects up to ${(peakW / 1000).toFixed(1)} kW branch · I²t bimetallic + magnetic trip`,
      },
      structural: {
        realWorldMassKg: is2Pole ? 0.28 : 0.14,
        carryClass: 'one_hand',
        maxSafeLoadKg: 4,
        buoyancy: 'sinks',
        dropSurvivalM: 1.2,
        structuralNote: 'Plug-on thermoset phenolic case snaps onto 120/240V copper bus stab',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 74,
        audibleRadiusM: 8,
        soundCharacter: 'Crisp spring-loaded toggle snap; sharp crack during fault interruption',
      },
      economics: {
        unitCostUsd: is2Pole ? [18, 85] : [8, 65],
        annualUpkeepUsd: 1,
        carbonFootprintKgCo2e: is2Pole ? 2.4 : 1.3,
        recyclabilityPct: 72,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  // --- 0B. ELECTRICIAN · 200A SPLIT-PHASE RESIDENTIAL SERVICE PANEL ---
  if (id === 'elec_service_panel_200a_v1' || cat.includes('electrical & power')) {
    const archIdx = Math.round(recipe.geometryParams?.archetype ?? 0);
    const isSub = archIdx === 2;
    const isOutdoor = archIdx === 1;
    const ratedAmps = isSub ? 100 : 200;
    const peakW = ratedAmps * 240;
    return {
      domainLabel: 'Residential Split-Phase AC Service Panel',
      thermal: {
        idealAmbientRangeC: [-10, 40],
        activeOperatingTempC: 36,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 42,
        flammability: 'non_combustible',
        waterResistance: isOutdoor ? 'weather_resistant_ip55' : 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 4,
        activePeakWatts: peakW,
        storedEnergyLabel: `${ratedAmps}A · 120/240V AC · 1Φ 3-Wire Split-Phase`,
        energySummary: `Up to ${(peakW / 1000).toFixed(0)} kVA rated bus · ${isSub ? 'Isolated Neutral Sub-Panel' : 'Main Service Bonded'}`,
      },
      structural: {
        realWorldMassKg: Number(Math.max(9.5, recipeMass).toFixed(1)),
        carryClass: 'two_hand',
        maxSafeLoadKg: 45,
        buoyancy: 'sinks',
        dropSurvivalM: 1.0,
        structuralNote: 'Maintain NEC 110.26 clear working space: 36 in. depth × 30 in. width in front of panel',
      },
      acoustics: {
        idleDb: 18,
        activePeakDb: 38,
        audibleRadiusM: 2.5,
        soundCharacter: 'Soft 60Hz transformer/bus hum; crisp snap on breaker trip',
      },
      economics: {
        unitCostUsd: isSub ? [220, 420] : isOutdoor ? [680, 1250] : [450, 920],
        annualUpkeepUsd: 18,
        carbonFootprintKgCo2e: isSub ? 46 : 82,
        recyclabilityPct: 91,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  // --- 0C. COMPUTING · DESKTOP PC WORKSTATION TOWER ---
  if (id === 'pc_desktop_tower_v1') {
    return {
      domainLabel: 'ATX Desktop PC Workstation Tower',
      thermal: {
        idealAmbientRangeC: [10, 35],
        activeOperatingTempC: 68,
        damageOrSpoilTempC: 95,
        specificHeatJPerKgK: 580,
        thermalConductivityWPerMK: 38,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 65,
        activePeakWatts: 850,
        storedEnergyLabel: '120/240V AC → 850W 80+ Gold Modular PSU',
        energySummary: '65W desktop idle · up to 850W peak GPU/CPU gaming & render load',
      },
      structural: {
        realWorldMassKg: Number(Math.max(8, recipeMass).toFixed(1)),
        carryClass: 'two_hand',
        maxSafeLoadKg: 25,
        buoyancy: 'sinks',
        dropSurvivalM: 0.35,
        structuralNote: 'Tempered glass side panel & steel ATX chassis; keep rear exhaust ≥10 cm clear',
      },
      acoustics: {
        idleDb: 22,
        activePeakDb: 42,
        audibleRadiusM: 6,
        soundCharacter: 'Whisper airflow at idle; smooth PWM fan ramp under full GPU load',
      },
      economics: {
        unitCostUsd: [1450, 3800],
        annualUpkeepUsd: 45,
        carbonFootprintKgCo2e: 310,
        recyclabilityPct: 81,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  // --- 0C-BIS. BOATS & FISHING STUDIO ---
  if (id === 'boat_fishing_skiff_v1') {
    return {
      domainLabel: 'Wooden Rowboat Skiff & Fishing Craft',
      thermal: {
        idealAmbientRangeC: [-10, 42],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 1400,
        thermalConductivityWPerMK: 0.16,
        flammability: 'slow_burn',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '3.8m LOA · 1.48m beam · ~340kg payload capacity',
        energySummary: 'Thick-walled buoyant hull · manual oars (or outboard/sail options)',
      },
      structural: {
        realWorldMassKg: Number(Math.max(65, recipeMass).toFixed(0)),
        carryClass: recipeMass > 250 ? 'fixed_or_heavy' : 'two_person',
        maxSafeLoadKg: 340,
        buoyancy: 'floats',
        dropSurvivalM: 0.8,
        structuralNote: 'Solid planked cedar/marine ply hull with gunwale cleats & stern rod holders',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 64,
        audibleRadiusM: 22,
        soundCharacter: 'Soft cedar plank hull lap and rhythmic oar splash across calm water',
      },
      economics: {
        unitCostUsd: [1200, 18500],
        annualUpkeepUsd: 240,
        carbonFootprintKgCo2e: 420,
        recyclabilityPct: 72,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }
  if (id === 'fish_trophy_species_v1') {
    return {
      domainLabel: 'Trophy Freshwater & Pelagic Fish',
      thermal: {
        idealAmbientRangeC: [0, 22],
        activeOperatingTempC: 12,
        damageOrSpoilTempC: 30,
        specificHeatJPerKgK: 3600,
        thermalConductivityWPerMK: 0.55,
        flammability: 'non_combustible',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'metabolic_living',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '~1,400–2,800 kcal lean protein · omega-3 rich',
        energySummary: 'Live swimming specimen · keep on ice at 0–2°C post-harvest',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.35, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 0.5,
        buoyancy: 'neutral',
        dropSurvivalM: 0.25,
        structuralNote: 'Hydrodynamic scaled body with flexible articulated caudal tail fin',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 38,
        audibleRadiusM: 6,
        soundCharacter: 'Subtle water swirl and caudal tail fin flick',
      },
      economics: {
        unitCostUsd: [18, 220],
        annualUpkeepUsd: 0,
        carbonFootprintKgCo2e: 6,
        recyclabilityPct: 100,
        endOfLifePath: 'compostable',
      },
    };
  }
  if (id === 'fish_rod_pole_v1') {
    return {
      domainLabel: 'Graphite Spinning Fishing Rod',
      thermal: {
        idealAmbientRangeC: [-15, 50],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 90,
        specificHeatJPerKgK: 710,
        thermalConductivityWPerMK: 12,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '2.15m length · Medium-Fast action · 6–14 lb line',
        energySummary: 'Tapered tubular graphite blank with ceramic wire line guides',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.08, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 6.5,
        buoyancy: 'sinks',
        dropSurvivalM: 1.5,
        structuralNote: 'High-modulus carbon/cork rod; avoid clamping tip-top section in car doors',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 44,
        audibleRadiusM: 12,
        soundCharacter: 'Crisp aerodynamic blank whoosh during cast and gentle line hum',
      },
      economics: {
        unitCostUsd: [65, 420],
        annualUpkeepUsd: 15,
        carbonFootprintKgCo2e: 18,
        recyclabilityPct: 55,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }
  if (id === 'fish_reel_unit_v1') {
    return {
      domainLabel: 'Precision Spinning Fishing Reel (3000)',
      thermal: {
        idealAmbientRangeC: [-10, 50],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 95,
        specificHeatJPerKgK: 890,
        thermalConductivityWPerMK: 145,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '5.2:1 brass gear ratio · ~8 kg max drag · 150m braid',
        energySummary: 'Sealed anodized body with helical main drive gear and pinion',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.14, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 8.0,
        buoyancy: 'sinks',
        dropSurvivalM: 1.2,
        structuralNote: 'CNC aluminum rotor & frame housing sealed brass drive train',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 58,
        audibleRadiusM: 10,
        soundCharacter: 'Fine metallic anti-reverse click and crisp drag clicker zing',
      },
      economics: {
        unitCostUsd: [75, 580],
        annualUpkeepUsd: 20,
        carbonFootprintKgCo2e: 14,
        recyclabilityPct: 88,
        endOfLifePath: 'metal_recycle',
      },
    };
  }
  if (id === 'boat_oar_paddle_v1') {
    return {
      domainLabel: 'Varnished Ash Rowboat Oar & Paddle',
      thermal: {
        idealAmbientRangeC: [-15, 45],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 80,
        specificHeatJPerKgK: 1600,
        thermalConductivityWPerMK: 0.14,
        flammability: 'slow_burn',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '2.05m ash shaft · leather oarlock collar & brass tip',
        energySummary: 'Manual propulsion paddle/oar built for low-drag stroke efficiency',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.65, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 45,
        buoyancy: 'floats',
        dropSurvivalM: 2.0,
        structuralNote: 'Solid laminated hardwood/carbon shaft; brass tip guards against dock rock chipping',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 54,
        audibleRadiusM: 12,
        soundCharacter: 'Clean water entry plunge and muted wooden creak inside brass oarlock',
      },
      economics: {
        unitCostUsd: [45, 220],
        annualUpkeepUsd: 12,
        carbonFootprintKgCo2e: 11,
        recyclabilityPct: 85,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }
  if (id === 'safety_life_vest_v1') {
    return {
      domainLabel: 'USCG Type II Marine Life Vest (PFD)',
      thermal: {
        idealAmbientRangeC: [-20, 50],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 70,
        specificHeatJPerKgK: 1900,
        thermalConductivityWPerMK: 0.04,
        flammability: 'slow_burn',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: '15.5–22 lb buoyancy · Closed-cell PE foam · SOLAS strips',
        energySummary: 'Passive self-righting flotation device with quick-release webbing buckles',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.45, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 130,
        buoyancy: 'floats',
        dropSurvivalM: 3.0,
        structuralNote: 'High-visibility ripstop nylon shell with dual waist belts & hinged headrest collar',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 40,
        audibleRadiusM: 5,
        soundCharacter: 'Soft nylon fabric rustle and crisp plastic side-release buckle click',
      },
      economics: {
        unitCostUsd: [28, 165],
        annualUpkeepUsd: 5,
        carbonFootprintKgCo2e: 9,
        recyclabilityPct: 40,
        endOfLifePath: 'mixed_recycle',
      },
    };
  }
  if (id === 'boat_sailboat_v1') {
    return {
      domainLabel: 'Coastal Sloop & Tall-Mast Sailboat',
      thermal: {
        idealAmbientRangeC: [-5, 42],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 1250,
        thermalConductivityWPerMK: 0.2,
        flammability: 'slow_burn',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: 'Wind propulsion · 5.6m LOA · ~6m tall mast · fin keel bulb',
        energySummary: 'Zero-emission sail propulsion powered by billowing main & headsail lift',
      },
      structural: {
        realWorldMassKg: Number(Math.max(350, recipeMass).toFixed(0)),
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: 580,
        buoyancy: 'floats',
        dropSurvivalM: 0.6,
        structuralNote: 'Watertight fiberglass/cedar hull ballasted with low lead torpedo bulb for self-righting',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 68,
        audibleRadiusM: 28,
        soundCharacter: 'Gentle rigging hum, canvas luff snap, and brisk bow wake rush',
      },
      economics: {
        unitCostUsd: [12000, 68000],
        annualUpkeepUsd: 1100,
        carbonFootprintKgCo2e: 1450,
        recyclabilityPct: 68,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }
  if (id === 'boat_gaming2gamers_yacht_v1') {
    return {
      domainLabel: 'Gaming2Gamers Cat-A Ocean LAN & Expedition Superyacht',
      thermal: {
        idealAmbientRangeC: [-10, 46],
        activeOperatingTempC: 24,
        damageOrSpoilTempC: 85,
        specificHeatJPerKgK: 1380,
        thermalConductivityWPerMK: 0.24,
        flammability: 'slow_burn',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'fuel_combustion',
        idleWatts: 4800,
        activePeakWatts: 620000,
        storedEnergyLabel: 'Twin marine diesel pod drives + 28 kW genset · 6 RGB LAN rigs · Dual Starlink SATCOM',
        energySummary: 'Twin counter-rotating marine propulsion pods paired with pure-sine inverter bank for 6-station esports LAN & X-Band radar',
      },
      structural: {
        realWorldMassKg: Number(Math.max(12000, recipeMass).toFixed(0)),
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: 4800,
        buoyancy: 'floats',
        dropSurvivalM: 0.5,
        structuralNote: 'Carbon-reinforced vacuum-infused GRP deep-V plumb-bow hull with flybridge VTOL drone pad & panoramic saloon mullions',
      },
      acoustics: {
        idleDb: 46,
        activePeakDb: 78,
        audibleRadiusM: 65,
        soundCharacter: 'Deep muffled underwater twin-screw hum, bow wake hiss, and crisp climate-controlled LAN lounge acoustics',
      },
      economics: {
        unitCostUsd: [1450000, 3800000],
        annualUpkeepUsd: 85000,
        carbonFootprintKgCo2e: 42000,
        recyclabilityPct: 62,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  if (id === 'train_locomotive_express_v1' || id === 'train_passenger_coach_v1') {
    const isCoach = id === 'train_passenger_coach_v1';
    const arch = Math.round(recipe.geometryParams.archetype ?? 0);
    const isElectric = arch === 1;
    const isDiesel = arch === 2 && !isCoach;
    return {
      domainLabel: isCoach
        ? 'Standard-Gauge Express Passenger Coach (1.435 m)'
        : isElectric
          ? 'E5 High-Speed Electric Bullet Train (25 kV AC)'
          : isDiesel
            ? 'SD70-ACe Heavy Diesel-Electric Freight Locomotive'
            : '4-6-2 Pacific Superheated Steam Express Locomotive',
      thermal: {
        idealAmbientRangeC: [-35, 50],
        activeOperatingTempC: isCoach ? 22 : isElectric ? 58 : isDiesel ? 92 : 205,
        damageOrSpoilTempC: isCoach ? 85 : 320,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 46,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: isCoach || isElectric ? 'electric_ac' : 'fuel_combustion',
        idleWatts: isCoach ? 18000 : isElectric ? 45000 : 120000,
        activePeakWatts: isCoach ? 42000 : isElectric ? 9600000 : isDiesel ? 3280000 : 2800000,
        storedEnergyLabel: isCoach
          ? '480 V 3-phase Head-End Power (HEP) bus for HVAC, lighting & pneumatic door actuators'
          : isElectric
            ? '25 kV 50/60 Hz Overhead Catenary AC traction bus via roof pantograph'
            : isDiesel
              ? '18,900 L (5,000 gal) belly diesel tank driving V16 710G3C AC traction alternator'
              : '16-tonne anthracite coal tender & 45,000 L boiler feedwater tank (250 PSI superheated steam)',
        energySummary: isCoach
          ? 'Receives clean Head-End Power (HEP) and 90 PSI Westinghouse train-line air from the lead locomotive'
          : 'High-adhesion steel-wheel-on-steel-rail propulsion delivering ultra-low rolling resistance per tonne-km',
      },
      structural: {
        realWorldMassKg: Number(Math.max(38000, recipeMass).toFixed(0)),
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: isCoach ? 18000 : 4500000,
        buoyancy: 'sinks',
        dropSurvivalM: 0.25,
        structuralNote:
          'Welded high-strength structural steel underframe rated to AAR 3.5 MN buff-load crashworthiness on 1.435 m standard gauge',
      },
      acoustics: {
        idleDb: isCoach ? 52 : isElectric ? 58 : 74,
        activePeakDb: isCoach ? 74 : isElectric ? 86 : 108,
        audibleRadiusM: isCoach ? 80 : 650,
        soundCharacter: isCoach
          ? 'Rhythmic steel rail-joint click-clack and hushed climate-controlled parlor cabin'
          : isElectric
            ? 'Smooth IGBT traction inverter whine, aerodynamic nose slipstream, and crisp dual-tone horn'
            : isDiesel
              ? 'Deep 16-cylinder prime-mover rumble, turbocharger whistle, and Nathan K5LA 5-chime airhorn'
              : 'Rhythmic 4-beat exhaust chuff synced to driving wheels, bronze bell, and 5-chime brass steam whistle',
      },
      economics: {
        unitCostUsd: isCoach ? [1800000, 3400000] : [3200000, 14500000],
        annualUpkeepUsd: isCoach ? 45000 : 185000,
        carbonFootprintKgCo2e: isCoach ? 85000 : 320000,
        recyclabilityPct: 94,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (
    id === 'tank_tiger_british_v1' ||
    id === 'tank_qf17pdr_turret_v1' ||
    id === 'tank_rr_meteor_v12_v1' ||
    id === 'tank_christie_running_gear_v1' ||
    id === 'tank_17pdr_ammo_rack_v1'
  ) {
    const isMain = id === 'tank_tiger_british_v1';
    const isMeteor = id === 'tank_rr_meteor_v12_v1';
    const isTurret = id === 'tank_qf17pdr_turret_v1';
    const isAmmo = id === 'tank_17pdr_ammo_rack_v1';
    return {
      domainLabel: isMain
        ? 'Tiger I, Built in Britain — "DAUNTLESS" QF 17-pdr Heavy Tank'
        : isTurret
          ? 'British Tiger Horseshoe Turret & Ordnance QF 17-Pounder (76.2 mm L/55)'
          : isMeteor
            ? 'Rolls-Royce Meteor Mk. IVB 27-Litre 60° V12 Tank Powerpack'
            : isAmmo
              ? 'QF 17-Pounder Armoured Stowage & Wireless Set No. 19 Mk. III Kit'
              : 'British Christie 5-Wheel Suspension & Articulated Cast-Steel Track Pod',
      thermal: {
        idealAmbientRangeC: [-30, 50],
        activeOperatingTempC: isMeteor ? 96 : isMain ? 92 : isTurret ? 68 : 38,
        damageOrSpoilTempC: isAmmo ? 175 : 340,
        specificHeatJPerKgK: 470,
        thermalConductivityWPerMK: 44,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: isMain || isMeteor ? 'fuel_combustion' : isAmmo ? 'battery_dc' : 'passive_none',
        idleWatts: isMain || isMeteor ? 14000 : isAmmo ? 180 : 0,
        activePeakWatts: isMain || isMeteor ? 447400 : isTurret ? 6500 : isAmmo ? 420 : 0,
        storedEnergyLabel: isMain || isMeteor
          ? '540 L armoured petrol fuel cells feeding twin Solex carburetors on 27.0 L Rolls-Royce Meteor V12 (600 hp @ 2,550 RPM)'
          : isAmmo
            ? '24 V DC turret auxiliary dynamo bus powering Wireless Set No. 19 Mk. III (2–8 MHz A-set + 235 MHz B-set)'
            : 'Hydraulic turret traverse & hydropneumatic QF 17-pdr recoil recuperator',
        energySummary: isMain
          ? 'Rolls-Royce Meteor 600 hp V12 paired with Merritt-Brown Z51R triple-differential regenerative steering gearbox'
          : 'Heavy-cruiser modular ordnance sub-assembly engineered to British War Office depot interchangeability standards',
      },
      structural: {
        realWorldMassKg: Number(Math.max(450, recipeMass).toFixed(0)),
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: isMain ? 62000 : 14000,
        buoyancy: 'sinks',
        dropSurvivalM: 0.35,
        structuralNote:
          '100 mm face-hardened / rolled homogeneous armour front glacis & turret mantlet, 80 mm sides, 54.2-tonne combat weight',
      },
      acoustics: {
        idleDb: isMain || isMeteor ? 82 : 42,
        activePeakDb: isMain || isTurret ? 142 : isMeteor ? 114 : 88,
        audibleRadiusM: isMain || isTurret ? 2400 : 450,
        soundCharacter: isMain || isTurret
          ? 'Crack of 1,204 m/s QF 17-pdr APDS through twin-baffle muzzle brake, sliding-wedge brass ring & deep Meteor V12 roar'
          : isMeteor
            ? 'Merlin-heritage 60° V12 12-cylinder exhaust bark paired with twin axial radiator cooling fan rush'
            : 'Heavy cast-steel track-pin clatter across five rubber-rimmed Christie road wheels',
      },
      economics: {
        unitCostUsd: isMain ? [1650000, 3200000] : [120000, 580000],
        annualUpkeepUsd: isMain ? 85000 : 18000,
        carbonFootprintKgCo2e: isMain ? 145000 : 28000,
        recyclabilityPct: 96,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id.startsWith('const_')) {
    const isHouse = id === 'const_house_kit_v1';
    const isHeavy =
      isHouse ||
      id === 'const_house_foundation_v1' ||
      id === 'const_concrete_block_v1' ||
      id === 'const_plywood_sheet_v1' ||
      id === 'const_house_stairs_v1' ||
      id === 'const_kitchen_cabinet_v1' ||
      id === 'const_house_fireplace_v1' ||
      id === 'const_house_garage_bay_v1' ||
      id === 'const_garage_rack_shelving_v1' ||
      id === 'const_storm_seismic_retro_v1' ||
      id === 'const_garden_patio_center_v1';
    const isPowerTool =
      id === 'const_miter_saw_v1' ||
      id === 'const_cement_mixer_v1' ||
      id === 'const_hvac_unit_v1' ||
      id === 'const_jobsite_safety_v1' ||
      id === 'const_air_compressor_v1' ||
      id === 'const_water_heater_v1' ||
      id === 'const_drywall_tile_station_v1' ||
      id === 'const_kitchen_appliances_v1' ||
      id.startsWith('const_appliance_') ||
      id === 'const_house_gym_equipment_v1' ||
      id === 'const_lighting_ceiling_fan_v1' ||
      id === 'const_lawn_pressure_washer_v1' ||
      id === 'const_storm_seismic_retro_v1' ||
      id === 'const_solar_ev_station_v1' ||
      id === 'const_smart_home_security_v1';
    const isElec =
      id === 'const_elec_roughin_v1' ||
      id === 'const_jobsite_safety_v1' ||
      id === 'const_fence_landscape_v1' ||
      id === 'const_lighting_ceiling_fan_v1' ||
      id === 'const_kitchen_appliances_v1' ||
      id.startsWith('const_appliance_') ||
      id === 'const_house_office_bookcase_v1' ||
      id === 'const_house_toilet_bidet_v1' ||
      id === 'const_house_vanity_sink_v1' ||
      id === 'const_solar_ev_station_v1' ||
      id === 'const_smart_home_security_v1';
    const isFuel =
      id === 'const_lawn_pressure_washer_v1' ||
      id === 'const_house_fireplace_v1' ||
      id === 'const_storm_seismic_retro_v1';
    const mass = Math.max(2, Number(recipeMass.toFixed(1)));
    return {
      domainLabel: isHouse || id === 'const_house_garage_bay_v1'
        ? 'Residential Stick-Built Construction & Home Depot Modular Assembly'
        : isPowerTool
          ? 'Jobsite Power Equipment, Home Appliances & MEP Machinery'
          : isElec
            ? 'NEC Residential Electrical, Lighting, Solar & Exterior Site Hardware'
            : 'Building Supply, Millwork & Architectural Construction Materials',
      thermal: {
        idealAmbientRangeC: [-15, 45],
        activeOperatingTempC:
          id === 'const_house_fireplace_v1'
            ? 460
            : id === 'const_appliance_range_oven_v1'
              ? 230
              : id === 'const_water_heater_v1' || id === 'const_appliance_dishwasher_v1'
                ? 62
                : id === 'const_kitchen_appliances_v1' || id === 'const_appliance_microwave_v1'
                  ? 185
                  : id === 'const_appliance_fridge_v1' || id === 'const_appliance_wine_cooler_v1'
                    ? 4
                    : id === 'const_storm_seismic_retro_v1'
                      ? 82
                      : isPowerTool
                        ? 52
                        : 22,
        damageOrSpoilTempC:
          id === 'const_house_fireplace_v1'
            ? 1150
            : id === 'const_insulation_pack_v1'
              ? 120
              : 260,
        specificHeatJPerKgK: isHeavy ? 880 : 1200,
        thermalConductivityWPerMK: id === 'const_insulation_pack_v1' ? 0.036 : isHeavy ? 1.4 : 18,
        flammability:
          id === 'const_concrete_block_v1' ||
          id === 'const_rebar_form_v1' ||
          id === 'const_water_heater_v1' ||
          id === 'const_house_fireplace_v1' ||
          id === 'const_kitchen_appliances_v1' ||
          id.startsWith('const_appliance_') ||
          id === 'const_storm_seismic_retro_v1' ||
          id === 'const_solar_ev_station_v1'
            ? 'non_combustible'
            : 'slow_burn',
        waterResistance:
          isHouse ||
          id === 'const_house_garage_bay_v1' ||
          id === 'const_roof_shingles_v1' ||
          id === 'const_concrete_block_v1' ||
          id === 'const_hvac_unit_v1' ||
          id === 'const_fence_landscape_v1' ||
          id === 'const_lawn_pressure_washer_v1' ||
          id === 'const_storm_seismic_retro_v1' ||
          id === 'const_solar_ev_station_v1' ||
          id === 'const_garden_patio_center_v1'
            ? 'weather_resistant_ip55'
            : 'indoor_dry',
      },
      energy: {
        source: isFuel ? 'fuel_combustion' : isPowerTool || isElec ? 'electric_ac' : 'passive_none',
        idleWatts: id === 'const_smart_home_security_v1' ? 8 : isPowerTool ? 15 : 0,
        activePeakWatts:
          id === 'const_storm_seismic_retro_v1'
            ? 24000
            : id === 'const_house_fireplace_v1' || id === 'const_solar_ev_station_v1'
              ? 11500
              : id === 'const_jobsite_safety_v1'
                ? 7500
                : id === 'const_water_heater_v1' || id === 'const_appliance_range_oven_v1'
                  ? 4500
                  : id === 'const_lawn_pressure_washer_v1'
                    ? 4200
                    : id === 'const_hvac_unit_v1'
                      ? 3500
                      : id === 'const_kitchen_appliances_v1'
                        ? 2800
                        : id === 'const_miter_saw_v1' || id === 'const_house_gym_equipment_v1'
                          ? 1800
                          : id === 'const_air_compressor_v1' || id === 'const_appliance_microwave_v1'
                            ? 1500
                            : id === 'const_drywall_tile_station_v1' || id === 'const_appliance_dishwasher_v1'
                              ? 1200
                              : id === 'const_cement_mixer_v1' || id === 'const_appliance_fridge_v1'
                                ? 650
                                : id === 'const_house_office_bookcase_v1' || id === 'const_house_toilet_bidet_v1'
                                  ? 280
                                  : id === 'const_appliance_wine_cooler_v1'
                                    ? 145
                                    : id === 'const_lighting_ceiling_fan_v1' || id === 'const_house_vanity_sink_v1'
                                      ? 85
                                      : id === 'const_smart_home_security_v1'
                                        ? 65
                                        : 0,
        storedEnergyLabel: isHouse
          ? '200A 120/240V split-phase residential utility service & HVAC loop'
          : id === 'const_storm_seismic_retro_v1'
            ? '24kW NG/LP air-cooled standby generator + 200A NEMA-3R automatic transfer switch'
            : id === 'const_solar_ev_station_v1'
              ? '13.5 kWh LiFePO4 wall battery + 840W bifacial PV array + 48A Level-2 EV charger'
              : id === 'const_smart_home_security_v1'
                ? '24VAC HVAC control + Cat-6 PoE NVR + Li-ion seismic water shutoff backup'
                : id === 'const_house_fireplace_v1'
                  ? 'Seasoned split white-oak hearth logs (~38,000 BTU/hr radiant output)'
                  : id === 'const_lawn_pressure_washer_v1'
                    ? '212cc OHV 4-stroke engine + 3200 PSI @ 2.5 GPM brass triplex pump'
                    : id === 'const_kitchen_appliances_v1'
                      ? '120/240V dedicated appliance circuit + natural-gas 5-burner manifold'
                      : id === 'const_water_heater_v1'
                        ? '50-gallon 60°C domestic hot water thermal reserve (40k BTU / 4.5 kW)'
                        : id === 'const_air_compressor_v1'
                          ? '6-gallon 150 PSI compressed pneumatic reservoir'
                          : isPowerTool
                            ? '120V AC 15A/20A residential/jobsite branch circuit'
                            : 'Passive structural building component',
        energySummary: isHouse
          ? 'Full residential building envelope rated for IRC climate zone assembly'
          : 'Jobsite-ready Home Depot pro-grade material, appliance, or equipment',
      },
      structural: {
        realWorldMassKg: mass,
        carryClass: mass >= 100 ? 'fixed_or_heavy' : mass >= 25 ? 'two_person' : 'one_hand',
        maxSafeLoadKg: isHouse || id === 'const_house_garage_bay_v1' ? 45000 : id === 'const_garage_rack_shelving_v1' ? 3600 : isHeavy ? 2500 : 350,
        buoyancy: id.includes('lumber') || id.includes('plywood') || id.includes('truss') || id.includes('wall') || id.includes('stairs') ? 'floats' : 'sinks',
        dropSurvivalM: isHeavy ? 0.4 : 1.1,
        structuralNote: 'Manufactured to North American IRC, ASTM, ANSI & NEC residential building standards',
      },
      acoustics: {
        idleDb:
          id === 'const_smart_home_security_v1'
            ? 14
            : id === 'const_solar_ev_station_v1'
              ? 18
              : id === 'const_lighting_ceiling_fan_v1'
                ? 22
                : id === 'const_kitchen_appliances_v1'
                  ? 32
                  : id === 'const_storm_seismic_retro_v1'
                    ? 36
                    : isPowerTool
                      ? 42
                      : 0,
        activePeakDb:
          id === 'const_miter_saw_v1'
            ? 102
            : id === 'const_lawn_pressure_washer_v1'
              ? 94
              : id === 'const_drywall_tile_station_v1'
                ? 88
                : id === 'const_smart_home_security_v1'
                  ? 85
                  : id === 'const_cement_mixer_v1'
                    ? 84
                    : id === 'const_air_compressor_v1'
                      ? 82
                      : id === 'const_jobsite_safety_v1'
                        ? 74
                        : id === 'const_hvac_unit_v1'
                          ? 68
                          : id === 'const_storm_seismic_retro_v1'
                            ? 67
                            : id === 'const_water_heater_v1'
                              ? 48
                              : id === 'const_kitchen_appliances_v1'
                                ? 46
                                : id === 'const_lighting_ceiling_fan_v1'
                                  ? 38
                                  : id === 'const_solar_ev_station_v1'
                                    ? 34
                                    : 42,
        audibleRadiusM: isPowerTool ? 35 : 4,
        soundCharacter:
          id === 'const_miter_saw_v1'
            ? 'High-RPM 12" carbide blade whine transitioning to clean timber kerf cut'
            : id === 'const_storm_seismic_retro_v1'
              ? 'Sound-attenuated 3600-RPM V-twin standby generator hum with crisp 200A ATS contactor clack'
              : id === 'const_smart_home_security_v1'
                ? 'UL-217 85-dB temporal-3 alarm chime & motorized brass water-valve servo sweep'
                : id === 'const_lawn_pressure_washer_v1'
                  ? 'Throaty 212cc OHV engine cadence paired with sharp 3200 PSI fan-jet hiss'
                  : id === 'const_house_fireplace_v1'
                    ? 'Warm seasoned oak crackle and gentle chimney flue draft'
                    : id === 'const_air_compressor_v1'
                      ? 'Rhythmic pancake piston pump cycle punctuated by crisp 110 PSI framing nailer pops'
                      : id === 'const_drywall_tile_station_v1'
                        ? 'Diamond wet-blade ceramic hum with cooling splash mist'
                        : id === 'const_cement_mixer_v1'
                          ? 'Rhythmic steel gear ring rumble & wet aggregate tumbling drum'
                          : 'Solid structural timber/masonry resonance on impact',
      },
      economics: {
        unitCostUsd: isHouse ? [145000, 260000] : isHeavy ? [180, 3200] : [25, 1450],
        annualUpkeepUsd: isHouse ? 2800 : 40,
        carbonFootprintKgCo2e: Number(Math.max(4, mass * 0.42).toFixed(0)),
        recyclabilityPct: 78,
        endOfLifePath: id.includes('rebar') || id.includes('hvac') || id.includes('miter') || id.includes('compressor') || id.includes('water_heater') || id.includes('storm_seismic') || id.includes('solar_ev') ? 'metal_recycle' : 'mixed_recycle',
      },
    };
  }

  // --- 0D. MUSICIAN STUDIO · INSTRUMENTS & SYNTHESIZERS ---
  if (id.startsWith('inst_') || id.startsWith('keytar_') || cat.includes('instrument')) {
    const spec: Record<
      string,
      {
        label: string;
        source: EnergySourceKind;
        idleW: number;
        peakW: number;
        massKg: number;
        carry: CarryClass;
        idleDb: number;
        peakDb: number;
        radiusM: number;
        stored: string;
        summary: string;
        sound: string;
        cost: [number, number];
        eol: EndOfLifePath;
      }
    > = {
      inst_upright_piano_v1: {
        label: 'Acoustic Upright Piano (88-Key)',
        source: 'passive_none',
        idleW: 0,
        peakW: 0,
        massKg: 215,
        carry: 'fixed_or_heavy',
        idleDb: 0,
        peakDb: 94,
        radiusM: 38,
        stored: 'A0–C8 · 88 keys · ~18 tons string tension',
        summary: 'Pure mechanical action · A4 = 440Hz equal temperament',
        sound: 'Warm rosewood soundboard resonance across 7¼ octaves',
        cost: [2800, 9500],
        eol: 'reusable_heirloom',
      },
      inst_drum_kit_v1: {
        label: 'Acoustic 5-Piece Stage Drum Kit',
        source: 'passive_none',
        idleW: 0,
        peakW: 0,
        massKg: 42,
        carry: 'two_person',
        idleDb: 0,
        peakDb: 112,
        radiusM: 85,
        stored: 'Kick / Snare / 3 Toms / Hi-Hat / Crash / Ride',
        summary: 'Acoustic percussion kit · unamplified peak ~112 dBA',
        sound: 'Punchy maple shell transient with bronze cymbal shimmer',
        cost: [850, 3200],
        eol: 'reusable_heirloom',
      },
      inst_electric_guitar_v1: {
        label: '6-String Guitar & Floor Stand',
        source: 'battery_dc',
        idleW: 0,
        peakW: 0.2,
        massKg: 3.6,
        carry: 'one_hand',
        idleDb: 0,
        peakDb: 84,
        radiusM: 18,
        stored: 'Standard EADGBE · 1/4" TS pickup out',
        summary: 'A4 = 440Hz · Passive magnetic pickups / acoustic spruce top',
        sound: 'Bright plucked harmonic overtones with natural sustain',
        cost: [350, 2400],
        eol: 'reusable_heirloom',
      },
      inst_laser_harp_v1: {
        label: 'Optical Celestial Laser Harp',
        source: 'electric_ac',
        idleW: 12,
        peakW: 85,
        massKg: 14.5,
        carry: 'two_hand',
        idleDb: 16,
        peakDb: 96,
        radiusM: 42,
        stored: '120V AC · Class-3B optical beam matrix',
        summary: '85W peak emitter array & polyphonic synth engine',
        sound: 'Ethereal harmonic arpeggios triggered by hand-broken beams',
        cost: [1900, 6800],
        eol: 'ewaste_certified',
      },
      inst_xylophone_v1: {
        label: 'Concert Diatonic Xylophone',
        source: 'passive_none',
        idleW: 0,
        peakW: 0,
        massKg: 11.2,
        carry: 'two_hand',
        idleDb: 0,
        peakDb: 92,
        radiusM: 32,
        stored: 'C5–C6 tuned bars · A4 = 440Hz',
        summary: 'Acoustic tuned percussion played with dual mallets',
        sound: 'Crisp bright woody attack with quick musical decay',
        cost: [280, 1400],
        eol: 'reusable_heirloom',
      },
      inst_violin_v1: {
        label: 'Orchestral Violin & Bow',
        source: 'passive_none',
        idleW: 0,
        peakW: 0,
        massKg: 0.48,
        carry: 'one_hand',
        idleDb: 0,
        peakDb: 86,
        radiusM: 28,
        stored: 'G3–D4–A4–E5 · A4 = 440Hz',
        summary: 'Acoustic bowed string instrument with horsehair bow',
        sound: 'Expressive sustained bowed harmonics & warm spruce body',
        cost: [320, 4200],
        eol: 'reusable_heirloom',
      },
      inst_saxophone_v1: {
        label: 'Jazz Tenor Brass Saxophone',
        source: 'passive_none',
        idleW: 0,
        peakW: 0,
        massKg: 3.4,
        carry: 'one_hand',
        idleDb: 0,
        peakDb: 102,
        radiusM: 55,
        stored: 'Bb Tenor · A4 = 440Hz concert ref',
        summary: 'Acoustic single-reed conical brass woodwind',
        sound: 'Rich velvety low register to fiery brassy jazz projection',
        cost: [1100, 5200],
        eol: 'reusable_heirloom',
      },
      inst_dj_turntable_v1: {
        label: 'Quartz Direct-Drive DJ Turntable',
        source: 'electric_ac',
        idleW: 4,
        peakW: 16,
        massKg: 9.8,
        carry: 'two_hand',
        idleDb: 14,
        peakDb: 48,
        radiusM: 4,
        stored: '120V AC · 33.3 / 45 RPM · Phono Line',
        summary: '16W high-torque brushless motor + strobe cue LED',
        sound: 'Low mechanical rumble; outputs clean analog phono audio',
        cost: [450, 1450],
        eol: 'ewaste_certified',
      },
    };
    const s = spec[id] ?? {
      label: 'Portable Stage Keytar Synthesizer',
      source: 'battery_dc' as EnergySourceKind,
      idleW: 2.2,
      peakW: 8.5,
      massKg: 3.9,
      carry: 'one_hand' as CarryClass,
      idleDb: 0,
      peakDb: 88,
      radiusM: 24,
      stored: 'Internal Li-Ion / 8× AA · MIDI & 1/4" Out',
      summary: 'A4 = 440Hz · Velocity keybed + pitch ribbon + mod wheel',
      sound: 'Punchy analog-style synth leads, brass stabs & basses',
      cost: [380, 1250] as [number, number],
      eol: 'ewaste_certified' as EndOfLifePath,
    };
    return {
      domainLabel: s.label,
      thermal: {
        idealAmbientRangeC: [12, 32],
        activeOperatingTempC: s.peakW > 10 ? 38 : 22,
        damageOrSpoilTempC: 48,
        specificHeatJPerKgK: 1400,
        thermalConductivityWPerMK: 0.4,
        flammability: s.eol === 'ewaste_certified' ? 'non_combustible' : 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: s.source,
        idleWatts: s.idleW,
        activePeakWatts: s.peakW,
        storedEnergyLabel: s.stored,
        energySummary: s.summary,
      },
      structural: {
        realWorldMassKg: Number((recipeMass > 0.2 ? recipeMass : s.massKg).toFixed(2)),
        carryClass: s.carry,
        maxSafeLoadKg: Math.max(5, Math.round((recipeMass > 0.2 ? recipeMass : s.massKg) * 0.4)),
        buoyancy: 'sinks',
        dropSurvivalM: s.massKg > 30 ? 0.15 : 0.6,
        structuralNote: 'Precision-tuned instrument geometry — protect from moisture and sudden temperature swings',
      },
      acoustics: {
        idleDb: s.idleDb,
        activePeakDb: s.peakDb,
        audibleRadiusM: s.radiusM,
        soundCharacter: s.sound,
      },
      economics: {
        unitCostUsd: s.cost,
        annualUpkeepUsd: s.massKg > 100 ? 180 : 45,
        carbonFootprintKgCo2e: Number(Math.max(4, Math.min(350, s.massKg * 2.1)).toFixed(1)),
        recyclabilityPct: s.eol === 'reusable_heirloom' ? 88 : 74,
        endOfLifePath: s.eol,
      },
    };
  }

  // --- 0E. COMPUTER ENGINEERING · PROCEDURAL PCB & CIRCUIT BOARDS ---
  if (id === 'pcb_board_maker_v1' || cat.includes('electronics & pcb')) {
    const formIdx = Math.round(recipe.geometryParams?.formFactor ?? 0);
    const layers = Math.max(2, Math.min(8, Math.round(recipe.geometryParams?.layerCount ?? 4)));
    const isHighTdp = formIdx === 2 || formIdx === 3; // Mini-ITX or PCIe GPU
    const idleW = formIdx === 3 ? 16 : formIdx === 2 ? 18 : formIdx === 1 ? 2.8 : formIdx === 4 ? 0.6 : 0.45;
    const peakW = formIdx === 3 ? 240 : formIdx === 2 ? 125 : formIdx === 1 ? 12.5 : formIdx === 4 ? 7.4 : formIdx === 5 ? 24 : 2.4;
    const bomLo = formIdx === 3 ? 420 : formIdx === 2 ? 190 : formIdx === 1 ? 55 : formIdx === 4 ? 75 : formIdx === 5 ? 110 : 12;
    const bomHi = Math.round(bomLo * 1.45);
    return {
      domainLabel: 'Digital Electronics & Multi-Layer PCB',
      thermal: {
        idealAmbientRangeC: [5, 40],
        activeOperatingTempC: isHighTdp ? 64 : 44,
        damageOrSpoilTempC: 95,
        specificHeatJPerKgK: 880,
        thermalConductivityWPerMK: 28,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: isHighTdp ? 'electric_ac' : 'battery_dc',
        idleWatts: idleW,
        activePeakWatts: peakW,
        storedEnergyLabel: isHighTdp ? '12V ATX / PCIe Rail · Multi-Phase VRM' : '5V USB-C PD / 3.3V Regulated Rail',
        energySummary: `${idleW}W idle · ${peakW}W peak compute TDP · ${layers}L UL94 V-0 FR-4`,
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.011, recipeMass).toFixed(3)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 1.5,
        buoyancy: 'sinks',
        dropSurvivalM: 0.75,
        structuralNote: 'Handle by ESD-safe edges; flex >1.5mm can fracture BGA solder balls',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isHighTdp ? 28 : 12,
        audibleRadiusM: isHighTdp ? 3.5 : 0.6,
        soundCharacter: isHighTdp ? 'Subtle VRM switching hum + airflow over aluminum fins' : 'Silent solid-state operation',
      },
      economics: {
        unitCostUsd: [bomLo, bomHi],
        annualUpkeepUsd: isHighTdp ? 14 : 3,
        carbonFootprintKgCo2e: isHighTdp ? 42 : 7,
        recyclabilityPct: 78,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  // --- 1. EMERGENCY & LIFE-SAVING EQUIPMENT ---
  if (id === 'emg_wall_aed_station' || (id.startsWith('emg_') && name.includes('aed'))) {
    return {
      domainLabel: 'Medical Emergency Electronics',
      thermal: {
        idealAmbientRangeC: [10, 40],
        activeOperatingTempC: 32,
        damageOrSpoilTempC: 50,
        specificHeatJPerKgK: 1150,
        thermalConductivityWPerMK: 0.35,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 0.05,
        activePeakWatts: 185,
        storedEnergyLabel: '12V LiMnO2 · ~200 shocks (150–200J)',
        energySummary: 'Ultra-low standby self-test · 200J biphasic discharge',
      },
      structural: {
        realWorldMassKg: Number(Math.max(2.2, recipeMass).toFixed(1)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 12,
        buoyancy: 'sinks',
        dropSurvivalM: 1.2,
        structuralNote: 'AED unit weighs 2.2 kg detached; steel wall cabinet 5.2 kg',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 96,
        audibleRadiusM: 45,
        soundCharacter: '85 dB voice coaching + 96 dB cabinet door strobe siren',
      },
      economics: {
        unitCostUsd: [1450, 2400],
        annualUpkeepUsd: 95,
        carbonFootprintKgCo2e: 64,
        recyclabilityPct: 74,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'emg_fire_extinguisher_pass') {
    return {
      domainLabel: 'Pressurized Fire Suppression Vessel',
      thermal: {
        idealAmbientRangeC: [-40, 49],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 60,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 45,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'chemical_pressurized',
        idleWatts: 0,
        activePeakWatts: 320,
        storedEnergyLabel: '195 PSI N2 propellant · 4.5 kg ABC powder',
        energySummary: '14–18 sec continuous discharge · 3.5–5.5 m stream reach',
      },
      structural: {
        realWorldMassKg: Number(Math.max(2.5, recipeMass).toFixed(1)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 15,
        buoyancy: 'sinks',
        dropSurvivalM: 1.5,
        structuralNote: 'DOT-rated seamless steel cylinder (585 PSI burst test)',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 88,
        audibleRadiusM: 28,
        soundCharacter: 'High-velocity pressurized dry-chemical hiss through horn',
      },
      economics: {
        unitCostUsd: [55, 110],
        annualUpkeepUsd: 18,
        carbonFootprintKgCo2e: 26,
        recyclabilityPct: 88,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id === 'emg_trauma_autoinjector_kit') {
    return {
      domainLabel: 'Field Trauma & Auto-Injector Kit',
      thermal: {
        idealAmbientRangeC: [15, 25],
        activeOperatingTempC: 22,
        damageOrSpoilTempC: 30,
        specificHeatJPerKgK: 1550,
        thermalConductivityWPerMK: 0.24,
        flammability: 'spoilage_sensitive',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 4,
        storedEnergyLabel: 'Spring-loaded 0.3 mg epinephrine cartridge',
        energySummary: 'Mechanical spring actuation · zero battery dependency',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.3, recipeMass).toFixed(2)),
        carryClass: 'pocket',
        maxSafeLoadKg: 5,
        buoyancy: 'floats',
        dropSurvivalM: 2.0,
        structuralNote: 'Ripstop nylon IFAK pouch with impact-shielded injector tube',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 64,
        audibleRadiusM: 6,
        soundCharacter: 'Crisp mechanical injector click + Velcro tourniquet rip',
      },
      economics: {
        unitCostUsd: [120, 380],
        annualUpkeepUsd: 140,
        carbonFootprintKgCo2e: 6.5,
        recyclabilityPct: 35,
        endOfLifePath: 'mixed_recycle',
      },
    };
  }

  if (id === 'emg_vehicle_escape_tool' || cat.includes('emergency')) {
    return {
      domainLabel: 'Emergency Rescue Hand Tool',
      thermal: {
        idealAmbientRangeC: [-30, 70],
        activeOperatingTempC: 22,
        damageOrSpoilTempC: 110,
        specificHeatJPerKgK: 880,
        thermalConductivityWPerMK: 14,
        flammability: 'non_combustible',
        waterResistance: 'waterproof_ip67',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: 'Tungsten-carbide striker (85 HRC)',
        energySummary: 'Manual impact / spring-loaded glass breaker + belt blade',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.14, recipeMass).toFixed(2)),
        carryClass: 'pocket',
        maxSafeLoadKg: 40,
        buoyancy: 'sinks',
        dropSurvivalM: 5.0,
        structuralNote: 'Shatters tempered side windows in 1 strike; stays intact in cabin crash',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 92,
        audibleRadiusM: 25,
        soundCharacter: 'Sharp tempered-glass fracture snap + spring punch click',
      },
      economics: {
        unitCostUsd: [18, 38],
        annualUpkeepUsd: 2,
        carbonFootprintKgCo2e: 2.1,
        recyclabilityPct: 82,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  // --- 2. KITCHEN APPLIANCES, OUTDOOR BBQ & FOOD / BAKERY / PRODUCE ---
  if (id === 'appliance_bbq_grill_v1' || name.includes('bbq') || name.includes('smoker')) {
    const isKettle = Math.round(recipe.geometryParams.archetype ?? 0) === 1;
    const isSmoker = Math.round(recipe.geometryParams.archetype ?? 0) === 2;
    const massKg = isKettle ? 17.5 : isSmoker ? 94 : 58;
    const peakWatts = isKettle ? 9380 : isSmoker ? 12300 : 17580; // 32k / 42k / 60k BTU/hr thermal equivalent
    return {
      domainLabel: 'Outdoor Thermal Grill & Smoker',
      thermal: {
        idealAmbientRangeC: [-5, 42],
        activeOperatingTempC: isSmoker ? 150 : 260,
        damageOrSpoilTempC: 480,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 24,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'fuel_combustion',
        idleWatts: 0,
        activePeakWatts: peakWatts,
        storedEnergyLabel: isKettle
          ? 'Hardwood Lump Charcoal (29 MJ/kg)'
          : isSmoker
            ? 'Seasoned Post-Oak & Hickory Splits'
            : '20 lb LP Propane Tank (430,000 BTU)',
        energySummary: isKettle
          ? '32,000 BTU/hr radiant charcoal bed · 250–540°F'
          : isSmoker
            ? '42,000 BTU/hr indirect oak convection · 225–445°F'
            : '60,000 BTU/hr (4×12k main + 12k side burner) · 275–565°F',
      },
      structural: {
        realWorldMassKg: massKg,
        carryClass: isKettle ? 'two_hand' : 'rideable_or_wheeled',
        maxSafeLoadKg: isKettle ? 12 : 28,
        buoyancy: 'sinks',
        dropSurvivalM: 0.4,
        structuralNote: isSmoker
          ? 'Heavy 3 mm rolled steel barrel & offset firebox on wrought-iron wagon wheels'
          : isKettle
            ? 'Porcelain-enameled steel kettle bowl on aluminum tripod with dual wheels'
            : '304 stainless steel cart & double-walled hood on 4 locking caster wheels',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 62,
        audibleRadiusM: 18,
        soundCharacter: 'Piezo igniter snap, low burner roar, Maillard fat sizzle & wood-ember crackle',
      },
      economics: {
        unitCostUsd: isKettle ? [140, 320] : isSmoker ? [480, 1450] : [450, 1290],
        annualUpkeepUsd: 65,
        carbonFootprintKgCo2e: isKettle ? 48 : isSmoker ? 210 : 145,
        recyclabilityPct: 92,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id === 'appliance_toaster_v1' || name.includes('toaster')) {
    return {
      domainLabel: 'Countertop Thermal Appliance',
      thermal: {
        idealAmbientRangeC: [10, 38],
        activeOperatingTempC: 215,
        damageOrSpoilTempC: 280,
        specificHeatJPerKgK: 520,
        thermalConductivityWPerMK: 18,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 0.5,
        activePeakWatts: 1200,
        storedEnergyLabel: '120V / 230V AC · 10A resistive coils',
        energySummary: '1,200W active (~0.04 kWh per 2-minute toast cycle)',
      },
      structural: {
        realWorldMassKg: Number(Math.max(1.2, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 0.8,
        buoyancy: 'sinks',
        dropSurvivalM: 0.8,
        structuralNote: 'Cool-touch stainless chassis; 38 mm bread slots hold 2–4 slices',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 58,
        audibleRadiusM: 12,
        soundCharacter: 'Quiet solenoid hum + 58 dB mechanical spring pop-up clack',
      },
      economics: {
        unitCostUsd: [45, 160],
        annualUpkeepUsd: 6,
        carbonFootprintKgCo2e: 19,
        recyclabilityPct: 78,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'food_artisan_pizza_v1' || id.startsWith('pizza_')) {
    const isCheeseVat = id === 'pizza_cow_cheese_vat';
    const isSauceMill = id === 'pizza_tomato_sauce_mill';
    const kcal = isCheeseVat ? 355 : isSauceMill ? 65 : 1075;
    return {
      domainLabel: isCheeseVat
        ? 'Artisan Cheesemaking & Pasta-Filata Dairy Hardware'
        : isSauceMill
          ? 'Tomato Passaverdure Milling & Sauce Prep'
          : 'Wood-Fired Artisan Pizza & Farm-to-Zaa Dish',
      thermal: {
        idealAmbientRangeC: isCheeseVat ? [4, 36] : isSauceMill ? [12, 25] : [18, 25],
        activeOperatingTempC: isCheeseVat ? 82 : isSauceMill ? 94 : 78,
        damageOrSpoilTempC: isCheeseVat ? 95 : isSauceMill ? 115 : 30,
        specificHeatJPerKgK: isCheeseVat ? 3600 : isSauceMill ? 3850 : 2950,
        thermalConductivityWPerMK: isCheeseVat || isSauceMill ? 18.5 : 0.34,
        flammability: 'spoilage_sensitive',
        waterResistance: 'washable_foodsafe',
      },
      energy: {
        source: 'metabolic_food',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: `${kcal} kcal (${Math.round(kcal * 4.184)} kJ) Farm-to-Zaa culinary energy`,
        energySummary: isCheeseVat
          ? '1.16 L Holstein (or 1.01 L Jersey) milk → 125g pasta-filata mozzarella crown'
          : isSauceMill
            ? '1 San Marzano (95g) → 62.3g sauce (5.5/8 slices) · 1 Beefsteak (245g) → 1.37 pizzas'
            : '1,075 kcal whole 12" Margherita zaa (~134 kcal/slice) · bake at 450°C (842°F)',
        kcalPerServing: isCheeseVat || isSauceMill ? kcal : 268,
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.45, recipeMass).toFixed(3)),
        carryClass: recipeMass > 2.2 ? 'two_hand' : 'one_hand',
        maxSafeLoadKg: isCheeseVat ? 8.0 : isSauceMill ? 4.0 : 2.5,
        buoyancy: isCheeseVat || isSauceMill ? 'sinks' : 'floats',
        dropSurvivalM: isCheeseVat || isSauceMill ? 0.6 : 0.25,
        structuralNote: isCheeseVat
          ? 'Hammered copper curd vat + 304 stainless milk can + hardwood pasta-filata paddle'
          : isSauceMill
            ? '304 stainless rotary Passaverdure sieve + borosilicate graduated 1-tomato yield beaker'
            : 'Tapered hardwood pizza peel supporting puffed 65%-hydration Tipo 00 cornicione & melted curd',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isCheeseVat ? 44 : isSauceMill ? 52 : 49,
        audibleRadiusM: 4,
        soundCharacter: isCheeseVat
          ? 'Gentle whey drain trickle & warm 82°C curd stretching fold'
          : isSauceMill
            ? 'Smooth rotary stainless Passaverdure scraper & simmer bubble'
            : 'Crisp leopard-charred cornicione crunch & hot bubbling mozzarella sizzle',
      },
      economics: {
        unitCostUsd: isCheeseVat ? [45, 135] : isSauceMill ? [28, 75] : [11, 24],
        annualUpkeepUsd: isCheeseVat || isSauceMill ? 8 : 0,
        carbonFootprintKgCo2e: isCheeseVat ? 2.4 : isSauceMill ? 0.65 : 2.1,
        recyclabilityPct: 96,
        endOfLifePath: isCheeseVat || isSauceMill ? 'metal_recycle' : 'compostable',
      },
    };
  }

  if (id.startsWith('food_') || cat.includes('food')) {
    const isBakery = id.includes('bread') || id.includes('loaf') || id.includes('bagel');
    const isHotDish = id === 'food_garden_veggie_stirfry' || id === 'food_roasted_harvest_medley';
    const kcal = id === 'food_bread_slice'
      ? 110
      : id === 'food_artisan_loaf'
        ? 1480
        : id === 'food_artisan_bagel'
          ? 270
          : id === 'food_avocado_toast'
            ? 382
            : id === 'food_caprese_salad'
              ? 315
              : id === 'food_berry_fruit_parfait'
                ? 295
                : id === 'food_garden_veggie_stirfry'
                  ? 340
                  : 360;

    return {
      domainLabel: isBakery ? 'Baked Goods & Bread' : 'Prepared Culinary Dish',
      thermal: {
        idealAmbientRangeC: isBakery ? [15, 23] : [1, 4],
        activeOperatingTempC: isHotDish ? 68 : 22,
        damageOrSpoilTempC: isBakery ? 32 : 24,
        specificHeatJPerKgK: isBakery ? 2600 : 3450,
        thermalConductivityWPerMK: 0.28,
        flammability: 'spoilage_sensitive',
        waterResistance: 'washable_foodsafe',
      },
      energy: {
        source: 'metabolic_food',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: `${kcal} kcal (${Math.round(kcal * 4.184)} kJ) food energy`,
        energySummary: isHotDish
          ? `${kcal} kcal · serve hot (65–72°C) · chill within 2 hrs`
          : `${kcal} kcal · ready-to-eat culinary nutrition`,
        kcalPerServing: kcal,
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.025, recipeMass).toFixed(3)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 0.2,
        buoyancy: isBakery ? 'floats' : 'neutral',
        dropSurvivalM: 0.15,
        structuralNote: isBakery
          ? 'Open crumb structure compresses under load; fits 38 mm toaster slots'
          : 'Plated dish—fragile ceramic rim & delicate garnish layering',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isHotDish ? 48 : 34,
        audibleRadiusM: 3,
        soundCharacter: isHotDish
          ? 'Soft cast-iron sizzle + ceramic utensil clink'
          : 'Crisp crust crackle / quiet ceramic plate tap',
      },
      economics: {
        unitCostUsd: isBakery ? [1.25, 8.5] : [6.5, 16.5],
        annualUpkeepUsd: 0,
        carbonFootprintKgCo2e: isBakery ? 0.85 : 1.45,
        recyclabilityPct: 95,
        endOfLifePath: 'compostable',
      },
    };
  }

  if (id.startsWith('fruit_') || id.startsWith('veg_') || id.includes('apple_tree') || cat.includes('fruit') || cat.includes('vegetable')) {
    const isTree = id.includes('apple_tree') || id.includes('crate') || (id === 'fruit_coconut' && recipeMass > 5);
    const isFruit = id.startsWith('fruit_') || id.includes('apple');
    const fruitMassKg = id === 'fruit_coconut' && recipeMass > 5
      ? Number(recipeMass.toFixed(1))
      : isTree
        ? Number(Math.max(18, recipeMass).toFixed(1))
        : Number(Math.max(0.08, recipeMass).toFixed(2));
    return {
      domainLabel: id === 'fruit_coconut' && recipeMass > 5
        ? 'Coastal Dwarf Coconut Palm (Living Tree)'
        : isTree
          ? 'Orchard Living Botanical'
          : isFruit
            ? 'Fresh Orchard Fruit'
            : 'Fresh Garden Vegetable',
      thermal: {
        idealAmbientRangeC: id === 'fruit_coconut' && recipeMass > 5 ? [16, 36] : isTree ? [-10, 32] : [2, 10],
        activeOperatingTempC: 18,
        damageOrSpoilTempC: isTree ? 42 : 26,
        specificHeatJPerKgK: 3750,
        thermalConductivityWPerMK: 0.48,
        flammability: 'spoilage_sensitive',
        waterResistance: isTree ? 'living_outdoor' : 'washable_foodsafe',
      },
      energy: {
        source: isTree ? 'metabolic_living' : 'metabolic_food',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: isTree ? 'Photosynthetic · ~25–60 kg fruit/yr' : isFruit ? '60–110 kcal per fresh unit' : '25–95 kcal per fresh unit',
        energySummary: isTree
          ? '6+ hrs direct sun · absorbs ~21 kg CO2/yr'
          : 'High water content (~84–92%) · respiration speeds up with heat',
        kcalPerServing: isTree ? undefined : isFruit ? 85 : 48,
      },
      structural: {
        realWorldMassKg: fruitMassKg,
        carryClass: isTree ? 'fixed_or_heavy' : 'one_hand',
        maxSafeLoadKg: isTree ? 45 : 0.4,
        buoyancy: 'floats',
        dropSurvivalM: isTree ? 0 : 0.45,
        structuralNote: isTree
          ? 'Deep root anchorage; shaking branches detaches ripe fruit under gravity'
          : 'Skin bruises above 0.5 m impact; floats in rinse water',
      },
      acoustics: {
        idleDb: isTree ? 26 : 0,
        activePeakDb: isTree ? 44 : 38,
        audibleRadiusM: isTree ? 14 : 4,
        soundCharacter: isTree ? 'Wind leaf rustle + ripe fruit thud on turf' : 'Crisp botanical crunch on harvest snap',
      },
      economics: {
        unitCostUsd: isTree ? [65, 220] : [0.75, 4.5],
        annualUpkeepUsd: isTree ? 45 : 0,
        carbonFootprintKgCo2e: isTree ? -21 : 0.35,
        recyclabilityPct: 100,
        endOfLifePath: 'compostable',
      },
    };
  }

  // --- 3. LIVESTOCK COW ---
  if (id === 'livestock_cow_v1' || id === 'livestock_horse_v1' || cat.includes('livestock')) {
    return {
      domainLabel: 'Living Livestock & Ranch Mount',
      thermal: {
        idealAmbientRangeC: [-15, 26],
        activeOperatingTempC: 38.5,
        damageOrSpoilTempC: 41.5,
        specificHeatJPerKgK: 3470,
        thermalConductivityWPerMK: 0.42,
        flammability: 'spoilage_sensitive',
        waterResistance: 'living_outdoor',
      },
      energy: {
        source: 'metabolic_living',
        idleWatts: 820,
        activePeakWatts: 1950,
        storedEnergyLabel: '22–28 kg forage/day · 70–110 L water/day',
        energySummary: 'Ruminant metabolism (~820W resting heat output · 20–30 L/day milk potential)',
      },
      structural: {
        realWorldMassKg: Number(Math.max(420, recipeMass).toFixed(0)),
        carryClass: 'rideable_or_wheeled',
        maxSafeLoadKg: 110,
        buoyancy: 'floats',
        dropSurvivalM: 0.6,
        structuralNote: 'VRM rider mount rated to ~15% body weight (~110 kg including Western saddle)',
      },
      acoustics: {
        idleDb: 36,
        activePeakDb: 78,
        audibleRadiusM: 120,
        soundCharacter: 'Gentle rumination breathing + resonant 78 dB lowing & cloven hoofbeats',
      },
      economics: {
        unitCostUsd: [1500, 3200],
        annualUpkeepUsd: 1650,
        carbonFootprintKgCo2e: 2300,
        recyclabilityPct: 100,
        endOfLifePath: 'natural_lifecycle',
      },
    };
  }

  // --- 4. AIRCRAFT & AEROSPACE ---
  if (
    id === 'aircraft_boeing_747' ||
    id === 'vtol_aircraft_v2' ||
    id === 'helicopter_complete_v2' ||
    id.startsWith('vtol_') ||
    id.startsWith('heli_') ||
    cat.includes('aircraft') ||
    cat.includes('aerospace') ||
    cat.includes('rotorcraft')
  ) {
    const isHeli = id.includes('helicopter') || id.startsWith('heli_') || name.includes('helicopter');
    const isVtolPart = id.startsWith('vtol_') && id !== 'vtol_aircraft_v2';
    const isHeliPart = id.startsWith('heli_') && id !== 'helicopter_complete_v2';
    if (isVtolPart || isHeliPart) {
      return {
        domainLabel: isHeliPart ? 'Rotorcraft Structural Sub-Assembly' : 'VTOL Aerospace Sub-Assembly',
        thermal: {
          idealAmbientRangeC: [-54, 48],
          activeOperatingTempC: id.includes('turbine') ? 480 : 65,
          damageOrSpoilTempC: id.includes('turbine') ? 920 : 145,
          specificHeatJPerKgK: 896,
          thermalConductivityWPerMK: 138,
          flammability: 'non_combustible',
          waterResistance: 'weather_resistant_ip55',
        },
        energy: {
          source: id.includes('turbine') || id.includes('nacelle') ? 'fuel_combustion' : 'passive_none',
          idleWatts: id.includes('turbine') ? 120_000 : 0,
          activePeakWatts: id.includes('turbine') ? 2_400_000 : 0,
          storedEnergyLabel: 'Aerospace-grade 7075-T6 / CFRP module',
          energySummary: 'Modular airframe/propulsion assembly for hangar rigging & inspection',
        },
        structural: {
          realWorldMassKg: Number(Math.max(12, recipeMass).toFixed(1)),
          carryClass: 'fixed_or_heavy',
          maxSafeLoadKg: Math.round(Math.max(120, recipeMass * 2.5)),
          buoyancy: 'sinks',
          dropSurvivalM: 0.4,
          structuralNote: 'Certified sub-assembly — inspect fastener torque & composite seams before flight mount',
        },
        acoustics: {
          idleDb: id.includes('turbine') ? 76 : 0,
          activePeakDb: id.includes('turbine') ? 112 : 46,
          audibleRadiusM: id.includes('turbine') ? 950 : 12,
          soundCharacter: id.includes('turbine') ? 'High-bypass turbine whine' : 'Damped aerospace composite knock',
        },
        economics: {
          unitCostUsd: [45_000, 420_000],
          annualUpkeepUsd: 12_000,
          carbonFootprintKgCo2e: Number(Math.max(120, recipeMass * 8.5).toFixed(0)),
          recyclabilityPct: 86,
          endOfLifePath: 'metal_recycle',
        },
      };
    }
    const isVtol = id === 'vtol_aircraft_v2';
    const airArch = Math.round(Number(recipe.geometryParams?.archetype ?? 0));
    const aircraftMassKg = isVtol
      ? airArch === 0
        ? 6400
        : Math.round(Math.max(1200, recipeMass))
      : isHeli
        ? Math.round(Math.max(1400, recipeMass))
        : Math.round(Math.max(183500, recipeMass));
    return {
      domainLabel: isHeli
        ? 'Rotorcraft Flight System'
        : isVtol
          ? 'Tiltrotor VTOL Tactical Aircraft'
          : 'Wide-Body Commercial Airliner (1:18 Ref)',
      thermal: {
        idealAmbientRangeC: [-54, 48],
        activeOperatingTempC: isHeli ? 115 : isVtol ? 148 : 195,
        damageOrSpoilTempC: isHeli ? 145 : isVtol ? 210 : 285,
        specificHeatJPerKgK: 896,
        thermalConductivityWPerMK: 138,
        flammability: 'flammable',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'fuel_combustion',
        idleWatts: isHeli ? 85_000 : isVtol ? 190_000 : 1_800_000,
        activePeakWatts: isHeli ? 630_000 : isVtol ? 4_600_000 : 78_000_000,
        storedEnergyLabel: isHeli
          ? '540 L Jet-A · ~620 km range'
          : isVtol
            ? '1,920 L Jet-A · ~1,600 km ferry range'
            : '216,840 L Jet-A · 13,450 km range',
        energySummary: isHeli
          ? 'Twin-shaft turboshaft ~850 shp takeoff'
          : isVtol
            ? 'Twin cross-linked tilting turboshafts (~6,150 shp)'
            : '4× CF6-80C2 turbofans (~276 kN each)',
      },
      structural: {
        realWorldMassKg: aircraftMassKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: isHeli ? 1150 : isVtol ? 3200 : 112760,
        buoyancy: 'sinks',
        dropSurvivalM: 0.4,
        structuralNote: isHeli
          ? '2024-T3 airframe · +3.5g / -1.0g limit'
          : isVtol
            ? 'CFRP tilt-wing airframe · retractable tricycle gear · 9,600 kg MTOW'
            : '18-wheel main gear · 396,890 kg MTOW',
      },
      acoustics: {
        idleDb: isHeli ? 78 : isVtol ? 80 : 84,
        activePeakDb: isHeli ? 104 : isVtol ? 109 : 118,
        audibleRadiusM: isHeli ? 950 : isVtol ? 1350 : 2400,
        soundCharacter: isHeli
          ? 'Low-frequency main rotor blade-vortex slap'
          : isVtol
            ? 'Cross-coupled proprotor hover wash & turboshaft whine'
            : 'Deep high-bypass turbofan roar + cabin airflow',
      },
      economics: {
        unitCostUsd: isHeli ? [2_400_000, 4_800_000] : isVtol ? [18_000_000, 32_000_000] : [220_000_000, 260_000_000],
        annualUpkeepUsd: isHeli ? 185_000 : isVtol ? 620_000 : 4_800_000,
        carbonFootprintKgCo2e: isHeli ? 420_000 : isVtol ? 980_000 : 18_500_000,
        recyclabilityPct: 86,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  // --- 5. ENGINES & POWERTRAINS ---
  if (id.startsWith('eng_') || cat.includes('engine') || cat.includes('propulsion')) {
    const isJet = id.includes('turbofan') || name.includes('turbofan');
    const isRotary = id.includes('wankel') || name.includes('wankel');
    return {
      domainLabel: isJet ? 'High-Bypass Turbofan Core' : isRotary ? 'Wankel 13B Rotary Powertrain' : 'Internal Combustion Cutaway Engine',
      thermal: {
        idealAmbientRangeC: [-30, 45],
        activeOperatingTempC: isJet ? 890 : isRotary ? 102 : 92,
        damageOrSpoilTempC: isJet ? 1020 : 118,
        specificHeatJPerKgK: isJet ? 460 : 880,
        thermalConductivityWPerMK: isJet ? 22 : 155,
        flammability: 'flammable',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'fuel_combustion',
        idleWatts: isJet ? 450_000 : 6500,
        activePeakWatts: isJet ? 19_500_000 : isRotary ? 190_000 : 285_000,
        storedEnergyLabel: isJet ? 'Jet-A kerosene · 28:1 OPR' : isRotary ? '93 Octane · 9,000 RPM redline' : '91+ Octane · 10.5:1 CR',
        energySummary: isJet ? '~120 kN thrust class · bypass ratio 9:1' : isRotary ? '255 hp · twin 654cc rotor housings' : '180–460 hp crank output',
      },
      structural: {
        realWorldMassKg: isJet ? 2350 : isRotary ? 112 : 185,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: isJet ? 4000 : 450,
        buoyancy: 'sinks',
        dropSurvivalM: 0.25,
        structuralNote: isJet ? 'Ti-6Al-4V fan case + nickel superalloy HPT' : 'Die-cast aluminum block with forged steel rotating assembly',
      },
      acoustics: {
        idleDb: isJet ? 82 : 68,
        activePeakDb: isJet ? 116 : isRotary ? 104 : 99,
        audibleRadiusM: isJet ? 1400 : 320,
        soundCharacter: isJet ? 'High-pitch N1 fan whine + exhaust roar' : isRotary ? 'Smooth 9,000 RPM turbine-like brap' : 'Harmonic firing-order exhaust pulse',
      },
      economics: {
        unitCostUsd: isJet ? [9_500_000, 14_000_000] : isRotary ? [4800, 9500] : [5500, 14500],
        annualUpkeepUsd: isJet ? 420_000 : isRotary ? 850 : 520,
        carbonFootprintKgCo2e: isJet ? 185_000 : 2200,
        recyclabilityPct: 91,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  // --- 6. ARMORY & WEAPONS ---
  if (id.startsWith('wpn_') || cat.includes('weapon') || cat.includes('armory')) {
    const isPassiveRelic =
      id.includes('odachi') ||
      id.includes('codex') ||
      id === 'wpn_sanctuary_attachment_kit';
    const isEnergy =
      !isPassiveRelic &&
      (id.includes('plasma') ||
        id.includes('rail') ||
        id.includes('gauss') ||
        id.includes('particle') ||
        id.includes('replicator') ||
        id.includes('zatniktel') ||
        id.includes('satedan') ||
        id.includes('staff') ||
        id.includes('singularity'));
    return {
      domainLabel: isPassiveRelic
        ? 'Sanctuary Blade, Grimoire & Relic Craft'
        : isEnergy
          ? 'Directed-Energy & Sci-Fi System'
          : 'Modular Ballistic Firearm',
      thermal: {
        idealAmbientRangeC: isPassiveRelic ? [10, 32] : [-35, 55],
        activeOperatingTempC: isPassiveRelic ? 22 : isEnergy ? 95 : 145,
        damageOrSpoilTempC: isPassiveRelic ? 75 : isEnergy ? 180 : 340,
        specificHeatJPerKgK: isPassiveRelic ? 540 : 490,
        thermalConductivityWPerMK: isPassiveRelic ? 28 : 46,
        flammability: id.includes('codex') ? 'slow_burn' : 'non_combustible',
        waterResistance: id.includes('codex') ? 'indoor_dry' : 'weather_resistant_ip55',
      },
      energy: {
        source: isPassiveRelic ? 'passive_none' : isEnergy ? 'battery_dc' : 'propellant_cartridge',
        idleWatts: isEnergy ? 2.5 : 0,
        activePeakWatts: isPassiveRelic ? 0 : isEnergy ? 4800 : 1550,
        storedEnergyLabel: isPassiveRelic
          ? 'Folded Tamahagane steel / archival brass-bound folio'
          : isEnergy
            ? 'Naquadah / pulse-power capacitor cell'
            : '1,550–3,400 J muzzle kinetic energy',
        energySummary: isPassiveRelic
          ? 'Zero power draw · balanced ergonomic handling & archival preservation'
          : isEnergy
            ? 'Pulsed high-energy discharge with thermal cooldown'
            : 'Smokeless powder gas-piston cycling · 600–850 RPM',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.8, Math.min(12, recipeMass)).toFixed(2)),
        carryClass: id.includes('codex') ? 'one_hand' : 'two_hand',
        maxSafeLoadKg: 18,
        buoyancy: 'sinks',
        dropSurvivalM: id.includes('codex') ? 0.9 : 1.8,
        structuralNote: isPassiveRelic
          ? 'Differential-tempered blade / stitched archival binding with brass clasp hardware'
          : '7075-T6 monolithic receiver + chrome-lined cold-hammer-forged barrel',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isPassiveRelic ? 64 : isEnergy ? 118 : 162,
        audibleRadiusM: isPassiveRelic ? 14 : isEnergy ? 420 : 1600,
        soundCharacter: isPassiveRelic
          ? 'Crisp steel draw chime or heavy leather folio clasp snap'
          : isEnergy
            ? 'Capacitor whine + ionized plasma crack'
            : '162 dB supersonic crack (132 dB with suppressor)',
      },
      economics: {
        unitCostUsd: [1200, 3800],
        annualUpkeepUsd: isPassiveRelic ? 45 : 260,
        carbonFootprintKgCo2e: isPassiveRelic ? 16 : 48,
        recyclabilityPct: 84,
        endOfLifePath: isPassiveRelic ? 'reusable_heirloom' : 'metal_recycle',
      },
    };
  }

  // --- 7. VEHICLE CONTROLS & COCKPIT SWITCHGEAR ---
  // Must run BEFORE Complete Vehicles so "Vehicle Controls" never matches vehicles!
  if (id.startsWith('ctrl_') || id.startsWith('vc_') || cat.includes('vehicle control')) {
    return {
      domainLabel: 'Cockpit & Automotive Switchgear',
      thermal: {
        idealAmbientRangeC: [-30, 80],
        activeOperatingTempC: 34,
        damageOrSpoilTempC: 95,
        specificHeatJPerKgK: 1050,
        thermalConductivityWPerMK: 8,
        flammability: 'non_combustible',
        waterResistance: 'splash_safe',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 0.12,
        activePeakWatts: 3.5,
        storedEnergyLabel: '12V / 24V vehicle bus · LED backlight',
        energySummary: 'Low-current CAN-bus / Hall-effect signal switching',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.12, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 15,
        buoyancy: 'sinks',
        dropSurvivalM: 1.5,
        structuralNote: 'Rated for 50,000–250,000 tactile cycles under vibration',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 52,
        audibleRadiusM: 4,
        soundCharacter: 'Crisp spring-detent snap or machined rotary encoder click',
      },
      economics: {
        unitCostUsd: [35, 220],
        annualUpkeepUsd: 4,
        carbonFootprintKgCo2e: 4.8,
        recyclabilityPct: 72,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  // --- 8. COMPLETE VEHICLES, MOTORCYCLES & HEAVY EQUIPMENT ---
  if (
    id === 'tractor_fel_loader' ||
    id === 'tractor_3pt_pto' ||
    id === 'excavator_track_drive' ||
    id === 'excavator_boom_bucket'
  ) {
    const mKg = Number(Math.max(85, recipeMass).toFixed(0));
    const isPto = id === 'tractor_3pt_pto';
    const isBoom = id === 'excavator_boom_bucket';
    return {
      domainLabel: 'Heavy Machinery Sub-Assembly',
      thermal: {
        idealAmbientRangeC: [-30, 52],
        activeOperatingTempC: 72,
        damageOrSpoilTempC: 118,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 44,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: isPto ? 'passive_none' : 'chemical_pressurized',
        idleWatts: 0,
        activePeakWatts: isPto ? 45_000 : 62_000,
        storedEnergyLabel: isPto ? '540 / 1,000 RPM Cat-2/3 Splined PTO' : '3,600 PSI Hydraulic Circuit Feed',
        energySummary: isBoom
          ? 'Dual-acting boom, stick & bucket curl cylinders'
          : isPto
            ? '3-point hitch lift arms & slip-clutch PTO shaft'
            : 'Welded steel structural implement powered by host carrier',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(mKg * 4.5),
        buoyancy: 'sinks',
        dropSurvivalM: 0.4,
        structuralNote: 'AR400 / high-yield structural steel with greasable hardened pivot pins',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 86,
        audibleRadiusM: 65,
        soundCharacter: 'Hydraulic cylinder bypass hiss & steel pivot pin clunk',
      },
      economics: {
        unitCostUsd: isBoom ? [14_000, 38_000] : [4_800, 14_500],
        annualUpkeepUsd: 480,
        carbonFootprintKgCo2e: Math.round(mKg * 2.9),
        recyclabilityPct: 94,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (
    id === 'vehicle_complete_v8' ||
    id === 'motorcycle_complete_v2' ||
    id.includes('tractor') ||
    id.includes('excavator') ||
    cat === 'complete vehicles' ||
    cat.includes('heavy equipment')
  ) {
    const isMoto = id === 'motorcycle_complete_v2';
    const isHeavy = id.includes('tractor') || id.includes('excavator') || cat.includes('heavy');
    return {
      domainLabel: isMoto ? 'Two-Wheel Sport / Touring Chassis' : isHeavy ? 'Heavy Hydraulic Earthmover' : 'Wheeled Ground Vehicle',
      thermal: {
        idealAmbientRangeC: [-30, 48],
        activeOperatingTempC: 94,
        damageOrSpoilTempC: 118,
        specificHeatJPerKgK: 560,
        thermalConductivityWPerMK: 42,
        flammability: 'flammable',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'fuel_combustion',
        idleWatts: isMoto ? 2200 : isHeavy ? 18000 : 7500,
        activePeakWatts: isMoto ? 78000 : isHeavy ? 145000 : 195000,
        storedEnergyLabel: isMoto ? '17 L tank · ~310 km range' : isHeavy ? '260 L diesel · 14 hr shift' : '68 L tank · ~620 km range',
        energySummary: isMoto ? 'High power-to-weight drivetrain' : isHeavy ? 'High-torque diesel + 3,600 PSI hydraulics' : 'All-terrain drivetrain + 12V electrical bus',
      },
      structural: {
        realWorldMassKg: Math.round(Math.max(isMoto ? 120 : isHeavy ? 2500 : 900, recipeMass)),
        carryClass: isMoto ? 'rideable_or_wheeled' : 'fixed_or_heavy',
        maxSafeLoadKg: isMoto ? 190 : isHeavy ? 6500 : 620,
        buoyancy: 'sinks',
        dropSurvivalM: isMoto ? 0.9 : 0.6,
        structuralNote: isHeavy ? 'ROPS-certified steel cab & hardened bucket linkage' : 'Damped coil-over suspension with VRM rider/driver cockpit',
      },
      acoustics: {
        idleDb: isMoto ? 72 : isHeavy ? 78 : 62,
        activePeakDb: isMoto ? 96 : isHeavy ? 98 : 86,
        audibleRadiusM: isMoto ? 280 : isHeavy ? 340 : 180,
        soundCharacter: isMoto ? 'Crisp exhaust note + chain/tire hum' : isHeavy ? 'Diesel thrum + hydraulic relief whine' : 'Low engine idle + tire road contact',
      },
      economics: {
        unitCostUsd: isMoto ? [9500, 19500] : isHeavy ? [95000, 240000] : [36000, 68000],
        annualUpkeepUsd: isMoto ? 780 : isHeavy ? 6400 : 1450,
        carbonFootprintKgCo2e: isMoto ? 2900 : isHeavy ? 32000 : 9400,
        recyclabilityPct: 87,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  // --- 8B. AUTOMOTIVE & MOTORCYCLE MODULAR SUB-PARTS ---
  const AUTO_SUBPART_IDS = new Set([
    'tire_wheel',
    'hub_upright',
    'chassis_frame',
    'suspension_corner',
    'steering_rack',
    'big_brake_kit',
    'locking_diff_axle',
    'crate_engine',
    'exhaust_headers',
    'racing_radiator',
    'racing_seat',
    'steering_cockpit',
    'stinger_bumper',
    'transmission_drivetrain',
    'fuel_power_pack',
    'forced_induction_plumbing',
    'underbody_armor_sway',
    'race_dashboard',
    'lighting_windshield',
    'body_shell_panels',
    'aero_rear_bumper',
    'offroad_trim_kit',
  ]);
  if (AUTO_SUBPART_IDS.has(id) || id.startsWith('moto_')) {
    const mKg = Number(Math.max(2, recipeMass).toFixed(1));
    const isHot = id === 'crate_engine' || id === 'exhaust_headers' || id === 'racing_radiator' || id === 'big_brake_kit' || id === 'forced_induction_plumbing';
    const isElec = id === 'fuel_power_pack' || id === 'race_dashboard' || id === 'lighting_windshield';
    return {
      domainLabel: id === 'tire_wheel'
        ? 'Forged Wheel & Tire Assembly'
        : id === 'crate_engine'
          ? 'Modular Performance Crate Engine'
          : id === 'locking_diff_axle'
            ? 'Locking Differential & Axle Assembly'
            : id.startsWith('moto_')
              ? 'Motorcycle Modular Sub-Assembly'
              : 'Automotive Modular Sub-Assembly',
      thermal: {
        idealAmbientRangeC: [-30, 55],
        activeOperatingTempC: isHot ? 145 : isElec ? 42 : 48,
        damageOrSpoilTempC: isHot ? 320 : isElec ? 85 : 115,
        specificHeatJPerKgK: 680,
        thermalConductivityWPerMK: isHot ? 46 : 26,
        flammability: id === 'fuel_power_pack' ? 'flammable' : id === 'tire_wheel' ? 'slow_burn' : 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: id === 'crate_engine' ? 'fuel_combustion' : isElec ? 'battery_dc' : 'passive_none',
        idleWatts: id === 'crate_engine' ? 5200 : id === 'race_dashboard' ? 8 : id === 'lighting_windshield' ? 18 : 0,
        activePeakWatts: id === 'crate_engine' ? 290_000 : id === 'fuel_power_pack' ? 220_000 : id === 'lighting_windshield' ? 120 : id === 'race_dashboard' ? 28 : 0,
        storedEnergyLabel: id === 'fuel_power_pack'
          ? 'FIA Fuel Cell / 800V Li-Ion Pack'
          : id === 'crate_engine'
            ? '93 Octane · Up to 460+ hp output'
            : 'Modular vehicle hardpoint assembly',
        energySummary: isElec
          ? '12V / 800V vehicle electrical bus integration'
          : id === 'crate_engine'
            ? 'Internal combustion powertrain mated to bellhousing mount'
            : 'Mechanical chassis, brake, aero, or drivetrain wear module',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: mKg > 35 ? 'fixed_or_heavy' : mKg > 15 ? 'two_person' : 'two_hand',
        maxSafeLoadKg: Math.round(Math.max(40, mKg * 6)),
        buoyancy: 'sinks',
        dropSurvivalM: id === 'lighting_windshield' ? 0.35 : 1.0,
        structuralNote: 'Torque mounting hardware strictly to factory spec during chassis installation',
      },
      acoustics: {
        idleDb: id === 'crate_engine' ? 68 : 0,
        activePeakDb: id === 'crate_engine' || id === 'exhaust_headers' ? 104 : 58,
        audibleRadiusM: id === 'crate_engine' || id === 'exhaust_headers' ? 320 : 8,
        soundCharacter: id === 'crate_engine' || id === 'exhaust_headers'
          ? 'Tuned primary exhaust pulse & valvetrain resonance'
          : 'Damped alloy ring / hydraulic or rubber tread thump',
      },
      economics: {
        unitCostUsd: id === 'crate_engine' ? [5500, 16500] : id === 'fuel_power_pack' ? [2200, 14500] : id === 'tire_wheel' ? [450, 1250] : [380, 2800],
        annualUpkeepUsd: id === 'crate_engine' ? 480 : 65,
        carbonFootprintKgCo2e: Number(Math.max(8, mKg * 3.1).toFixed(1)),
        recyclabilityPct: 88,
        endOfLifePath: isElec ? 'ewaste_certified' : 'metal_recycle',
      },
    };
  }

  // --- 9. FURNITURE: SEATING & TABLES ---
  if (id.startsWith('seat_') || id.startsWith('table_') || cat.includes('seating') || cat.includes('table')) {
    const isSeat = id.startsWith('seat_') || cat.includes('seating');
    const isOffice = id.includes('office') || id.includes('standing');
    return {
      domainLabel: isSeat ? 'Ergonomic Seating Furniture' : 'Architectural Table & Work Surface',
      thermal: {
        idealAmbientRangeC: [12, 32],
        activeOperatingTempC: 22,
        damageOrSpoilTempC: 85,
        specificHeatJPerKgK: 1700,
        thermalConductivityWPerMK: 0.16,
        flammability: 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: isOffice && !isSeat ? 'electric_ac' : 'passive_none',
        idleWatts: isOffice && !isSeat ? 0.4 : 0,
        activePeakWatts: isOffice && !isSeat ? 180 : 0,
        storedEnergyLabel: isOffice ? (isSeat ? 'Class-4 nitrogen gas cylinder' : 'Dual 24V linear lift motors') : 'Passive structural joinery',
        energySummary: isOffice && !isSeat ? '180W lift motor during 12-sec height transition' : 'Zero electrical draw · ergonomic static support',
      },
      structural: {
        realWorldMassKg: Number(Math.max(6, Math.min(95, recipeMass)).toFixed(1)),
        carryClass: recipeMass > 22 ? 'two_person' : 'two_hand',
        maxSafeLoadKg: isSeat ? (id.includes('sofa') || id.includes('sectional') ? 340 : 150) : 120,
        buoyancy: id.includes('wood') || id.includes('dining') ? 'floats' : 'sinks',
        dropSurvivalM: 0.7,
        structuralNote: isSeat
          ? 'BIFMA-class static seat load & backrest tilt durability'
          : 'Mortise/steel subframe resists racking & everyday tabletop loads',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isOffice ? 48 : 42,
        audibleRadiusM: 6,
        soundCharacter: isOffice ? 'Quiet caster roll / gentle lift motor hum' : 'Damped hardwood knock or upholstery settle',
      },
      economics: {
        unitCostUsd: isSeat ? [240, 1450] : [280, 1650],
        annualUpkeepUsd: 22,
        carbonFootprintKgCo2e: isSeat ? 72 : 88,
        recyclabilityPct: 76,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  // --- 10. SMART LOCKS, PHOTO FRAMES, ARCHITECTURE, LIGHTING, HOLIDAY FEAST, BOTANICALS & SAUROPODS ---
  if (id === 'keypad_lock_v2' || id.includes('keypad')) {
    return {
      domainLabel: 'Electromechanical Access Hardware',
      thermal: {
        idealAmbientRangeC: [-20, 60],
        activeOperatingTempC: 24,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 540,
        thermalConductivityWPerMK: 35,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'battery_dc',
        idleWatts: 0.008,
        activePeakWatts: 2.8,
        storedEnergyLabel: '4× AA Alkaline (~12 Wh · ~3,500 cycles)',
        energySummary: 'Micro-amp sleep + 2.8W motorized deadbolt throw',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.85, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 450,
        buoyancy: 'sinks',
        dropSurvivalM: 1.8,
        structuralNote: 'ANSI/BHMA Grade-1 hardened steel deadbolt resists kick-in shear',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 62,
        audibleRadiusM: 9,
        soundCharacter: 'Soft keypad beeps + motorized deadbolt gear throw',
      },
      economics: {
        unitCostUsd: [160, 320],
        annualUpkeepUsd: 8,
        carbonFootprintKgCo2e: 14,
        recyclabilityPct: 79,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id.startsWith('frame_') || cat.includes('frame')) {
    return {
      domainLabel: 'Gallery & Archival Display Frame',
      thermal: {
        idealAmbientRangeC: [15, 26],
        activeOperatingTempC: 21,
        damageOrSpoilTempC: 55,
        specificHeatJPerKgK: 1350,
        thermalConductivityWPerMK: 0.45,
        flammability: 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: 'UV-filtering museum glazing (99% UV block)',
        energySummary: 'Passive archival display · protects print dyes from photo-decay',
      },
      structural: {
        realWorldMassKg: Number(Math.max(0.35, recipeMass).toFixed(2)),
        carryClass: 'one_hand',
        maxSafeLoadKg: 6,
        buoyancy: 'floats',
        dropSurvivalM: 0.35,
        structuralNote: 'Glazing shatters above 0.4 m drop onto hard tile; hang on rated anchors',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 36,
        audibleRadiusM: 3,
        soundCharacter: 'Silent · light glass tap or hardwood corner knock',
      },
      economics: {
        unitCostUsd: [35, 185],
        annualUpkeepUsd: 2,
        carbonFootprintKgCo2e: 9.2,
        recyclabilityPct: 82,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  // --- 10B. TELECOM RADIO TOWERS, MARITIME LIGHTHOUSE, TORII, STAIRS, ELEVATOR & LIGHTING ---
  if (id === 'radio_tower_v2' || id.startsWith('tower_')) {
    const mKg = Number(Math.max(40, recipeMass).toFixed(0));
    return {
      domainLabel: id === 'tower_rf_array'
        ? '5G Massive MIMO & Microwave RF Array'
        : id === 'tower_bts_compound'
          ? 'Telecom BTS Shelter & Standby Compound'
          : 'Guyed / Lattice 5G Telecom Radio Tower',
      thermal: {
        idealAmbientRangeC: [-40, 55],
        activeOperatingTempC: id === 'tower_rf_array' ? 54 : 38,
        damageOrSpoilTempC: 82,
        specificHeatJPerKgK: 490,
        thermalConductivityWPerMK: 46,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: id === 'tower_rf_array' ? 240 : 1200,
        activePeakWatts: id === 'tower_rf_array' ? 1800 : 12500,
        storedEnergyLabel: '48V DC Telecom Rectifier + Backup Gen',
        energySummary: 'Multi-band RF carrier transmission with lightning earthing & aviation strobe',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(mKg * 2.2),
        buoyancy: 'sinks',
        dropSurvivalM: 0.2,
        structuralNote: 'Hot-dip galvanized lattice steel rated for 140+ km/h wind gusts (TIA-222)',
      },
      acoustics: {
        idleDb: id === 'tower_bts_compound' ? 52 : 28,
        activePeakDb: id === 'tower_bts_compound' ? 76 : 44,
        audibleRadiusM: id === 'tower_bts_compound' ? 42 : 12,
        soundCharacter: 'Cooling louver hum & wind whistling across cross-bracing',
      },
      economics: {
        unitCostUsd: id === 'radio_tower_v2' ? [140_000, 380_000] : [18_000, 72_000],
        annualUpkeepUsd: 4200,
        carbonFootprintKgCo2e: Math.round(Math.min(95_000, mKg * 2.4)),
        recyclabilityPct: 92,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id === 'lighthouse_beacon_v2' || id.startsWith('lighthouse_')) {
    const mKg = Number(Math.max(120, recipeMass).toFixed(0));
    return {
      domainLabel: id === 'lighthouse_fresnel_lantern'
        ? 'First-Order Catadioptric Fresnel Beacon'
        : id === 'lighthouse_spiral_stair'
          ? 'Cast-Iron Lighthouse Spiral Staircase'
          : 'Coastal Maritime Lighthouse & Lantern',
      thermal: {
        idealAmbientRangeC: [-25, 42],
        activeOperatingTempC: id === 'lighthouse_fresnel_lantern' ? 68 : 22,
        damageOrSpoilTempC: 120,
        specificHeatJPerKgK: 840,
        thermalConductivityWPerMK: 1.4,
        flammability: 'non_combustible',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: id === 'lighthouse_spiral_stair' ? 'passive_none' : 'electric_ac',
        idleWatts: id === 'lighthouse_spiral_stair' ? 0 : 120,
        activePeakWatts: id === 'lighthouse_spiral_stair' ? 0 : 1650,
        storedEnergyLabel: '1,000W Metal-Halide / LED Marine Optic + Solar Aux',
        energySummary: 'Rotating Fresnel lens achieves ~20+ nautical mile coastal visibility',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(Math.max(1200, mKg * 1.5)),
        buoyancy: 'sinks',
        dropSurvivalM: 0.1,
        structuralNote: 'Marine-grade masonry / cast-iron shell engineered for salt-spray storm surge',
      },
      acoustics: {
        idleDb: 28,
        activePeakDb: id === 'lighthouse_beacon_v2' ? 98 : 48,
        audibleRadiusM: id === 'lighthouse_beacon_v2' ? 1200 : 10,
        soundCharacter: 'Clockwork optic drive whir & distant foghorn resonance',
      },
      economics: {
        unitCostUsd: id === 'lighthouse_beacon_v2' ? [450_000, 1_800_000] : [28_000, 145_000],
        annualUpkeepUsd: 6800,
        carbonFootprintKgCo2e: Math.round(Math.min(180_000, mKg * 0.8)),
        recyclabilityPct: 86,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  if (id === 'heritage_oven_feast_v2' || id.startsWith('holiday_')) {
    const isOven = id === 'heritage_oven_feast_v2';
    const isTurkey = id === 'holiday_roast_turkey';
    if (isOven) {
      return {
        domainLabel: 'Pro 30" Gas Range & Roasting Oven',
        thermal: {
          idealAmbientRangeC: [10, 38],
          activeOperatingTempC: 205,
          damageOrSpoilTempC: 360,
          specificHeatJPerKgK: 490,
          thermalConductivityWPerMK: 38,
          flammability: 'non_combustible',
          waterResistance: 'indoor_dry',
        },
        energy: {
          source: 'fuel_combustion',
          idleWatts: 14,
          activePeakWatts: 18_500,
          storedEnergyLabel: 'Natural Gas / LP · 63,000 BTU/hr total',
          energySummary: 'Sealed brass burners + convection bake cavity (150–500°F)',
        },
        structural: {
          realWorldMassKg: Number(Math.max(95, recipeMass).toFixed(1)),
          carryClass: 'fixed_or_heavy',
          maxSafeLoadKg: 42,
          buoyancy: 'sinks',
          dropSurvivalM: 0.2,
          structuralNote: 'Heavy porcelain-enameled cast-iron grates & triple-pane tempered oven glass',
        },
        acoustics: {
          idleDb: 18,
          activePeakDb: 58,
          audibleRadiusM: 12,
          soundCharacter: 'Piezo spark ticks, low gas burner hiss & convection fan whisper',
        },
        economics: {
          unitCostUsd: [2800, 6400],
          annualUpkeepUsd: 95,
          carbonFootprintKgCo2e: 420,
          recyclabilityPct: 91,
          endOfLifePath: 'metal_recycle',
        },
      };
    }
    return {
      domainLabel: isTurkey ? 'Holiday Roast Poultry Centerpiece' : 'Artisan Holiday Pies & Sides Spread',
      thermal: {
        idealAmbientRangeC: [1, 4],
        activeOperatingTempC: isTurkey ? 74 : 62,
        damageOrSpoilTempC: 24,
        specificHeatJPerKgK: 3350,
        thermalConductivityWPerMK: 0.32,
        flammability: 'spoilage_sensitive',
        waterResistance: 'washable_foodsafe',
      },
      energy: {
        source: 'metabolic_food',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: isTurkey ? '320 kcal / serving (~10 servings)' : '380 kcal / serving (pies & sides)',
        energySummary: isTurkey
          ? 'Serve hot (internal 74°C / 165°F) · refrigerate leftovers within 2 hrs'
          : 'Baked crust & roasted savory dishes · chill dairy pies promptly',
        kcalPerServing: isTurkey ? 320 : 380,
      },
      structural: {
        realWorldMassKg: Number(Math.max(1.2, Math.min(18, recipeMass)).toFixed(1)),
        carryClass: 'two_hand',
        maxSafeLoadKg: 2,
        buoyancy: 'neutral',
        dropSurvivalM: 0.15,
        structuralNote: 'Heavy enameled roaster / stoneware dish — use thermal oven mitts',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 44,
        audibleRadiusM: 3,
        soundCharacter: 'Crisp oven-roasted skin crackle & ceramic dish clink',
      },
      economics: {
        unitCostUsd: isTurkey ? [38, 95] : [28, 72],
        annualUpkeepUsd: 0,
        carbonFootprintKgCo2e: isTurkey ? 18 : 6.4,
        recyclabilityPct: 92,
        endOfLifePath: 'compostable',
      },
    };
  }

  if (id === 'torii_shrine_v2' || id.startsWith('torii_')) {
    const mKg = Number(Math.max(18, recipeMass).toFixed(0));
    return {
      domainLabel: id === 'torii_shimenawa_suzu'
        ? 'Sacred Shimenawa Rope & Brass Suzu Bell'
        : id === 'torii_guardians_lantern'
          ? 'Shrine Guardian Statuary & Stone Lantern'
          : 'Traditional Shinto Torii Gate Assembly',
      thermal: {
        idealAmbientRangeC: [-20, 40],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 180,
        specificHeatJPerKgK: 1650,
        thermalConductivityWPerMK: 0.18,
        flammability: id === 'torii_guardians_lantern' ? 'non_combustible' : 'slow_burn',
        waterResistance: 'weather_resistant_ip55',
      },
      energy: {
        source: 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: 'Vermilion-lacquered cedar / carved granite joinery',
        energySummary: 'Passive heritage shrine structure; optional candle/LED lantern core',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(Math.max(180, mKg * 2.5)),
        buoyancy: id === 'torii_guardians_lantern' ? 'sinks' : 'floats',
        dropSurvivalM: 0.25,
        structuralNote: 'Traditional mortise-and-tenon wedged beams resist seismic sway',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: id === 'torii_shimenawa_suzu' ? 86 : 46,
        audibleRadiusM: id === 'torii_shimenawa_suzu' ? 55 : 8,
        soundCharacter: id === 'torii_shimenawa_suzu'
          ? 'Warm resonant cast-brass Suzu bell chime & braided rope thud'
          : 'Muted timber knock / wind chime rustle',
      },
      economics: {
        unitCostUsd: id === 'torii_shrine_v2' ? [18_000, 65_000] : [950, 6800],
        annualUpkeepUsd: 420,
        carbonFootprintKgCo2e: Math.round(Math.min(4800, mKg * 0.6)),
        recyclabilityPct: 90,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  if (id === 'staircase_system_v2' || id.startsWith('stair_')) {
    const mKg = Number(Math.max(24, recipeMass).toFixed(0));
    const isMech = id === 'stair_trick_mechanism';
    return {
      domainLabel: isMech
        ? 'Mechanical Trick-Slide Stair Linkage'
        : id === 'stair_balustrade_newel'
          ? 'Turned Balustrade & Lantern Newel'
          : 'Architectural Staircase & Traversal System',
      thermal: {
        idealAmbientRangeC: [5, 38],
        activeOperatingTempC: isMech ? 34 : 21,
        damageOrSpoilTempC: 120,
        specificHeatJPerKgK: 1350,
        thermalConductivityWPerMK: isMech ? 38 : 0.24,
        flammability: isMech ? 'non_combustible' : 'slow_burn',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: isMech ? 'electric_ac' : 'passive_none',
        idleWatts: isMech ? 8 : 0,
        activePeakWatts: isMech ? 750 : 0,
        storedEnergyLabel: isMech ? '24V / 120V Hydraulic Pushrod Drive' : 'IBC-class structural stringers & risers',
        energySummary: isMech ? 'Smooth retractable step transition under load' : 'Code-rated pedestrian load bearing traversal structure',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(Math.max(480, mKg * 1.8)),
        buoyancy: 'sinks',
        dropSurvivalM: 0.2,
        structuralNote: 'Engineered for 4.8 kPa (100 psf) live stair tread & handrail lateral load',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: isMech ? 62 : 52,
        audibleRadiusM: 12,
        soundCharacter: isMech ? 'Soft hydraulic pushrod glide & latch click' : 'Solid hardwood or steel tread footstep',
      },
      economics: {
        unitCostUsd: id === 'staircase_system_v2' ? [12_000, 48_000] : [1800, 8500],
        annualUpkeepUsd: isMech ? 240 : 65,
        carbonFootprintKgCo2e: Math.round(Math.min(4200, mKg * 1.4)),
        recyclabilityPct: 88,
        endOfLifePath: 'reusable_heirloom',
      },
    };
  }

  if (id === 'elevator_hoistway_v2' || id.startsWith('elevator_')) {
    const mKg = Number(Math.max(18, recipeMass).toFixed(0));
    const isCop = id === 'elevator_cop_console';
    return {
      domainLabel: isCop
        ? 'Elevator COP Braille Control Console'
        : id === 'elevator_sling_sheave'
          ? 'Traction Sheave, Sling & Counterweight'
          : 'Passenger Elevator Cab & Hoistway System',
      thermal: {
        idealAmbientRangeC: [5, 40],
        activeOperatingTempC: isCop ? 28 : 44,
        damageOrSpoilTempC: 75,
        specificHeatJPerKgK: 520,
        thermalConductivityWPerMK: 40,
        flammability: 'non_combustible',
        waterResistance: 'indoor_dry',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: isCop ? 14 : 320,
        activePeakWatts: isCop ? 48 : 18_500,
        storedEnergyLabel: isCop ? '24V DC CAN-bus & LED Halo Switches' : '480V 3Φ Gearless PM Traction Motor',
        energySummary: isCop ? 'ADA-compliant tactile floor call & intercom panel' : 'Regenerative counterweight traction hoist system',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: isCop ? 'two_hand' : 'fixed_or_heavy',
        maxSafeLoadKg: isCop ? 25 : 1600,
        buoyancy: 'sinks',
        dropSurvivalM: 0.3,
        structuralNote: 'ASME A17.1-class governor safety brakes & steel T-section guide rails',
      },
      acoustics: {
        idleDb: isCop ? 0 : 28,
        activePeakDb: isCop ? 54 : 62,
        audibleRadiusM: isCop ? 5 : 18,
        soundCharacter: isCop ? 'Crisp floor-select chime & button click' : 'Smooth door glide & quiet traction hum',
      },
      economics: {
        unitCostUsd: id === 'elevator_hoistway_v2' ? [68_000, 185_000] : [2200, 28_000],
        annualUpkeepUsd: isCop ? 120 : 2800,
        carbonFootprintKgCo2e: Math.round(Math.min(28_000, mKg * 2.1)),
        recyclabilityPct: 90,
        endOfLifePath: 'metal_recycle',
      },
    };
  }

  if (id === 'luminaire_fixture_v2' || id.startsWith('lumina_')) {
    const mKg = Number(Math.max(0.4, recipeMass).toFixed(1));
    const isPuck = id === 'lumina_recessed_puck';
    return {
      domainLabel: isPuck
        ? 'CNC Recessed LED Puck Luminaire'
        : id === 'lumina_lantern_dimmer'
          ? 'Beveled Lantern & Wall Dimmer Station'
          : 'Architectural Lighting Fixture System',
      thermal: {
        idealAmbientRangeC: [-15, 45],
        activeOperatingTempC: isPuck ? 52 : 46,
        damageOrSpoilTempC: 92,
        specificHeatJPerKgK: 896,
        thermalConductivityWPerMK: 165,
        flammability: 'non_combustible',
        waterResistance: isPuck ? 'splash_safe' : 'weather_resistant_ip55',
      },
      energy: {
        source: 'electric_ac',
        idleWatts: 0.4,
        activePeakWatts: isPuck ? 14 : id === 'lumina_lantern_dimmer' ? 24 : 68,
        storedEnergyLabel: '120–277V AC Constant-Current LED Driver (95+ CRI)',
        energySummary: 'High-efficiency dimmable LED optical engine (2700K–5000K)',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: mKg > 15 ? 'two_person' : mKg > 4 ? 'two_hand' : 'one_hand',
        maxSafeLoadKg: Math.round(Math.max(6, mKg * 2.5)),
        buoyancy: 'sinks',
        dropSurvivalM: 0.5,
        structuralNote: 'Die-cast aluminum heatsink & tempered glass diffuser lens',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 22,
        audibleRadiusM: 2,
        soundCharacter: 'Silent solid-state LED; faint triac dimmer hum at low settings',
      },
      economics: {
        unitCostUsd: isPuck ? [28, 95] : [180, 1250],
        annualUpkeepUsd: 12,
        carbonFootprintKgCo2e: Number(Math.max(3, mKg * 4.5).toFixed(1)),
        recyclabilityPct: 84,
        endOfLifePath: 'ewaste_certified',
      },
    };
  }

  if (id === 'brachiosaurus_creature_v2' || id.startsWith('brachio_')) {
    const mKg = Number(Math.max(120, recipeMass).toFixed(0));
    const isFull = id === 'brachiosaurus_creature_v2';
    return {
      domainLabel: isFull
        ? 'Brachiosaurus Altithorax (Sauropod)'
        : 'Brachiosaurus Anatomical Sub-Assembly',
      thermal: {
        idealAmbientRangeC: [8, 38],
        activeOperatingTempC: 37,
        damageOrSpoilTempC: 44,
        specificHeatJPerKgK: 3470,
        thermalConductivityWPerMK: 0.45,
        flammability: 'spoilage_sensitive',
        waterResistance: 'living_outdoor',
      },
      energy: {
        source: 'metabolic_living',
        idleWatts: isFull ? 2800 : 280,
        activePeakWatts: isFull ? 14_500 : 1200,
        storedEnergyLabel: 'Herbivorous canopy browser (~200–400 kg foliage/day)',
        energySummary: 'High-pressure cardiovascular system pumping ~9m up the S-neck',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: 'fixed_or_heavy',
        maxSafeLoadKg: Math.round(mKg * 0.18),
        buoyancy: 'neutral',
        dropSurvivalM: 0.4,
        structuralNote: 'Pneumatized cervical vertebrae lighten soaring neck over columnar forelimbs',
      },
      acoustics: {
        idleDb: isFull ? 38 : 0,
        activePeakDb: isFull ? 102 : 68,
        audibleRadiusM: isFull ? 650 : 25,
        soundCharacter: 'Infrasonic chest rumble & earth-shaking columnar footfalls',
      },
      economics: {
        unitCostUsd: isFull ? [85_000, 240_000] : [8500, 28_000],
        annualUpkeepUsd: isFull ? 18_000 : 600,
        carbonFootprintKgCo2e: isFull ? 9200 : 480,
        recyclabilityPct: 100,
        endOfLifePath: 'natural_lifecycle',
      },
    };
  }

  if (id === 'flower_planter_v2' || id.startsWith('planter_') || id === 'apple_harvest_crate') {
    const mKg = Number(Math.max(1.5, recipeMass).toFixed(1));
    return {
      domainLabel: id === 'apple_harvest_crate'
        ? 'Slatted Cedar Orchard Harvest Crate'
        : 'Botanical Planter & Living Arrangement',
      thermal: {
        idealAmbientRangeC: [8, 30],
        activeOperatingTempC: 20,
        damageOrSpoilTempC: 40,
        specificHeatJPerKgK: 2800,
        thermalConductivityWPerMK: 0.28,
        flammability: 'spoilage_sensitive',
        waterResistance: 'living_outdoor',
      },
      energy: {
        source: id === 'planter_botanical_bouquet' || id === 'flower_planter_v2' ? 'metabolic_living' : 'passive_none',
        idleWatts: 0,
        activePeakWatts: 0,
        storedEnergyLabel: id === 'apple_harvest_crate' ? 'Holds ~18–22 kg crisp apples' : 'Photosynthetic foliage + moist rootball',
        energySummary: id === 'apple_harvest_crate' ? 'Ventilated slatted cedar prevents bruising & moisture traps' : 'Regular irrigation & indirect sunlight keep blooms vibrant',
      },
      structural: {
        realWorldMassKg: mKg,
        carryClass: mKg > 16 ? 'two_person' : 'two_hand',
        maxSafeLoadKg: id === 'apple_harvest_crate' ? 32 : 45,
        buoyancy: id === 'apple_harvest_crate' ? 'floats' : 'sinks',
        dropSurvivalM: 0.5,
        structuralNote: id === 'planter_vessel_pot' ? 'Drainage saucer & tiered ceramic/terracotta stand' : 'Handle gently to avoid stem bruising or soil spill',
      },
      acoustics: {
        idleDb: 0,
        activePeakDb: 40,
        audibleRadiusM: 4,
        soundCharacter: 'Soft leaf rustle & hollow cedar/ceramic knock',
      },
      economics: {
        unitCostUsd: [35, 195],
        annualUpkeepUsd: id === 'apple_harvest_crate' ? 5 : 28,
        carbonFootprintKgCo2e: -2.4,
        recyclabilityPct: 95,
        endOfLifePath: 'compostable',
      },
    };
  }

  // --- 11. DEFAULT / CORE FAMILIES / BIOME / CREATURES / ARCHITECTURAL ---
  const isSoft = recipe.family === 'soft_body_xpbd';
  const isCreature = recipe.family === 'creature_ik' || id.includes('trex');
  const isBiome = recipe.family === 'biome_terrain';
  const isGlass = recipe.materialParams.preset === 'optical_glass';

  return {
    domainLabel: isCreature
      ? 'Biomechanical / Prehistoric Organism'
      : isSoft
        ? 'Flexible Textile & Soft-Body Assembly'
        : isBiome
          ? 'Outdoor Terrain & Natural Environment'
          : 'Precision Industrial & Studio Hardware',
    thermal: {
      idealAmbientRangeC: isBiome ? [-20, 45] : [5, 40],
      activeOperatingTempC: isCreature ? 37 : 22,
      damageOrSpoilTempC: isSoft ? 120 : isGlass ? 160 : 240,
      specificHeatJPerKgK: isSoft ? 1400 : isGlass ? 840 : 620,
      thermalConductivityWPerMK: isSoft ? 0.08 : isGlass ? 1.05 : 28,
      flammability: isSoft ? 'flammable' : 'non_combustible',
      waterResistance: isBiome || isCreature ? 'living_outdoor' : 'splash_safe',
    },
    energy: {
      source: isCreature ? 'metabolic_living' : 'passive_none',
      idleWatts: isCreature ? 450 : 0,
      activePeakWatts: isCreature ? 3200 : 0,
      storedEnergyLabel: isCreature ? 'High-output locomotor muscles / actuators' : 'Passive physical assembly',
      energySummary: isCreature ? 'Dynamic bipedal gait energy budget' : 'Zero standby draw · mechanical / static durability',
    },
    structural: {
      realWorldMassKg: Number(Math.max(0.4, recipeMass).toFixed(1)),
      carryClass: recipeMass > 35 ? 'fixed_or_heavy' : recipeMass > 14 ? 'two_person' : recipeMass > 4 ? 'two_hand' : 'one_hand',
      maxSafeLoadKg: Math.round(Math.max(10, recipeMass * 4)),
      buoyancy: isSoft ? 'floats' : 'sinks',
      dropSurvivalM: isGlass ? 0.3 : isSoft ? 10 : 1.4,
      structuralNote: isGlass
        ? 'Optical glass resists scratching but fractures on hard impact'
        : isSoft
          ? 'High-tensile weave absorbs impacts without brittle fracture'
          : 'Grounded meter-scale rigid body with synthesized physics colliders',
    },
    acoustics: {
      idleDb: isBiome ? 32 : 0,
      activePeakDb: isCreature ? 94 : isSoft ? 38 : 66,
      audibleRadiusM: isCreature ? 260 : isSoft ? 4 : 18,
      soundCharacter: isCreature
        ? 'Heavy bipedal footfalls & low-frequency vocal resonance'
        : isSoft
          ? 'Soft fabric flutter & damped air brush'
          : `Resonant ${recipe.audioParams.profile.replace(/_/g, ' ')} impact (~${Math.round(recipe.audioParams.baseFreqHz)} Hz)`,
    },
    economics: {
      unitCostUsd: isCreature ? [12000, 45000] : [85, 650],
      annualUpkeepUsd: isCreature ? 1200 : 18,
      carbonFootprintKgCo2e: Number(Math.max(2, Math.min(1200, recipeMass * 3.8)).toFixed(1)),
      recyclabilityPct: isSoft ? 68 : 85,
      endOfLifePath: isSoft ? 'mixed_recycle' : 'metal_recycle',
    },
  };
}

/**
 * Pure interactive simulation solver: computes live component wear/spoilage,
 * thermal envelope status, active watts/acoustics, and cumulative upkeep cost
 * from the user's simulated Age, Ambient Temp, and Usage Intensity.
 */
export function simulateAssetConditions(
  sim: AssetSimulationProfile,
  lifespan: AssetLifespanProfile,
  inputs: SimulationConditionInputs,
): LiveSimulationReadout {
  const age01 = Math.max(0, Math.min(1, inputs.ageProgress01));
  const ambientC = Math.max(-20, Math.min(50, inputs.ambientTempC));
  const [idealMin, idealMax] = sim.thermal.idealAmbientRangeC;

  // 1. Compute thermal stress & wear/spoilage rate multiplier
  let thermalMult = 1.0;
  let thermalStatus: LiveSimulationReadout['thermalStatus'] = 'optimal';
  let thermalStatusLabel = 'Optimal Envelope';

  if (ambientC >= sim.thermal.damageOrSpoilTempC) {
    thermalStatus = 'critical';
    thermalStatusLabel =
      sim.thermal.flammability === 'spoilage_sensitive'
        ? 'Rapid Spoilage / Heat Danger'
        : 'Thermal Overstress';
    thermalMult = sim.thermal.flammability === 'spoilage_sensitive' ? 3.2 : 2.2;
  } else if (ambientC > idealMax) {
    const excess = ambientC - idealMax;
    thermalStatus = 'warm_stress';
    thermalStatusLabel =
      sim.thermal.flammability === 'spoilage_sensitive'
        ? 'Accelerated Spoilage'
        : 'Warm Accelerated Wear';
    // Q10-inspired food/chemical aging acceleration above ideal storage temperature
    thermalMult = sim.thermal.flammability === 'spoilage_sensitive'
      ? Number((1 + Math.min(2.1, excess * 0.14)).toFixed(2))
      : Number((1 + Math.min(1.0, excess * 0.04)).toFixed(2));
  } else if (ambientC < idealMin) {
    const deficit = idealMin - ambientC;
    thermalStatus = 'cold_stress';
    thermalStatusLabel =
      sim.energy.source === 'battery_dc'
        ? 'Cold Battery Derating'
        : sim.thermal.flammability === 'spoilage_sensitive'
          ? 'Freeze / Chill Stress'
          : 'Cold Mechanical Stiffness';
    thermalMult = Number((1 + Math.min(0.85, deficit * 0.035)).toFixed(2));
  }

  const usageMult =
    inputs.usage === 'idle' ? 0.65 : inputs.usage === 'heavy' ? 1.65 : 1.0;

  const wearRateMultiplier = Number((thermalMult * usageMult).toFixed(2));

  // 2. Choose reference horizon from the asset's primary consumable item(s)
  const itemMaxHours = lifespan.items.map((it) => Math.max(1, it.maxHours));
  const sortedHours = [...itemMaxHours].sort((a, b) => a - b);
  // Use median-to-upper consumable span as the 100% scrubber horizon so both fast & slow consumables are legible
  const horizonHours = sortedHours[Math.min(sortedHours.length - 1, Math.floor(sortedHours.length * 0.7))] ?? 8760;
  const elapsedHours = age01 * horizonHours;

  // 3. Evaluate remaining health per consumable/wear part
  const itemStatuses: SimulatedItemStatus[] = lifespan.items.map((it) => {
    const baseMidHours = Math.max(1, (it.minHours + it.maxHours) * 0.5);
    const effectiveLifespanHours = Math.max(0.5, baseMidHours / wearRateMultiplier);
    const usedRatio = elapsedHours / effectiveLifespanHours;
    const remainingPct = Math.max(0, Math.min(100, Math.round((1 - usedRatio) * 100)));
    const status: SimulatedItemStatus['status'] =
      remainingPct <= 10 ? 'replace_now' : remainingPct <= 30 ? 'service_soon' : 'good';
    return {
      id: it.id,
      partName: it.partName,
      remainingPct,
      status,
      effectiveLifespanHours,
    };
  });

  const overallHealthPct =
    itemStatuses.length > 0
      ? Math.round(itemStatuses.reduce((sum, s) => sum + s.remainingPct, 0) / itemStatuses.length)
      : 100;
  const alertsCount = itemStatuses.filter((s) => s.status !== 'good').length;

  // 4. Active thermal surface temperature, watts & acoustics
  const loadFrac = inputs.usage === 'idle' ? 0.08 : inputs.usage === 'heavy' ? 1.0 : 0.48;
  const selfHeatRise = Math.max(0, sim.thermal.activeOperatingTempC - 22) * loadFrac;
  const estimatedSurfaceTempC = Number((ambientC + selfHeatRise).toFixed(1));

  const activePowerWatts = Number(
    (sim.energy.idleWatts + (sim.energy.activePeakWatts - sim.energy.idleWatts) * loadFrac).toFixed(1),
  );

  const activeNoiseDb = Math.round(
    sim.acoustics.idleDb + (sim.acoustics.activePeakDb - sim.acoustics.idleDb) * loadFrac,
  );
  const effectiveAudibleRadiusM =
    activeNoiseDb <= 20
      ? 0
      : Math.max(1, Math.round(sim.acoustics.audibleRadiusM * (0.25 + 0.75 * loadFrac)));

  const elapsedYears = elapsedHours / (24 * 365);
  const cumulativeUpkeepUsd = Math.round(sim.economics.annualUpkeepUsd * elapsedYears * usageMult);

  return {
    elapsedHours,
    elapsedFormatted: formatSimDuration(elapsedHours),
    overallHealthPct,
    wearRateMultiplier,
    thermalStatus,
    thermalStatusLabel,
    estimatedSurfaceTempC,
    activePowerWatts,
    activeNoiseDb,
    effectiveAudibleRadiusM,
    cumulativeUpkeepUsd,
    alertsCount,
    itemStatuses,
  };
}
