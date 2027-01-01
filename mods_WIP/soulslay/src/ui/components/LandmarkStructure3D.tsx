import type { MapNode } from '../../engine/types';
import {
  CONTINENT_3D_STRUCTURES,
  ROADSIDE_INTERACTABLE_PROPS,
  type ArchitecturalProp3D,
  type RoadsidePropDef,
} from '../../engine/landmarks';
import { computeStandeePlacement } from '../standeeFootMetrics';

export { CONTINENT_3D_STRUCTURES, ROADSIDE_INTERACTABLE_PROPS, type ArchitecturalProp3D, type RoadsidePropDef };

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
export function ArchitecturalStructure3D({
  prop,
  opacity = 1,
}: {
  prop: ArchitecturalProp3D;
  opacity?: number;
}) {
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
        opacity={opacity}
      />
      <image
        href={meta.src}
        x={place.spriteX}
        y={place.spriteY}
        width={place.spriteW}
        height={place.spriteH}
        preserveAspectRatio="xMidYMax meet"
        opacity={opacity}
      />
    </g>
  );
}

const POI_PROP_META: Record<
  'bonfire' | 'shop' | 'event' | 'treasure',
  { src: string; h: number; defaultBaseW: number; minBaseW: number; maxBaseW: number }
> = {
  bonfire: { src: './art/prop_bonfire.webp', h: 56, defaultBaseW: 54, minBaseW: 46, maxBaseW: 74 },
  shop: { src: './art/prop_shop_tent.webp', h: 56, defaultBaseW: 58, minBaseW: 50, maxBaseW: 78 },
  event: { src: './art/prop_shrine.webp', h: 58, defaultBaseW: 50, minBaseW: 42, maxBaseW: 68 },
  treasure: { src: './art/prop_chest.webp', h: 40, defaultBaseW: 42, minBaseW: 36, maxBaseW: 58 },
};

/**
 * Renders a True Physical Layered Cardboard cutout standee + foot-fitted cardboard base + soft AO ground shadow
 * for interactive friendly POIs (Bonfire, Merchant Pavilion Tent, Runic Shrine Obelisk, Gilded Treasure Chest).
 * Applies opacity directly to leaf elements (NEVER parent <g>) to avoid Chromium SVG saveLayer rasterization blur.
 */
export function PoiStructure3D({ node, opacity = 1 }: { node: MapNode; opacity?: number }) {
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
  const effectiveOpacity = node.type === 'bonfire' && !node.lit ? opacity * 0.72 : opacity;
  return (
    <g className="map-standee-25d">
      <ellipse
        cx="0"
        cy={4}
        rx={place.baseW * 0.48}
        ry={place.baseH * 0.36}
        fill="url(#heroGroundShadow)"
        opacity={effectiveOpacity}
      />
      <image
        href="./art/standee_base_minion.webp"
        x={place.baseX}
        y={place.baseY}
        width={place.baseW}
        height={place.baseH}
        preserveAspectRatio="xMidYMid meet"
        opacity={effectiveOpacity}
      />
      <image
        href={meta.src}
        x={place.spriteX}
        y={place.spriteY}
        width={place.spriteW}
        height={place.spriteH}
        preserveAspectRatio="xMidYMax meet"
        opacity={effectiveOpacity}
      />
    </g>
  );
}

/**
 * Renders an interactive roadside cardboard standee (tree, iron gate, tombstone, brazier, cairn, pines)
 * with soft AO ground shadow + foot-fitted AI cardboard base and leaf-level opacity (zero saveLayer blur).
 */
export function RoadsidePropStructure3D({
  prop,
  opacity = 1,
}: {
  prop: RoadsidePropDef;
  opacity?: number;
}) {
  const s = prop.scale ?? 1;
  const meta = ARCH_PROP_META[prop.kind];
  const targetH = meta.h * s;
  const place = computeStandeePlacement(
    meta.src,
    targetH,
    targetH * 0.78,
    targetH * 0.52,
    targetH * 1.42,
    2.8 * s,
  );
  return (
    <g className="map-standee-25d">
      <ellipse
        cx="0"
        cy={4}
        rx={place.baseW * 0.48}
        ry={place.baseH * 0.36}
        fill="url(#heroGroundShadow)"
        opacity={opacity}
      />
      <image
        href="./art/standee_base_minion.webp"
        x={place.baseX}
        y={place.baseY}
        width={place.baseW}
        height={place.baseH}
        preserveAspectRatio="xMidYMid meet"
        opacity={opacity}
      />
      <image
        href={meta.src}
        x={place.spriteX}
        y={place.spriteY}
        width={place.spriteW}
        height={place.spriteH}
        preserveAspectRatio="xMidYMax meet"
        opacity={opacity}
      />
    </g>
  );
}
