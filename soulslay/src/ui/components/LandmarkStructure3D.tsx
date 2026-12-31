import type { MapNode } from '../../engine/types';
import {
  CONTINENT_3D_STRUCTURES,
  type ArchitecturalProp3D,
} from '../../engine/landmarks';

export { CONTINENT_3D_STRUCTURES, type ArchitecturalProp3D };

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
  tree_dead: { src: './art/prop_tree_dead.webp', w: 68, h: 82, shadowRx: 26 },
  pine_cluster: { src: './art/prop_pine_cluster.webp', w: 72, h: 84, shadowRx: 28 },
  tombstone: { src: './art/prop_tombstone.webp', w: 54, h: 52, shadowRx: 22 },
  torch_post: { src: './art/prop_torch_post.webp', w: 38, h: 64, shadowRx: 14 },
  boulder_cairn: { src: './art/prop_boulder_cairn.webp', w: 62, h: 66, shadowRx: 25 },
  iron_fence: { src: './art/prop_iron_fence.webp', w: 66, h: 48, shadowRx: 26 },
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
  bonfire: { src: './art/prop_bonfire.webp', w: 44, h: 50 },
  shop: { src: './art/prop_shop_tent.webp', w: 54, h: 44 },
  event: { src: './art/prop_shrine.webp', w: 38, h: 48 },
  treasure: { src: './art/prop_chest.webp', w: 28, h: 26 },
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
