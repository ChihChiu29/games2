import type { MapNode } from '../../engine/types';
import {
  CONTINENT_3D_STRUCTURES,
  type ArchitecturalProp3D,
} from '../../engine/landmarks';
import { computeStandeePlacement } from '../standeeFootMetrics';

export { CONTINENT_3D_STRUCTURES, type ArchitecturalProp3D };

const ARCH_PROP_META: Record<
  ArchitecturalProp3D['kind'],
  { src: string; h: number }
> = {
  watchtower: { src: './art/prop_watchtower.webp', h: 102 },
  cathedral: { src: './art/prop_cathedral.webp', h: 138 },
  citadel: { src: './art/prop_citadel.webp', h: 122 },
  aqueduct: { src: './art/prop_aqueduct.webp', h: 110 },
  ruin_arch: { src: './art/prop_ruin_arch.webp', h: 92 },
  monolith: { src: './art/prop_monolith.webp', h: 104 },
  tree_dead: { src: './art/prop_tree_dead.webp', h: 78 },
  pine_cluster: { src: './art/prop_pine_cluster.webp', h: 80 },
  tombstone: { src: './art/prop_tombstone.webp', h: 52 },
  torch_post: { src: './art/prop_torch_post.webp', h: 64 },
  boulder_cairn: { src: './art/prop_boulder_cairn.webp', h: 62 },
  iron_fence: { src: './art/prop_iron_fence.webp', h: 52 },
};

/** Renders a True Physical Layered Cardboard cutout architectural/decorative standee slotted into a foot-fitted cardboard base. */
export function ArchitecturalStructure3D({ prop }: { prop: ArchitecturalProp3D }) {
  const s = prop.scale ?? 1;
  const meta = ARCH_PROP_META[prop.kind];
  const targetH = meta.h * s;
  const place = computeStandeePlacement(
    meta.src,
    targetH,
    targetH * 0.78,
    targetH * 0.5,
    targetH * 1.48,
    2.8 * s,
  );
  return (
    <g
      transform={`translate(${prop.x}, ${prop.y})`}
      pointerEvents="none"
      className="map-structure-3d map-standee-25d"
    >
      <image
        href="./art/standee_base_minion.webp"
        x={place.baseX}
        y={place.baseY}
        width={place.baseW}
        height={place.baseH}
        preserveAspectRatio="xMidYMid meet"
      />
      <image
        href={meta.src}
        x={place.spriteX}
        y={place.spriteY}
        width={place.spriteW}
        height={place.spriteH}
        preserveAspectRatio="xMidYMax meet"
      />
    </g>
  );
}

const POI_PROP_META: Record<
  'bonfire' | 'shop' | 'event' | 'treasure',
  { src: string; h: number; defaultBaseW: number; minBaseW: number; maxBaseW: number }
> = {
  bonfire: { src: './art/prop_bonfire.webp', h: 50, defaultBaseW: 48, minBaseW: 42, maxBaseW: 68 },
  shop: { src: './art/prop_shop_tent.webp', h: 48, defaultBaseW: 52, minBaseW: 44, maxBaseW: 72 },
  event: { src: './art/prop_shrine.webp', h: 48, defaultBaseW: 44, minBaseW: 36, maxBaseW: 60 },
  treasure: { src: './art/prop_chest.webp', h: 32, defaultBaseW: 36, minBaseW: 30, maxBaseW: 50 },
};

/**
 * Renders a True Physical Layered Cardboard cutout standee + foot-fitted cardboard base for interactive friendly POIs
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
  const place = computeStandeePlacement(
    meta.src,
    meta.h,
    meta.defaultBaseW,
    meta.minBaseW,
    meta.maxBaseW,
    2.8,
  );
  return (
    <g
      className="map-standee-25d"
      opacity={node.type === 'bonfire' && !node.lit ? 0.72 : 1}
    >
      <image
        href="./art/standee_base_minion.webp"
        x={place.baseX}
        y={place.baseY}
        width={place.baseW}
        height={place.baseH}
        preserveAspectRatio="xMidYMid meet"
      />
      <image
        href={meta.src}
        x={place.spriteX}
        y={place.spriteY}
        width={place.spriteW}
        height={place.spriteH}
        preserveAspectRatio="xMidYMax meet"
      />
    </g>
  );
}
