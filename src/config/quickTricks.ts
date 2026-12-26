import type { ProceduralRecipe } from '../types/recipe';

export type QuickTrickTag = 'safety' | 'pro_hack' | 'ergonomics' | 'care';

export interface AssetQuickTrick {
  id: string;
  title: string;
  tip: string;
  whyItWorks: string;
  tag: QuickTrickTag;
}

export const QUICK_TRICK_TAG_META: Record<
  QuickTrickTag,
  { label: string; colorClass: string; bgClass: string }
> = {
  safety: {
    label: 'Safety',
    colorClass: 'text-[#fca5a5]',
    bgClass: 'bg-[#3b1b22] border-[#ef4444]/40',
  },
  pro_hack: {
    label: 'Pro Trick',
    colorClass: 'text-[#fde68a]',
    bgClass: 'bg-[#332713] border-[#f59e0b]/40',
  },
  ergonomics: {
    label: 'Ergonomics',
    colorClass: 'text-[#7dd3fc]',
    bgClass: 'bg-[#142a3d] border-[#38bdf8]/40',
  },
  care: {
    label: 'Longevity',
    colorClass: 'text-[#6ee7b7]',
    bgClass: 'bg-[#122e24] border-[#10b981]/40',
  },
};

const EXACT_ASSET_TRICKS: Record<string, AssetQuickTrick[]> = {
  // ── 3D PRINTING & MAKER LAB (ORIGINAL PRUSA MK4S) ─────────────────────────
  maker_prusa_mk4s_v1: [
    {
      id: 'mk4s_dish_soap_over_ipa',
      title: 'Wash PEI Sheets with Warm Unscented Dish Soap When PLA Lifts',
      tip: 'Use 90%+ IPA for quick between-print dust wipes, but take the spring-steel PEI sheet to the sink with warm water and plain Dawn dish soap whenever corners start curling.',
      whyItWorks:
        'Alcohol dissolves skin oils and spreads them into an invisible micro-film across the PEI; dish-soap surfactants lift and rinse finger grease completely off the steel.',
      tag: 'pro_hack',
    },
    {
      id: 'mk4s_loadcell_clean_nozzle',
      title: 'Keep Nozzle Tip Clean at 170°C — Never Hunt for Live-Z Again',
      tip: 'Before the 25-point Loadcell tap, make sure no cold plastic blob is stuck to the CHT nozzle tip (and switch power OFF if brushing near heater wires with brass!).',
      whyItWorks:
        'The Nextruder heatsink is a precision strain-gauge loadcell measuring direct steel contact; a hard filament crust cushions the tap and tricks Z=0 slightly high.',
      tag: 'care',
    },
    {
      id: 'mk4s_satin_petg_rule',
      title: 'Print PETG & PC-CF on Satin or Textured PEI — Never Bare Smooth PEI',
      tip: 'Swap to the Satin or Textured Gold sheet for PETG/ASA/PCCF, or wipe a thin Windex/glue release barrier if you only have a Smooth PEI sheet.',
      whyItWorks:
        'Hot PETG chemically bonds to smooth Ultem PEI film so aggressively that pulling a part off cold can rip chunks out of the sheet coating.',
      tag: 'safety',
    },
    {
      id: 'mk4s_two_thumbscrew_nozzle_swap',
      title: 'Cold-Swap Nextruder Nozzles via the Two Left Heatsink Thumbscrews',
      tip: 'Unload filament, let the hotend cool, unplug the two heater/thermistor leads on the LoveBoard, and loosen the two left thumbscrews to slide the entire nozzle+block assembly out.',
      whyItWorks:
        'Eliminates 280°C two-wrench hot tightening burns and snapped heatbreaks because the Nextruder all-metal titanium tube is a sealed single-piece unit.',
      tag: 'ergonomics',
    },
  ],
  maker_prusament_spool_v1: [
    {
      id: 'spool_never_drop_free_end',
      title: 'Never Let the Loose Filament Tip Snap Back Onto the Spool',
      tip: 'Hold tension on the cut filament tip from the moment it leaves the Nextruder until it is tucked through the two hex rim holes on the Prusament flange.',
      whyItWorks:
        'Factory Prusament winding cannot cross over itself in the middle of a roll—99% of mid-print knots happen when a loose tail slips under an adjacent loop.',
      tag: 'pro_hack',
    },
    {
      id: 'spool_dry_petg_55c',
      title: 'Dry Popping PETG at 55°C Before Tweaking Retraction Settings',
      tip: 'If you hear faint steam ticks at the CHT nozzle or see fuzzy stringing, bake PETG at 55°C (PLA at 45°C) for 4–5 hours in a filament dryer.',
      whyItWorks:
        'Absorbed humidity flashes to steam inside the 3-chamber CHT melt zone, forcing molten plastic out during travel moves regardless of slicer retraction.',
      tag: 'care',
    },
    {
      id: 'spool_qr_laser_graph',
      title: 'Scan the Flange QR Code to Inspect Your Exact Spool Laser Log',
      tip: 'Point your phone camera at the silver QR sticker on the solid honeycomb flange sector.',
      whyItWorks:
        'Pulls up the exact manufacturing meter-by-meter laser diameter curve (±0.02 mm), ovality, and net spool tare weight for accurate remaining-gram math.',
      tag: 'ergonomics',
    },
    {
      id: 'spool_dual_tbar_staging',
      title: 'Stage Your Next Color on the Right MK4S T-Bar Spindle',
      tip: 'Snap a second 1kg Prusament spool onto the open right-hand MK4S T-bar arm before starting multi-color M600 swaps or SpoolJoin runs.',
      whyItWorks:
        'Lets the spare spool thermally acclimate to room temperature and cuts manual M600 filament-change pauses under 20 seconds.',
      tag: 'pro_hack',
    },
  ],

  // ── MULTI-STUDIO EXPANSION PACK (ESPRESSO, DRONE, WASHER, DRILL, SOLAR, D20) ──
  appliance_espresso_machine_v1: [
    {
      id: 'espresso_purge_steam_wand_twice',
      title: 'Purge the Steam Wand 2 Seconds Before AND Immediately After Frothing',
      tip: 'Crack the steam valve over the pierced drip grate for 2 seconds before submerging the tip in cold milk, then wipe with a damp cloth and blast once more the instant you pull the pitcher away.',
      whyItWorks:
        'Pre-purging clears condensed water so you inject dry microfoam steam instead of diluting milk; post-purging blows milk out of the nozzle before cooling vacuum sucks it into the steam boiler.',
      tag: 'safety',
    },
    {
      id: 'espresso_lock_pf_warm_dry_basket',
      title: 'Keep the 58mm Portafilter Locked In While Heating — Dry the Basket Before Dosing',
      tip: 'Leave the empty portafilter locked in the E61 brass group during the 15-minute warm-up, then flush 2 seconds and wipe the basket bone-dry before grinding espresso into it.',
      whyItWorks:
        'A cold portafilter steals 8–12°C from 93°C brew water (causing sour under-extracted shots), while residual water droplets under dry grounds create instant 9-bar channeling holes.',
      tag: 'pro_hack',
    },
    {
      id: 'espresso_3bar_preinfusion_bloom',
      title: 'Hold 3-Bar Pre-Infusion Until the First Dark Drop Appears Underneath',
      tip: 'Lift the E61 cam lever halfway (or tap 3-Bar Bloom) for 4–6 seconds to saturate the coffee puck gently before engaging full 9-bar pump pressure.',
      whyItWorks:
        'Low-pressure wetting swells cell walls evenly and vents trapped CO2 gas so 9-bar extraction flows syrupy and sweet without fracturing the puck.',
      tag: 'pro_hack',
    },
    {
      id: 'espresso_no_zero_tds_distilled',
      title: 'Never Fill Dual Boilers with Pure 0-PPM Distilled or Straight RO Water',
      tip: 'Use filtered/remineralized water around 45–70 ppm TDS (~40 ppm alkalinity, zero chlorides) instead of pure distilled water or hard tap water.',
      whyItWorks:
        'Conductivity autofill probes cannot sense 0-ppm pure water (risking boiler overfill) and hungry deionized water leaches copper/brass ions, whereas 50-ppm water protects boilers without scale.',
      tag: 'care',
    },
  ],
  aircraft_quadcopter_drone_v1: [
    {
      id: 'drone_lipo_385v_storage_rule',
      title: 'Never Leave Full 100% LiPo Packs Charged >48 Hours — Store at 3.85V/Cell',
      tip: 'If a mission scrubs or weather turns, discharge/storage-charge 4S/6S flight packs back to ~60% (3.80–3.85V per cell) inside a vented fireproof LiPo bag.',
      whyItWorks:
        'Sitting at 4.20–4.35V/cell decomposes electrolyte into gas ("puffing") and permanently spikes internal resistance, cutting hover endurance and risking voltage sag in cold air.',
      tag: 'care',
    },
    {
      id: 'drone_diagonal_cw_ccw_pinch_check',
      title: 'Flex Every Blade & Verify Arm Locks + Gimbal Clamp Before Arming',
      tip: 'Remove the gimbal transport clip, snap all 4 folding arms past their detent, and gently flex each propeller hub to spot hairline white stress marks before powering up.',
      whyItWorks:
        'Arming with a forgotten gimbal clamp overloads tiny BLDC gimbal windings, and a cracked composite prop hub will shed a blade mid-climb at 9,000+ RPM.',
      tag: 'safety',
    },
    {
      id: 'drone_return_into_headwind',
      title: 'Fly Out Into the Headwind First So Your Low-Battery Return Has a Tailwind',
      tip: 'Plan SAR thermal sweeps or coastal cinema runs upwind on the fresh battery leg so coming home at 30% battery rides the wind back to the landing pad.',
      whyItWorks:
        'Groundspeed fighting a 25 km/h headwind at 20% SoC can double watt-hours per kilometer and force an emergency autoland short of home.',
      tag: 'pro_hack',
    },
    {
      id: 'drone_flir_oblique_angle',
      title: 'Pitch the FLIR Thermal Gimbal 30–45° Oblique Instead of Straight 90° Nadir',
      tip: 'During dawn/dusk search sweeps or roof/solar inspections, tilt the gimbal ~35° forward rather than staring vertically straight down.',
      whyItWorks:
        'Straight-down thermal views reflect cold clear-sky emissivity off glossy surfaces and hide heat signatures tucked under tree canopies or eaves.',
      tag: 'ergonomics',
    },
  ],
  hk_washer_dryer_v1: [
    {
      id: 'washer_door_and_drawer_ajar_rule',
      title: 'Leave Both the Glass Porthole & Detergent Drawer Cracked 3 cm Ajar',
      tip: 'After unloading, wipe the lower EPDM rubber bellows fold dry (checking for stray socks/coins) and leave the door on its magnetic vent catch plus the soap drawer slightly pulled out.',
      whyItWorks:
        'Front-load seals are airtight when latched; cross-draft airflow evaporates warm residual tub humidity and completely prevents black mold & musty towel odor.',
      tag: 'care',
    },
    {
      id: 'washer_two_tablespoon_he_max',
      title: 'Never Exceed 1–2 Tablespoons of HE Detergent (Skip Fabric Softener on Towels)',
      tip: 'Measure 15–30 mL max of High-Efficiency detergent for a full 8–10 kg drum, and use a splash of white vinegar in the rinse slot instead of waxy liquid softener on bath/microfiber towels.',
      whyItWorks:
        'Front-loaders use 70% less water than top-loaders; excess soap builds greasy biofilm behind the stainless honeycomb drum, while waxy softeners coat towel fibers so they stop absorbing water.',
      tag: 'pro_hack',
    },
    {
      id: 'washer_pilot_drain_tube_before_trap',
      title: 'Drain the Little Black Hose Into a Baking Tray Before Unscrewing the Coin Trap',
      tip: 'Pop the bottom-right service flap, unclip the small rubber pilot drain hose into a shallow baking sheet first, and ONLY THEN twist open the round pump lint filter.',
      whyItWorks:
        'Roughly 1–2 liters of sump water sit above the drain pump impeller; draining the pilot tube first keeps dirty wash water from flooding across your laundry floor.',
      tag: 'safety',
    },
    {
      id: 'washer_mix_sheet_and_towel_balance',
      title: 'Wash Fitted Sheets With Small Items — Never Spin One Heavy Rug Alone',
      tip: 'Pair bulky items with 2–3 medium towels so the 36-pole BLDC direct-drive sensor can distribute weight evenly around the 360° drum circumference before ramping to 1,200 RPM.',
      whyItWorks:
        'A single waterlogged rug balls up on one side of the drum, triggering repeated out-of-balance spin aborts and hammering the 3 tub shock dampers.',
      tag: 'ergonomics',
    },
  ],
  tool_cordless_drill_v1: [
    {
      id: 'drill_gear1_screws_gear2_holes',
      title: 'Use Gear 1 (Low/Torque) + Clutch for Screws, Gear 2 (High RPM) + Drill Icon for Holes',
      tip: 'Come to a full stop, slide the top switch to [1] with clutch 4–12 for driving screws without stripping heads, and shift to [2] on the drill-bit icon for crisp wood/metal drilling.',
      whyItWorks:
        'Gear 1 multiplies planetary torque nearly 3.5× so the slip clutch trips cleanly at exact screw depth; shifting while spinning clashes sintered dog teeth.',
      tag: 'pro_hack',
    },
    {
      id: 'drill_chuck_click_back_lock',
      title: 'Tighten the 13mm Ratcheting Chuck Firmly, Then Click 1 Notch Back to Lock',
      tip: 'Center round/hex shanks between all 3 carbide jaws, hand-ratchet clockwise through 3–4 firm clicks, and give a tiny counter-click if your keyless sleeve has a radial jaw lock.',
      whyItWorks:
        'Seats the internal ratcheting pawl detent so instant brushless dynamic-braking stops cannot spin the keyless sleeve loose mid-job.',
      tag: 'pro_hack',
    },
    {
      id: 'drill_brace_hip_anti_kickback',
      title: 'Tuck the Battery Foot Against Your Hip or Use the Side Handle With Hole Saws',
      tip: 'When boring >16mm spade/auger holes or hole saws in Gear 1, brace the bottom battery pack against your hip (never wrap thumb awkwardly over top) so bind-up torque cannot twist your wrist.',
      whyItWorks:
        'A 70–95 N·m brushless drill breaking through steel or knotty oak delivers sudden reactive counter-torque; inline hip/side-handle leverage stops wrist sprains before E-clutch cut-off.',
      tag: 'safety',
    },
    {
      id: 'drill_peck_clear_flutes',
      title: 'Peck-Drill Deep Holes Every 15mm & Use Cutting Oil on Steel at Moderate RPM',
      tip: 'Pull the spinning bit partway out every second in deep hardwood/plastic to eject hot chips from the helical flutes, and press firmly at medium speed (not screaming max RPM) on steel.',
      whyItWorks:
        'Spinning fast with light pressure rubs and work-hardens steel while annealing the HSS cutting edge blue; steady feed pressure lets the lip shear clean curls that carry heat away.',
      tag: 'care',
    },
  ],
  elec_solar_power_station_v1: [
    {
      id: 'solar_shade_station_sun_panels',
      title: 'Place the Folding Solar Wings in Full Sun — Tuck the LiFePO4 Station in Their Shade',
      tip: 'Park the 1536Wh power station directly behind the tilted 200W solar kickstands (or under a tailgate) instead of baking the dark battery chassis in direct noon sun.',
      whyItWorks:
        'Keeping prismatic LiFePO4 cells near 25°C instead of 50°C prevents BMS thermal charge throttling, cuts cooling-fan parasitic draw, and doubles calendar battery life.',
      tag: 'care',
    },
    {
      id: 'solar_use_dc_usb_pd_over_ac_bricks',
      title: 'Power Laptops, Starlinks & 24V Gear via USB-C PD / DC — Turn Off the AC Inverter Idle',
      tip: 'Plug USB-C PD (100W) and 12V/24V DC loads directly into the DC bus and tap the AC button OFF whenever you are not actively running a 120V AC appliance.',
      whyItWorks:
        'Leaving an 1800W pure-sine AC inverter idling burns 12–22W continuously (250–500 Wh lost overnight!) plus double AC-to-DC brick conversion loss.',
      tag: 'pro_hack',
    },
    {
      id: 'solar_no_partial_cell_shadow',
      title: 'Eliminate Even a Fist-Sized Branch Shadow Across Any Single Solar Panel Wing',
      tip: 'Re-aim the bi-fold kickstands perpendicular to the sun every 2 hours and make sure not even one corner cell is crossed by a guyline, antenna whip, or branch shadow.',
      whyItWorks:
        'Series-wired monocrystalline cells act like a garden hose—shading 10% of one wing can choke current across that entire string by 50–70% despite bypass diodes.',
      tag: 'pro_hack',
    },
    {
      id: 'solar_never_charge_below_freezing',
      title: 'Warm Cold-Soaked LiFePO4 Packs Above 0°C Before Fast Solar or AC Charging',
      tip: 'In sub-zero winter camps, run a light discharge load inside a cabin/tent for 15 minutes until cell temp reads >3°C before plugging in high-current AC or MPPT charging.',
      whyItWorks:
        'Discharging LiFePO4 works down to -15°C, whereas forcing charge current into <0°C lithium-iron-phosphate anodes plates metallic lithium dendrites (guarded by BMS low-temp lock).',
      tag: 'safety',
    },
  ],
  arch_dice_tower_vault_v1: [
    {
      id: 'dice_drop_off_center_zero_spin',
      title: 'Drop D20s Off-Center Into the Crown Throat — Don’t Slam or Pre-Spin Same Face Up',
      tip: 'Release the icosahedron casually against one crenelated rim wall rather than dropping it dead-vertical from 1 cm with the "20" face always pointing up.',
      whyItWorks:
        'Off-axis entry adds horizontal transverse velocity into the top 32° brass baffle, guaranteeing chaotic 3-axis chaotic tumbling across all three opposing baffles.',
      tag: 'pro_hack',
    },
    {
      id: 'dice_salt_float_balance_test',
      title: 'Float-Test Suspect Plastic D20s in Supersaturated Salt Water to Spot Air Bubbles',
      tip: 'Dissolve kosher/Epsom salt in warm water until an opaque resin/acrylic D20 floats, poke it 10 times, and see if the exact same low number bobs repeatedly to the top.',
      whyItWorks:
        'Subsurface injection-molding voids shift center-of-mass away from the bubble, subtly biasing rolls even through a 3-baffle tower (precision sharp-edge resin dice float neutral).',
      tag: 'pro_hack',
    },
    {
      id: 'dice_protect_baffles_from_heavy_metal',
      title: 'Roll Solid Metal / Gemstone D20s Only in Velvet- or Brass-Lipped Hardwood Towers',
      tip: 'Keep heavy 45g zinc/tungsten metal dice out of thin translucent 3D-printed crystal towers, or line printed baffles with 1mm adhesive micro-suede.',
      whyItWorks:
        'Sharp solid-metal icosahedron vertices concentrate high impact pressure that chips gemstone corners and cracks thin unlined resin/PLA baffle edges.',
      tag: 'care',
    },
    {
      id: 'dice_fold_tray_stage_initiative',
      title: 'Pre-Stage Attack + Damage Polyhedrals in the Side Vault Rail Before Your Turn',
      tip: 'Line up your d20 + weapon damage die (d4/d6/d8/d12) along the side vault rail while other players act, then drop both together into the crown funnel.',
      whyItWorks:
        'Rolling to-hit and damage simultaneously through the gothic archway cuts combat turn resolution time in half and keeps stray dice from knocking miniatures off the map.',
      tag: 'ergonomics',
    },
  ],

  // ── GOLDEN GP161 / GP162 POWER CHAIR & 24V ROBOTIC ROVER CHASSIS ──────────
  robo_golden_gp162_chassis_v1: [
    {
      id: 'gp162_remove_deactivate_blocks',
      title: 'Pull Both Underside "Remove to Activate" Blocks Before First Power-Up',
      tip: 'Lift the 24V battery pack straight up by its top handle and peel off the two molded plastic Deactivate Blocks underneath (Manual Page 13, Fig. 2A) before lowering it back onto the frame.',
      whyItWorks:
        'Golden ships GP161/GP162 packs mechanically isolated so vibration cannot energize the 50A nVR2 bus in transit; leaving either block in prevents battery contact.',
      tag: 'safety',
    },
    {
      id: 'gp162_incline_straight_auto_brake',
      title: 'Climb & Descend ≤6° Ramps Straight On — Release Joystick to Auto-Brake',
      tip: 'Never traverse sideways across a slope, never back down an incline or >1.5" curb, and if downhill speed feels too fast, simply let go of the joystick.',
      whyItWorks:
        'Releasing the spring-centered nVR2 gimbal commands smooth proportional deceleration and automatically locks both rear electromagnetic parking brakes.',
      tag: 'safety',
    },
    {
      id: 'gp162_power_door_assist',
      title: 'Let the 24V Drivetrain Open Heavy Doors Instead of Straining Your Arms',
      tip: 'For doors opening toward you, latch one hand on the handle and ease the joystick gently in reverse so the chair pulls the door open; for push doors, nudge forward at Speed 1 while guiding the door with your forearm (Page 33).',
      whyItWorks:
        'Uses high-torque rear-wheel traction and the compact 28.5" turning radius to swing heavy self-closing doors smoothly without leaning off-balance.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_nvr2_lock_and_oonapu',
      title: 'Clear OONAPU Ripples Hands-Off & Use the Hidden Joystick Key Lock',
      tip: 'If the 10-LED gauge ripples at power-on (OONAPU), just take your hand off the stick. To lock against unauthorized use: hold On/Off 1s until beep -> push Forward until beep -> pull Reverse until beep -> release for long beep (Page 27).',
      whyItWorks:
        'OONAPU prevents lurching if the stick was bumped during startup, while the built-in PG Drives nVR2 immobilization sequence locks the 50A stage without physical keys.',
      tag: 'pro_hack',
    },
    {
      id: 'gp162_center_post_robotics_swap',
      title: 'Drop a 6061 Rover Deck Into the Ø32mm Center Seat Post & Tap 24V Safely',
      tip: 'Pull the 23 lb Stadium Seat straight off the 2-position center post (17mm nut + 8mm Allen bolt), drop in a Ø32mm flanged extrusion plate, and keep the nVR2 Thermal Rollback + push-to-reset breaker inline.',
      whyItWorks:
        'Preserves tool-less 5-part trunk portability, fail-safe electromagnetic parking brakes, and 528Wh (GP162 22Ah) / 432Wh (GP161 18Ah) regulated traction power.',
      tag: 'pro_hack',
    },
    {
      id: 'gp162_no_water_no_armor_all',
      title: 'Never Use Free-Flowing Water, Tire Solvents, or Armor All Cleaners',
      tip: 'Wipe the shroud, black vinyl seat, and flat-free tires with cool water and mild soap only, and charge 6–8 hours overnight after daily runs (12 hours on brand-new batteries).',
      whyItWorks:
        'Hose spray corrodes the 50A nVR2 harness, solvents soften foam-filled tires, and silicone Armor All makes the footplate and seat dangerously slippery.',
      tag: 'care',
    },
  ],
  gp162_rear_drivetrain: [
    {
      id: 'gp162_drivetrain_freewheel_flat_only',
      title: 'Push Both Yellow Freewheel Levers Down Only on Dead-Flat Floors',
      tip: 'Never disengage the rear brakes on any slope or while seated, and pull both yellow levers back UP to DRIVE before turning the nVR2 on (Page 28, Fig. 15).',
      whyItWorks:
        'Pushing the levers down mechanically releases the fail-safe electromagnetic parking brakes and triggers a 9-LED brake-inhibit trip on the nVR2 controller.',
      tag: 'safety',
    },
    {
      id: 'gp162_drivetrain_never_inflate',
      title: 'Never Attempt to Inflate or Split the Foam-Filled Flat-Free Tires',
      tip: 'Leave tire service to an authorized provider and skip grease guns—all rear axle and anti-tip wheel bearings are permanently lubricated and sealed.',
      whyItWorks:
        'GP161 (8" rear / 2" anti-tip) and GP162 (9" rear / 3" anti-tip) tires are solid micro-cellular foam cores that cannot puncture or take air pressure.',
      tag: 'care',
    },
    {
      id: 'gp162_drivetrain_lift_cradle_not_wheels',
      title: 'Lift the 30.5–36 lb Transaxle by Its Frame Handle—Never by the Wheels',
      tip: 'Keep power OFF and brakes ENGAGED (levers UP) before lifting the rear drivetrain into a trunk (Page 17).',
      whyItWorks:
        'Grabbing free-spinning drive wheels can pinch fingers against the rear frame cross-bar ("WARNING PINCH POINT") and twist the motor harness.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_drivetrain_gear_burn_in_noise',
      title: 'Gradual Gearbox Hum Increase Over Years Is Normal Wear—Not a Fault',
      tip: 'Listen instead for sudden single-side cutouts accompanied by 2/3-LED (left motor) or 4/5-LED (right motor) nVR2 flash codes.',
      whyItWorks:
        'Golden’s 13-month drivetrain warranty notes normal worm-gear acoustic burn-in, whereas nVR2 current monitoring catches true open/short winding faults immediately.',
      tag: 'pro_hack',
    },
  ],
  gp162_front_frame_basket: [
    {
      id: 'gp162_frame_seat_post_stop_side',
      title: 'Keep the Center Seat Post Stop Facing the Same Side on 1" Height Moves',
      tip: 'Use a 17mm wrench on the lock nut and an 8mm Allen wrench on the cross-bolt to switch between the 21.5" and 22.5" holes (Page 18, Fig. 7).',
      whyItWorks:
        'Reinstalling the post with its stop collar oriented identically preserves true forward seat/rover indexing and zero side-to-side play.',
      tag: 'pro_hack',
    },
    {
      id: 'gp162_frame_footplate_angle_wrench',
      title: 'Fold the Footplate Up to Dial Angle with 17mm + 8mm Allen Tools',
      tip: 'Flip the footplate up to expose the underside stop bolt: loosen the 17mm jam nut CCW, turn the 8mm Allen bolt CCW to raise angle (CW to lower), then lock the jam nut (Page 20, Fig. 10).',
      whyItWorks:
        'Matches ankle dorsiflexion while maintaining the full 2.5" under-basket ground clearance over ADA ramp transitions.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_frame_footplate_height_shroud',
      title: 'Pop the Front Body Shroud Off Straight Up to Adjust Footrest Height',
      tip: 'Lift the front ABS shroud off the base, then use a 10mm socket and 4mm Allen wrench on the twin bracket lock nuts (Fig. 11).',
      whyItWorks:
        'Exposes the telescoping footrest bracket cleanly without scratching the Envy Red or Titanium Silver powder-coated steel tubes.',
      tag: 'pro_hack',
    },
    {
      id: 'gp162_frame_split_latch_sequence',
      title: 'Remove Seat & Battery Pack First Before Splitting the 34.5–37 lb Front Frame',
      tip: 'Pull seat and battery off, grasp the front frame and rear locking handle, lift the handle to unhook from the transaxle, and lift straight up (Page 17, Fig. 6).',
      whyItWorks:
        'Drops each lift piece under 37 lbs so one technician or caregiver can stow the entire chassis in a compact hatchback.',
      tag: 'safety',
    },
  ],
  gp162_battery_charger_pack: [
    {
      id: 'gp162_batt_12h_initial_condition',
      title: 'Condition New AGM/Gel Packs for a Full 12 Hours Before First Drive',
      tip: 'Even if all 10 LEDs already glow green out of the box, charge brand-new batteries 12 hours initially, then 6–8 hours overnight after daily use (Page 30).',
      whyItWorks:
        'Equalizes cell voltages across both 12V VRLA blocks so you unlock the full 7.25 mi (18Ah) or 15.5 mi (22Ah) rated range.',
      tag: 'care',
    },
    {
      id: 'gp162_batt_offboard_bench_charge',
      title: 'Charge On-Chair via Joystick XLR or Off-Chair via the Lower Pack Port',
      tip: 'Swing open the lower front dust cover on the removed battery box (Page 31, Fig. 18) to charge the pack indoors on a bench using an unswitched wall outlet.',
      whyItWorks:
        'Lets you leave the frame and transaxle stowed in a car trunk while topping up the 25–33 lb battery pack inside at room temperature.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_batt_6led_charger_inhibit_cycle',
      title: 'Unplug the XLR Charger AND Cycle Power Off/On to Clear 6-LED Inhibit',
      tip: 'While charging, the nVR2 steps its LEDs up and blocks driving (6-LED external inhibit). After unplugging the XLR cord, switch the joystick OFF and back ON.',
      whyItWorks:
        'PG Drives nVR2 safety logic latches drive-inhibit until it sees a clean power cycle with the charger disconnected (Page 24).',
      tag: 'safety',
    },
    {
      id: 'gp162_batt_breaker_cool_1min',
      title: 'Wait 1 Minute Before Pressing the Under-Handle Main Circuit Breaker',
      tip: 'If heavy climb current trips the push-to-reset breaker under the battery handle (Page 29, Fig. 16), pause 60 seconds (5 minutes if Thermal Rollback slowed the chair) before resetting.',
      whyItWorks:
        'Lets motor windings and 50A MOSFETs shed heat so the thermal-magnetic breaker latches cleanly on the first press.',
      tag: 'safety',
    },
  ],
  gp162_nvr2_joystick_pod: [
    {
      id: 'gp162_nvr2_count_flashing_leds',
      title: 'Count Rapidly Flashing LEDs (1–10) for Instant Wire-by-Wire Diagnostics',
      tip: '1 = Charge/Battery · 2/3 = Left Motor Open/Short · 4/5 = Right Motor Open/Short · 6 = Charger Inhibit · 7 = Joystick Center · 8 = Controller · 9 = Parking Brakes · 10 = Over-Voltage (Page 26).',
      whyItWorks:
        'Pinpoints the exact subsystem harness (battery, left/right motor, brake coil, or XLR inhibit) before opening a single connector.',
      tag: 'pro_hack',
    },
    {
      id: 'gp162_nvr2_left_right_hand_swap',
      title: 'Swap Joystick to Left or Right Armrest with Two 5mm Allen Bolts',
      tip: 'Loosen the thumb knob to slide the pod out, flip the armrest up, move the square receiver bracket to the opposite arm with a 5mm Allen wrench (Page 21, Fig. 13), and clip the harness neatly.',
      whyItWorks:
        'Gives symmetric left- or right-handed control while keeping the yellow T-connector cable tucked safely above snag hazards.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_nvr2_speed1_indoor_proportional_rev',
      title: 'Select Speed 1 (1 LED) Indoors — Reverse Scales Automatically',
      tip: 'Tap the left Slow turtle button down to 1 lit LED before powering through tight hallways or onto elevators (Page 22).',
      whyItWorks:
        'The nVR2 automatically scales reverse speed, acceleration, and braking ramps in proportion to the 1–5 speed bar.',
      tag: 'safety',
    },
    {
      id: 'gp162_nvr2_emi_20vm_rule',
      title: 'Power OFF Stationary Chairs & Keep Walkie-Talkies / CB Radios Away',
      tip: 'Even with tested 20 V/m FDA EMI/RFI immunity, switch nVR2 power OFF when parked and avoid transmitting on handheld radios nearby (Page 11).',
      whyItWorks:
        'Prevents strong near-field RF transmitters from inducing unintended command drift or brake-release glitches.',
      tag: 'safety',
    },
  ],
  gp162_stadium_seat_rigging: [
    {
      id: 'gp162_seat_transfer_power_off_arms_up',
      title: 'Power OFF, Brakes Engaged, Flip Arms & Footplate Up Before Transfers',
      tip: 'Never lean on the folding seat backrest or pull on the armrests as handles during transfers (Pages 7 & 10).',
      whyItWorks:
        'The 16" stadium backrest folds forward for trunk stowage and armrests slide in 4mm-Allen receiver tubes, so weight belongs squarely on the center-post seat pan.',
      tag: 'safety',
    },
    {
      id: 'gp162_seat_arm_width_and_angle_tools',
      title: 'Dial Arm Width (4mm Allen) & Flip-Up Arm Pitch (14mm Nut + 5mm Allen)',
      tip: 'Loosen the rear under-seat 4mm Allen knobs to widen armrests (Fig. 8); flip arms up to loosen the 14mm jam nut CW and turn the 5mm Allen stop bolt CW to raise arm angle (Fig. 9).',
      whyItWorks:
        'Customizes forearm height and hip clearance so the nVR2 joystick sits naturally under your palm without shoulder shrug.',
      tag: 'ergonomics',
    },
    {
      id: 'gp162_seat_swivel_wiggle_lock_check',
      title: 'Wiggle the Seat Side-to-Side After Dropping Onto the Center Post',
      tip: 'Push down on the spring swivel lever to rotate for table seating, then release the lever and rock gently side-to-side to verify the detent pin locked (Page 14, Fig. 3).',
      whyItWorks:
        'Prevents unexpected seat yaw while accelerating or turning around the 28.5" rear-wheel pivot.',
      tag: 'safety',
    },
    {
      id: 'gp162_seat_flag_left_pocket',
      title: 'Slide the 2-Piece High-Visibility Safety Flag Into the Left Rear Pocket',
      tip: 'Join both fiberglass flag halves and drop the mast into the sewn sleeve on the back-left corner of the vinyl backrest (Page 15, Fig. 4).',
      whyItWorks:
        'Raises visibility above parked car hoods in crosswalks and parking lots while staying clear of the rider’s shoulders.',
      tag: 'pro_hack',
    },
  ],

  // ── MEDICAL & HEALTHCARE ──────────────────────────────────────────────────
  med_wheelchair_v1: [
    {
      id: 'wc_backwards_bumps',
      title: 'Go Backwards Over Bumps, Curbs & Thresholds',
      tip: 'Turn around and pull the large 24" rear drive wheels over door thresholds, elevator gaps, and curbs first instead of pushing small front casters head-on.',
      whyItWorks:
        'Small front casters wedge into vertical lips and pitch the occupant forward; large rear wheels roll over smoothly while the backrest cradles the rider safely.',
      tag: 'safety',
    },
    {
      id: 'wc_tipping_lever',
      title: 'Step on the Rear Tipping Lever for Single Steps',
      tip: 'Press one foot onto the rear tipping tube behind the axle while leaning the push handles slightly back to float the front casters cleanly onto a low step.',
      whyItWorks:
        'Uses the rear axle as a mechanical fulcrum so caregivers lift almost zero dead weight and protect their lower back.',
      tag: 'ergonomics',
    },
    {
      id: 'wc_brakes_footrests_transfer',
      title: 'Lock Both Brakes & Swing Footrests Away Before Standing',
      tip: 'Engage both push-to-lock wheel brakes, flip the footplates vertical, and swing the front rigging outward before every transfer.',
      whyItWorks:
        'Stops the chair from rolling backward on smooth floors and removes ankle-tripping hazards directly under the feet.',
      tag: 'safety',
    },
    {
      id: 'wc_back_down_ramps',
      title: 'Descend Steep Ramps Backwards Under Control',
      tip: 'When guiding a rider down a steep incline, back down slowly with the caregiver bracing from behind rather than rolling nose-first.',
      whyItWorks:
        'Gravity keeps the rider nestled securely against the backrest instead of sliding forward out of the seat.',
      tag: 'pro_hack',
    },
  ],
  med_hospital_bed_v1: [
    {
      id: 'bed_knee_before_head',
      title: 'Raise Knee Gatch Slightly Before Raising the Backrest',
      tip: 'Elevate the knee section 10–15° before cranking the head Fowler up to sitting position.',
      whyItWorks:
        'Creates a gentle bolster under the thighs that prevents the patient from sliding down the mattress and avoids painful sacral skin shear.',
      tag: 'ergonomics',
    },
    {
      id: 'bed_waist_height_care',
      title: 'Lift Bed to Caregiver Hip Height During Care, Drop Low After',
      tip: 'Use the Hi-Lo lift to bring the mattress to waist height for linens or turning, then always lower it to its lowest deck height before leaving the room.',
      whyItWorks:
        'Protects nurses from lumbar strain during care while cutting patient fall-injury severity dramatically if someone gets up unassisted.',
      tag: 'safety',
    },
    {
      id: 'bed_cpr_flat',
      title: 'Know the Instant CPR Flat Release',
      tip: 'Keep the central brake locked and never hang heavy bags on the side-rail release latches so the backrest drops flat immediately in an emergency.',
      whyItWorks:
        'Effective chest compressions require a rigid, completely horizontal surface within seconds.',
      tag: 'safety',
    },
  ],
  med_davinci_robot_v1: [
    {
      id: 'dv_rcm_band',
      title: 'Align the Black Remote-Center Band Inside the Abdominal Wall',
      tip: 'Verify each cannula black remote-center-of-motion (RCM) ring sits precisely within the fascia layer before clutching instruments.',
      whyItWorks:
        'All robotic wrist arcs pivot strictly around that zero-motion point, preventing port-site tissue tearing and torque drift.',
      tag: 'safety',
    },
    {
      id: 'dv_master_clutch',
      title: 'Clutch-Recenter Hand Grips Frequently to Stay Neutral',
      tip: 'Tap the foot clutch pedal whenever your elbows drift outward so your forearms stay resting comfortably on the padded console bar.',
      whyItWorks:
        'Eliminates shoulder fatigue and preserves millimeter micro-suturing steadiness across multi-hour procedures.',
      tag: 'ergonomics',
    },
    {
      id: 'dv_boom_spacing',
      title: 'Fan Patient Cart Arms 8–10 cm Apart to Avoid Collisions',
      tip: 'Use the overhead laser crosshair during docking and keep at least a hand-width between adjacent robotic elbows.',
      whyItWorks:
        'Gives every articulated arm full sweeping travel without external arm-to-arm clashing.',
      tag: 'pro_hack',
    },
  ],
  med_dentist_chair_v1: [
    {
      id: 'dent_supine_return',
      title: 'Pause Halfway Upright Before Standing Patients Up',
      tip: 'After a reclined procedure, bring the backrest to 45° for 20 seconds before lowering the legs completely.',
      whyItWorks:
        'Prevents orthostatic lightheadedness when blood pressure readjusts from supine to standing.',
      tag: 'safety',
    },
    {
      id: 'dent_waterline_flush',
      title: 'Flush Handpiece Waterlines 20 Seconds Between Patients',
      tip: 'Purge air/water syringe and turbine lines before and after each visit.',
      whyItWorks:
        'Clears biofilm buildup inside narrow braided delivery tubes and keeps spray nozzles unclogged.',
      tag: 'care',
    },
    {
      id: 'dent_headrest_chin',
      title: 'Tilt the Articulating Headrest to Match Upper vs. Lower Arch',
      tip: 'Tip the chin slightly upward for maxillary work and level for mandibular access instead of craning your own neck.',
      whyItWorks:
        'Keeps the clinician spine upright and puts direct overhead LED illumination onto the exact tooth surface.',
      tag: 'ergonomics',
    },
  ],
  med_iv_drip_v1: [
    {
      id: 'iv_gravity_head',
      title: 'Hang the Bag 75–90 cm Above the Venipuncture Site',
      tip: 'Keep the fluid meniscus roughly 3 feet above the patient arm for gravity drips, and lower hooks slightly when rolling through doorways.',
      whyItWorks:
        'Provides consistent hydrostatic pressure without backflow while preventing high-center-of-gravity pole tip-overs.',
      tag: 'pro_hack',
    },
    {
      id: 'iv_flick_bubbles',
      title: 'Prime Slowly & Flick Y-Ports Upward to Clear Air Bubbles',
      tip: 'Fill the drip chamber halfway first, then open the roller clamp slowly while tapping injection ports upward.',
      whyItWorks:
        'Slow laminar priming avoids micro-bubbles clinging to tubing walls.',
      tag: 'safety',
    },
    {
      id: 'iv_push_pole_not_line',
      title: 'Always Push the Pole Mast—Never Pull by the Tubing',
      tip: 'Roll the 5-caster base across elevator thresholds diagonally while holding the chrome shaft.',
      whyItWorks:
        'Eliminates accidental catheter dislodgement and keeps small casters from snagging in floor gaps.',
      tag: 'ergonomics',
    },
  ],
  med_diagnostics_v1: [
    {
      id: 'diag_earpiece_forward',
      title: 'Point Stethoscope Eartips Forward Toward Your Nose',
      tip: 'Angle the angled binaural headset slightly forward before placing the tips in your ears.',
      whyItWorks:
        'Human ear canals slope forward; wearing a stethoscope backward blocks acoustic transmission and hurts.',
      tag: 'pro_hack',
    },
    {
      id: 'diag_warm_diaphragm',
      title: 'Warm the Chestpiece in Your Palm for 3 Seconds First',
      tip: 'Cup the stainless diaphragm briefly before touching skin, and tap lightly to confirm whether bell or diaphragm is open.',
      whyItWorks:
        'Prevents shivering muscle tremor artifacts that drown out subtle heart and lung sounds.',
      tag: 'ergonomics',
    },
    {
      id: 'diag_alcohol_clean',
      title: 'Wipe Diaphragm with 70% Isopropyl—Never Soak Tubing',
      tip: 'Clean the rim and eartips after every exam and hang straight instead of coiling tightly in hot pockets.',
      whyItWorks:
        'Skin oils stiffen PVC acoustic tubing over time; wiping preserves flexible airtight seals.',
      tag: 'care',
    },
  ],
  med_bp_thermometer_v1: [
    {
      id: 'bp_heart_level_uncrossed',
      title: 'Keep Cuff at Heart Level & Uncross Your Legs',
      tip: 'Sit with back supported, feet flat on the floor, and arm resting on a table at mid-chest height for 5 minutes before inflating.',
      whyItWorks:
        'Crossed legs or a dangling arm can artificially spike systolic readings by 5 to 12 mmHg.',
      tag: 'pro_hack',
    },
    {
      id: 'bp_bare_upper_arm',
      title: 'Place Cuff Over Bare Skin—Not Rolled-Up Sleeves',
      tip: 'Align the artery arrow marker with the inner elbow crease on bare skin rather than pushing a tight sleeve up.',
      whyItWorks:
        'Bunched sleeves act like a tourniquet above the cuff and distort oscillometric pressure pulses.',
      tag: 'safety',
    },
    {
      id: 'bp_ir_forehead_dry',
      title: 'Aim IR Thermometers at a Dry, Sweat-Free Mid-Forehead',
      tip: 'Hold 3–5 cm perpendicular to clean skin away from AC vents or direct sunlight.',
      whyItWorks:
        'Evaporative sweat cools the skin surface and produces false low fever readings.',
      tag: 'pro_hack',
    },
  ],
  med_first_aid_bandages_v1: [
    {
      id: 'fa_direct_pressure',
      title: 'Hold Steady Direct Pressure for 5 Full Minutes Without Peeking',
      tip: 'Stack fresh gauze directly on top if blood soaks through instead of peeling the bottom pad off.',
      whyItWorks:
        'Lifting gauze rips away newly forming fibrin clots and restarts bleeding.',
      tag: 'safety',
    },
    {
      id: 'fa_stretch_wrap_check',
      title: 'Check Finger or Toe Warmth After Wrapping Elastic Bandages',
      tip: 'Overlap each wrap turn by half a width with snug—not tight—tension, then pinch a nailbed to check quick pink refill.',
      whyItWorks:
        'Swelling rises after sprains; checking capillary refill catches circulation restriction early.',
      tag: 'safety',
    },
    {
      id: 'fa_rotate_adhesive',
      title: 'Check Expiry Dates & Restock Used Items Immediately',
      tip: 'Store kits cool and dry—never in a scorching car trunk—and write a quick restock checklist inside the lid.',
      whyItWorks:
        'Heat degrades bandage adhesives, antiseptic wipes, and ointment potency within a single summer.',
      tag: 'care',
    },
  ],
  med_syringe_vial_v1: [
    {
      id: 'syr_inject_air_first',
      title: 'Inject Equal Air Into a Sealed Vial Before Drawing Liquid',
      tip: 'Pull the plunger back to the target dose, inject that air into the inverted vial, then draw the fluid smoothly.',
      whyItWorks:
        'Equalizes internal vial pressure so vacuum resistance does not fight the plunger or pull air past the seal.',
      tag: 'pro_hack',
    },
    {
      id: 'syr_never_recap_two_hands',
      title: 'Never Two-Hand Recap Used Needles',
      tip: 'Drop used sharps straight into a puncture-proof sharps container immediately after activating the safety shield.',
      whyItWorks:
        'Two-handed recapping is the #1 cause of accidental clinical needlestick injuries.',
      tag: 'safety',
    },
    {
      id: 'syr_bevel_up',
      title: 'Swab Rubber Stopper & Let Alcohol Dry 10 Seconds',
      tip: 'Always scrub vial septums with alcohol and allow full evaporation before puncturing.',
      whyItWorks:
        'Wet alcohol stings if carried inside and only finishes killing surface microbes as it dries.',
      tag: 'care',
    },
  ],
  med_pharmacy_ppe_v1: [
    {
      id: 'ppe_doff_gloves_inside_out',
      title: 'Peel Gloves Inside-Out Without Touching Bare Skin',
      tip: 'Pinch the first glove palm to pull it inside-out into your gloved hand, then slide two bare fingers under the second cuff to invert it over the first.',
      whyItWorks:
        'Seals contaminants completely inside the inverted pouch with zero wrist splash.',
      tag: 'safety',
    },
    {
      id: 'ppe_nose_bridge_pinch',
      title: 'Mold Mask Nose Wires With Both Hands—Not One Pinch',
      tip: 'Press the aluminum nose strip downward from center to cheekbones with both index fingers to remove the peak gap.',
      whyItWorks:
        'A single-hand pinch creates a tent gap that leaks unfiltered air and immediately fogs eyeglasses.',
      tag: 'pro_hack',
    },
    {
      id: 'ppe_store_cool_dry',
      title: 'Keep Pill Bottles Out of Steamy Bathroom Cabinets',
      tip: 'Store medications in a cool, dark hall closet or bedroom drawer with lids clicked shut.',
      whyItWorks:
        'Hot shower humidity accelerates tablet breakdown and ruins potency months before the printed expiry.',
      tag: 'care',
    },
  ],
  med_clinical_displays_v1: [
    {
      id: 'clin_snellen_distance',
      title: 'Keep Exact 20-Foot (6 m) Calibrated Distance for Eye Charts',
      tip: 'Cover the untested eye with an occluder palm without pressing on the eyelid.',
      whyItWorks:
        'Pressing on the closed eye blurs its cornea for 30 seconds and skews the second-eye visual acuity score.',
      tag: 'pro_hack',
    },
    {
      id: 'clin_lightbox_glare',
      title: 'Dim Overhead Room Lights When Reading X-Ray Film',
      tip: 'Clip radiographs firmly at the top roller bar and mask unused bright edges of the lightbox.',
      whyItWorks:
        'Stray peripheral glare contracts your pupils and hides subtle hairline fractures or soft-tissue shadows.',
      tag: 'ergonomics',
    },
    {
      id: 'clin_wipe_acrylic',
      title: 'Clean Acrylic Diffuser Panels With Microfiber Only',
      tip: 'Avoid abrasive sprays or paper towels on backlit viewing screens.',
      whyItWorks:
        'Prevents micro-scratches that mimic faint linear artifacts on diagnostic film.',
      tag: 'care',
    },
  ],

  // ── MARITIME, BOATS & ANGLER ──────────────────────────────────────────────
  boat_sailboat_v1: [
    {
      id: 'sail_head_into_wind',
      title: 'Point the Bow Straight Into the Wind to Hoist or Drop Sail',
      tip: 'Turn head-to-wind ("in irons") with sheets slack whenever raising, reefing, or dousing the mainsail.',
      whyItWorks:
        'Depowers the sail completely so battens slide smoothly without jamming in the mast track or flogging crew.',
      tag: 'safety',
    },
    {
      id: 'sail_ease_in_gust',
      title: 'When in Doubt, Let the Mainsheet Out',
      tip: 'If a sudden gust heels the boat hard or causes weather helm, dump a foot of mainsheet before fighting the wheel.',
      whyItWorks:
        'Spilling excess wind instantly stands the hull back upright and restores rudder grip.',
      tag: 'pro_hack',
    },
    {
      id: 'sail_one_hand_boat',
      title: 'One Hand for Yourself, One Hand for the Boat',
      tip: 'Keep three points of contact stepping down the companionway ladder and crouch low beneath the boom during gybes.',
      whyItWorks:
        'Unexpected wake rolls and swinging booms cause more sailboat injuries than heavy weather.',
      tag: 'safety',
    },
    {
      id: 'sail_rod_lanyard',
      title: 'Clip a Safety Lanyard When Trolling From the Cockpit Holder',
      tip: 'Seat the rod butt firmly into the starboard 30° gunwale tube and loop a short lanyard onto the reel harness.',
      whyItWorks:
        'A hard pelagic strike at 5 knots can launch an unsecured rod overboard in half a second.',
      tag: 'pro_hack',
    },
  ],
  boat_fishing_skiff_v1: [
    {
      id: 'skiff_step_centerline',
      title: 'Always Step Onto the Centerline Sole—Never the Gunwale',
      tip: 'Keep weight low and step straight onto the middle floorboards when boarding or moving fore-and-aft.',
      whyItWorks:
        'Stepping on the narrow side edge of a light skiff shifts the center of buoyancy instantly and flips the hull.',
      tag: 'safety',
    },
    {
      id: 'skiff_trim_weight',
      title: 'Balance Gear Slightly Aft Into Chop',
      tip: 'Stow heavy coolers low along the centerline slightly behind midships when running into waves.',
      whyItWorks:
        'Keeps the bow riding lightly over crests instead of stuffing green water over the stem.',
      tag: 'pro_hack',
    },
    {
      id: 'skiff_flush_salt',
      title: 'Pull the Drain Plug & Flush Saltwater After Every Launch',
      tip: 'Open the stern garboard plug on the ramp incline and rinse oarlocks, cleats, and rod tubes with fresh water.',
      whyItWorks:
        'Stops standing bilge water from rotting transoms and keeps brass/aluminum fittings corrosion-free.',
      tag: 'care',
    },
  ],
  fish_rod_pole_v1: [
    {
      id: 'rod_no_high_stick',
      title: 'Never "High-Stick" Past 60° When Landing a Fish',
      tip: 'Keep the rod angle between 35° and 55° near the boat and grab the leader—not the thin tip section—to lift heavy catches.',
      whyItWorks:
        'Pointing a bent carbon rod straight up concentrates all load into the fragile tip and snaps the blank like glass.',
      tag: 'safety',
    },
    {
      id: 'rod_close_bail_by_hand',
      title: 'Close Spinning Reel Bails by Hand—Not With the Crank',
      tip: 'Flip the wire bail shut manually and tug the line tight before reeling after every cast.',
      whyItWorks:
        'Cuts wind-knots and braided-line tangles by 80% because slack loops never wrap loosely around the spool.',
      tag: 'pro_hack',
    },
    {
      id: 'rod_rinse_guides',
      title: 'Mist Ceramic Guides With Fresh Water & Check for Cracks',
      tip: 'Run a cotton swab gently inside each guide ring once a season—if fibers snag, replace that ceramic insert.',
      whyItWorks:
        'Even a microscopic chip in a tip-top ring slices braided line under a trophy fish surge.',
      tag: 'care',
    },
  ],
  fish_reel_unit_v1: [
    {
      id: 'reel_drag_third',
      title: 'Set Drag to 25–30% of Your Line Breaking Strength',
      tip: 'Pull line straight off the rod tip by hand until the drag slips smoothly with firm steady pull—never lock it solid.',
      whyItWorks:
        'Absorbs violent head-shakes near the boat before knots or hooks straighten out.',
      tag: 'pro_hack',
    },
    {
      id: 'reel_loosen_drag_storage',
      title: 'Tighten Drag Before Rinsing, Then Back Off Completely for Storage',
      tip: 'Snug the drag star shut during a gentle fresh-water mist (never dunk!), wipe dry, then unscrew drag tension completely.',
      whyItWorks:
        'Keeps water out of carbon drag washers while rinsing, and backing off tension prevents washers from compressing flat.',
      tag: 'care',
    },
    {
      id: 'reel_thumb_spool',
      title: 'Feather the Spool Rim Just Before the Lure Hits Water',
      tip: 'Touch the lip of the spool lightly with your index finger or thumb half a second before splashdown.',
      whyItWorks:
        'Stops backlash birds-nests instantly and drops your lure quietly right in the strike zone.',
      tag: 'pro_hack',
    },
  ],
  boat_oar_paddle_v1: [
    {
      id: 'oar_feather_headwind',
      title: 'Feather Blades Flat on Recovery Into Headwinds',
      tip: 'Roll your wrists 90° so the blades slice horizontally above the water on the forward reach, then square them vertically on the pull.',
      whyItWorks:
        'Cuts wind drag in half and prevents catching a wave crest ("catching a crab") mid-stroke.',
      tag: 'pro_hack',
    },
    {
      id: 'oar_pull_with_legs',
      title: 'Drive From Your Legs & Core—Not Just Your Biceps',
      tip: 'Brace your heels against the foot stretcher and lean gently back with straight arms before finishing with the wrists.',
      whyItWorks:
        'Triples rowing endurance and prevents forearm cramping and blisters on long crossings.',
      tag: 'ergonomics',
    },
    {
      id: 'oar_dry_tips',
      title: 'Never Push Off Sharp Rocks With Varnished Blade Tips',
      tip: 'Use the thick shaft side or hop out in ankle-deep water, and touch up varnish chips at the blade edge.',
      whyItWorks:
        'Raw end-grain wood absorbs water rapidly and splits along the laminations.',
      tag: 'care',
    },
  ],
  safety_life_vest_v1: [
    {
      id: 'pfd_shoulder_tug_test',
      title: 'Do the 2-Finger Shoulder-Tug Fit Test Before Leaving the Dock',
      tip: 'Snap both Trident waist buckles snugly and pull upward firmly on the shoulder straps—if the collar slides past your chin or ears, cinch the side belts tighter.',
      whyItWorks:
        'A loose PFD rides up around your face in breaking waves instead of lifting your chin and airway high above the chop.',
      tag: 'safety',
    },
    {
      id: 'pfd_never_sit_on',
      title: 'Never Use a Foam Life Vest as a Boat Cushion',
      tip: 'Snap unused PFDs onto the cockpit safety rail or hang them in ventilated shade rather than sitting on them.',
      whyItWorks:
        'Body weight permanently crushes closed-cell PE flotation cells, silently stripping pounds of upward buoyancy.',
      tag: 'care',
    },
    {
      id: 'pfd_whistle_clip',
      title: 'Keep a Pea-Less Whistle & MOB Strobe Tethered at the Collar',
      tip: 'Use a dual-chamber pea-less safety whistle and water-activated shoulder strobe within one-handed reach.',
      whyItWorks:
        'Cork-pea whistles freeze or jam when wet, whereas a pea-less blast cuts past 500 m over engine and surf noise.',
      tag: 'pro_hack',
    },
    {
      id: 'pfd_ring_buoy_downwind',
      title: 'Throw a Rescue Ring Buoy Slightly Upwind of the Swimmer',
      tip: 'Aim the floating grab-line just upwind so wind and drift carry the ring directly into the swimmer’s arms without striking them.',
      whyItWorks:
        'High-profile buoyant rings drift faster than a submerged swimmer; throwing downwind pushes the ring out of reach.',
      tag: 'pro_hack',
    },
  ],
  boat_gaming2gamers_yacht_v1: [
    {
      id: 'yacht_pivot_twin_screws',
      title: 'Spin in Your Own Boat Length Using Opposing Twin Screws—Leave the Wheel Centered',
      tip: 'In tight marina fairways, lock the helm dead-ahead and split one throttle forward and one in reverse, pulsing the bow thruster only to counter crosswind.',
      whyItWorks:
        'Opposing propeller thrust creates a pure rotational couple around the hull’s pivot point with zero forward surge.',
      tag: 'pro_hack',
    },
    {
      id: 'yacht_lan_swell_lock',
      title: 'Lock VESA Monitor Arms & Keep Saloon Dehumidified at Sea',
      tip: 'Pin dual-monitor VESA joints, stow VR headsets in padded cradles before open-water runs, and run climate dehumidification whenever docked.',
      whyItWorks:
        'Prevents quartering-wake monitor swing while stopping marine salt humidity from condensing onto high-wattage PC GPUs.',
      tag: 'care',
    },
    {
      id: 'yacht_beach_club_engines_off',
      title: 'Kill Engines & Genset Exhaust Before Anyone Enters the Swim Platform Water',
      tip: 'Shut down main propulsion and verify zero aft exhaust/propwash before deploying the beach-club telescoping swim ladder.',
      whyItWorks:
        'Eliminates both invisible station-wagon carbon monoxide pooling behind the transom and accidental gear-engagement hazards.',
      tag: 'safety',
    },
    {
      id: 'yacht_vtol_drone_relative_wind',
      title: 'Launch & Recover Flybridge VTOL Drones Into Relative Headwind',
      tip: 'Hold a steady slow ahead course into the wind so turbulence off the radar arch sweeps cleanly aft of the G2G ∞ H-pad.',
      whyItWorks:
        'Clean laminar headwind over the flybridge prevents mast-wake downdrafts during final touchdown.',
      tag: 'ergonomics',
    },
  ],
  train_locomotive_express_v1: [
    {
      id: 'train_westinghouse_failsafe',
      title: 'Westinghouse Air Brakes Apply Automatically When Pipe Pressure Drops',
      tip: 'Nominal train-line pressure is 90 PSI (Release). Dropping pipe pressure to 64 PSI applies full service braking; venting to 0 PSI triggers instant Emergency braking across every coupled car.',
      whyItWorks:
        'A severed coupler hose vents the brake pipe automatically, making broken-consist rail accidents fail-safe by pure pneumatic physics.',
      tag: 'safety',
    },
    {
      id: 'train_quartering_90deg',
      title: 'Steam Locomotive Left & Right Crankpins Are Quartered 90° Apart',
      tip: 'Watch the Walschaerts side-rods while creeping at Notch 1—one side is always at peak leverage while the opposite cylinder crosses dead-center.',
      whyItWorks:
        '90° crank quartering eliminates dead-spots so a heavy steam locomotive can always start smoothly from a dead stop without rolling backward.',
      tag: 'pro_hack',
    },
    {
      id: 'train_pantograph_interlock',
      title: 'Raise the Shinkansen Roof Pantograph Before Advancing Throttle Notches',
      tip: 'In Bullet Train mode, confirm 25.0 kV AC catenary contact on the Cab HUD before notching up; lowering the pantograph isolates traction power cleanly.',
      whyItWorks:
        'High-speed electric multiple units rely on continuous overhead wire contact and automatic door-closed interlocks before energizing traction inverters.',
      tag: 'care',
    },
  ],
  tank_tiger_british_v1: [
    {
      id: 'tiger_cutaway_layers',
      title: 'Slide Cutaway from 0% to 100% to Peel Four Left-Side Armour Layers in Sequence',
      tip: 'At 25% the left mudguard & tools peel away; at 50% the turret wall opens onto the QF 17-pdr breech; at 75% the hull sponson reveals 20 brass 17-pdr rounds; at 100% the rear engine deck opens onto the spinning Rolls-Royce Meteor V12.',
      whyItWorks:
        'Each cutaway tier isolates a real British conversion subsystem while keeping the right-hand armour, red 52 mudguard, and commander cupola intact for spatial context.',
      tag: 'pro_hack',
    },
    {
      id: 'tiger_christie_vs_interleaved',
      title: 'Why Britain Swapped Tiger I Interleaved Road Wheels for 5 Large Christie Wheels',
      tip: 'Hit Drive V12 on the Commander HUD to watch all five rubber-rimmed Christie wheels and 168 cast-steel track links roll smoothly without mud-trapping overlapping rims.',
      whyItWorks:
        'German Schachtellaufwerk interleaved wheels froze solid in mud and required removing three outer wheels to service one inner wheel; British Christie suspension gave superior cross-country travel and rapid field swaps.',
      tag: 'care',
    },
    {
      id: 'tiger_17pdr_apds',
      title: 'Cycle QF 17-Pounder Ammunition Between APDS, APCBC & High Explosive',
      tip: 'Switch to APDS Mk. 1T (1,204 m/s · 208 mm RHA @ 1,000 m) and click Fire 17-pdr (or press Space) to watch the sliding-wedge breech recoil inside the turret cutaway.',
      whyItWorks:
        'The British 76.2 mm L/55 Ordnance QF 17-pounder firing tungsten-cored discarding sabot out-penetrated the German 8.8 cm KwK 36 at combat ranges while fitting cleanly inside the Tiger horseshoe turret.',
      tag: 'safety',
    },
  ],
  train_passenger_coach_v1: [
    {
      id: 'coach_aar_knuckle_check',
      title: 'Perform a Gentle Tug Test & Connect Air-Brake Gladhands After Coupling',
      tip: 'Confirm the AAR Type-E coupler lock pin drops flush and open both angle cocks slowly so the coach auxiliary reservoir charges to 90 PSI.',
      whyItWorks:
        'Charging reservoirs slowly avoids unintended emergency brake propagation down the consist.',
      tag: 'safety',
    },
    {
      id: 'coach_door_interlock',
      title: 'Verify Platform Clearance & Door-Sealed Light Before Departure',
      tip: 'Never override the passenger sliding-door traction interlock while passengers are boarding vestibule steps.',
      whyItWorks:
        'Door interlocks guarantee zero train motion until every vestibule leaf is mechanically latched flush with the carbody.',
      tag: 'ergonomics',
    },
  ],
  fish_trophy_species_v1: [
    {
      id: 'fish_wet_hands',
      title: 'Always Wet Your Hands Before Catch-and-Release Handling',
      tip: 'Dip your hands in the lake or sea first, support the belly horizontally, and keep gills submerged as much as possible.',
      whyItWorks:
        'Dry hands strip the fish protective mucus coat, leaving it vulnerable to fatal fungal infections.',
      tag: 'care',
    },
    {
      id: 'fish_revive_into_current',
      title: 'Point the Fish Into Gentle Current—Never Drag It Backwards',
      tip: 'Hold lightly by the tail wrist facing upstream until it kicks strongly out of your grip on its own.',
      whyItWorks:
        'Water flows one-way across gill filaments from mouth to operculum; pulling backwards floods gills improperly.',
      tag: 'pro_hack',
    },
    {
      id: 'fish_bleed_and_ice',
      title: 'For Table Fare, Chill Immediately on Crushed Ice Slurry',
      tip: 'Mix 2 parts ice with 1 part cold water so the entire fish drops near 0°C within minutes of landing.',
      whyItWorks:
        'Rapid chilling keeps fillets firm, sweet, and zero-fishy compared to sitting on warm deck boards.',
      tag: 'pro_hack',
    },
  ],

  // ── HOUSEKEEPING & CLEANING ───────────────────────────────────────────────
  hk_vacuum_cleaner_v1: [
    {
      id: 'vac_slow_overlap',
      title: 'Push Slowly With 50% Overlapping Passes',
      tip: 'Glide at half your normal speed and pull back slowly along the same strip before stepping over half a head width.',
      whyItWorks:
        'Brush rollers need dwell time to vibrate fine grit up out of carpet backing—rushing leaves 60% of embedded dust behind.',
      tag: 'pro_hack',
    },
    {
      id: 'vac_empty_two_thirds',
      title: 'Empty the Dust Bin at 2/3 Full—Never Wait Until Packed',
      tip: 'Tap out the canister before the Max line and rinse washable HEPA pre-filters monthly (let dry 24h completely!).',
      whyItWorks:
        'Cyclone suction drops off a cliff once airflow chokes, overheating the motor and spewing fine dust.',
      tag: 'care',
    },
    {
      id: 'vac_cut_hair_roller',
      title: 'Slice Wrapped Hair Along the Brush-Roll Groove Monthly',
      tip: 'Unplug first and run seam-ripper scissors along the recessed channel of the beater bar.',
      whyItWorks:
        'Tangled hair seizes roller bearings and snaps drive belts prematurely.',
      tag: 'care',
    },
  ],
  hk_mop_bucket_v1: [
    {
      id: 'mop_figure_eight',
      title: 'Mop in a Figure-8 Pattern Backing Toward the Door',
      tip: 'Sweep dry first, then lead with the same clean microfiber edge in continuous S-curves while backing toward the exit.',
      whyItWorks:
        'Traps grit ahead of the mop head instead of smearing dirty streaks across freshly cleaned tiles.',
      tag: 'pro_hack',
    },
    {
      id: 'mop_damp_not_drenched',
      title: 'Wring Until Damp—Never Flood Hardwood or Laminate',
      tip: 'Press the wringer lever twice so the floor dries in under 60 seconds, and use less detergent than the bottle suggests.',
      whyItWorks:
        'Excess soap leaves a sticky film that attracts dirt twice as fast, and standing water swells wood seams.',
      tag: 'care',
    },
    {
      id: 'mop_hot_water_swap',
      title: 'Swap Dirty Rinse Water Mid-Room',
      tip: 'Dump cloudy water before starting a second room and hang the mop head inverted to dry airy.',
      whyItWorks:
        'Eliminates sour mildew smells and prevents redepositing gray grime into grout lines.',
      tag: 'ergonomics',
    },
  ],
  hk_broom_dustpan_v1: [
    {
      id: 'broom_short_flicks',
      title: 'Use Short Controlled Pulls Instead of Wild Long Sweeps',
      tip: 'Keep the bristles angled lightly against the floor and draw debris toward you in overlapping short strokes.',
      whyItWorks:
        'Long fast swings launch fine dust airborne only for it to settle back onto baseboards 10 minutes later.',
      tag: 'pro_hack',
    },
    {
      id: 'broom_hang_bristles_up',
      title: 'Hang Brooms Off the Floor (Never Rest on Bristles)',
      tip: 'Clip the handle to a wall hook or lean bristles-up in the closet.',
      whyItWorks:
        'Standing a broom on its bristles curls the tips permanently within weeks so it stops sealing flush to the dustpan lip.',
      tag: 'care',
    },
    {
      id: 'broom_damp_tape_line',
      title: 'Beat the Last Dust Line With a 45° Corner Sweep',
      tip: 'Step the rubber dustpan lip back 10 cm and sweep diagonally across the final thin dust line instead of chasing it straight back.',
      whyItWorks:
        'Breaks surface static and lifts micro-grit cleanly over the beveled rubber edge on the first pass.',
      tag: 'pro_hack',
    },
  ],
  hk_iron_board_v1: [
    {
      id: 'iron_inside_out_darks',
      title: 'Iron Dark Cottons & Wool Inside-Out to Prevent Shine Marks',
      tip: 'Flip dark shirts or trousers inside-out (or lay a damp press cloth over lapels) and glide along the grain—never in circles.',
      whyItWorks:
        'Direct hot soleplates flatten textile fibers into glossy scorch streaks; straight grain strokes keep seams crisp.',
      tag: 'pro_hack',
    },
    {
      id: 'iron_empty_tank',
      title: 'Empty the Water Reservoir Immediately After Every Session',
      tip: 'Unplug, pour leftover water out while warm, and stand the iron upright on its heel rest to cool.',
      whyItWorks:
        'Prevents mineral scale buildup and brown rust water from spitting onto white shirts next week.',
      tag: 'care',
    },
    {
      id: 'iron_hip_height',
      title: 'Set Board Height Right at Hip Bone Level',
      tip: 'Adjust the X-frame ratchet so your forearm stays slightly below 90° without hunching your shoulders.',
      whyItWorks:
        'Lets natural arm weight press creases flat effortlessly without straining your neck or wrists.',
      tag: 'ergonomics',
    },
  ],
  hk_cleaning_caddy_v1: [
    {
      id: 'caddy_never_mix_bleach',
      title: 'NEVER Mix Bleach With Ammonia, Vinegar, or Toilet Acid',
      tip: 'Keep bleach strictly separate and rinse surfaces thoroughly with plain water between different cleaners.',
      whyItWorks:
        'Mixing bleach with acids or ammonia instantly releases dangerous chlorine or chloramine gas even in small amounts.',
      tag: 'safety',
    },
    {
      id: 'caddy_dwell_time',
      title: 'Spray & Wait 2–5 Minutes Before Scrubbing',
      tip: 'Let degreasers and disinfectants sit wet on the surface for their dwell time before wiping.',
      whyItWorks:
        'Chemical surfactants break down grease and kill microbes during dwell time—wiping instantly wastes 80% of the cleaner.',
      tag: 'pro_hack',
    },
    {
      id: 'caddy_color_code_cloths',
      title: 'Color-Code Microfiber Cloths & Skip Fabric Softener',
      tip: 'Assign one color for kitchens, another for glass, another for bathrooms, and wash microfiber with zero softener.',
      whyItWorks:
        'Fabric softener coats split microfiber filaments in wax, turning streak-free cloths into oily smear rags.',
      tag: 'care',
    },
  ],
  hk_laundry_trash_v1: [
    {
      id: 'trash_vent_holes',
      title: 'Lift Heavy Trash Bags Slowly or Drill Two Air Relief Holes',
      tip: 'Keep a spare rolled liner at the bottom of the bin and tuck the rim cleanly under the clamp band.',
      whyItWorks:
        'Relieves suction vacuum against the bin walls so full liners slide out smoothly without ripping.',
      tag: 'pro_hack',
    },
    {
      id: 'laundry_zip_and_flip',
      title: 'Zip Zippers Closed & Turn Printed Tees Inside-Out Before Sorting',
      tip: 'Fasten metal jean zippers and unbutton dress shirts before tossing into the hamper.',
      whyItWorks:
        'Open zipper teeth chew tiny pinholes into cotton t-shirts during high-speed spin cycles.',
      tag: 'care',
    },
    {
      id: 'laundry_baking_soda',
      title: 'Drop a Dry Paper Towel & Pinch of Baking Soda Under Bin Liners',
      tip: 'Place folded absorbent newspaper or paper towel beneath the trash bag.',
      whyItWorks:
        'Catches stray pinhole drips and neutralizes sour odors before they bake into the plastic bin.',
      tag: 'pro_hack',
    },
  ],

  // ── ELECTRICAL, ELECTRONICS & ENGINEERING ─────────────────────────────────
  elec_service_panel_200a_v1: [
    {
      id: 'panel_stand_sideways',
      title: 'Stand to the Side & Turn Your Face When Throwing a Main Breaker',
      tip: 'Use your non-dominant hand from the hinge side of the panel door whenever closing a high-amp breaker.',
      whyItWorks:
        'Standard electrician arc-flash habit—keeps your face and torso clear if a downstream dead short faults on closure.',
      tag: 'safety',
    },
    {
      id: 'panel_36in_clearance',
      title: 'Keep a 36-Inch Clear Zone in Front of the Panel Always',
      tip: 'Never stack boxes, ladders, or shelves in front of the breaker door, and keep every circuit clearly labeled in permanent marker.',
      whyItWorks:
        'NEC code clearance guarantees instant shutoff access during electrical fires or plumbing bursts.',
      tag: 'safety',
    },
    {
      id: 'panel_test_gfci_monthly',
      title: 'Press GFCI / AFCI Test Buttons Quarterly',
      tip: 'Click the small colored TEST button on kitchen/bath/garage breakers to confirm crisp mechanical trip, then reset.',
      whyItWorks:
        'Exercises internal solenoid contacts and confirms ground-fault protection works before you actually need it.',
      tag: 'care',
    },
  ],
  elec_circuit_breaker_v1: [
    {
      id: 'brk_off_then_on',
      title: 'Push a Tripped Breaker Firmly to OFF First, Then Back to ON',
      tip: 'When a breaker trips to the middle position, snap it all the way to OFF until you feel a positive click before flipping ON.',
      whyItWorks:
        'Internal toggle latches only re-engage at the full OFF travel stop—pushing straight from center to ON does nothing.',
      tag: 'pro_hack',
    },
    {
      id: 'brk_unplug_before_reset',
      title: 'Unplug High-Draw Appliances Before Resetting a Repeated Trip',
      tip: 'Disconnect space heaters, hair dryers, or microwaves on that branch before re-energizing.',
      whyItWorks:
        'If it trips immediately with everything unplugged, stop—you have a wiring short that needs an electrician.',
      tag: 'safety',
    },
    {
      id: 'brk_warm_check',
      title: 'Check Breaker Faceplates Gently With the Back of a Finger',
      tip: 'If a breaker feels hot, buzzes, or smells sweet/acrid, shut it off and inspect terminal lug torque.',
      whyItWorks:
        'Loose aluminum or copper lugs create high-resistance heating long before the magnetic trip threshold triggers.',
      tag: 'safety',
    },
  ],
  pc_desktop_tower_v1: [
    {
      id: 'pc_positive_pressure',
      title: 'Run Slight Positive Air Pressure (More Filtered Intakes Than Exhaust)',
      tip: 'Keep front/bottom intake fans behind mesh filters running slightly higher RPM than rear/top exhausts.',
      whyItWorks:
        'Gentle positive pressure pushes air OUT of unfiltered panel gaps instead of sucking dust bunnies inside.',
      tag: 'pro_hack',
    },
    {
      id: 'pc_off_carpet',
      title: 'Keep the Tower Off Plush Carpet',
      tip: 'Set desktop cases on a hard desk or low wooden stand—never directly on deep rug pile.',
      whyItWorks:
        'Bottom power-supply intakes suffocate on carpet fibers, causing sudden thermal shutdowns under GPU load.',
      tag: 'care',
    },
    {
      id: 'pc_hold_fans_dusting',
      title: 'Hold Fan Blades Still When Spraying Compressed Air',
      tip: 'Pin each fan hub gently with one finger before blowing dust off heatsinks and radiators.',
      whyItWorks:
        'Free-spinning a fan with compressed air turns it into a generator that can back-feed voltage and wear bearings.',
      tag: 'safety',
    },
  ],
  pcb_board_maker_v1: [
    {
      id: 'pcb_45_deg_ground',
      title: 'Route 45° Bends Over an Unbroken Ground Return Plane',
      tip: 'Avoid slicing the ground layer under high-speed clocks and USB differential pairs.',
      whyItWorks:
        'High-frequency return currents hug directly beneath their signal trace; a split plane creates a giant EMI antenna.',
      tag: 'pro_hack',
    },
    {
      id: 'pcb_thermal_reliefs',
      title: 'Always Enable Thermal-Relief Spokes on Ground Pads',
      tip: 'Use 4-spoke wagon-wheel connections on through-hole and SMD ground pads instead of solid flood connections.',
      whyItWorks:
        'Stops the copper plane from wicking all soldering-iron heat away and causing brittle cold solder joints.',
      tag: 'pro_hack',
    },
    {
      id: 'pcb_esd_edges',
      title: 'Handle Populated Boards Strictly by the Outer Edges',
      tip: 'Touch a grounded bench mat before picking up PCBs and keep fingers off gold edge connectors.',
      whyItWorks:
        'Body static zaps CMOS gate oxides silently, and skin oils oxidize gold contact fingers.',
      tag: 'care',
    },
  ],
  elec_calculator_v1: [
    {
      id: 'calc_memory_keys',
      title: 'Use M+ / M- / MR Memory Registers for Multi-Line Totals',
      tip: 'Calculate each line item and tap M+ to accumulate a running subtotal without writing intermediate decimals on paper.',
      whyItWorks:
        'Eliminates transcription typos and preserves full floating-point precision across complex invoices or formulas.',
      tag: 'pro_hack',
    },
    {
      id: 'calc_ce_vs_ac',
      title: 'Tap CE (Clear Entry) Instead of AC to Fix One Typo',
      tip: 'Hit CE to erase only the last number you typed while keeping your entire running sum intact.',
      whyItWorks:
        'Saves restarting long multi-term chains from scratch after one fat-finger digit.',
      tag: 'ergonomics',
    },
    {
      id: 'calc_solar_angle',
      title: 'Angle the Top Solar Strip Toward Ambient Light',
      tip: 'Keep the dual-power cell uncovered and swap weak backup coin cells before LCD contrast fades.',
      whyItWorks:
        'Prevents leaking alkaline button cells from corroding battery springs inside the casing.',
      tag: 'care',
    },
  ],

  // ── CULINARY, KITCHEN & FOOD ──────────────────────────────────────────────
  food_artisan_pizza_v1: [
    {
      id: 'pizza_peel_jiggle_test',
      title: 'Do the "1-Second Peel Jiggle" Before Finishing Toppings',
      tip: 'Dust a dry wooden peel lightly with semolina, give it a quick wrist jiggle halfway through topping, and launch within 45 seconds.',
      whyItWorks:
        'Hydrated 65% Tipo 00 dough wicks moisture into bare wood within a minute—confirming it slides free prevents a folded calzone disaster on the 450°C stone.',
      tag: 'pro_hack',
    },
    {
      id: 'pizza_mill_dont_blend_seeds',
      title: 'Hand-Crush or Food-Mill Tomatoes—Never High-Speed Blend the Seeds',
      tip: 'Pass whole San Marzano or Roma tomatoes through a rotary mill (or crush by hand) instead of blitzing them at 20,000 RPM in a blender.',
      whyItWorks:
        'Shattering tomato seeds releases bitter tannins and whips air into the passata, turning vibrant ruby sauce pale orange and astringent.',
      tag: 'pro_hack',
    },
    {
      id: 'pizza_drain_fior_di_latte',
      title: 'Tear & Drain Fresh Fior di Latte 2 Hours Ahead of High-Heat Baking',
      tip: 'Hand-tear fresh cow-milk mozzarella into uneven thumb-sized chunks and rest on paper towels in the fridge before topping.',
      whyItWorks:
        'Fresh 52%-moisture pasta-filata curd sheds excess whey; pre-draining lets it melt into blistered stretchy islands instead of soupy center dough.',
      tag: 'care',
    },
  ],
  pizza_cow_cheese_vat: [
    {
      id: 'cheese_ph52_stretch_test',
      title: 'Test a Small Curd Strip in 82°C Water Before Stretching the Whole Batch',
      tip: 'Dip a pinky-sized piece of ripened curd into 82°C (180°F) water for 20 seconds and pull—only stretch the vat once it elongates cleanly without snapping.',
      whyItWorks:
        'Pasta-filata stretch occurs strictly near pH 5.1–5.3 where colloidal calcium phosphate dissolves just enough for casein fibers to align.',
      tag: 'pro_hack',
    },
    {
      id: 'cheese_non_chlorinated_rennet',
      title: 'Always Dilute Rennet in Cool Non-Chlorinated Water',
      tip: 'Stir liquid chymosin rennet into bottled spring water 1 minute before folding gently top-to-bottom into 36°C milk.',
      whyItWorks:
        'Tap-water chlorine denatures chymosin enzymes within seconds, causing weak curd set and heavy butterfat loss into the whey.',
      tag: 'safety',
    },
  ],
  pizza_tomato_sauce_mill: [
    {
      id: 'mill_reverse_half_turn',
      title: 'Reverse-Crank Half a Turn Every 4 Rotations to Clear Skins',
      tip: 'Spin the Passaverdure handle backward half a turn periodically while milling San Marzano or Beefsteak tomatoes.',
      whyItWorks:
        'Lifts flattened tomato skins off the perforated stainless cone so pure pectin-rich pulp flows straight into the beaker.',
      tag: 'pro_hack',
    },
    {
      id: 'mill_rinse_pectin_fast',
      title: 'Rinse the Sieve Cone Under Cold Water Immediately After Milling',
      tip: 'Flush tomato pulp from the perforated cone right away before simmering your sauce.',
      whyItWorks:
        'Natural tomato pectin sets like lacquer once dry, whereas cold water releases fresh pulp fibers instantly.',
      tag: 'care',
    },
  ],
  appliance_bbq_grill_v1: [
    {
      id: 'bbq_two_zone',
      title: 'Always Build a Two-Zone Fire (Hot Sear + Cool Safe Zone)',
      tip: 'Bank charcoal or leave one burner on low/off so you always have a cool side for resting or dodging flare-ups.',
      whyItWorks:
        'Lets you sear a crisp crust over direct heat and finish thick steaks or chicken evenly without charring the outside raw.',
      tag: 'pro_hack',
    },
    {
      id: 'bbq_oil_food_not_grate',
      title: 'Preheat Hot, Brush Clean, and Oil the Food—Not the Grate',
      tip: 'Let grates heat 10 minutes with lid shut, scrape clean while scorching hot, and lightly oil the protein right before it hits the bars.',
      whyItWorks:
        'Cold grates rip food apart, while spraying oil directly over open flames triggers grease flare-ups.',
      tag: 'safety',
    },
    {
      id: 'bbq_rest_meat',
      title: 'Rest Grilled Cuts 5–8 Minutes Before Slicing',
      tip: 'Tent loosely on a warm board—never seal tight in foil—after pulling 5°F shy of target temperature.',
      whyItWorks:
        'Carryover heat finishes cooking gently while juices redistribute into the fibers instead of flooding the cutting board.',
      tag: 'pro_hack',
    },
  ],
  appliance_toaster_v1: [
    {
      id: 'toast_never_metal_fork',
      title: 'NEVER Poke Metal Into a Plugged-In Toaster',
      tip: 'Unplug the cord completely before freeing a wedged bagel or English muffin with wooden tongs.',
      whyItWorks:
        'Exposed nichrome heating ribbons carry live 120V/240V mains voltage even when the lever pops up.',
      tag: 'safety',
    },
    {
      id: 'toast_crumb_tray',
      title: 'Slide Out & Empty the Bottom Crumb Tray Monthly',
      tip: 'Unplug cool, pull the rear slide tray over the sink, and gently shake loose crumbs clear.',
      whyItWorks:
        'Dry char buildup ignites easily under glowing coils and causes burnt-smoke kitchen alarms.',
      tag: 'care',
    },
    {
      id: 'toast_bagel_cut_side',
      title: 'Face Bagel Cut-Sides Inward on Bagel Mode',
      tip: 'Check the icon on the top bevel—most bagel modes heat ONLY the center inner elements while gently warming the outer crust.',
      whyItWorks:
        'Gives a golden crunchy face without turning the outer crust tough and chewy.',
      tag: 'pro_hack',
    },
  ],
  heritage_oven_feast_v2: [
    {
      id: 'oven_dont_peek',
      title: 'Use the Oven Light Instead of Opening the Door',
      tip: 'Every time you swing a hot oven door wide, internal temperature drops 25–50°F immediately.',
      whyItWorks:
        'Keeps souffles, pies, and roasts cooking evenly and shaves 15+ minutes off holiday roast times.',
      tag: 'pro_hack',
    },
    {
      id: 'oven_thermometer_check',
      title: 'Hang an Oven Thermometer on the Center Rack',
      tip: 'Verify actual cavity temperature once—many dial ovens run 15–25°F hot or cold.',
      whyItWorks:
        'Stops baked goods from burning on the bottom or staying pale in the center.',
      tag: 'pro_hack',
    },
    {
      id: 'oven_dry_mitts',
      title: 'Never Grab Hot Cast Iron With Damp Oven Mitts',
      tip: 'Keep pot holders bone-dry and pull oven racks halfway out with both hands.',
      whyItWorks:
        'Moisture inside a damp towel flashes to live steam through the fabric and burns skin in half a second.',
      tag: 'safety',
    },
  ],
  holiday_roast_turkey: [
    {
      id: 'turk_dry_brine',
      title: 'Air-Dry Uncovered in the Fridge Overnight for Glass-Crisp Skin',
      tip: 'Salt the bird 24 hours ahead and leave uncovered on a rack in the refrigerator before roasting.',
      whyItWorks:
        'Evaporates surface moisture so oven heat browns the skin golden instead of steaming it rubbery.',
      tag: 'pro_hack',
    },
    {
      id: 'turk_pull_160_rest',
      title: 'Pull at 160°F Breast / 175°F Thigh & Rest 30 Minutes',
      tip: 'Check the thickest breast meat away from bone with an instant-read probe, then rest loosely tented before carving.',
      whyItWorks:
        'Carryover heat climbs to a safe 165°F while keeping white breast meat juicy instead of chalky.',
      tag: 'safety',
    },
    {
      id: 'turk_foil_shield',
      title: 'Tent Breast With Loose Foil Once Golden Brown',
      tip: 'Shield the high breast dome during the last 45 minutes while dark-meat thighs finish cooking.',
      whyItWorks:
        'Prevents overcooked breast meat while letting legs reach tender perfection.',
      tag: 'pro_hack',
    },
  ],
  food_artisan_loaf: [
    {
      id: 'loaf_slice_upside_down',
      title: 'Slice Crusty Boules Upside-Down on the Flat Bottom',
      tip: 'Flip round sourdough loaves onto their flat base and use a gentle sawing motion with a long serrated bread knife.',
      whyItWorks:
        'The flat underside won’t roll and lets teeth bite clean through tough blistered crust without squashing the airy crumb.',
      tag: 'pro_hack',
    },
    {
      id: 'loaf_revive_water',
      title: 'Revive Day-Old Bread With a Splash of Water & 5 Min Oven',
      tip: 'Run a stale crust lightly under tap water (or mist) and bake straight on the rack at 375°F for 5–6 minutes.',
      whyItWorks:
        'Steam re-gelatinizes starches inside while crisp dry heat restores bakery crunch.',
      tag: 'care',
    },
    {
      id: 'loaf_freeze_not_fridge',
      title: 'Never Store Fresh Bread in the Fridge—Freeze Sliced Instead',
      tip: 'Keep 2-day loaves in a breathable paper/linen bag at room temp, and freeze extras pre-sliced airtight.',
      whyItWorks:
        'Refrigerator temperatures (2–5°C) trigger starch retrogradation 6× faster, turning bread stale overnight.',
      tag: 'care',
    },
  ],
  food_artisan_bagel: [
    {
      id: 'bagel_preslice_freeze',
      title: 'Pre-Slice Fresh Bagels Before Freezing',
      tip: 'Halve bagels completely while fresh and soft, stack in a zip bag, and drop frozen halves straight into the toaster.',
      whyItWorks:
        'Avoids the #1 kitchen ER cut—trying to saw through a rock-hard frozen bagel in your palm.',
      tag: 'safety',
    },
    {
      id: 'bagel_flat_board_cut',
      title: 'Always Slice Flat on a Cutting Board With Palm on Top',
      tip: 'Press lightly straight down on top of the bagel with fingers curled UP away from the blade path.',
      whyItWorks:
        'Never hold a bagel upright in mid-air while slicing downward toward your fingers.',
      tag: 'safety',
    },
    {
      id: 'bagel_toast_cut_only',
      title: 'Toast Cut-Side Only for Deli-Style Chew',
      tip: 'Use the toaster bagel setting or broil cut-face up for 90 seconds.',
      whyItWorks:
        'Crisps the cream-cheese surface while keeping the boiled outer crust tender and glossy.',
      tag: 'pro_hack',
    },
  ],

  // ── EMERGENCY & LIFE-SAVING ───────────────────────────────────────────────
  emg_wall_aed_station: [
    {
      id: 'aed_clear_and_dry',
      title: 'Dry Wet Chest Skin & Shout "CLEAR!" Before Every Analysis',
      tip: 'Wipe sweat or pool water swiftly with the kit towel, apply pads firmly, and visually verify nobody touches the patient during analysis/shock.',
      whyItWorks:
        'Water bridges electrical current across the skin instead of through the heart, and movement triggers false rhythm reads.',
      tag: 'safety',
    },
    {
      id: 'aed_cpr_immediately',
      title: 'Resume Chest Compressions the Second After Shock Delivery',
      tip: 'Push hard and fast center-chest (100–120 BPM) immediately when the voice prompt instructs.',
      whyItWorks:
        'Even after a successful shock, a stunned heart needs mechanical CPR compressions to circulate oxygen to the brain.',
      tag: 'safety',
    },
    {
      id: 'aed_check_green_blink',
      title: 'Glance at the Status LED & Pad Expiry Monthly',
      tip: 'Verify the ready indicator flashes green and spare gel pads haven’t dried out past their date.',
      whyItWorks:
        'Dried hydrogel pads lose adhesive conductivity and stall shock delivery during real emergencies.',
      tag: 'care',
    },
  ],
  emg_fire_extinguisher_pass: [
    {
      id: 'ext_pass_rule',
      title: 'Follow P.A.S.S. & Aim at the Base—Not the Flame Tips',
      tip: 'Pull the pin, Aim low at the burning fuel base from 6–8 feet away, Squeeze the handle steadily, and Sweep side to side.',
      whyItWorks:
        'Spraying high flames wastes the 10–15 second charge without smothering the fuel source.',
      tag: 'safety',
    },
    {
      id: 'ext_back_to_exit',
      title: 'Always Keep an Unobstructed Exit Behind You',
      tip: 'Never walk past a fire into a dead-end room; if it grows beyond a trash-can size, evacuate and pull the alarm.',
      whyItWorks:
        'Smoke doubles every 30 seconds and can cut off your escape route before the cylinder empties.',
      tag: 'safety',
    },
    {
      id: 'ext_gauge_shake',
      title: 'Check the Green Pressure Gauge & Invert Dry-Chem Twice a Year',
      tip: 'Confirm the needle sits dead center in green and tip ABC powder units upside-down briefly every 6 months.',
      whyItWorks:
        'Prevents fine dry-chemical powder from compacting into a hard cake at the bottom of the cylinder.',
      tag: 'care',
    },
  ],
  emg_vehicle_escape_tool: [
    {
      id: 'esc_corner_side_window',
      title: 'Strike the Bottom Corner of a Tempered Side Window—Not the Windshield',
      tip: 'Aim the carbide breaker tip at a lower corner edge of a side door glass rather than the center or front windshield.',
      whyItWorks:
        'Front windshields are laminated plastic-sandwich glass that won’t shatter; side windows are tempered and pop instantly at high-stress corners.',
      tag: 'safety',
    },
    {
      id: 'esc_diagonal_belt_cut',
      title: 'Slice Jammed Seatbelts at a 45° Angle With Tension',
      tip: 'Pull the strap taut and draw the recessed hook blade diagonally across the webbing rather than straight perpendicular.',
      whyItWorks:
        'Shears nylon fibers smoothly in a single pull without snagging the plastic guard.',
      tag: 'pro_hack',
    },
    {
      id: 'esc_clip_within_reach',
      title: 'Mount Within Seated Arm’s Reach—Not Loose in the Glovebox',
      tip: 'Strap the tool to the center console, visor, or door pocket where you can grab it upside-down in the dark.',
      whyItWorks:
        'In a rollover crash, loose tools fly out of reach and jammed gloveboxes cannot be opened.',
      tag: 'safety',
    },
  ],

  // ── AEROSPACE, AUTOMOTIVE & HEAVY EQUIPMENT ───────────────────────────────
  aircraft_boeing_747: [
    {
      id: 'b747_crab_decrab',
      title: 'Use Body-Gear Steering Below 15 Knots & Respect High-Deck Sightlines',
      tip: 'Remember the 747 flight deck sits ~9 meters above the tarmac—lead taxiway turns until the nose passes the centerline bend.',
      whyItWorks:
        'The 16-wheel main landing gear tracks far behind the cockpit, so early turns drag inner bogies off the pavement.',
      tag: 'pro_hack',
    },
    {
      id: 'b747_jet_blast',
      title: 'Keep 75+ Meters Clear Behind Running High-Bypass Engines',
      tip: 'Verify wingtip clearances (64–68 m span) and beacon-on red lights before approaching any ramp stand.',
      whyItWorks:
        'Even at ground idle, four wide-body turbofans produce hurricane-force exhaust and massive inlet suction zones.',
      tag: 'safety',
    },
    {
      id: 'b747_pitot_covers',
      title: 'Confirm All "Remove Before Flight" Pitot & Static Covers Clear',
      tip: 'Verify static ports and angle-of-attack vanes are unobstructed during walkaround inspection.',
      whyItWorks:
        'Blocked pitot-static sensors corrupt airspeed and altitude readouts immediately at rotation.',
      tag: 'safety',
    },
  ],
  livestock_cow_v1: [
    {
      id: 'cow_flight_zone',
      title: 'Walk Behind the Point of the Shoulder to Move Cattle Calmly',
      tip: 'Step calmly behind the cow shoulder line to encourage forward motion—step ahead of the shoulder to slow or stop her.',
      whyItWorks:
        'Works with cattle natural panoramic vision and herd flight-zone instincts with zero shouting or stress.',
      tag: 'pro_hack',
    },
    {
      id: 'cow_avoid_blind_spot',
      title: 'Never Walk Silently Directly Behind a Cow’s Tail',
      tip: 'Speak softly and approach at a 45° angle from the shoulder so she tracks you clearly.',
      whyItWorks:
        'Cattle have a narrow blind spot directly behind their hindquarters and reflexively kick sideways when startled.',
      tag: 'safety',
    },
    {
      id: 'cow_water_shade',
      title: 'Provide Clean Trough Water & Shade During Hot Afternoons',
      tip: 'Scrub water troughs weekly—a lactating dairy cow drinks 100–150 liters per day in summer.',
      whyItWorks:
        'Heat stress drops milk yield and hoof health rapidly when fresh water intake stalls.',
      tag: 'care',
    },
  ],
  livestock_horse_v1: [
    {
      id: 'horse_approach_shoulder',
      title: 'Approach calmly at a 45° angle toward the left shoulder',
      tip: 'Speak softly before entering a horse’s near-side personal space and let her sniff the back of your hand.',
      whyItWorks:
        'Horses have panoramic side vision with narrow blind spots straight ahead of the muzzle and directly behind the tail.',
      tag: 'safety',
    },
    {
      id: 'horse_girth_check',
      title: 'Re-check cinch/girth tightness after walking 30 meters',
      tip: 'Many horses relax their chest once moving away from the mounting block—snug the girth before trotting.',
      whyItWorks:
        'Prevents saddle roll during mounting, brisk turns, or sudden acceleration into a canter.',
      tag: 'safety',
    },
    {
      id: 'horse_hoof_pick',
      title: 'Pick hooves from heel to toe before and after every ride',
      tip: 'Clear packed mud and small pebbles along both frog grooves with a hoof pick.',
      whyItWorks:
        'Protects sensitive sole tissue from stone bruises and helps prevent anaerobic thrush.',
      tag: 'care',
    },
  ],
};

function getCategoryTricks(category: string, name: string, id: string): AssetQuickTrick[] {
  const cat = category.toLowerCase();
  const nm = name.toLowerCase();
  const aid = id.toLowerCase();

  // Specific Vegetables & Fruits tricks
  if (cat.includes('vegetable') || aid.startsWith('veg_')) {
    if (aid.includes('tomato')) {
      return [
        {
          id: 'veg_tom_counter',
          title: 'Store Ripe Tomatoes Stem-Side Down on the Counter—Never the Fridge',
          tip: 'Set ripe tomatoes stem-scar down at room temperature out of direct sun.',
          whyItWorks:
            'Cold air below 12°C breaks down flavor volatiles and turns juicy flesh mealy; stem-down seals moisture loss.',
          tag: 'care',
        },
        {
          id: 'veg_tom_serrated',
          title: 'Slice With a Fine Serrated Knife or Razor-Sharp Chef Blade',
          tip: 'Draw the blade gently across the taut skin rather than pressing straight down.',
          whyItWorks:
            'Clean cuts keep seeds and gel intact instead of crushing slices into mush.',
          tag: 'pro_hack',
        },
        {
          id: 'veg_tom_salt_early',
          title: 'Salt Sliced Tomatoes 5 Minutes Before Serving',
          tip: 'Dust lightly with flaky sea salt on a plate shortly before plating.',
          whyItWorks:
            'Osmosis concentrates natural sugars and umami glutamates right on the surface.',
          tag: 'pro_hack',
        },
      ];
    }
    if (aid.includes('onion') || aid.includes('garlic') || aid.includes('shallot')) {
      return [
        {
          id: 'veg_allium_separate_potato',
          title: 'Keep Onions & Potatoes in Separate Cool Dark Bins',
          tip: 'Store alliums in breathable mesh bags away from potatoes and refrigerator humidity.',
          whyItWorks:
            'Onions emit ethylene gas and moisture that make nearby potatoes sprout and rot twice as fast.',
          tag: 'care',
        },
        {
          id: 'veg_onion_root_intact',
          title: 'Leave the Root End Intact While Dicing',
          tip: 'Slice pole-to-pole, peel, make radial cuts stopping shy of the root, and use a sharp blade.',
          whyItWorks:
            'Holds every layer locked together for uniform cubes and crushes fewer tear-inducing sulfur cells.',
          tag: 'pro_hack',
        },
        {
          id: 'veg_garlic_wait_10',
          title: 'Crush Garlic & Wait 10 Minutes Before Hitting Hot Oil',
          tip: 'Let minced garlic rest briefly on the board before tossing into a sizzling pan.',
          whyItWorks:
            'Enzymes convert alliin into flavorful allicin before high heat deactivates them, and lowers burning risk.',
          tag: 'pro_hack',
        },
      ];
    }
    if (aid.includes('potato') || aid.includes('carrot') || aid.includes('beet') || aid.includes('radish') || aid.includes('turnip')) {
      return [
        {
          id: 'veg_root_cold_start',
          title: 'Always Start Boiling Root Vegetables in Cold Salted Water',
          tip: 'Place cut potatoes or roots in cold water and bring up to a gentle simmer together.',
          whyItWorks:
            'Dropping dense roots into boiling water overcooks the mushy exterior while leaving the center raw.',
          tag: 'pro_hack',
        },
        {
          id: 'veg_root_trim_greens',
          title: 'Twist Off Leafy Tops Immediately Before Storing',
          tip: 'Trim carrot/radish/beet greens 2 cm above the shoulder and store roots separately in a crisper.',
          whyItWorks:
            'Attached foliage continues drawing water straight out of the root, turning crisp roots rubbery overnight.',
          tag: 'care',
        },
        {
          id: 'veg_root_claw_grip',
          title: 'Slice One Flat Side First So Round Roots Never Roll',
          tip: 'Cut a thin stability slab off round vegetables and place flat-side-down with fingertips curled into a claw.',
          whyItWorks:
            'Eliminates rolling slips—the top cause of kitchen knife injuries.',
          tag: 'safety',
        },
      ];
    }
    return [
      {
        id: 'veg_wash_before_eat',
        title: 'Rinse Right Before Cooking—Not Before Storing',
        tip: 'Store dry in a breathable crisper drawer lined with a paper towel and wash just prior to prep.',
        whyItWorks:
          'Trapped surface water accelerates bacterial slime and wilting by 3–4×.',
        tag: 'care',
      },
      {
        id: 'veg_claw_grip',
        title: 'Flatten One Side & Curl Fingertips Into a "Claw"',
        tip: 'Rest the flat of the chef knife gently against your tucked middle knuckles while guiding produce.',
        whyItWorks:
          'Makes it physically impossible for the knife edge to clip your fingertips while chopping fast.',
        tag: 'safety',
      },
      {
        id: 'veg_dry_before_roast',
        title: 'Pat Bone-Dry & Give Space on the Sheet Pan for Caramelization',
        tip: 'Toss dry veggies in oil with room between pieces at 425°F instead of piling them deep.',
        whyItWorks:
          'Crowded wet veggies steam limp; spaced dry pieces trigger crispy Maillard browning.',
        tag: 'pro_hack',
      },
    ];
  }

  if (cat.includes('fruit') || aid.startsWith('fruit_')) {
    if (aid.includes('avocado') || aid.includes('banana') || aid.includes('peach') || aid.includes('pear') || aid.includes('mango')) {
      return [
        {
          id: 'frt_paper_bag_ripen',
          title: 'Ripen Fast in a Paper Bag With an Apple or Banana',
          tip: 'Fold a loose brown paper bag on the counter, then move to the fridge the moment it yields softly to gentle palm pressure.',
          whyItWorks:
            'Traps natural ethylene ripening hormone safely while chilling pauses over-ripening for 3–5 extra days.',
          tag: 'pro_hack',
        },
        {
          id: 'frt_palm_not_thumbs',
          title: 'Test Ripeness With a Gentle Whole-Palm Squeeze—Not Thumbs',
          tip: 'Cup the fruit softly or check near the stem neck rather than poking with fingertips.',
          whyItWorks:
            'Thumb pokes leave hidden brown bruise pockets inside delicate flesh.',
          tag: 'care',
        },
        {
          id: 'frt_avocado_pit_safe',
          title: 'Never Whack an Avocado Pit While Holding It in Your Palm',
          tip: 'Rest the halved fruit flat on the cutting board and scoop the pit cleanly with a spoon.',
          whyItWorks:
            'Prevents "avocado hand"—one of the most common emergency-room tendon lacerations.',
          tag: 'safety',
        },
      ];
    }
    if (aid.includes('lemon') || aid.includes('lime') || aid.includes('orange') || aid.includes('grapefruit')) {
      return [
        {
          id: 'frt_citrus_roll',
          title: 'Roll Firmly Under Your Palm Before Juicing',
          tip: 'Press and roll room-temp citrus across the counter for 5 seconds—and zest BEFORE cutting!',
          whyItWorks:
            'Ruptures internal juice vesicles for up to 30% more juice, and zesting whole fruit avoids grated knuckles.',
          tag: 'pro_hack',
        },
        {
          id: 'frt_citrus_fridge',
          title: 'Refrigerate Whole Citrus in the Crisper for 4× Longer Life',
          tip: 'Keep citrus chilled in a loose mesh bag instead of a sunny fruit bowl.',
          whyItWorks:
            'Warm air dries citrus peels rock-hard in a week, while cool humidity keeps them juicy for a month.',
          tag: 'care',
        },
        {
          id: 'frt_citrus_avoid_pith',
          title: 'Take Only the Colored Zest—Skip the White Pith',
          tip: 'Glide lightly over a microplane and rotate as soon as pale white shows underneath.',
          whyItWorks:
            'Essential aromatic oils live strictly in the colored flavedo; white pith adds harsh bitterness.',
          tag: 'pro_hack',
        },
      ];
    }
    return [
      {
        id: 'frt_wash_at_serve',
        title: 'Store Unwashed Dry & Rinse Right Before Eating',
        tip: 'Line berry or fruit containers with a dry paper towel and keep high-ethylene apples separate from tender greens.',
        whyItWorks:
          'Surface moisture sparks mold overnight, while a paper towel absorbs condensation inside crisper drawers.',
        tag: 'care',
      },
      {
        id: 'frt_room_temp_flavor',
        title: 'Pull Chilled Fruit 15 Minutes Before Serving',
        tip: 'Let stone fruits, melons, and berries warm slightly before tasting.',
        whyItWorks:
          'Ice-cold temperatures numb taste buds and mute sweet aromatic esters.',
        tag: 'pro_hack',
      },
      {
        id: 'frt_acid_browning',
        title: 'Toss Cut Slices in Cold Lemon-Water to Stop Browning',
        tip: 'Submerge freshly sliced apples or pears briefly in water with a squeeze of citrus or pinch of salt.',
        whyItWorks:
          'Low pH slows polyphenol oxidase enzymes so fruit platters stay bright for hours.',
        tag: 'pro_hack',
      },
    ];
  }

  // Musical Instruments
  if (cat.includes('instrument') || cat.includes('synth') || aid.startsWith('inst_') || aid.startsWith('keytar_')) {
    if (aid.includes('piano')) {
      return [
        {
          id: 'inst_piano_wall',
          title: 'Keep Pianos Away From Exterior Walls, Sun & Heating Vents',
          tip: 'Position against an interior wall with stable 40–50% relative humidity and tune twice yearly across seasonal shifts.',
          whyItWorks:
            'Spruce soundboards swell and shrink with dry winter air, pulling 20 tons of string tension sharply out of tune.',
          tag: 'care',
        },
        {
          id: 'inst_piano_curved_fingers',
          title: 'Play With Relaxed Wrists & Curved "Bubble" Fingers',
          tip: 'Set bench height so your forearms run level with the white keytops and drop weight from your shoulders—not stiff fingers.',
          whyItWorks:
            'Unlocks effortless speed, dynamic control, and prevents tendonitis during long practice sessions.',
          tag: 'ergonomics',
        },
        {
          id: 'inst_piano_pedal_sync',
          title: 'Use Syncopated Sustain Pedal (Lift Right AS You Press the Next Chord)',
          tip: 'Depress the damper pedal a split second AFTER striking the chord, not before.',
          whyItWorks:
            'Keeps harmonies crystal clear instead of washing chords together into muddy resonance.',
          tag: 'pro_hack',
        },
      ];
    }
    if (aid.includes('guitar') || aid.includes('violin')) {
      return [
        {
          id: 'inst_str_tune_up',
          title: 'Always Tune UP Into Pitch From Slightly Flat',
          tip: 'If a string is sharp, drop it half a step below pitch first, then wind upward cleanly to the target note.',
          whyItWorks:
            'Takes up gear backlash in the tuning pegs and nut slots so strings stop slipping flat mid-song.',
          tag: 'pro_hack',
        },
        {
          id: 'inst_str_wipe_down',
          title: 'Wipe Strings & Neck With a Dry Cloth After Every Session',
          tip: 'Slide a clean microfiber cloth under the strings and wipe sweat off frets or rosin dust off violin varnish.',
          whyItWorks:
            'Skin acids corrode wound strings rapidly and baked-on rosin permanently dulls hand-rubbed lacquer.',
          tag: 'care',
        },
        {
          id: 'inst_str_humidity',
          title: 'Never Leave Wood Instruments in a Hot or Freezing Car Trunk',
          tip: 'Store in a hardshell case with a 45% humidity pack during dry winter months.',
          whyItWorks:
            'Rapid temperature swings crack glue joints, warp necks, and pop bridge plates off the top.',
          tag: 'safety',
        },
      ];
    }
    return [
      {
        id: 'inst_warm_up_slow',
        title: 'Practice Hard Passages at 60% Tempo With a Metronome First',
        tip: 'Lock clean muscle memory slowly with zero tension before nudging BPM up in +5 increments.',
        whyItWorks:
          'Practicing sloppy at full speed wires mistakes into neuromuscular pathways; slow precision builds blazing speed.',
        tag: 'pro_hack',
      },
      {
        id: 'inst_protect_ears',
        title: 'Use Flat-Response Musician Earplugs Near Live Drums & Amps',
        tip: 'Keep stage monitor volume modest and step off-axis from cymbals or horn bells.',
        whyItWorks:
          'High-SPL transients above 95 dB permanently damage cochlear hair cells without dulling high frequencies.',
        tag: 'safety',
      },
      {
        id: 'inst_power_order',
        title: 'Power On Sources First & Amplifiers Last (Reverse to Shut Down)',
        tip: 'Turn mixers, synths, and turntables ON before powered speakers—and switch speakers OFF first when done.',
        whyItWorks:
          'Eliminates loud voltage-spike pops that blow tweeter voice coils.',
        tag: 'care',
      },
    ];
  }

  // Seating & Furniture
  if (cat.includes('seating') || aid.startsWith('seat_')) {
    return [
      {
        id: 'seat_ergo_90',
        title: 'Dial Seat Height So Feet Sit Flat & Knees Stay Just Below Hips',
        tip: 'Leave 2–3 fingers of gap between the front cushion lip and the back of your knees.',
        whyItWorks:
          'Prevents hamstring nerve compression and keeps lumbar discs stacked neutrally without slouching.',
        tag: 'ergonomics',
      },
      {
        id: 'seat_rotate_cushions',
        title: 'Flip & Rotate Loose Seat Cushions Every 3 Months',
        tip: 'Swap left/right cushions and vacuum under seams with a soft brush attachment regularly.',
        whyItWorks:
          'Spreads foam compression evenly and clears abrasive grit that saws through upholstery threads.',
        tag: 'care',
      },
      {
        id: 'seat_felt_pads',
        title: 'Stick Felt Glides Under Legs & Never Rock Back on Rear Legs',
        tip: 'Lift chairs cleanly when moving across hardwood instead of dragging loaded frames.',
        whyItWorks:
          'Sideways racking loosens mortise-and-tenon glue joints and gouges finished floors.',
        tag: 'safety',
      },
    ];
  }

  // Tables & Surfaces
  if (cat.includes('table') || aid.startsWith('table_')) {
    return [
      {
        id: 'tbl_elbow_height',
        title: 'Match Desk Height to Relaxed 90° Elbows (Standing or Seated)',
        tip: 'Alternate 45 minutes sitting with 15 minutes standing on an anti-fatigue mat if using a sit-stand desk.',
        whyItWorks:
          'Eliminates shoulder shrugging and keeps wrists straight above the keyboard without carpal strain.',
        tag: 'ergonomics',
      },
      {
        id: 'tbl_coasters_trivets',
        title: 'Always Use Coasters & Cork Trivets on Wood or Stone Tops',
        tip: 'Wipe acidic spills (coffee, wine, lemon) promptly and tighten apron bolts once after the first seasonal humidity swing.',
        whyItWorks:
          'Stops white heat-blush rings in lacquer and prevents etching in natural marble or wood.',
        tag: 'care',
      },
      {
        id: 'tbl_lift_apron',
        title: 'Lift Tables by the Structural Apron—Never the Overhanging Top',
        tip: 'Clear heavy items first and carry with two people holding the solid frame rails.',
        whyItWorks:
          'Tabletop fasteners are slotted to allow seasonal wood expansion and can shear if yanked upward.',
        tag: 'safety',
      },
    ];
  }

  // Art & Photo Frames
  if (cat.includes('frame') || aid.startsWith('frame_')) {
    return [
      {
        id: 'frm_eye_level',
        title: 'Hang Center of Artwork at 57" (1.45 m) Gallery Eye Level',
        tip: 'Measure from the floor to the center of the frame—not the top wire—and hang 15–20 cm above sofas.',
        whyItWorks:
          'Standard museum sightline prevents the common mistake of floating pictures awkwardly near the ceiling.',
        tag: 'pro_hack',
      },
      {
        id: 'frm_two_hooks',
        title: 'Use Two Spaced Wall Hooks Instead of One Center Nail',
        tip: 'Support hanging wire on two hooks spaced a third of the frame width apart, plus silicone bumpers on bottom corners.',
        whyItWorks:
          'Keeps frames permanently dead-level even when doors slam nearby and protects wall paint.',
        tag: 'ergonomics',
      },
      {
        id: 'frm_spray_cloth_not_glass',
        title: 'Spray Cleaner Onto the Cloth—Never Directly Onto Frame Glass',
        tip: 'Keep valuable prints out of direct noon sunlight and use acid-free mat boards.',
        whyItWorks:
          'Direct spray wicks beneath the rabbet lip, staining paper mats and warping wood miters.',
        tag: 'care',
      },
    ];
  }

  // Vehicles, Automotive Parts, Off-Road, Engines, Controls
  if (
    cat.includes('vehicle') ||
    cat.includes('automotive') ||
    cat.includes('chassis') ||
    cat.includes('steering') ||
    cat.includes('powertrain') ||
    cat.includes('cockpit') ||
    cat.includes('bodywork') ||
    cat.includes('engine') ||
    aid.startsWith('ctrl_') ||
    aid.startsWith('eng_') ||
    aid === 'tire_wheel'
  ) {
    return [
      {
        id: 'auto_star_torque',
        title: 'Tighten Lug Nuts & Flange Bolts in a Crisscross Star Pattern',
        tip: 'Snug all fasteners hand-tight in an alternating star sequence, then torque to spec in two passes with a calibrated wrench.',
        whyItWorks:
          'Clamps brake rotors, wheels, and gaskets dead-flat so they never warp or vibrate at highway speed.',
        tag: 'pro_hack',
      },
      {
        id: 'auto_jack_stands',
        title: 'Never Crawl Under a Car Supported Only by a Hydraulic Jack',
        tip: 'Always chock opposing wheels and lower weight onto rated steel jack stands before going underneath.',
        whyItWorks:
          'Hydraulic seals can bleed down silently in seconds without warning.',
        tag: 'safety',
      },
      {
        id: 'auto_warm_before_boost',
        title: 'Wait for Oil Temp (Not Just Coolant) Before High RPM Loads',
        tip: 'Drive gently for the first 5–10 minutes and check cold tire pressures monthly before sunrise.',
        whyItWorks:
          'Engine oil takes twice as long as coolant to reach thin protective viscosity around bearings and turbos.',
        tag: 'care',
      },
    ];
  }

  // Motorcycles
  if (cat.includes('motorcycle') || aid.startsWith('moto_')) {
    return [
      {
        id: 'moto_countersteer',
        title: 'Push Left to Go Left (Countersteering Above 15 mph)',
        tip: 'Look smoothly all the way through the corner exit and apply gentle forward pressure on the inside handlebar grip.',
        whyItWorks:
          'Physics leans the bike crisply onto the tire side profile—target fixation makes riders drift straight toward hazards.',
        tag: 'pro_hack',
      },
      {
        id: 'moto_progressive_brake',
        title: 'Squeeze the Front Brake Progressively—Never Grab Suddenly',
        tip: 'Load the front suspension for a split second to grow the tire contact patch before applying firm braking force.',
        whyItWorks:
          'Roughly 75% of stopping power comes from the front tire, but snapping the lever locks the wheel before weight transfers.',
        tag: 'safety',
      },
      {
        id: 'moto_t_clocs',
        title: 'Check Chain Slack & Cold Tire Pressures Every 500 Miles',
        tip: 'Lube the warm O-ring chain right after a ride and inspect fork seals for oil rings.',
        whyItWorks:
          'Motorcycle tires handle massive lean forces—a 4 PSI drop dramatically alters turn-in grip.',
        tag: 'care',
      },
    ];
  }

  // Heavy Equipment (Tractor & Excavator)
  if (cat.includes('heavy equipment') || aid.startsWith('tractor_') || aid.startsWith('excavator_')) {
    return [
      {
        id: 'hvy_bucket_low',
        title: 'Always Travel With Loader Buckets Low & Rear Ballast Attached',
        tip: 'Carry heavy loads just 30 cm off the ground and keep ROPS rollbars raised with seatbelt buckled.',
        whyItWorks:
          'Raising a loaded bucket shoots the center of gravity skyward, making tractors tip sideways on slight ruts.',
        tag: 'safety',
      },
      {
        id: 'hvy_three_points',
        title: 'Use 3-Point Contact Climbing Cabs & Keep Clear of PTO Shafts',
        tip: 'Face the ladder going up AND down, and shut off the engine completely before coupling 3-point PTO drivelines.',
        whyItWorks:
          'Spinning 540-RPM PTO shafts wrap loose clothing in a fraction of a second.',
        tag: 'safety',
      },
      {
        id: 'hvy_grease_pins',
        title: 'Grease Boom & Loader Pivot Pins Every 10 Operating Hours',
        tip: 'Pump fresh grease until clean grease purges grit from bushings, and drop buckets flat to the ground before shutdown.',
        whyItWorks:
          'Pushes abrasive dirt out of high-load pins and relieves hydraulic cylinder line pressure safely.',
        tag: 'care',
      },
    ];
  }

  // Aerospace, VTOL, Helicopters
  if (cat.includes('aerospace') || cat.includes('rotorcraft') || aid.startsWith('vtol_') || aid.startsWith('heli_')) {
    return [
      {
        id: 'aero_approach_front',
        title: 'Always Approach Rotorcraft From the Front 10–2 O’Clock Arc',
        tip: 'Crouch low in full view of the pilot, keep hats/straps secured, and NEVER walk toward the tail rotor.',
        whyItWorks:
          'Spinning tail rotors turn nearly invisible at operating RPM and are the #1 ground-crew hazard.',
        tag: 'safety',
      },
      {
        id: 'aero_vrs_avoid',
        title: 'Keep Forward Airspeed During Steep Descents to Avoid Vortex Ring State',
        tip: 'Maintain gentle forward flight or shallow descent rates (<300 fpm) when settling onto tight pads.',
        whyItWorks:
          'Descending vertically into your own turbulent downwash causes sudden lift loss that adding collective worsens.',
        tag: 'pro_hack',
      },
      {
        id: 'aero_fod_walk',
        title: 'Sweep Landing Pads for Loose FOD Before Spool-Up',
        tip: 'Clear pebbles, zip-ties, and unsecured tarps from the rotor/propwash radius before engine start.',
        whyItWorks:
          'Foreign object debris nicks composite blade leading edges and ruins turbine compressor stages.',
        tag: 'care',
      },
    ];
  }

  // Weapons, Firearms & Sanctuary Armory
  if (cat.includes('weapon') || cat.includes('sanctuary') || aid.startsWith('wpn_')) {
    return [
      {
        id: 'wpn_four_rules',
        title: 'Keep Finger Off Trigger & Muzzle in a Safe Direction Always',
        tip: 'Index your trigger finger high along the receiver frame until sights are confirmed on target, and visually clear chambers first.',
        whyItWorks:
          'Redundant physical habits guarantee safe handling even under sudden distraction or fatigue.',
        tag: 'safety',
      },
      {
        id: 'wpn_natural_point',
        title: 'Build a Relaxed Stance & Press Straight Back on the Exhale',
        tip: 'Align your body so sights settle naturally on target without muscling the grip sideways.',
        whyItWorks:
          'Eliminates lateral sight pull during the break and stabilizes follow-through.',
        tag: 'ergonomics',
      },
      {
        id: 'wpn_light_oil',
        title: 'Wipe Carbon Buildup & Apply a Thin Film of Oil—Not Excess Grease',
        tip: 'Clean locking lugs, rails, and optics lenses lightly and store dry in a controlled safe.',
        whyItWorks:
          'Over-oiling traps abrasive dust into grinding paste, while a micro-film blocks corrosion cleanly.',
        tag: 'care',
      },
    ];
  }

  // Botanicals, Planters & Apple Trees
  if (cat.includes('botanical') || aid.includes('planter') || aid.includes('apple_tree')) {
    return [
      {
        id: 'bot_knuckle_test',
        title: 'Use the 2-Inch Finger Test Before Every Watering',
        tip: 'Push a dry finger two knuckles deep into the potting soil—only water when dry at root depth, then soak until it drains.',
        whyItWorks:
          'Overwatering suffocates roots far more often than underwatering; deep infrequent soakings build strong root systems.',
        tag: 'pro_hack',
      },
      {
        id: 'bot_rotate_pot',
        title: 'Rotate Planters a Quarter-Turn Every Week',
        tip: 'Turn pots 90° every Sunday and wipe dust off broad leaves with a damp cloth.',
        whyItWorks:
          'Keeps stems growing straight and symmetrical instead of leaning lopsided toward one window.',
        tag: 'care',
      },
      {
        id: 'bot_prune_dormant',
        title: 'Sanitize Pruners With Alcohol & Cut Just Above Outward Buds',
        tip: 'Prune fruiting trees in late winter dormancy and open the center canopy to morning sun.',
        whyItWorks:
          'Airflow prevents fungal leaf blight and directs sap energy into bigger, sweeter fruit.',
        tag: 'pro_hack',
      },
    ];
  }

  // Architecture, Traversal, Elevators, Stairs, Lighting, Telecom, Security, Shrines
  if (cat.includes('traversal') || aid.includes('stair') || aid.includes('elevator')) {
    return [
      {
        id: 'trav_handrail_gaze',
        title: 'Keep One Hand Near the Handrail & Watch the Top/Bottom Step',
        tip: 'Avoid glancing down at your phone on the first or final tread, and keep landings free of clutter.',
        whyItWorks:
          'Over 70% of stair missteps happen on the very first or very last riser due to depth-perception misjudgment.',
        tag: 'safety',
      },
      {
        id: 'trav_elev_hold_button',
        title: 'Hold the Door-Open Button—Never Jam Hands or Carts Into Closing Doors',
        tip: 'Step off promptly once level and never use elevators during a building fire.',
        whyItWorks:
          'Optical door edges can miss thin objects like leashes or crutches, and shaftways draw smoke in fires.',
        tag: 'safety',
      },
      {
        id: 'trav_sill_clean',
        title: 'Keep Door Threshold Tracks & Stair Treads Free of Grit',
        tip: 'Vacuum elevator door grooves and tighten creaking wood nosing screws early.',
        whyItWorks:
          'Tiny pebbles jammed in hoistway tracks are the #1 cause of elevator door fault shutdowns.',
        tag: 'care',
      },
    ];
  }

  if (cat.includes('lighting') || aid.includes('lumina')) {
    return [
      {
        id: 'lgt_warm_kelvin',
        title: 'Match Color Temperature to the Room (2700K Living / 4000K Task)',
        tip: 'Use warm 2700K–3000K bulbs in bedrooms/lounges and crisp 4000K high-CRI (90+) bulbs over benches and kitchens.',
        whyItWorks:
          'High-CRI warm light flatters wood and skin tones at night without disrupting circadian sleep rhythms.',
        tag: 'pro_hack',
      },
      {
        id: 'lgt_breaker_off',
        title: 'Switch Off the Breaker—Not Just the Wall Toggle—Before Servicing',
        tip: 'Verify zero voltage with a non-contact tester and never exceed the socket maximum wattage rating.',
        whyItWorks:
          'Switched-neutral legacy wiring can leave fixture sockets hot even with the wall switch down.',
        tag: 'safety',
      },
      {
        id: 'lgt_clean_diffuser',
        title: 'Dust Glass Globes & LED Heatsinks Twice a Year',
        tip: 'Let bulbs cool completely before wiping lenses with a dry microfiber cloth.',
        whyItWorks:
          'Dust blankets trap heat inside LED drivers and steal up to 20% of usable lumen output.',
        tag: 'care',
      },
    ];
  }

  if (cat.includes('security') || aid.includes('keypad')) {
    return [
      {
        id: 'sec_wipe_smudges',
        title: 'Wipe Keypad Buttons & Rotate PIN Codes Regularly',
        tip: 'Occasionally press a couple extra digits after unlocking or wipe fingerprint oils off touchpads weekly.',
        whyItWorks:
          'Shiny wear spots and skin oils reveal the exact 4 digits of a stagnant PIN under angled light.',
        tag: 'safety',
      },
      {
        id: 'sec_deadbolt_align',
        title: 'Never Force a Rubbing Deadbolt With the Motor',
        tip: 'Adjust the strike plate by 1–2 mm if you have to push or pull the door for the bolt to throw freely.',
        whyItWorks:
          'Stalling the motorized solenoid drains AA batteries in weeks and strips internal nylon gears.',
        tag: 'care',
      },
      {
        id: 'sec_fresh_lithium',
        title: 'Use Lithium AA Cells in Cold Climates & Keep the Backup Key Outside',
        tip: 'Swap batteries on the first low-beep alert—never wait until fully dead.',
        whyItWorks:
          'Alkaline cells voltage-sag sharply below freezing and can lock you out on winter mornings.',
        tag: 'pro_hack',
      },
    ];
  }

  if (cat.includes('creature') || aid.includes('trex') || aid.includes('brachio')) {
    return [
      {
        id: 'dino_center_mass',
        title: 'Balance Heavy Tail Counterweights Over the Hip Fulcrum',
        tip: 'When posing bipedal theropods or towering sauropods, align torso pitch so the horizontal tail offsets head-and-neck torque.',
        whyItWorks:
          'Real dinosaurs carried stiff tendon-braced tails off the ground as dynamic cantilevers over the pelvic socket.',
        tag: 'pro_hack',
      },
      {
        id: 'dino_plant_feet',
        title: 'Plant Weight-Bearing Footpads Flat Before Posing Upper Limbs',
        tip: 'Anchor toes solidly onto terrain elevation first so knee and ankle IK chains stay free of unnatural hyperextension.',
        whyItWorks:
          'Gives creatures unmistakable multi-ton gravitational presence in animation and scale dioramas.',
        tag: 'ergonomics',
      },
      {
        id: 'dino_scale_check',
        title: 'Toggle the 1.70 m Human Avatar to Feel True Prehistoric Scale',
        tip: 'Inspect limb proportions side-by-side with the human mannequin before exporting to game engines.',
        whyItWorks:
          'Instantly verifies meter-scale sightlines, camera framing, and collider clearance.',
        tag: 'pro_hack',
      },
    ];
  }

  if (cat.includes('telecom') || cat.includes('maritime') || cat.includes('shrine') || aid.includes('lighthouse') || aid.includes('torii') || aid.includes('tower')) {
    return [
      {
        id: 'arch_wind_ground',
        title: 'Respect Wind Exposure, Guy-Wire Anchors & Lightning Grounding',
        tip: 'Inspect base bolts, guy tension, and lightning rods after severe coastal storms or high-wind events.',
        whyItWorks:
          'Tall exposed structures accumulate cyclic wind fatigue at base flanges and anchor turnbuckles.',
        tag: 'safety',
      },
      {
        id: 'arch_drain_water',
        title: 'Keep Weep Holes, Drip Edges & Wood Sill Joints Clear of Moss',
        tip: 'Ensure rainwater sheds cleanly away from masonry footings and timber bases.',
        whyItWorks:
          'Standing moisture freezes and spalls stone or wicks rot up structural timber columns.',
        tag: 'care',
      },
      {
        id: 'arch_sightline',
        title: 'Use Clean Sightlines & Cardinal Orientation for Landmarks',
        tip: 'Align approaches, beacon arcs, and entry thresholds cleanly to surrounding paths and terrain.',
        whyItWorks:
          'Strong axial framing guides visitors naturally and reads crisply from miles away.',
        tag: 'pro_hack',
      },
    ];
  }

  // Culinary / Food general fallback
  if (cat.includes('food') || cat.includes('bakery') || cat.includes('culinary') || aid.startsWith('food_')) {
    return [
      {
        id: 'food_temp_danger',
        title: 'Respect the 2-Hour Room-Temperature Rule',
        tip: 'Keep hot dishes above 60°C (140°F) and cold dishes below 4°C (40°F), refrigerating leftovers within 2 hours.',
        whyItWorks:
          'Bacteria double every 20 minutes inside the 4–60°C danger zone even before food smells off.',
        tag: 'safety',
      },
      {
        id: 'food_acid_finish',
        title: 'Brighten Flat Dishes With a Final Squeeze of Acid—Not More Salt',
        tip: 'Add a dash of lemon juice, vinegar, or fresh herbs right off the heat before reaching for extra salt.',
        whyItWorks:
          'Acidity lifts flavor perception and cuts richness cleanly without oversalting.',
        tag: 'pro_hack',
      },
      {
        id: 'food_cool_before_lid',
        title: 'Store Leftovers in Shallow Containers to Chill Rapidly',
        tip: 'Spread hot food into shallow glass trays rather than one deep pot before sealing.',
        whyItWorks:
          'Deep hot pots stay lukewarm in the center for hours and raise surrounding fridge temperatures.',
        tag: 'care',
      },
    ];
  }

  // Base procedural families & universal high-value fallback
  if (nm.includes('chair') || nm.includes('stool') || nm.includes('bench')) {
    return [
      {
        id: 'gen_seat_ergo',
        title: 'Keep Feet Grounded & Spine Neutral During Long Sits',
        tip: 'Set seat height so thighs stay parallel to the floor and avoid tilting back on two rear legs.',
        whyItWorks:
          'Protects both lower-back posture and chair frame joinery from racking stress.',
        tag: 'ergonomics',
      },
      {
        id: 'gen_seat_bolts',
        title: 'Re-Tighten Frame Bolts 30 Days After First Assembly',
        tip: 'Give screws a gentle quarter-turn check once wood or metal seats settle under load.',
        whyItWorks:
          'Eliminates early wobble before ovalized screw holes permanently weaken joints.',
        tag: 'care',
      },
      {
        id: 'gen_seat_glides',
        title: 'Protect Floors With Felt Pads & Lift When Moving',
        tip: 'Pick up seating cleanly rather than sliding across hardwood or tile.',
        whyItWorks:
          'Stops leg-tip splitting and avoids deep floor scratches.',
        tag: 'pro_hack',
      },
    ];
  }

  return [
    {
      id: 'univ_inspect_fasteners',
      title: 'Check Load-Bearing Joints & Moving Fasteners Before Heavy Use',
      tip: 'Give hinges, clamps, wheels, or mounting flanges a quick tactile shake before applying full working load.',
      whyItWorks:
        'Catching a slightly loose bolt early prevents sudden shear failure and costly secondary damage.',
      tag: 'safety',
    },
    {
      id: 'univ_use_leverage',
      title: 'Work With Center of Gravity & Mechanical Leverage',
      tip: 'Keep heavy loads close to your core, pivot smoothly on wheels or fulcrums, and never twist your spine under weight.',
      whyItWorks:
        'Reduces physical effort dramatically and keeps delicate hardware aligned without binding.',
      tag: 'ergonomics',
    },
    {
      id: 'univ_clean_dry_store',
      title: 'Wipe Down Dry & Relieve Tension Before Storage',
      tip: 'Clear dust, moisture, or grit after use and store away from extreme heat or freezing dampness.',
      whyItWorks:
        'Simple post-use wipe-downs double real-world service life on seals, bearings, and finishes.',
      tag: 'care',
    },
  ];
}

/**
 * Deterministically resolves practical real-world Quick Tricks, safety hacks,
 * ergonomics tips, and care secrets for 100% of assets in the studio.
 */
export function getAssetQuickTricks(
  recipe: ProceduralRecipe,
  categoryHint?: string,
): AssetQuickTrick[] {
  const customId = recipe.customAssetId ?? '';
  if (customId && EXACT_ASSET_TRICKS[customId]) {
    return EXACT_ASSET_TRICKS[customId];
  }

  if (customId.startsWith('const_')) {
    return [
      {
        id: 'const_measure_twice',
        title: 'Snap Together via 16" OC Framing & Complementary PartSockets',
        tip: 'Toggle the Part Sockets overlay in the viewport to inspect all 12 mating bays on the Modular House Kit—from slab anchor bolts and rough openings to wet walls and the 200A utility bay.',
        whyItWorks:
          'Standardizing lumber, drywall, doors, and windows on real 16" on-center metric modules ensures every Home Depot aisle component mates with zero drift.',
        tag: 'pro_hack',
      },
      {
        id: 'const_cutaway_stage',
        title: 'Use the Build Stage & Explode Sliders to Inspect Hidden MEP Rough-In',
        tip: 'Slide Build Stage from 1 (Slab) through 5 (Finished) or switch to Cutaway Framing & MEP to expose the 2x4 wall cavities, PVC/PEX wet wall, yellow Romex, and HVAC supply plenum.',
        whyItWorks:
          'Photographing and auditing hidden framing, plumbing, and electrical before closing walls prevents costly drywall rework later.',
        tag: 'safety',
      },
      {
        id: 'const_store_dry',
        title: 'Elevate Sheet Goods & Lumber on Dunnage Stickers Before Install',
        tip: 'Never stack plywood, drywall, or kiln-dried studs directly on raw damp concrete—raise them on dry 2x4 stickers with even spacing.',
        whyItWorks:
          'Airflow prevents warping, cupping, and wicking moisture from curing concrete slabs.',
        tag: 'care',
      },
    ];
  }

  const cat = categoryHint || recipe.family || '';
  return getCategoryTricks(cat, recipe.name, customId);
}
