/**
 * Pure deterministic data model, ballistic/attachment math, and interactive
 * weapon state machine for the Meraki Forge Armory & Sanctuary Weapons Studio.
 */

export type WeaponId =
  | 'wpn_scar_tactical'
  | 'wpn_fy71_battle'
  | 'wpn_dsg1_sniper'
  | 'wpn_fn_p90_sg1'
  | 'wpn_gauss_mk4'
  | 'wpn_rpg7v_launcher'
  | 'wpn_singularity_cannon'
  | 'wpn_matok_staff'
  | 'wpn_particle_magnum'
  | 'wpn_anti_replicator'
  | 'wpn_zatniktel'
  | 'wpn_astral_kintsugi_staff'
  | 'wpn_kintsugi_odachi'
  | 'wpn_astral_codex_grimoire';

export type WeaponClassTag =
  | 'Assault Rifle'
  | 'Battle Rifle'
  | 'Precision Sniper'
  | 'Bullpup PDW'
  | 'Gauss Rail Rifle'
  | 'Rocket Launcher'
  | 'Singularity Heavy'
  | 'Plasma Staff'
  | 'Energy Revolver'
  | 'Wave Disruptor'
  | 'Arc Sidearm'
  | 'Arcane Staff'
  | 'Forged Odachi'
  | 'Arcane Grimoire';

export type WeaponDomain = 'firearm' | 'sanctuary';

export type OpticAttachmentId =
  | 'iron_sights'
  | 'reflex_red_dot'
  | 'acog_4x'
  | 'thermal_10x';

export type MuzzleAttachmentId =
  | 'flash_hider'
  | 'tactical_suppressor';

export type UnderbarrelAttachmentId =
  | 'none_rail'
  | 'target_laser'
  | 'vertical_foregrip'
  | 'emp_launcher_40mm';

export type MunitionId =
  | 'fmj_556'
  | 'incendiary_tracer'
  | 'gauss_sabot'
  | 'ap_57x28'
  | 'tungsten_flechette'
  | 'pg7v_heat'
  | 'micro_singularity'
  | 'liquid_naquadah'
  | 'satedan_particle'
  | 'monomer_wave'
  | 'goauld_arc';

export type SanctuaryAttachmentId =
  | 'holo_astrolabe'
  | 'mana_amplifier'
  | 'cryo_bayonet'
  | 'hearth_lantern';

export interface OpticSpec {
  id: OpticAttachmentId;
  index: number;
  label: string;
  shortLabel: string;
  zoomX: number;
  thermalOverlay: boolean;
}

export interface MuzzleSpec {
  id: MuzzleAttachmentId;
  index: number;
  label: string;
  shortLabel: string;
  recoilMult: number;
  cloakSafe: boolean;
  noiseDbDelta: number;
}

export interface UnderbarrelSpec {
  id: UnderbarrelAttachmentId;
  index: number;
  label: string;
  shortLabel: string;
  recoilMult: number;
  hipfireBloomMult: number;
  hasAltFireEmp: boolean;
}

export interface MunitionSpec {
  id: MunitionId;
  index: number;
  label: string;
  shortLabel: string;
  caliberNote: string;
  damageMult: number;
  armorPenMult: number;
  accentHex: string;
  emissiveHex: string;
  tracerEffect: 'ballistic' | 'incendiary' | 'rail' | 'rocket' | 'singularity' | 'plasma' | 'particle' | 'wave' | 'arc';
}

export interface SanctuaryAttachmentSpec {
  id: SanctuaryAttachmentId;
  label: string;
  shortLabel: string;
  effectNote: string;
  accentHex: string;
}

export const OPTIC_SPECS: readonly OpticSpec[] = [
  { id: 'iron_sights', index: 0, label: 'Tritium Iron Sights (1.0x)', shortLabel: 'Iron 1x', zoomX: 1.0, thermalOverlay: false },
  { id: 'reflex_red_dot', index: 1, label: 'Reflex Red Dot Sight (1.25x)', shortLabel: 'Red Dot', zoomX: 1.25, thermalOverlay: false },
  { id: 'acog_4x', index: 2, label: 'Assault Scope 4x (ACOG)', shortLabel: 'ACOG 4x', zoomX: 4.0, thermalOverlay: false },
  { id: 'thermal_10x', index: 3, label: 'Thermal Sniper 10x (FLIR)', shortLabel: 'Thermal 10x', zoomX: 10.0, thermalOverlay: true },
] as const;

export const MUZZLE_SPECS: readonly MuzzleSpec[] = [
  { id: 'flash_hider', index: 0, label: 'Standard Flash Hider', shortLabel: 'Flash Hider', recoilMult: 1.0, cloakSafe: false, noiseDbDelta: 0 },
  { id: 'tactical_suppressor', index: 1, label: 'Tactical Suppressor (Cloak-Safe, -25% Recoil)', shortLabel: 'Suppressor', recoilMult: 0.75, cloakSafe: true, noiseDbDelta: -32 },
] as const;

export const UNDERBARREL_SPECS: readonly UnderbarrelSpec[] = [
  { id: 'none_rail', index: 0, label: 'Standard Handguard Rail (None)', shortLabel: 'Bare Rail', recoilMult: 1.0, hipfireBloomMult: 1.0, hasAltFireEmp: false },
  { id: 'target_laser', index: 1, label: 'Tactical Target Laser (-50% Hipfire Bloom)', shortLabel: 'Laser', recoilMult: 1.0, hipfireBloomMult: 0.5, hasAltFireEmp: false },
  { id: 'vertical_foregrip', index: 2, label: 'Vertical Foregrip (-40% Recoil)', shortLabel: 'Foregrip', recoilMult: 0.6, hipfireBloomMult: 0.9, hasAltFireEmp: false },
  { id: 'emp_launcher_40mm', index: 3, label: '40mm EMP Grenade Launcher (Alt-Fire)', shortLabel: '40mm EMP', recoilMult: 0.92, hipfireBloomMult: 1.0, hasAltFireEmp: true },
] as const;

export const MUNITION_SPECS: readonly MunitionSpec[] = [
  { id: 'fmj_556', index: 0, label: 'Standard 5.56mm FMJ', shortLabel: '5.56 FMJ', caliberNote: '5.56×45mm NATO', damageMult: 1.0, armorPenMult: 1.0, accentHex: '#d4a84f', emissiveHex: '#ffcf6e', tracerEffect: 'ballistic' },
  { id: 'incendiary_tracer', index: 1, label: 'Incendiary Tracers', shortLabel: 'Incendiary', caliberNote: 'Thermal Tracer Core', damageMult: 1.15, armorPenMult: 1.08, accentHex: '#f97316', emissiveHex: '#ff6a1a', tracerEffect: 'incendiary' },
  { id: 'gauss_sabot', index: 2, label: 'Gauss Overcharge Sabot', shortLabel: 'Gauss Sabot', caliberNote: '4mm Hyper-Velocity', damageMult: 1.45, armorPenMult: 1.85, accentHex: '#38bdf8', emissiveHex: '#00d8ff', tracerEffect: 'rail' },
  { id: 'ap_57x28', index: 3, label: '5.7×28mm Armor-Piercing', shortLabel: '5.7mm AP', caliberNote: '5.7×28mm NATO AP', damageMult: 1.08, armorPenMult: 1.45, accentHex: '#f59e0b', emissiveHex: '#ffd166', tracerEffect: 'ballistic' },
  { id: 'tungsten_flechette', index: 4, label: 'Tungsten Rail Flechette', shortLabel: 'Flechette', caliberNote: 'Sub-Caliber Tungsten', damageMult: 1.32, armorPenMult: 1.75, accentHex: '#60a5fa', emissiveHex: '#7dd3fc', tracerEffect: 'rail' },
  { id: 'pg7v_heat', index: 5, label: 'PG-7V HEAT Warhead', shortLabel: 'PG-7V HEAT', caliberNote: '85mm Shaped Charge', damageMult: 2.2, armorPenMult: 2.0, accentHex: '#65a30d', emissiveHex: '#ff8a2a', tracerEffect: 'rocket' },
  { id: 'micro_singularity', index: 6, label: 'Micro-Singularity Shell', shortLabel: 'Singularity', caliberNote: 'Naquadah Core', damageMult: 2.5, armorPenMult: 2.5, accentHex: '#8b5cf6', emissiveHex: '#c084fc', tracerEffect: 'singularity' },
  { id: 'liquid_naquadah', index: 7, label: 'Liquid-Naquadah Plasma', shortLabel: 'Naquadah', caliberNote: 'Plasma Bolt', damageMult: 1.7, armorPenMult: 1.6, accentHex: '#fbbf24', emissiveHex: '#ffae24', tracerEffect: 'plasma' },
  { id: 'satedan_particle', index: 8, label: 'Satedan Particle Charge', shortLabel: 'Particle', caliberNote: 'Energy Cell', damageMult: 1.6, armorPenMult: 1.5, accentHex: '#ef4444', emissiveHex: '#ff4f4f', tracerEffect: 'particle' },
  { id: 'monomer_wave', index: 9, label: 'Monomer Disruption Wave', shortLabel: 'Disruptor', caliberNote: 'Coherent Wave', damageMult: 1.8, armorPenMult: 2.2, accentHex: '#06b6d4', emissiveHex: '#22d3ee', tracerEffect: 'wave' },
  { id: 'goauld_arc', index: 10, label: "Goa'uld Naquadah Arc", shortLabel: 'Arc Coil', caliberNote: 'Bi-Phase Discharge', damageMult: 1.35, armorPenMult: 1.4, accentHex: '#22d3ee', emissiveHex: '#67e8f9', tracerEffect: 'arc' },
] as const;

export const SANCTUARY_ATTACHMENT_SPECS: readonly SanctuaryAttachmentSpec[] = [
  { id: 'holo_astrolabe', label: 'Holo Astrolabe Sight', shortLabel: 'Astrolabe', effectNote: 'Harmonic aim rings (+25% crit)', accentHex: '#f5b942' },
  { id: 'mana_amplifier', label: 'Kintsugi Mana Amplifier Muzzle', shortLabel: 'Mana Amp', effectNote: 'Gold-vein resonance (+35% arcane)', accentHex: '#fbbf24' },
  { id: 'cryo_bayonet', label: 'Cryo-Plasma Bayonet', shortLabel: 'Cryo Blade', effectNote: 'Frost-lance melee finisher', accentHex: '#38bdf8' },
  { id: 'hearth_lantern', label: 'Sanctuary Hearth Lantern Charm', shortLabel: 'Lantern', effectNote: 'Warm ward glow (+regen aura)', accentHex: '#fb923c' },
] as const;

export interface WeaponSpec {
  id: WeaponId;
  shortLabel: string;
  name: string;
  domain: WeaponDomain;
  classTag: WeaponClassTag;
  description: string;
  caliber: string;
  rpm: number;
  magSize: number;
  muzzleVelocityMs: number;
  baseRecoil: number;
  baseDamage: number;
  massKg: number;
  seed: number;
  supportsFirearmAttachments: boolean;
  defaultOptic: OpticAttachmentId;
  defaultMuzzle: MuzzleAttachmentId;
  defaultUnderbarrel: UnderbarrelAttachmentId;
  defaultMunition: MunitionId;
  modes: readonly string[];
  specialNote: string;
  searchKeywords: string;
}

export const WEAPON_SPECS: readonly WeaponSpec[] = [
  {
    id: 'wpn_scar_tactical',
    shortLabel: 'SCAR Tactical Rifle',
    name: 'SCAR Tactical Rifle (5.56×45mm NATO)',
    domain: 'firearm',
    classTag: 'Assault Rifle',
    description: 'Balanced modular assault rifle with monolithic Picatinny top rail, folding telescopic stock, 720 RPM gas-piston action, and 30-round magazine. Supports all 4 modular attachment slots.',
    caliber: '5.56×45mm NATO',
    rpm: 720,
    magSize: 30,
    muzzleVelocityMs: 880,
    baseRecoil: 1.0,
    baseDamage: 34,
    massKg: 3.3,
    seed: 17001,
    supportsFirearmAttachments: true,
    defaultOptic: 'reflex_red_dot',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'vertical_foregrip',
    defaultMunition: 'fmj_556',
    modes: ['AUTO', 'BURST', 'SEMI'],
    specialNote: 'Modular NATO assault platform',
    searchKeywords: 'scar tactical assault rifle 5.56 nato fde gun firearm weapon modular',
  },
  {
    id: 'wpn_fy71_battle',
    shortLabel: 'FY71 Battle Rifle',
    name: 'FY71 Battle Rifle (7.62×39mm Soviet)',
    domain: 'firearm',
    classTag: 'Battle Rifle',
    description: 'Heavy-hitting tactical battle rifle chambered in 7.62×39mm Soviet with curved 30-round steel-ribbed magazine, higher recoil impulse (600 RPM), and full rail modularity.',
    caliber: '7.62×39mm Soviet',
    rpm: 600,
    magSize: 30,
    muzzleVelocityMs: 730,
    baseRecoil: 1.42,
    baseDamage: 46,
    massKg: 3.9,
    seed: 17002,
    supportsFirearmAttachments: true,
    defaultOptic: 'acog_4x',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'incendiary_tracer',
    modes: ['AUTO', 'SEMI'],
    specialNote: 'High stopping power & heavier kick',
    searchKeywords: 'fy71 battle rifle 7.62 soviet crysis ak heavy gun firearm weapon',
  },
  {
    id: 'wpn_dsg1_sniper',
    shortLabel: 'DSG-1 Precision Sniper',
    name: 'DSG-1 Precision Sniper (.338 Lapua Magnum)',
    domain: 'firearm',
    classTag: 'Precision Sniper',
    description: 'Long-range semi-auto marksman sniper rifle with free-floated fluted barrel, folding twin bipod legs, thumbhole precision chassis, 120 RPM cycle, and 10-round box magazine.',
    caliber: '.338 Lapua Magnum',
    rpm: 120,
    magSize: 10,
    muzzleVelocityMs: 935,
    baseRecoil: 2.1,
    baseDamage: 118,
    massKg: 6.4,
    seed: 17003,
    supportsFirearmAttachments: true,
    defaultOptic: 'thermal_10x',
    defaultMuzzle: 'tactical_suppressor',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'tungsten_flechette',
    modes: ['SEMI'],
    specialNote: 'Semi-auto anti-material precision',
    searchKeywords: 'dsg1 dsg-1 precision sniper 338 lapua magnum rifle marksman thermal flir gun weapon',
  },
  {
    id: 'wpn_fn_p90_sg1',
    shortLabel: 'FN P90 SG-1 Tactical',
    name: 'FN P90 SG-1 Tactical (5.7×28mm NATO AP)',
    domain: 'firearm',
    classTag: 'Bullpup PDW',
    description: 'Compact 900 RPM bullpup personal defense weapon featuring the signature translucent top-mounted 50-round horizontal magazine, thumbhole polymer chassis, and AP penetrator rounds.',
    caliber: '5.7×28mm NATO AP',
    rpm: 900,
    magSize: 50,
    muzzleVelocityMs: 715,
    baseRecoil: 0.68,
    baseDamage: 24,
    massKg: 2.6,
    seed: 17004,
    supportsFirearmAttachments: true,
    defaultOptic: 'reflex_red_dot',
    defaultMuzzle: 'tactical_suppressor',
    defaultUnderbarrel: 'target_laser',
    defaultMunition: 'ap_57x28',
    modes: ['AUTO', 'SEMI'],
    specialNote: '50-rd top horizontal translucent mag',
    searchKeywords: 'fn p90 sg1 sg-1 stargate bullpup pdw smg 5.7 armor piercing gun firearm weapon',
  },
  {
    id: 'wpn_gauss_mk4',
    shortLabel: 'Bullpup Gauss Rifle Mk4',
    name: 'Modular Bullpup Gauss Rifle Mk4 (4mm Rail Slug)',
    domain: 'firearm',
    classTag: 'Gauss Rail Rifle',
    description: 'Electromagnetic coil-accelerated bullpup railgun firing 4mm hyper-velocity slugs at 2,400 m/s. Features glowing copper-cyan capacitor banks, twin parallel acceleration rails, and an 8-round rear mag.',
    caliber: '4mm Hyper-Velocity Slug',
    rpm: 150,
    magSize: 8,
    muzzleVelocityMs: 2400,
    baseRecoil: 1.55,
    baseDamage: 145,
    massKg: 5.1,
    seed: 17005,
    supportsFirearmAttachments: true,
    defaultOptic: 'acog_4x',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'target_laser',
    defaultMunition: 'gauss_sabot',
    modes: ['RAIL', 'OVERCHARGE'],
    specialNote: '2,400 m/s electromagnetic acceleration',
    searchKeywords: 'gauss mk4 bullpup railgun rail rifle electromagnetic hyper velocity 4mm sabot gun weapon',
  },
  {
    id: 'wpn_rpg7v_launcher',
    shortLabel: 'RPG-7V Warhead Launcher',
    name: 'RPG-7V Vanguard Warhead Launcher (85mm HEAT)',
    domain: 'firearm',
    classTag: 'Rocket Launcher',
    description: 'Shoulder-fired anti-armor launcher armed with a bulbous 85mm PG-7V HEAT warhead, flared exhaust venturi cone, dual Bakelite grips, heat shield shroud, and selectable DUMBFIRE / GUIDED_LOCK homing.',
    caliber: '85mm PG-7V HEAT',
    rpm: 18,
    magSize: 1,
    muzzleVelocityMs: 295,
    baseRecoil: 2.8,
    baseDamage: 420,
    massKg: 7.0,
    seed: 17006,
    supportsFirearmAttachments: true,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'pg7v_heat',
    modes: ['DUMBFIRE', 'GUIDED_LOCK'],
    specialNote: 'Selectable rocket guidance lock',
    searchKeywords: 'rpg7 rpg-7v launcher rocket warhead heat 85mm vanguard heavy gun weapon dumbfire guided',
  },
  {
    id: 'wpn_singularity_cannon',
    shortLabel: 'Thermo Singularity Cannon',
    name: 'Thermo Singularity Cannon (Micro-Singularity Core)',
    domain: 'firearm',
    classTag: 'Singularity Heavy',
    description: 'Heavy experimental gravitational cannon housing an exposed micro-singularity black-hole containment chamber ringed by triple magnetic stabilizer coils and Naquadah cooling fins.',
    caliber: 'Micro-Singularity / Naquadah',
    rpm: 24,
    magSize: 3,
    muzzleVelocityMs: 140,
    baseRecoil: 2.4,
    baseDamage: 680,
    massKg: 9.8,
    seed: 17007,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'micro_singularity',
    modes: ['VORTEX', 'COLLAPSE'],
    specialNote: 'Orbiting gravity well containment core',
    searchKeywords: 'thermo singularity cannon black hole naquadah heavy energy gun sci-fi weapon',
  },
  {
    id: 'wpn_matok_staff',
    shortLabel: "Ma'tok Jaffa Staff Weapon",
    name: "Ma'tok Jaffa Staff Weapon (Liquid-Naquadah Plasma)",
    domain: 'firearm',
    classTag: 'Plasma Staff',
    description: "Iconic tall Jaffa bronze-and-obsidian polearm whose four articulated petal emitter blades hinge wide open to discharge blazing Liquid-Naquadah plasma bolts with concussive splash.",
    caliber: 'Liquid-Naquadah Plasma',
    rpm: 48,
    magSize: 20,
    muzzleVelocityMs: 410,
    baseRecoil: 1.1,
    baseDamage: 95,
    massKg: 4.5,
    seed: 17008,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'liquid_naquadah',
    modes: ['PLASMA_BOLT', 'SPLASH_BURST'],
    specialNote: 'Articulated 4-petal hinged plasma emitter',
    searchKeywords: 'matok ma tok jaffa staff stargate liquid naquadah plasma weapon energy polearm',
  },
  {
    id: 'wpn_particle_magnum',
    shortLabel: "Ronon's Particle Magnum",
    name: "Ronon Dex's Particle Magnum (Satedan Cell)",
    domain: 'firearm',
    classTag: 'Energy Revolver',
    description: 'Heavy antique-bronze Satedan energy revolver with sculpted cooling ribs, exposed red glowing particle power cell, and selector dial for STUN, INCINERATE, or CLEANSE firing modes.',
    caliber: 'Satedan Particle Cell',
    rpm: 180,
    magSize: 12,
    muzzleVelocityMs: 920,
    baseRecoil: 1.35,
    baseDamage: 110,
    massKg: 2.1,
    seed: 17009,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'satedan_particle',
    modes: ['STUN', 'INCINERATE', 'CLEANSE'],
    specialNote: 'Selectable STUN / INCINERATE / CLEANSE cell',
    searchKeywords: 'ronon dex particle magnum satedan revolver pistol stun incinerate cleanse stargate weapon',
  },
  {
    id: 'wpn_anti_replicator',
    shortLabel: 'Anti-Replicator Disruptor',
    name: 'Anti-Replicator Disruptor (Coherent Monomer Wave)',
    domain: 'firearm',
    classTag: 'Wave Disruptor',
    description: 'Sleek curved-chassis coherent-wave rifle with stacked twin cyan induction emitter rings that emit auto-frequency-rotating anti-Replicator monomer disruption pulses.',
    caliber: 'Coherent Monomer Wave',
    rpm: 90,
    magSize: 16,
    muzzleVelocityMs: 1150,
    baseRecoil: 0.72,
    baseDamage: 130,
    massKg: 3.4,
    seed: 17010,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'monomer_wave',
    modes: ['FREQ_AUTO', 'OVERDRIVE_WAVE'],
    specialNote: 'Auto-rotating wave frequency emitter',
    searchKeywords: 'anti replicator disruptor arg coherent monomer wave cannon stargate energy gun weapon',
  },
  {
    id: 'wpn_zatniktel',
    shortLabel: "Zat'nik'tel",
    name: "Zat'nik'tel (Goa'uld Naquadah Arc)",
    domain: 'firearm',
    classTag: 'Arc Sidearm',
    description: "Sculpted coiled-serpent Goa'uld energy sidearm in patinated dark gold with glowing turquoise Naquadah arc nodes. Escalating charge effect: 1 shot stun, 2 shots kill, 3 shots disintegrate.",
    caliber: "Goa'uld Naquadah Arc",
    rpm: 150,
    magSize: 9,
    muzzleVelocityMs: 680,
    baseRecoil: 0.55,
    baseDamage: 75,
    massKg: 1.2,
    seed: 17011,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'goauld_arc',
    modes: ['STUN_1', 'KILL_2', 'DISINTEGRATE_3'],
    specialNote: '1 shot stun · 2 kill · 3 disintegrate',
    searchKeywords: 'zat zatniktel goauld naquadah arc serpent pistol sidearm stun kill disintegrate stargate weapon',
  },
  {
    id: 'wpn_astral_kintsugi_staff',
    shortLabel: 'Astral Kintsugi Staff',
    name: 'Astral Kintsugi Staff (Sanctuary Arcane)',
    domain: 'sanctuary',
    classTag: 'Arcane Staff',
    description: 'Tall obsidian ceramic-and-heartwood arcane staff fractured with luminous molten-gold kintsugi veins, crowned by nested rotating brass astrolabe rings and a levitating astral star core.',
    caliber: 'Astral Mana Conduit',
    rpm: 54,
    magSize: 12,
    muzzleVelocityMs: 520,
    baseRecoil: 0.4,
    baseDamage: 125,
    massKg: 2.8,
    seed: 17012,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'monomer_wave',
    modes: ['STARBOLT', 'ASTRAL_NOVA'],
    specialNote: 'Supports full Sanctuary Attachment Kit',
    searchKeywords: 'astral kintsugi staff sanctuary arcane melee gold obsidian astrolabe magic weapon',
  },
  {
    id: 'wpn_kintsugi_odachi',
    shortLabel: 'Kintsugi Odachi & Saya',
    name: 'Kintsugi Odachi & Saya (Sanctuary Forged Blade)',
    domain: 'sanctuary',
    classTag: 'Forged Odachi',
    description: 'Masterwork sweeping curved odachi sword repaired with molten gold kintsugi veins along its brushed steel spine, cutout brass tsuba guard, diamond-wrapped tsuka grip, and companion black-gold lacquered saya scabbard.',
    caliber: 'Forged Kintsugi Steel',
    rpm: 95,
    magSize: 1,
    muzzleVelocityMs: 0,
    baseRecoil: 0.25,
    baseDamage: 165,
    massKg: 2.15,
    seed: 17013,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'liquid_naquadah',
    modes: ['IAIJUTSU', 'GOLD_ARC_SLASH'],
    specialNote: 'Companion saya draws smoothly on toggle/explode',
    searchKeywords: 'kintsugi odachi saya katana sword sanctuary melee gold blade forged japan weapon',
  },
  {
    id: 'wpn_astral_codex_grimoire',
    shortLabel: 'Astral Codex Grimoire',
    name: 'Astral Codex Grimoire (Sanctuary Arcane Tome)',
    domain: 'sanctuary',
    classTag: 'Arcane Grimoire',
    description: 'Floating gilded obsidian-leather spellbook with embossed brass corner guards, spine clasps, illuminated constellation parchment pages, and a glowing holographic astral sigil ring. Hinges open or closed.',
    caliber: 'Illuminated Astral Sigil',
    rpm: 65,
    magSize: 7,
    muzzleVelocityMs: 420,
    baseRecoil: 0.15,
    baseDamage: 108,
    massKg: 1.65,
    seed: 17014,
    supportsFirearmAttachments: false,
    defaultOptic: 'iron_sights',
    defaultMuzzle: 'flash_hider',
    defaultUnderbarrel: 'none_rail',
    defaultMunition: 'micro_singularity',
    modes: ['CONSTELLATION', 'WARD_SEAL'],
    specialNote: 'Hinged cover opens & illuminates astral ring',
    searchKeywords: 'astral codex grimoire book tome spellbook sanctuary arcane magic gold constellation weapon',
  },
] as const;

export function getWeaponSpec(id: string): WeaponSpec {
  return WEAPON_SPECS.find((w) => w.id === id) ?? WEAPON_SPECS[0];
}

export function getOpticSpec(indexOrId: number | OpticAttachmentId): OpticSpec {
  if (typeof indexOrId === 'string') {
    return OPTIC_SPECS.find((o) => o.id === indexOrId) ?? OPTIC_SPECS[0];
  }
  const idx = Math.max(0, Math.min(OPTIC_SPECS.length - 1, Math.round(indexOrId)));
  return OPTIC_SPECS[idx];
}

export function getMuzzleSpec(indexOrId: number | MuzzleAttachmentId): MuzzleSpec {
  if (typeof indexOrId === 'string') {
    return MUZZLE_SPECS.find((m) => m.id === indexOrId) ?? MUZZLE_SPECS[0];
  }
  const idx = Math.max(0, Math.min(MUZZLE_SPECS.length - 1, Math.round(indexOrId)));
  return MUZZLE_SPECS[idx];
}

export function getUnderbarrelSpec(indexOrId: number | UnderbarrelAttachmentId): UnderbarrelSpec {
  if (typeof indexOrId === 'string') {
    return UNDERBARREL_SPECS.find((u) => u.id === indexOrId) ?? UNDERBARREL_SPECS[0];
  }
  const idx = Math.max(0, Math.min(UNDERBARREL_SPECS.length - 1, Math.round(indexOrId)));
  return UNDERBARREL_SPECS[idx];
}

export function getMunitionSpec(indexOrId: number | MunitionId): MunitionSpec {
  if (typeof indexOrId === 'string') {
    return MUNITION_SPECS.find((a) => a.id === indexOrId) ?? MUNITION_SPECS[0];
  }
  const idx = Math.max(0, Math.min(MUNITION_SPECS.length - 1, Math.round(indexOrId)));
  return MUNITION_SPECS[idx];
}

export interface FieldStripPartSpec {
  tierName: 'tier_upper_receiver' | 'tier_lower_receiver' | 'tier_barrel' | 'tier_magazine' | 'tier_stock' | 'tier_attachments';
  label: string;
  engineeringNote: string;
}

export interface WeaponArmorerProfile {
  actionSystem: string;
  barrelTwist: string;
  effectiveRangeM: number;
  isCasedFirearm: boolean;
  caseMassGrams: number;
  bottomEject?: boolean;
}

const ARMORER_PROFILES: Record<WeaponId, WeaponArmorerProfile> = {
  wpn_scar_tactical: {
    actionSystem: 'Short-stroke gas piston',
    barrelTwist: '1:7" RH (6-groove)',
    effectiveRangeM: 500,
    isCasedFirearm: true,
    caseMassGrams: 4.0,
  },
  wpn_fy71_battle: {
    actionSystem: 'Long-stroke gas piston',
    barrelTwist: '1:9.45" RH (4-groove)',
    effectiveRangeM: 400,
    isCasedFirearm: true,
    caseMassGrams: 7.9,
  },
  wpn_dsg1_sniper: {
    actionSystem: 'Gas-operated rotating bolt',
    barrelTwist: '1:10" RH (fluted)',
    effectiveRangeM: 1500,
    isCasedFirearm: true,
    caseMassGrams: 16.2,
  },
  wpn_fn_p90_sg1: {
    actionSystem: 'Straight blowback (bullpup)',
    barrelTwist: '1:9" RH',
    effectiveRangeM: 200,
    isCasedFirearm: true,
    caseMassGrams: 2.0,
    bottomEject: true,
  },
  wpn_gauss_mk4: {
    actionSystem: 'EM linear coil accelerator',
    barrelTwist: 'Sabot rail (0-twist)',
    effectiveRangeM: 1800,
    isCasedFirearm: false,
    caseMassGrams: 6.5,
  },
  wpn_rpg7v_launcher: {
    actionSystem: 'Recoilless smoothbore tube',
    barrelTwist: 'Fin-stabilized',
    effectiveRangeM: 350,
    isCasedFirearm: false,
    caseMassGrams: 2200,
  },
  wpn_singularity_cannon: {
    actionSystem: 'Graviton containment yoke',
    barrelTwist: 'Field-lensed',
    effectiveRangeM: 600,
    isCasedFirearm: false,
    caseMassGrams: 500,
  },
  wpn_matok_staff: {
    actionSystem: 'Hinged plasma aperture',
    barrelTwist: 'Focused arc',
    effectiveRangeM: 180,
    isCasedFirearm: false,
    caseMassGrams: 120,
  },
  wpn_particle_magnum: {
    actionSystem: 'Rotary particle cell',
    barrelTwist: 'Ion-channeled',
    effectiveRangeM: 120,
    isCasedFirearm: false,
    caseMassGrams: 40,
  },
  wpn_anti_replicator: {
    actionSystem: 'Tri-ring harmonic wave',
    barrelTwist: 'Phased wave',
    effectiveRangeM: 150,
    isCasedFirearm: false,
    caseMassGrams: 50,
  },
  wpn_zatniktel: {
    actionSystem: 'Serpent naquadah arc coil',
    barrelTwist: 'Omni-arc',
    effectiveRangeM: 80,
    isCasedFirearm: false,
    caseMassGrams: 15,
  },
  wpn_astral_kintsugi_staff: {
    actionSystem: 'Gimbaled arcane focus',
    barrelTwist: 'N/A',
    effectiveRangeM: 45,
    isCasedFirearm: false,
    caseMassGrams: 0,
  },
  wpn_kintsugi_odachi: {
    actionSystem: 'Forged shinogi-zukuri blade',
    barrelTwist: 'N/A',
    effectiveRangeM: 2,
    isCasedFirearm: false,
    caseMassGrams: 0,
  },
  wpn_astral_codex_grimoire: {
    actionSystem: 'Illuminated sigil conduit',
    barrelTwist: 'N/A',
    effectiveRangeM: 30,
    isCasedFirearm: false,
    caseMassGrams: 0,
  },
};

export function getWeaponArmorerProfile(weaponId: WeaponId): WeaponArmorerProfile {
  return ARMORER_PROFILES[weaponId];
}

export function getWeaponFieldStripParts(weaponId: WeaponId): FieldStripPartSpec[] {
  if (weaponId === 'wpn_rpg7v_launcher') {
    return [
      { tierName: 'tier_upper_receiver', label: 'Launch Tube & Venturi', engineeringNote: 'Smoothbore steel tube with bell exhaust cone directing blast rearward for zero net recoil.' },
      { tierName: 'tier_lower_receiver', label: 'Trigger Pack & Wood Grips', engineeringNote: 'Dual Bakelite grips and mechanical hammer igniting the rocket booster primer cap.' },
      { tierName: 'tier_magazine', label: 'PG-7V HEAT Warhead', engineeringNote: '85mm shaped-charge rocket with piezo impact fuze and 4 folding stabilizing tail fins.' },
      { tierName: 'tier_attachments', label: 'Optic & Rail Mounts', engineeringNote: 'Top Picatinny bridge and dovetail mount for ranging reticles or night optics.' },
    ];
  }
  if (weaponId === 'wpn_fn_p90_sg1') {
    return [
      { tierName: 'tier_upper_receiver', label: 'Optic Bridge & Bolt', engineeringNote: 'Monolithic aluminum upper housing the blowback bolt and dual charging handles.' },
      { tierName: 'tier_lower_receiver', label: 'Polymer Thumbhole Chassis', engineeringNote: 'Glass-reinforced bullpup shell with ambidextrous downward spent-brass ejection chute.' },
      { tierName: 'tier_barrel', label: 'Cold-Hammer Barrel', engineeringNote: 'Recessed 264mm barrel delivering high-velocity AP rounds inside a compact footprint.' },
      { tierName: 'tier_magazine', label: '50-rd Horizontal Top Mag', engineeringNote: 'Translucent helical ramp rotates 5.7×28mm cartridges 90° downward into the breech.' },
      { tierName: 'tier_attachments', label: 'Modular Rail Kit', engineeringNote: 'Swappable optics, suppressor, and side-mounted tactical laser module.' },
    ];
  }
  if (weaponId === 'wpn_gauss_mk4') {
    return [
      { tierName: 'tier_upper_receiver', label: 'Rail Shroud & Telemetry', engineeringNote: 'Shielded chassis rail with live capacitor charge bar and top optic mount.' },
      { tierName: 'tier_lower_receiver', label: 'Capacitor Hull & Grip', engineeringNote: 'Bullpup frame storing pulse-forming capacitor banks and trigger electronics.' },
      { tierName: 'tier_barrel', label: 'Twin EM Accelerator Rails', engineeringNote: 'Parallel copper-wound induction coils accelerating 4mm tungsten slugs to 2,400 m/s.' },
      { tierName: 'tier_magazine', label: '8-rd Hyper-Velocity Mag', engineeringNote: 'Rear-mounted slug cassette paired with high-density pulse discharge cell.' },
      { tierName: 'tier_stock', label: 'Recoil Buffer Pad', engineeringNote: 'Energy-absorbing buttpad countering electromagnetic Lorentz kick.' },
      { tierName: 'tier_attachments', label: 'Optic & Muzzle Kit', engineeringNote: 'Modular targeting scopes and rail-mounted underbarrel accessories.' },
    ];
  }
  if (weaponId === 'wpn_particle_magnum') {
    return [
      { tierName: 'tier_upper_receiver', label: 'Vented Shroud & Hammer', engineeringNote: 'Machined bronze frame with cooling slots, iron sights, and exposed striker hammer.' },
      { tierName: 'tier_lower_receiver', label: 'Trigger Guard & Grip', engineeringNote: 'Contoured hardwood grip with trigger sear and mode selector.' },
      { tierName: 'tier_barrel', label: 'Ion-Channeled Barrel', engineeringNote: 'Heavy stepped barrel focusing particle bursts for stun, incinerate, or cleanse modes.' },
      { tierName: 'tier_magazine', label: 'Satedan Particle Cell', engineeringNote: 'Removable glowing energy cylinder retained by twin brass guard bars.' },
    ];
  }
  return [
    { tierName: 'tier_upper_receiver', label: 'Upper Receiver & BCG', engineeringNote: 'Houses the reciprocating bolt carrier, charging handle, ejection port, and top Picatinny rail.' },
    { tierName: 'tier_lower_receiver', label: 'Lower Receiver & FCG', engineeringNote: 'Contains the trigger group, safety selector, magazine catch, and ergonomic pistol grip.' },
    { tierName: 'tier_barrel', label: 'Barrel & Gas Regulator', engineeringNote: 'Free-floated barrel with muzzle threads and tunable gas block for suppressor cycling.' },
    { tierName: 'tier_magazine', label: 'Detachable Magazine', engineeringNote: 'Spring-fed cartridge box with anti-tilt follower; ejectable for clearing drills and +1 reloads.' },
    { tierName: 'tier_stock', label: 'Stock & Recoil Pad', engineeringNote: 'Stabilizes shoulder mount with cheek riser and folding hinge knuckle.' },
    { tierName: 'tier_attachments', label: 'Optic, Muzzle & Rail Mods', engineeringNote: 'Swappable MIL-STD-1913 attachments directly tuning zoom, recoil, noise, and hipfire bloom.' },
  ];
}

export interface EffectiveWeaponStats {
  optic: OpticSpec;
  muzzle: MuzzleSpec;
  underbarrel: UnderbarrelSpec;
  munition: MunitionSpec;
  effectiveDamage: number;
  effectiveArmorPen: number;
  effectiveRecoil: number;
  effectiveHipfireBloom: number;
  effectiveZoomX: number;
  muzzleVelocityMs: number;
  muzzleVelocityFps: number;
  muzzleEnergyJ: number;
  effectiveRangeM: number;
  barrelTwist: string;
  actionSystem: string;
  isCasedFirearm: boolean;
  cloakSafe: boolean;
  hasAltFireEmp: boolean;
  thermalActive: boolean;
  modSummary: string;
}

export function computeEffectiveWeaponStats(
  weapon: WeaponSpec,
  optic: OpticSpec,
  muzzle: MuzzleSpec,
  underbarrel: UnderbarrelSpec,
  munition: MunitionSpec,
  sanctuaryEquipped: SanctuaryAttachmentId[] = [],
): EffectiveWeaponStats {
  const hasManaAmp = sanctuaryEquipped.includes('mana_amplifier');
  const hasAstrolabe = sanctuaryEquipped.includes('holo_astrolabe');
  const manaMult = weapon.domain === 'sanctuary' && hasManaAmp ? 1.35 : 1.0;

  const effectiveDamage = Math.round(weapon.baseDamage * munition.damageMult * manaMult);
  const effectiveArmorPen = Number((munition.armorPenMult * (hasAstrolabe && weapon.domain === 'sanctuary' ? 1.15 : 1)).toFixed(2));
  const effectiveRecoil = Number((weapon.baseRecoil * muzzle.recoilMult * underbarrel.recoilMult).toFixed(2));
  const effectiveHipfireBloom = Number(underbarrel.hipfireBloomMult.toFixed(2));
  const effectiveZoomX = weapon.supportsFirearmAttachments ? optic.zoomX : hasAstrolabe ? 2.0 : 1.0;
  const cloakSafe = weapon.supportsFirearmAttachments && muzzle.cloakSafe;
  const hasAltFireEmp = weapon.supportsFirearmAttachments && underbarrel.hasAltFireEmp;
  const thermalActive = weapon.supportsFirearmAttachments && optic.thermalOverlay;

  const tags: string[] = [];
  if (cloakSafe) tags.push('Cloak-Safe');
  if (muzzle.recoilMult < 1 || underbarrel.recoilMult < 1) {
    const pct = Math.round((1 - muzzle.recoilMult * underbarrel.recoilMult) * 100);
    if (pct > 0) tags.push(`-${pct}% Recoil`);
  }
  if (underbarrel.hipfireBloomMult < 1) tags.push('-50% Bloom');
  if (hasAltFireEmp) tags.push('EMP Alt-Fire');
  if (thermalActive) tags.push('FLIR Thermal');
  if (weapon.domain === 'sanctuary') {
    if (hasAstrolabe) tags.push('Astrolabe');
    if (hasManaAmp) tags.push('+35% Mana');
    if (sanctuaryEquipped.includes('cryo_bayonet')) tags.push('Cryo Blade');
    if (sanctuaryEquipped.includes('hearth_lantern')) tags.push('Hearth Ward');
  }

  const profile = getWeaponArmorerProfile(weapon.id);
  const suppressVelMult = cloakSafe ? 0.94 : 1.0;
  const muzzleVelocityMs = Math.round(weapon.muzzleVelocityMs * suppressVelMult * (0.88 + munition.damageMult * 0.12));
  const muzzleVelocityFps = Math.round(muzzleVelocityMs * 3.28084);
  const muzzleEnergyJ =
    profile.caseMassGrams > 0 && weapon.domain === 'firearm'
      ? Math.round(0.5 * (profile.caseMassGrams / 1000) * muzzleVelocityMs * muzzleVelocityMs)
      : Math.round(effectiveDamage * 18);

  return {
    optic,
    muzzle,
    underbarrel,
    munition,
    effectiveDamage,
    effectiveArmorPen,
    effectiveRecoil,
    effectiveHipfireBloom,
    effectiveZoomX,
    muzzleVelocityMs,
    muzzleVelocityFps,
    muzzleEnergyJ,
    effectiveRangeM: profile.effectiveRangeM,
    barrelTwist: profile.barrelTwist,
    actionSystem: profile.actionSystem,
    isCasedFirearm: profile.isCasedFirearm,
    cloakSafe,
    hasAltFireEmp,
    thermalActive,
    modSummary: tags.length > 0 ? tags.join(' · ') : weapon.specialNote,
  };
}

export interface WeaponLiveState {
  weaponId: WeaponId;
  ammo: number;
  maxAmmo: number;
  modeIndex: number;
  shotsFiredTotal: number;
  zatEscalation: 0 | 1 | 2 | 3;
  disruptorFreqMhz: number;
  featureToggleOpen: boolean;
  opticId: OpticAttachmentId;
  muzzleId: MuzzleAttachmentId;
  underbarrelId: UnderbarrelAttachmentId;
  munitionId: MunitionId;
  sanctuaryEquipped: SanctuaryAttachmentId[];
  lastEvent: string;
  recoilKick01: number;
  muzzleFlash01: number;
  magInserted: boolean;
  reloadAnimTimer: number;
  safetyOn: boolean;
  chambered: boolean;
  boltRackAnimTimer: number;
  shellEjectSeq: number;
  highlightedTier: string | null;
  skinId: string;
  skinWear: number;
  skinSeed: number;
}

export function createInitialWeaponState(spec: WeaponSpec): WeaponLiveState {
  return {
    weaponId: spec.id,
    ammo: spec.magSize,
    maxAmmo: spec.magSize,
    modeIndex: 0,
    shotsFiredTotal: 0,
    zatEscalation: 0,
    disruptorFreqMhz: 412.4,
    featureToggleOpen: spec.id === 'wpn_astral_codex_grimoire',
    opticId: spec.defaultOptic,
    muzzleId: spec.defaultMuzzle,
    underbarrelId: spec.defaultUnderbarrel,
    munitionId: spec.defaultMunition,
    sanctuaryEquipped:
      spec.domain === 'sanctuary'
        ? ['holo_astrolabe', 'hearth_lantern']
        : [],
    lastEvent: `${spec.shortLabel} ready`,
    recoilKick01: 0,
    muzzleFlash01: 0,
    magInserted: true,
    reloadAnimTimer: 0,
    safetyOn: false,
    chambered: spec.domain === 'firearm',
    boltRackAnimTimer: 0,
    shellEjectSeq: 0,
    highlightedTier: null,
    skinId: 'factory_default',
    skinWear: 0.04,
    skinSeed: spec.seed + 77,
  };
}

export function getWeaponMagNoun(weaponId: WeaponId): string {
  switch (weaponId) {
    case 'wpn_fn_p90_sg1':
      return 'Top Mag';
    case 'wpn_rpg7v_launcher':
      return 'Warhead';
    case 'wpn_particle_magnum':
      return 'Particle Cell';
    case 'wpn_singularity_cannon':
      return 'Core';
    case 'wpn_matok_staff':
      return 'Plasma Core';
    case 'wpn_anti_replicator':
      return 'Wave Cell';
    case 'wpn_zatniktel':
      return 'Naquadah Core';
    default:
      return 'Mag';
  }
}

export function applyWeaponFire(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.id === 'wpn_kintsugi_odachi') {
    const mode = spec.modes[state.modeIndex % spec.modes.length];
    return {
      ...state,
      shotsFiredTotal: state.shotsFiredTotal + 1,
      featureToggleOpen: true,
      recoilKick01: 0.72,
      muzzleFlash01: 0.85,
      lastEvent: `${mode} slash drawn!`,
    };
  }
  if (state.safetyOn) {
    return {
      ...state,
      lastEvent: 'Safety ON — switch to HOT to fire',
    };
  }
  if (!state.magInserted) {
    const noun = getWeaponMagNoun(spec.id);
    return {
      ...state,
      lastEvent: `${noun} ejected — insert ${noun} to fire`,
    };
  }
  if (state.ammo <= 0) {
    const noun = getWeaponMagNoun(spec.id);
    return {
      ...state,
      lastEvent: `Empty ${noun} — click Reload or +1 Round`,
    };
  }
  const nextAmmo = state.ammo - 1;
  const nextTotal = state.shotsFiredTotal + 1;
  const profile = getWeaponArmorerProfile(spec.id);
  const mode = spec.modes[state.modeIndex % spec.modes.length];
  let zatEscalation = state.zatEscalation;
  let disruptorFreqMhz = state.disruptorFreqMhz;
  let lastEvent = `Fired ${mode} (${nextAmmo}/${state.maxAmmo})`;

  if (spec.id === 'wpn_zatniktel') {
    zatEscalation = (((state.zatEscalation % 3) + 1) as 1 | 2 | 3);
    const zatWord = zatEscalation === 1 ? 'STUN' : zatEscalation === 2 ? 'KILL' : 'DISINTEGRATE';
    lastEvent = `Zat pulse #${zatEscalation}: ${zatWord}!`;
  } else if (spec.id === 'wpn_anti_replicator') {
    const freqs = [412.4, 618.9, 891.2, 524.7, 745.1, 938.6];
    disruptorFreqMhz = freqs[nextTotal % freqs.length];
    lastEvent = `Wave emitted @ ${disruptorFreqMhz.toFixed(1)} MHz`;
  } else if (spec.id === 'wpn_rpg7v_launcher') {
    lastEvent = `PG-7V HEAT launched (${mode})!`;
  } else if (spec.id === 'wpn_particle_magnum') {
    lastEvent = `Particle burst: ${mode}!`;
  } else if (spec.id === 'wpn_singularity_cannon') {
    lastEvent = `Micro-Singularity vortex deployed!`;
  } else if (spec.id === 'wpn_matok_staff') {
    lastEvent = `Naquadah plasma bolt discharged!`;
  } else if (spec.id === 'wpn_gauss_mk4') {
    lastEvent = `4mm rail slug @ 2,400 m/s!`;
  }

  return {
    ...state,
    ammo: nextAmmo,
    shotsFiredTotal: nextTotal,
    zatEscalation,
    disruptorFreqMhz,
    featureToggleOpen: spec.id === 'wpn_matok_staff' ? true : state.featureToggleOpen,
    recoilKick01: 1.0,
    muzzleFlash01: 1.0,
    chambered: nextAmmo > 0,
    boltRackAnimTimer: profile.isCasedFirearm ? 0.65 : state.boltRackAnimTimer,
    shellEjectSeq: profile.isCasedFirearm ? state.shellEjectSeq + 1 : state.shellEjectSeq,
    lastEvent,
  };
}

export function applyWeaponEjectMag(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.domain !== 'firearm') return state;
  const noun = getWeaponMagNoun(spec.id);
  return {
    ...state,
    magInserted: false,
    reloadAnimTimer: 0,
    lastEvent: `${noun} ejected (${state.ammo}/${state.maxAmmo}) — load or insert`,
  };
}

export function applyWeaponInsertMag(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.domain !== 'firearm') return state;
  const noun = getWeaponMagNoun(spec.id);
  return {
    ...state,
    magInserted: true,
    reloadAnimTimer: 0,
    lastEvent: `${noun} seated (${state.ammo}/${state.maxAmmo})`,
  };
}

export function applyWeaponLoadRound(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.domain !== 'firearm') return state;
  const noun = getWeaponMagNoun(spec.id);
  if (state.ammo >= state.maxAmmo) {
    return {
      ...state,
      lastEvent: `${noun} full (${state.ammo}/${state.maxAmmo})`,
    };
  }
  const nextAmmo = Math.min(state.maxAmmo, state.ammo + 1);
  return {
    ...state,
    ammo: nextAmmo,
    zatEscalation: nextAmmo === state.maxAmmo ? 0 : state.zatEscalation,
    lastEvent: `Loaded +1 round (${nextAmmo}/${state.maxAmmo})`,
  };
}

export function applyWeaponToggleSafety(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.domain !== 'firearm') return state;
  const next = !state.safetyOn;
  return {
    ...state,
    safetyOn: next,
    lastEvent: next ? 'Selector: SAFE (trigger locked)' : 'Selector: HOT (ready to fire)',
  };
}

export function applyWeaponRackBolt(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  if (spec.domain !== 'firearm') return state;
  const profile = getWeaponArmorerProfile(spec.id);
  const wasChambered = state.chambered;
  if (!state.magInserted) {
    // Clearing drill! Eject live chambered round if any, confirming chamber CLEAR
    return {
      ...state,
      chambered: false,
      boltRackAnimTimer: 1.0,
      shellEjectSeq: wasChambered && profile.isCasedFirearm ? state.shellEjectSeq + 1 : state.shellEjectSeq,
      lastEvent: wasChambered ? 'Ejected chambered round — weapon CLEAR' : 'Bolt racked — chamber CLEAR',
    };
  }
  const hasAmmo = state.ammo > 0;
  return {
    ...state,
    chambered: hasAmmo,
    boltRackAnimTimer: 1.0,
    shellEjectSeq: wasChambered && profile.isCasedFirearm ? state.shellEjectSeq + 1 : state.shellEjectSeq,
    lastEvent: hasAmmo
      ? wasChambered ? 'Cycled bolt — fresh round chambered' : 'Racked bolt — +1 round chambered'
      : 'Bolt locked open — empty mag',
  };
}

export function applyWeaponReload(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  return {
    ...state,
    ammo: spec.magSize,
    zatEscalation: 0,
    recoilKick01: 0,
    magInserted: true,
    chambered: spec.domain === 'firearm',
    reloadAnimTimer: spec.domain === 'firearm' ? 1.0 : 0,
    boltRackAnimTimer: spec.domain === 'firearm' ? 0.85 : 0,
    lastEvent: `Reloaded ${spec.magSize}/${spec.magSize}`,
  };
}

export function applyWeaponCycleMode(state: WeaponLiveState, spec: WeaponSpec): WeaponLiveState {
  const nextIdx = (state.modeIndex + 1) % Math.max(1, spec.modes.length);
  const mode = spec.modes[nextIdx] ?? 'SEMI';
  return {
    ...state,
    modeIndex: nextIdx,
    lastEvent: `Mode: ${mode}`,
  };
}

export function toggleSanctuaryAttachment(
  current: SanctuaryAttachmentId[],
  id: SanctuaryAttachmentId,
): SanctuaryAttachmentId[] {
  return current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
}
