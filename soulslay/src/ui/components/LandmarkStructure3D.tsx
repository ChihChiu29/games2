import type { MapNode } from '../../engine/types';

export interface ArchitecturalProp3D {
  id: string;
  x: number;
  y: number;
  kind: 'watchtower' | 'cathedral' | 'citadel' | 'aqueduct' | 'ruin_arch' | 'monolith';
  scale?: number;
}

/**
 * Major Apple-Maps-style 2.5D isometric extruded architectural landmarks
 * pinned directly onto iconic painted structures across all 6 regions.
 */
export const CONTINENT_3D_STRUCTURES: ArchitecturalProp3D[] = [
  // Region I: Exordium Outskirts — Ruined Watchtowers & Abbey Arches
  { id: 's3d_ex_tower_sw', x: 580, y: 1620, kind: 'watchtower', scale: 1.05 },
  { id: 's3d_ex_tower_se', x: 1340, y: 1810, kind: 'watchtower', scale: 0.92 },
  { id: 's3d_ex_arch_mid', x: 920, y: 1900, kind: 'ruin_arch', scale: 1.0 },
  { id: 's3d_ex_gate_n', x: 960, y: 1350, kind: 'watchtower', scale: 1.15 },

  // Region II: Overgrown Undercroft — Mossy Ruin Arches & Forest Spires
  { id: 's3d_un_arch_w', x: 720, y: 780, kind: 'ruin_arch', scale: 1.1 },
  { id: 's3d_un_arch_e', x: 1500, y: 780, kind: 'ruin_arch', scale: 1.0 },
  { id: 's3d_un_tower_e', x: 1860, y: 740, kind: 'watchtower', scale: 1.05 },

  // Region III: Sunken City — Twin Aqueducts & Drowned Belfries
  { id: 's3d_sc_aque_1', x: 2170, y: 730, kind: 'aqueduct', scale: 1.15 },
  { id: 's3d_sc_aque_2', x: 2170, y: 960, kind: 'aqueduct', scale: 1.05 },
  { id: 's3d_sc_belfry', x: 2580, y: 520, kind: 'watchtower', scale: 1.1 },
  { id: 's3d_sc_auto', x: 3030, y: 680, kind: 'citadel', scale: 0.92 },

  // Region IV: Hive & Gloam — Crag Monoliths & Abyssal Spires
  { id: 's3d_hg_peak', x: 3680, y: 460, kind: 'monolith', scale: 1.2 },
  { id: 's3d_hg_nest', x: 3660, y: 740, kind: 'monolith', scale: 1.05 },
  { id: 's3d_hg_gate', x: 3480, y: 1430, kind: 'monolith', scale: 1.15 },

  // Region V: Beyond Citadel — Obsidian Fortress & Volcanic Bastions
  { id: 's3d_bc_citadel', x: 3980, y: 1660, kind: 'citadel', scale: 1.32 },
  { id: 's3d_bc_donu', x: 3860, y: 2080, kind: 'monolith', scale: 1.05 },
  { id: 's3d_bc_time', x: 3120, y: 2080, kind: 'watchtower', scale: 1.15 },

  // Region VI: Glory & Abyssal Heart — Grand Gilded Cathedral
  { id: 's3d_gl_cathedral', x: 2220, y: 1540, kind: 'cathedral', scale: 1.35 },
  { id: 's3d_gl_queen', x: 1720, y: 2330, kind: 'ruin_arch', scale: 1.1 },
  { id: 's3d_gl_landing', x: 2420, y: 2080, kind: 'watchtower', scale: 0.95 },
];

/** Renders an Apple-Maps-style 2.5D isometric extruded landmark building with sunlit/shaded faces & cast shadow. */
export function ArchitecturalStructure3D({ prop }: { prop: ArchitecturalProp3D }) {
  const s = prop.scale ?? 1;
  return (
    <g
      transform={`translate(${prop.x}, ${prop.y}) scale(${s})`}
      pointerEvents="none"
      className="map-structure-3d"
    >
      {prop.kind === 'watchtower' && (
        <g>
          {/* Long angled cast shadow */}
          <polygon points="-14,6 16,6 42,-8 14,-12" fill="rgba(22, 13, 7, 0.38)" />
          {/* Left sunlit wall */}
          <polygon points="-16,4 -16,-44 0,-36 0,12" fill="#c7b08a" stroke="#3c2818" strokeWidth="1.4" />
          {/* Right shaded wall */}
          <polygon points="0,12 0,-36 16,-44 16,4" fill="#8b7352" stroke="#3c2818" strokeWidth="1.4" />
          {/* Roof parapet / battlements */}
          <polygon points="-19,-44 0,-54 19,-44 0,-34" fill="#dec9a4" stroke="#3c2818" strokeWidth="1.4" />
          <polygon points="-19,-44 -19,-51 -10,-46 -10,-39" fill="#b89f78" stroke="#3c2818" strokeWidth="1.1" />
          <polygon points="10,-39 10,-46 19,-51 19,-44" fill="#7c6547" stroke="#3c2818" strokeWidth="1.1" />
          {/* Glowing arrow-slit window */}
          <rect x="-10" y="-28" width="3" height="9" rx="1" fill="#f6b24d" opacity="0.9" />
          <rect x="6" y="-22" width="3" height="8" rx="1" fill="#3a2414" />
        </g>
      )}

      {prop.kind === 'cathedral' && (
        <g>
          {/* Grand cathedral cast shadow */}
          <polygon points="-32,10 34,10 74,-12 18,-18" fill="rgba(20, 12, 6, 0.42)" />
          {/* Main nave left sunlit / right shaded */}
          <polygon points="-30,6 -30,-38 0,-26 0,18" fill="#dfc48e" stroke="#422c14" strokeWidth="1.5" />
          <polygon points="0,18 0,-26 30,-38 30,6" fill="#a8874e" stroke="#422c14" strokeWidth="1.5" />
          {/* Pitched gilded roof */}
          <polygon points="-32,-38 0,-56 32,-38 0,-24" fill="#e8c87a" stroke="#422c14" strokeWidth="1.4" />
          {/* Central soaring Gothic spire */}
          <polygon points="-10,-36 -10,-72 0,-66 0,-30" fill="#e6cf9c" stroke="#422c14" strokeWidth="1.3" />
          <polygon points="0,-30 0,-66 10,-72 10,-36" fill="#9c7b44" stroke="#422c14" strokeWidth="1.3" />
          <polygon points="-12,-70 0,-104 12,-70 0,-64" fill="#f0c862" stroke="#422c14" strokeWidth="1.4" />
          {/* Twin flanking bell towers */}
          <polygon points="-28,-38 -28,-66 -20,-62 -20,-34" fill="#d8be8a" stroke="#422c14" strokeWidth="1.2" />
          <polygon points="-30,-65 -24,-84 -18,-65" fill="#e6be5a" stroke="#422c14" strokeWidth="1.2" />
          <polygon points="20,-34 20,-62 28,-66 28,-38" fill="#997a46" stroke="#422c14" strokeWidth="1.2" />
          <polygon points="18,-65 24,-84 30,-65" fill="#c99f42" stroke="#422c14" strokeWidth="1.2" />
          {/* Glowing rose window */}
          <circle cx="-14" cy="-14" r="6" fill="#ffcf6b" stroke="#422c14" strokeWidth="1.3" />
        </g>
      )}

      {prop.kind === 'citadel' && (
        <g>
          {/* Obsidian fortress shadow */}
          <polygon points="-26,8 28,8 64,-12 16,-16" fill="rgba(14, 8, 12, 0.48)" />
          {/* Left dark basalt wall */}
          <polygon points="-26,6 -26,-48 0,-36 0,16" fill="#54474e" stroke="#1e151a" strokeWidth="1.5" />
          {/* Right deeper shadow wall */}
          <polygon points="0,16 0,-36 26,-48 26,6" fill="#32282e" stroke="#1e151a" strokeWidth="1.5" />
          {/* Jagged obsidian crown spires */}
          <polygon points="-26,-48 -18,-78 -10,-42" fill="#463a42" stroke="#1e151a" strokeWidth="1.3" />
          <polygon points="-9,-40 0,-94 9,-40" fill="#5e4b56" stroke="#1e151a" strokeWidth="1.4" />
          <polygon points="10,-42 18,-78 26,-48" fill="#2c2228" stroke="#1e151a" strokeWidth="1.3" />
          {/* Crimson furnace windows */}
          <rect x="-16" y="-26" width="4" height="10" rx="1" fill="#ff5436" />
          <rect x="-7" y="-20" width="4" height="10" rx="1" fill="#ff5436" />
          <rect x="8" y="-24" width="4" height="10" rx="1" fill="#d93220" />
        </g>
      )}

      {prop.kind === 'aqueduct' && (
        <g>
          <polygon points="-34,6 34,6 54,-4 -14,-6" fill="rgba(20, 22, 26, 0.34)" />
          {/* Top stone channel */}
          <polygon points="-34,-26 34,-26 42,-32 -26,-32" fill="#bfc2ba" stroke="#363b38" strokeWidth="1.3" />
          {/* Front arched bridge facade */}
          <path
            d="M -34 4 L -34 -26 L 34 -26 L 34 4 L 24 4 L 24 -10 A 7 7 0 0 0 10 -10 L 10 4 L 0 4 L 0 -10 A 7 7 0 0 0 -14 -10 L -14 4 L -24 4 L -24 -10 A 5 5 0 0 0 -34 -10 Z"
            fill="#9ca39c"
            stroke="#363b38"
            strokeWidth="1.4"
          />
        </g>
      )}

      {prop.kind === 'ruin_arch' && (
        <g>
          <polygon points="-18,6 18,6 36,-4 0,-8" fill="rgba(22, 16, 10, 0.35)" />
          <polygon points="-18,4 -18,-30 -8,-26 -8,6" fill="#bca786" stroke="#3c2d1e" strokeWidth="1.3" />
          <polygon points="8,6 8,-26 18,-30 18,4" fill="#8c785a" stroke="#3c2d1e" strokeWidth="1.3" />
          <path d="M -18 -26 Q 0 -42 18 -26 L 18 -18 Q 0 -32 -18 -18 Z" fill="#cdb896" stroke="#3c2d1e" strokeWidth="1.3" />
        </g>
      )}

      {prop.kind === 'monolith' && (
        <g>
          <polygon points="-14,6 16,6 40,-8 10,-10" fill="rgba(18, 14, 24, 0.42)" />
          <polygon points="-14,4 -8,-56 0,-68 0,10" fill="#6d6475" stroke="#221c29" strokeWidth="1.4" />
          <polygon points="0,10 0,-68 12,-52 14,4" fill="#443c4d" stroke="#221c29" strokeWidth="1.4" />
          {/* Glowing violet rift vein */}
          <path d="M -4 -10 L -2 -34 L 2 -48" stroke="#c084fc" strokeWidth="2.2" fill="none" opacity="0.88" />
        </g>
      )}
    </g>
  );
}

/**
 * Renders a 2.5D upright isometric prop for interactive friendly POIs (Bonfire, Shop Tent, Shrine, Treasure Chest)
 * when zoomed into Gaming Mode so every POI pops off the map like a living tabletop model!
 */
export function PoiStructure3D({ node }: { node: MapNode }) {
  if (node.type === 'bonfire') {
    return (
      <g className="map-standee-25d">
        {/* 3D stepped stone hearth */}
        <polygon points="-16,2 0,-6 16,2 0,10" fill="#7c6e60" stroke="#2b1e14" strokeWidth="1.3" />
        <polygon points="-16,2 0,10 0,15 -16,7" fill="#594d42" stroke="#2b1e14" strokeWidth="1.2" />
        <polygon points="0,10 16,2 16,7 0,15" fill="#3d342c" stroke="#2b1e14" strokeWidth="1.2" />
        {/* Coiled iron bonfire sword */}
        <line x1="0" y1="3" x2="2" y2="-24" stroke="#d4c7b4" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="-5" y1="-15" x2="8" y2="-16" stroke="#b5a48e" strokeWidth="2.2" strokeLinecap="round" />
        {/* Crackling 3D flame if lit */}
        {node.lit && (
          <g className="map-bonfire-flicker">
            <path d="M 0 -22 C 9 -10 10 -1 0 4 C -10 -1 -9 -10 0 -22 Z" fill="#f97316" opacity="0.92" />
            <path d="M 0 -15 C 5 -7 5 0 0 3 C -5 0 -5 -7 0 -15 Z" fill="#fde047" />
          </g>
        )}
      </g>
    );
  }

  if (node.type === 'shop') {
    return (
      <g className="map-standee-25d">
        {/* 3D Merchant Pavilion Tent */}
        <polygon points="-18,4 18,4 28,-4 -6,-6" fill="rgba(22, 14, 8, 0.36)" />
        <polygon points="-17,4 -17,-14 0,-6 0,10" fill="#b84a2c" stroke="#361c12" strokeWidth="1.3" />
        <polygon points="0,10 0,-6 17,-14 17,4" fill="#82311b" stroke="#361c12" strokeWidth="1.3" />
        {/* Striped pitched tent roof */}
        <polygon points="-20,-13 0,-30 20,-13 0,-5" fill="#e5b85c" stroke="#361c12" strokeWidth="1.4" />
        <polygon points="-10,-21 0,-30 10,-21 0,-13" fill="#c9492c" opacity="0.85" />
        {/* Hanging golden lantern */}
        <circle cx="0" cy="-2" r="3.2" fill="#ffe082" />
      </g>
    );
  }

  if (node.type === 'event') {
    return (
      <g className="map-standee-25d">
        {/* 3D Ancient Shrine Obelisk */}
        <polygon points="-10,4 10,4 22,-4 2,-6" fill="rgba(20, 14, 28, 0.36)" />
        <polygon points="-10,4 -7,-28 0,-34 0,8" fill="#9a8ca8" stroke="#2c2138" strokeWidth="1.3" />
        <polygon points="0,8 0,-34 7,-28 10,4" fill="#635573" stroke="#2c2138" strokeWidth="1.3" />
        {node.active && <circle cx="0" cy="-16" r="4" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1" />}
      </g>
    );
  }

  if (node.type === 'treasure') {
    return (
      <g className="map-standee-25d">
        {/* 3D Gilded Treasure Chest */}
        <polygon points="-13,3 13,3 20,-2 -4,-4" fill="rgba(20, 13, 6, 0.36)" />
        <polygon points="-12,3 -12,-9 0,-3 0,8" fill="#8c5822" stroke="#2e1b0a" strokeWidth="1.3" />
        <polygon points="0,8 0,-3 12,-9 12,3" fill="#613b14" stroke="#2e1b0a" strokeWidth="1.3" />
        <polygon points="-13,-9 0,-16 13,-9 0,-2" fill="#d9a13b" stroke="#2e1b0a" strokeWidth="1.3" />
        {node.active && <circle cx="0" cy="-1" r="2.6" fill="#fef08a" />}
      </g>
    );
  }

  return null;
}
