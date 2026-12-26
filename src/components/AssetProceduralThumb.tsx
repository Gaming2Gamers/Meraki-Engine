import { memo } from 'react';

interface AssetProceduralThumbProps {
  assetId?: string;
  category?: string;
  baseColor?: string;
  accentColor?: string;
  metalness?: number;
  dimsScale?: [number, number, number];
  size?: number;
  className?: string;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function adjustHex(hex: string | undefined, factor: number, fallback = '#64748b'): string {
  const clean = (hex ?? fallback).trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.length === 6
        ? clean
        : fallback.replace(/^#/, '');
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
  const nr = factor >= 1 ? r + (255 - r) * (factor - 1) : r * factor;
  const ng = factor >= 1 ? g + (255 - g) * (factor - 1) : g * factor;
  const nb = factor >= 1 ? b + (255 - b) * (factor - 1) : b * factor;
  return `#${clampByte(nr).toString(16).padStart(2, '0')}${clampByte(ng)
    .toString(16)
    .padStart(2, '0')}${clampByte(nb).toString(16).padStart(2, '0')}`;
}

type ThumbArchetype =
  | 'house'
  | 'sheet_panel'
  | 'lumber'
  | 'window_door'
  | 'lock_elec'
  | 'solar_gen'
  | 'tank_hvac'
  | 'bucket_hardware'
  | 'printer_machine'
  | 'vehicle_craft'
  | 'plant_organic'
  | 'furniture_home'
  | 'iso_assembly';

function classifyThumbArchetype(assetId = '', category = ''): ThumbArchetype {
  const id = assetId.toLowerCase();
  const cat = category.toLowerCase();
  if (id.includes('house_kit') || id.includes('pergola') || id.includes('shed')) return 'house';
  if (
    id.includes('plywood') ||
    id.includes('sheathing') ||
    id.includes('osb') ||
    (id.includes('drywall') && !id.includes('station'))
  ) {
    return 'sheet_panel';
  }
  if (
    id.includes('lumber') ||
    id.includes('stud') ||
    id.includes('truss') ||
    id.includes('shingle') ||
    id.includes('fence') ||
    cat.includes('lumber') ||
    cat.includes('framing')
  ) {
    return 'lumber';
  }
  if (id.includes('window') || id.includes('door') || cat.includes('millwork')) return 'window_door';
  if (id.includes('solar') || id.includes('retro') || id.includes('gen')) return 'solar_gen';
  if (
    id.includes('lock') ||
    id.includes('keypad') ||
    id.includes('breaker') ||
    id.includes('panel') ||
    id.includes('pcb') ||
    id.includes('calc') ||
    id.includes('elec') ||
    cat.includes('electr')
  ) {
    return 'lock_elec';
  }
  if (
    id.includes('hvac') ||
    id.includes('water') ||
    id.includes('heater') ||
    id.includes('plumb') ||
    id.includes('pipe') ||
    id.includes('toilet') ||
    id.includes('vanity') ||
    id.includes('valve')
  ) {
    return 'tank_hvac';
  }
  if (
    id.includes('paint') ||
    id.includes('concrete') ||
    id.includes('fastener') ||
    id.includes('bucket') ||
    id.includes('tool') ||
    id.includes('ladder')
  ) {
    return 'bucket_hardware';
  }
  if (id.includes('prusa') || id.includes('printer') || id.includes('cnc')) return 'printer_machine';
  if (
    id.includes('747') ||
    id.includes('aircraft') ||
    id.includes('tank') ||
    id.includes('train') ||
    id.includes('boat') ||
    id.includes('golden') ||
    id.includes('car') ||
    cat.includes('vehicle') ||
    cat.includes('aviation') ||
    cat.includes('marine')
  ) {
    return 'vehicle_craft';
  }
  if (
    id.includes('tree') ||
    id.includes('apple') ||
    id.includes('plant') ||
    id.includes('tomato') ||
    id.includes('veg') ||
    id.includes('cow') ||
    cat.includes('plant') ||
    cat.includes('produce') ||
    cat.includes('orchard')
  ) {
    return 'plant_organic';
  }
  if (
    id.includes('chair') ||
    id.includes('table') ||
    id.includes('cabinet') ||
    id.includes('bbq') ||
    id.includes('frame') ||
    cat.includes('furniture') ||
    cat.includes('kitchen')
  ) {
    return 'furniture_home';
  }
  return 'iso_assembly';
}

/**
 * Zero-WebGL deterministic 3D-shaded isometric procedural thumbnail for Library & SKU cards.
 * Reflects the item's archetype, real PBR albedo/accent colors, metallic sheen, and dimensional aspect.
 */
export const AssetProceduralThumb = memo(function AssetProceduralThumb({
  assetId = '',
  category = '',
  baseColor = '#cbd5e1',
  accentColor = '#e59a38',
  metalness = 0.25,
  dimsScale,
  size = 36,
  className = '',
}: AssetProceduralThumbProps) {
  const archetype = classifyThumbArchetype(assetId, category);
  const topCol = adjustHex(baseColor, metalness > 0.6 ? 1.28 : 1.16);
  const leftCol = adjustHex(baseColor, 0.94);
  const rightCol = adjustHex(baseColor, 0.68);
  const accTop = adjustHex(accentColor, 1.15, '#f59e0b');
  const accDark = adjustHex(accentColor, 0.72, '#b45309');

  const sx = dimsScale ? Math.max(0.68, Math.min(1.25, Math.pow(dimsScale[0], 0.25))) : 1;
  const sy = dimsScale ? Math.max(0.68, Math.min(1.25, Math.pow(dimsScale[1], 0.25))) : 1;

  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-md bg-[#0c1017] border border-[#252f42] flex items-center justify-center overflow-hidden ${className}`}
    >
      <svg
        viewBox="0 0 40 40"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle studio cyclorama floor shadow */}
        <ellipse cx="20" cy="34" rx="13" ry="3.2" fill="#05070b" opacity="0.75" />

        {archetype === 'house' && (
          <g>
            {/* Concrete slab */}
            <polygon points="6,28 20,34 34,28 20,22" fill="#64748b" />
            {/* Left & Right walls */}
            <polygon points="8,18 20,24 20,32 8,26" fill={leftCol} />
            <polygon points="32,18 20,24 20,32 32,26" fill={rightCol} />
            {/* Gable pitched roof */}
            <polygon points="6,18 20,9 20,24" fill={accTop} />
            <polygon points="34,18 20,9 20,24" fill={accDark} />
            {/* Lit windows & front door */}
            <polygon points="11,21 15,23 15,27 11,25" fill="#fde68a" opacity="0.9" />
            <polygon points="24,25 27,23.5 27,30 24,31.5" fill="#7c2d12" />
          </g>
        )}

        {archetype === 'sheet_panel' && (
          <g transform={`translate(20 22) scale(${sx.toFixed(2)} 1) translate(-20 -22)`}>
            {/* Wide 4×8 isometric structural plywood / OSB / drywall sheet */}
            <polygon points="4,22 23,11 36,18 17,29" fill={topCol} stroke={accDark} strokeWidth="0.6" />
            {/* Multi-ply laminated front & right thickness edges */}
            <polygon points="4,22 17,29 17,32.2 4,25.2" fill={leftCol} />
            <line x1="4" y1="23.6" x2="17" y2="30.6" stroke={accDark} strokeWidth="0.7" />
            <polygon points="17,29 36,18 36,21.2 17,32.2" fill={rightCol} />
            <line x1="17" y1="30.6" x2="36" y2="19.6" stroke={accDark} strokeWidth="0.7" />
            {/* Faint 16"/24" OC layout line + APA / ZIP mill grade stamp */}
            <line x1="10.5" y1="18.5" x2="23.5" y2="25.5" stroke="#1e293b" strokeOpacity="0.35" strokeWidth="0.7" strokeDasharray="1.5 1.5" />
            <polygon points="16,20.5 21,17.7 24.5,19.6 19.5,22.4" fill="none" stroke="#1e293b" strokeOpacity="0.6" strokeWidth="0.8" />
          </g>
        )}

        {archetype === 'lumber' && (
          <g transform={`translate(20 21) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(-20 -21)`}>
            {/* Stacked dimensional timber / beams */}
            <polygon points="6,24 24,14 34,19 16,29" fill={topCol} />
            <polygon points="6,24 16,29 16,33 6,28" fill={leftCol} />
            <polygon points="16,29 34,19 34,23 16,33" fill={rightCol} />
            <polygon points="8,18 26,8 33,11.5 15,21.5" fill={accTop} />
            <polygon points="8,18 15,21.5 15,24.5 8,21" fill={leftCol} />
            <polygon points="15,21.5 33,11.5 33,14.5 15,24.5" fill={accDark} />
          </g>
        )}

        {archetype === 'window_door' && (
          <g transform={`translate(20 20) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(-20 -20)`}>
            {/* Outer vinyl/wood casing frame */}
            <polygon points="11,8 27,12 27,32 11,28" fill={leftCol} stroke={topCol} strokeWidth="1" />
            <polygon points="27,12 30,10.5 30,30.5 27,32" fill={rightCol} />
            {/* Glazing panes */}
            <polygon points="13.5,11 24.5,13.8 24.5,21 13.5,18.2" fill="#7dd3fc" opacity="0.78" />
            <polygon points="13.5,19.8 24.5,22.6 24.5,29 13.5,26.2" fill="#38bdf8" opacity="0.62" />
            {/* Lockset / crank */}
            <circle cx="25.5" cy="22.5" r="1.3" fill={accTop} />
          </g>
        )}

        {archetype === 'solar_gen' && (
          <g>
            {/* Battery / inverter base */}
            <polygon points="9,25 20,30 31,25 20,20" fill={leftCol} />
            <polygon points="9,25 20,30 20,34 9,29" fill={rightCol} />
            <polygon points="31,25 20,30 20,34 31,29" fill="#1e293b" />
            {/* Tilted PV solar array */}
            <polygon points="7,17 22,8 33,15 18,24" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="0.9" />
            <line x1="14.5" y1="12.5" x2="25.5" y2="19.5" stroke="#60a5fa" strokeWidth="0.7" />
            <line x1="12.5" y1="20.5" x2="27.5" y2="11.5" stroke="#60a5fa" strokeWidth="0.7" />
            <circle cx="26" cy="29.5" r="1.3" fill="#34d399" />
          </g>
        )}

        {archetype === 'lock_elec' && (
          <g>
            {/* Beveled smart lock / breaker escutcheon */}
            <rect x="11" y="7" width="18" height="26" rx="3" fill={leftCol} stroke={topCol} strokeWidth="1" />
            <rect x="14" y="10" width="12" height="11" rx="1.5" fill="#090d14" />
            {/* Illuminated keypad / breaker matrix */}
            <circle cx="17" cy="13" r="1" fill="#38bdf8" />
            <circle cx="20" cy="13" r="1" fill="#38bdf8" />
            <circle cx="23" cy="13" r="1" fill="#38bdf8" />
            <circle cx="17" cy="17" r="1" fill="#34d399" />
            <circle cx="20" cy="17" r="1" fill={accTop} />
            <circle cx="23" cy="17" r="1" fill="#34d399" />
            {/* Thumbturn / cylinder */}
            <circle cx="20" cy="27" r="3.2" fill={accTop} stroke={accDark} strokeWidth="1" />
          </g>
        )}

        {archetype === 'tank_hvac' && (
          <g transform={`translate(20 20) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(-20 -20)`}>
            {/* Cylindrical pressure tank / HVAC condenser */}
            <path d="M12,12 C12,9.5 28,9.5 28,12 L28,29 C28,31.5 12,31.5 12,29 Z" fill={leftCol} />
            <ellipse cx="20" cy="12" rx="8" ry="3" fill={topCol} />
            <path d="M20,15 C24.4,15 28,13.7 28,12 L28,29 C28,30.7 24.4,32 20,32 Z" fill={rightCol} opacity="0.65" />
            {/* Copper / brass manifold fittings */}
            <rect x="16" y="7" width="2" height="4" fill={accTop} />
            <rect x="22" y="7" width="2" height="4" fill="#38bdf8" />
            <circle cx="20" cy="22" r="2.3" fill={accTop} />
          </g>
        )}

        {archetype === 'bucket_hardware' && (
          <g transform={`translate(20 21) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(-20 -21)`}>
            {/* 5-gal / 1-qt bucket or fastener tub */}
            <polygon points="11,13 29,13 26.5,31 13.5,31" fill={leftCol} />
            <polygon points="20,13 29,13 26.5,31 20,31" fill={rightCol} opacity="0.6" />
            <ellipse cx="20" cy="13" rx="9" ry="3" fill={accTop} />
            <path d="M11,15 C11,22 29,22 29,15" stroke="#cbd5e1" strokeWidth="1.1" fill="none" />
          </g>
        )}

        {archetype === 'printer_machine' && (
          <g>
            {/* Base bed */}
            <polygon points="8,29 20,34 32,29 20,24" fill="#1e293b" />
            {/* Gantry frame */}
            <path d="M12,28 L12,11 L28,11 L28,28" stroke={accTop} strokeWidth="2.6" strokeLinecap="round" />
            {/* X-carriage + extruder */}
            <line x1="12" y1="19" x2="28" y2="19" stroke="#cbd5e1" strokeWidth="1.5" />
            <rect x="17.5" y="16" width="5" height="5.5" rx="1" fill={topCol} />
            {/* Printed part on bed */}
            <polygon points="17,27 20,25 23,27 20,29" fill={accTop} />
          </g>
        )}

        {archetype === 'vehicle_craft' && (
          <g>
            {/* Chassis / hull */}
            <polygon points="6,24 19,16 34,21 21,30" fill={topCol} />
            <polygon points="6,24 21,30 21,34 6,28" fill={leftCol} />
            <polygon points="21,30 34,21 34,25 21,34" fill={rightCol} />
            {/* Cabin / turret */}
            <polygon points="14,19 22,13 29,16 21,22" fill={accTop} />
            <circle cx="12" cy="30" r="2.6" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="20" cy="32.5" r="2.6" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
          </g>
        )}

        {archetype === 'plant_organic' && (
          <g>
            {/* Planter / trunk */}
            <polygon points="16,25 24,25 22.5,33 17.5,33" fill="#78350f" />
            <rect x="18.8" y="18" width="2.4" height="8" fill="#92400e" />
            {/* Lush canopy spheres */}
            <circle cx="20" cy="13" r="6.5" fill={leftCol} />
            <circle cx="15.5" cy="16" r="4.5" fill={rightCol} />
            <circle cx="24.5" cy="15.5" r="4.5" fill={topCol} />
            <circle cx="18" cy="12" r="1.4" fill={accTop} />
            <circle cx="23" cy="14.5" r="1.4" fill={accTop} />
          </g>
        )}

        {archetype === 'furniture_home' && (
          <g>
            <polygon points="9,21 20,15 31,21 20,27" fill={topCol} />
            <polygon points="9,21 20,27 20,30 9,24" fill={leftCol} />
            <polygon points="31,21 20,27 20,30 31,24" fill={rightCol} />
            <polygon points="9,12 20,6 20,15 9,21" fill={accTop} opacity="0.88" />
            <line x1="11" y1="25" x2="11" y2="33" stroke={accDark} strokeWidth="1.8" />
            <line x1="20" y1="29" x2="20" y2="35" stroke={accDark} strokeWidth="1.8" />
            <line x1="29" y1="25" x2="29" y2="33" stroke={accDark} strokeWidth="1.8" />
          </g>
        )}

        {archetype === 'iso_assembly' && (
          <g transform={`translate(20 20) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(-20 -20)`}>
            {/* Isometric 3D PBR block with socket collar */}
            <polygon points="20,8 32,14.5 20,21 8,14.5" fill={topCol} />
            <polygon points="8,14.5 20,21 20,33 8,26.5" fill={leftCol} />
            <polygon points="32,14.5 20,21 20,33 32,26.5" fill={rightCol} />
            <ellipse cx="20" cy="14.5" rx="4.2" ry="2.2" fill={accTop} />
          </g>
        )}
      </svg>
    </div>
  );
});
