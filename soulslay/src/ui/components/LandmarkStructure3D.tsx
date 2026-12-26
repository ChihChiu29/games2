import type { MapNode } from '../../engine/types';

export interface ArchitecturalProp3D {
  id: string;
  x: number;
  y: number;
  kind: 'watchtower' | 'cathedral' | 'citadel' | 'aqueduct' | 'ruin_arch' | 'monolith';
  scale?: number;
}

/**
 * Major Dark Paper Mario cardboard standee landmarks pinned directly onto
 * iconic painted structures across all 6 regions of the 4K world atlas.
 */
export const CONTINENT_3D_STRUCTURES: ArchitecturalProp3D[] = [
  // Region I: Exordium Outskirts — Ruined Watchtowers & Abbey Arches
  { id: 's3d_ex_tower_sw', x: 580, y: 1620, kind: 'watchtower', scale: 1.0 },
  { id: 's3d_ex_tower_se', x: 1340, y: 1810, kind: 'watchtower', scale: 0.88 },
  { id: 's3d_ex_arch_mid', x: 920, y: 1900, kind: 'ruin_arch', scale: 0.96 },
  { id: 's3d_ex_gate_n', x: 960, y: 1350, kind: 'watchtower', scale: 1.08 },

  // Region II: Overgrown Undercroft — Mossy Ruin Arches & Forest Spires
  { id: 's3d_un_arch_w', x: 720, y: 780, kind: 'ruin_arch', scale: 1.05 },
  { id: 's3d_un_arch_e', x: 1500, y: 780, kind: 'ruin_arch', scale: 0.98 },
  { id: 's3d_un_tower_e', x: 1860, y: 740, kind: 'watchtower', scale: 0.96 },

  // Region III: Sunken City — Twin Aqueducts & Drowned Belfries
  { id: 's3d_sc_aque_1', x: 2170, y: 730, kind: 'aqueduct', scale: 1.15 },
  { id: 's3d_sc_aque_2', x: 2170, y: 960, kind: 'aqueduct', scale: 1.05 },
  { id: 's3d_sc_belfry', x: 2580, y: 520, kind: 'watchtower', scale: 1.0 },
  { id: 's3d_sc_auto', x: 3030, y: 680, kind: 'citadel', scale: 0.86 },

  // Region IV: Hive & Gloam — Crag Monoliths & Abyssal Spires
  { id: 's3d_hg_peak', x: 3680, y: 460, kind: 'monolith', scale: 1.15 },
  { id: 's3d_hg_nest', x: 3660, y: 740, kind: 'monolith', scale: 1.0 },
  { id: 's3d_hg_gate', x: 3480, y: 1430, kind: 'monolith', scale: 1.1 },

  // Region V: Beyond Citadel — Obsidian Fortress & Volcanic Bastions
  { id: 's3d_bc_citadel', x: 3980, y: 1660, kind: 'citadel', scale: 1.28 },
  { id: 's3d_bc_donu', x: 3860, y: 2080, kind: 'monolith', scale: 1.02 },
  { id: 's3d_bc_time', x: 3120, y: 2080, kind: 'watchtower', scale: 1.05 },

  // Region VI: Glory & Abyssal Heart — Grand Gilded Cathedral on the Golden Plateau Island
  { id: 's3d_gl_cathedral', x: 2320, y: 1960, kind: 'cathedral', scale: 1.32 },
  { id: 's3d_gl_queen', x: 2140, y: 2320, kind: 'ruin_arch', scale: 1.04 },
  { id: 's3d_gl_landing', x: 2660, y: 2180, kind: 'watchtower', scale: 0.9 },
];

const ARCH_PROP_META: Record<
  ArchitecturalProp3D['kind'],
  { src: string; w: number; h: number; shadowRx: number }
> = {
  watchtower: { src: './art/prop_watchtower.webp', w: 72, h: 108, shadowRx: 30 },
  cathedral: { src: './art/prop_cathedral.webp', w: 132, h: 146, shadowRx: 54 },
  citadel: { src: './art/prop_citadel.webp', w: 128, h: 120, shadowRx: 52 },
  aqueduct: { src: './art/prop_aqueduct.webp', w: 118, h: 112, shadowRx: 48 },
  ruin_arch: { src: './art/prop_ruin_arch.webp', w: 82, h: 96, shadowRx: 34 },
  monolith: { src: './art/prop_monolith.webp', w: 78, h: 110, shadowRx: 32 },
};

/** Renders a hand-painted 2D Dark Paper Cardboard cutout architectural standee with tabletop shadow. */
export function ArchitecturalStructure3D({ prop }: { prop: ArchitecturalProp3D }) {
  const s = prop.scale ?? 1;
  const meta = ARCH_PROP_META[prop.kind];
  const w = meta.w * s;
  const h = meta.h * s;
  return (
    <g
      transform={`translate(${prop.x}, ${prop.y})`}
      pointerEvents="none"
      className="map-structure-3d map-standee-25d"
    >
      <ellipse
        cx={6 * s}
        cy={6 * s}
        rx={meta.shadowRx * s}
        ry={meta.shadowRx * 0.36 * s}
        fill="rgba(20, 12, 6, 0.44)"
      />
      <image
        href={meta.src}
        x={-w / 2}
        y={-h + 12 * s}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMax meet"
      />
    </g>
  );
}

const POI_PROP_META: Record<
  'bonfire' | 'shop' | 'event' | 'treasure',
  { src: string; w: number; h: number }
> = {
  bonfire: { src: './art/prop_bonfire.webp', w: 52, h: 62 },
  shop: { src: './art/prop_shop_tent.webp', w: 66, h: 54 },
  event: { src: './art/prop_shrine.webp', w: 40, h: 68 },
  treasure: { src: './art/prop_chest.webp', w: 46, h: 44 },
};

/**
 * Renders a hand-painted 2D Paper Cardboard cutout standee for interactive friendly POIs
 * (Bonfire, Merchant Pavilion Tent, Runic Shrine Obelisk, Gilded Treasure Chest) in Gaming Mode.
 */
export function PoiStructure3D({ node }: { node: MapNode }) {
  if (
    node.type !== 'bonfire' &&
    node.type !== 'shop' &&
    node.type !== 'event' &&
    node.type !== 'treasure'
  ) {
    return null;
  }
  const meta = POI_PROP_META[node.type];
  return (
    <g className="map-standee-25d">
      <image
        href={meta.src}
        x={-meta.w / 2}
        y={-meta.h + 10}
        width={meta.w}
        height={meta.h}
        preserveAspectRatio="xMidYMax meet"
        opacity={node.type === 'bonfire' && !node.lit ? 0.72 : 1}
      />
    </g>
  );
}
