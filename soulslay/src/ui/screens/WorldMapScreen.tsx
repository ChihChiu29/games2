import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { canTravelToNode, findSafePathToNode, isNodeDiscovered } from '../../engine/game';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, MapNode } from '../../engine/types';
import { getHeroArt } from '../artMap';
import {
  ChestIcon,
  CoinBagIcon,
  CrossedSwordsIcon,
  CrownIcon,
  FlameIcon,
  ShrineIcon,
  SkullIcon,
} from '../components/GameIcons';

interface WorldMapScreenProps {
  state: GameState;
  registry: ContentRegistry;
  onTravel: (nodeId: string) => void;
}

const CONTINENT_LABELS = [
  { idx: 0, label: 'I. Exordium', short: 'I', cx: 920, cy: 1980, lx: 880, ly: 2460 },
  { idx: 1, label: 'II. Undercroft', short: 'II', cx: 1000, cy: 860, lx: 1020, ly: 320 },
  { idx: 2, label: 'III. Sunken City', short: 'III', cx: 2300, cy: 740, lx: 2300, ly: 220 },
  { idx: 3, label: 'IV. Hive & Gloam', short: 'IV', cx: 3640, cy: 860, lx: 3640, ly: 290 },
  { idx: 4, label: 'V. Beyond Citadel', short: 'V', cx: 3740, cy: 1960, lx: 3740, ly: 2510 },
  { idx: 5, label: 'VI. Glory & Heart', short: 'VI', cx: 2020, cy: 2060, lx: 2020, ly: 2540 },
];

function MapNodeGlyph({ type, size, color }: { type: MapNode['type']; size: number; color: string }) {
  const style = { color };
  switch (type) {
    case 'bonfire':
      return <FlameIcon size={size} style={style} />;
    case 'minion':
      return <CrossedSwordsIcon size={size} style={style} />;
    case 'elite':
      return <SkullIcon size={size} style={style} />;
    case 'boss':
      return <CrownIcon size={size} style={style} />;
    case 'shop':
      return <CoinBagIcon size={size} style={style} />;
    case 'event':
      return <ShrineIcon size={size} style={style} />;
    case 'treasure':
      return <ChestIcon size={size} style={style} />;
  }
}

const NODE_INK_COLORS: Record<MapNode['type'], string> = {
  bonfire: '#d45a16',
  minion: '#3a2416',
  elite: '#6e1d1b',
  boss: '#991b1b',
  shop: '#9a6816',
  event: '#4b3666',
  treasure: '#9e6a14',
};

function curvedEdgePath(a: MapNode, b: MapNode): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const curve = ((a.x + b.y) % 2 === 0 ? 1 : -1) * 14;
  const len = Math.max(1, Math.hypot(dx, dy));
  const cx = mx - (dy / len) * curve;
  const cy = my + (dx / len) * curve;
  return `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
}

export function WorldMapScreen({ state, registry, onTravel }: WorldMapScreenProps) {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const currentNode = state.map.nodes[state.currentNodeId];

  // Camera state (world center X, Y and zoom factor) for smooth pan/zoom across the hand-crafted Continent!
  const [cam, setCam] = useState<{ cx: number; cy: number; zoom: number }>({
    cx: currentNode?.x ?? 900,
    cy: currentNode?.y ?? 2020,
    zoom: 1.0,
  });
  const panRef = useRef<{ active: boolean; sx: number; sy: number; scx: number; scy: number; moved: boolean }>({
    active: false,
    sx: 0,
    sy: 0,
    scx: 0,
    scy: 0,
    moved: false,
  });

  // Recenter smoothly whenever player moves to a new node
  useEffect(() => {
    if (currentNode) {
      setCam((prev) => ({ ...prev, cx: currentNode.x, cy: currentNode.y }));
    }
  }, [currentNode?.id]);

  const nodes = useMemo(() => Object.values(state.map.nodes), [state.map.nodes]);

  // Under 'dev' mode: all nodes revealed. Under 'normal' mode: Fog of War hides undiscovered nodes!
  const visibleNodes = useMemo(
    () => nodes.filter((n) => isNodeDiscovered(state, n.id)),
    [nodes, state],
  );
  const visibleSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  // Compute safe-path preview edge set when hovering a reachable node
  const previewPathEdges = useMemo(() => {
    const out = new Set<string>();
    const targetId = hoveredId ?? inspectedId;
    if (!targetId || targetId === state.currentNodeId) return out;
    const path = findSafePathToNode(state, targetId);
    if (!path || path.length < 2) return out;
    for (let i = 0; i < path.length - 1; i++) {
      out.add([path[i], path[i + 1]].sort().join('--'));
    }
    return out;
  }, [hoveredId, inspectedId, state]);

  // Deduplicate active connections between visible nodes
  const edges = useMemo(() => {
    const out: Array<{ a: MapNode; b: MapNode; key: string; locked: boolean }> = [];
    const seen = new Set<string>();
    for (const n of visibleNodes) {
      for (const cid of n.connections) {
        if (!visibleSet.has(cid)) continue;
        const target = state.map.nodes[cid];
        if (!target) continue;
        const key = [n.id, target.id].sort().join('--');
        if (!seen.has(key)) {
          seen.add(key);
          const locked = Boolean(
            (n.lockedByBossId && !state.map.nodes[n.lockedByBossId]?.cleared) ||
              (target.lockedByBossId && !state.map.nodes[target.lockedByBossId]?.cleared),
          );
          out.push({ a: n, b: target, key, locked });
        }
      }
    }
    return out;
  }, [visibleNodes, visibleSet, state.map.nodes]);

  // Collect locked shortcuts for visual preview
  const lockedShortcuts = useMemo(() => {
    const out: Array<{ from: MapNode; to: MapNode; key: string }> = [];
    for (const n of visibleNodes) {
      if (n.unlocksShortcut && !n.cleared) {
        const from = state.map.nodes[n.unlocksShortcut.fromNodeId];
        const to = state.map.nodes[n.unlocksShortcut.toNodeId];
        if (from && to && !from.connections.includes(to.id)) {
          out.push({ from, to, key: `lock_${from.id}_${to.id}` });
        }
      }
    }
    return out;
  }, [visibleNodes, state.map.nodes]);

  const inspected = (inspectedId ?? hoveredId) ? state.map.nodes[(inspectedId ?? hoveredId)!] ?? null : null;

  // Direct Click-to-Travel & Auto-Trigger!
  // Clicking any reachable node (adjacent OR non-adjacent with a safe path) moves immediately and auto-triggers it.
  // Clicking a blocked/unreachable node inspects it so the player sees what blocks the road.
  const handleNodeClick = (node: MapNode) => {
    if (panRef.current.moved) return;
    const canEnter =
      node.id === state.currentNodeId
        ? node.type === 'bonfire' || node.type === 'shop'
        : canTravelToNode(state, node.id);

    if (canEnter) {
      setInspectedId(null);
      onTravel(node.id);
      return;
    }
    setInspectedId(node.id);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    panRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      scx: cam.cx,
      scy: cam.cy,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    const dx = e.clientX - panRef.current.sx;
    const dy = e.clientY - panRef.current.sy;
    if (Math.hypot(dx, dy) > 6) panRef.current.moved = true;
    const scale = 1.25 / cam.zoom;
    setCam((prev) => ({
      ...prev,
      cx: Math.max(200, Math.min(4400, panRef.current.scx - dx * scale)),
      cy: Math.max(180, Math.min(2620, panRef.current.scy - dy * scale)),
    }));
  };

  const handlePointerUp = () => {
    panRef.current.active = false;
    setTimeout(() => {
      panRef.current.moved = false;
    }, 30);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY > 0 ? -0.14 : 0.14;
    setCam((prev) => ({
      ...prev,
      zoom: Math.max(0.32, Math.min(1.8, Number((prev.zoom + delta).toFixed(2)))),
    }));
  };

  // Dynamic SVG viewBox centered at (cam.cx, cam.cy)
  const vw = 1156 / cam.zoom;
  const vh = 620 / cam.zoom;
  const vx = cam.cx - vw / 2;
  const vy = cam.cy - vh / 2;

  // Compute contextual anchored callout details only when a node is inspected
  const inspectedEnemies = (inspected?.enemyIds ?? [])
    .map((id) => registry.enemies[id])
    .filter(Boolean);
  const inspectedDropNames = Array.from(
    new Set(
      inspectedEnemies.flatMap((e) =>
        (e.dropCardIds ?? []).map((cid) => registry.cards[cid]?.name ?? cid),
      ),
    ),
  );
  const isCurrentInspected = inspected?.id === state.currentNodeId;
  const canEnterCurrent =
    Boolean(inspected) &&
    isCurrentInspected &&
    (inspected!.type === 'bonfire' || inspected!.type === 'shop');
  const canAct =
    Boolean(inspected) &&
    (canEnterCurrent || (!isCurrentInspected && canTravelToNode(state, inspected!.id)));

  const actionLabel = canEnterCurrent
    ? inspected!.type === 'bonfire'
      ? 'Enter Bonfire'
      : 'Open Shop'
    : inspected?.active &&
        (inspected.type === 'minion' || inspected.type === 'elite' || inspected.type === 'boss')
      ? 'Engage Battle'
      : 'Travel →';

  const bossesSlainCount = nodes.filter((n) => n.type === 'boss' && n.cleared).length;
  const totalBossesCount = nodes.filter((n) => n.type === 'boss').length;

  return (
    <div
      className="map-parchment-stage"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      onClick={() => !panRef.current.moved && setInspectedId(null)}
    >
      <svg
        viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`}
        className="map-svg"
        preserveAspectRatio="xMidYMid slice"
        aria-label="Giant World Atlas Parchment"
      >
        <defs>
          <radialGradient id="bonfireInkGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(232, 118, 28, 0.62)" />
            <stop offset="100%" stopColor="rgba(232, 118, 28, 0)" />
          </radialGradient>
        </defs>

        {/* Full Hand-Illustrated Antique Parchment Continent Map (ZERO tiled rectangles, ZERO grids!) */}
        <image
          href="./art/world_atlas_parchment.webp"
          x="0"
          y="0"
          width="4600"
          height="2800"
          preserveAspectRatio="none"
          pointerEvents="none"
        />

        {/* Hand-Inked Continental Region Titles */}
        {CONTINENT_LABELS.map((area) => (
          <g key={area.idx} pointerEvents="none">
            <text
              x={area.lx}
              y={area.ly}
              textAnchor="middle"
              fontSize="30"
              fontFamily="Georgia, serif"
              fontWeight="700"
              letterSpacing="5"
              fill="#332011"
              opacity="0.86"
            >
              {area.label.toUpperCase()}
            </text>
            <path
              d={`M ${area.lx - 175} ${area.ly + 11} Q ${area.lx} ${area.ly + 18} ${area.lx + 175} ${area.ly + 11}`}
              stroke="#47301b"
              strokeWidth="1.8"
              fill="none"
              opacity="0.46"
            />
          </g>
        ))}

        {/* Locked Shortcuts */}
        {lockedShortcuts.map(({ from, to, key }) => (
          <path
            key={key}
            d={curvedEdgePath(from, to)}
            fill="none"
            stroke="#5c432c"
            strokeWidth="2"
            strokeDasharray="2 9"
            opacity="0.45"
          />
        ))}

        {/* Inked Curved Trails (safe-path preview glows bright ember-crimson!) */}
        {edges.map(({ a, b, key, locked }) => {
          const isCurrentEdge = a.id === state.currentNodeId || b.id === state.currentNodeId;
          const isPreviewPath = previewPathEdges.has(key);
          const isExplored = a.visited || b.visited;
          return (
            <path
              key={key}
              d={curvedEdgePath(a, b)}
              fill="none"
              stroke={locked ? '#7a2020' : isPreviewPath ? '#c93e0e' : isCurrentEdge ? '#8c2f0c' : '#4a3523'}
              strokeWidth={isPreviewPath ? 4.4 : isCurrentEdge ? 3.4 : isExplored ? 2.4 : 1.7}
              strokeDasharray={locked ? '2 7' : isPreviewPath || isCurrentEdge ? '8 5' : '3 7'}
              strokeLinecap="round"
              opacity={isPreviewPath ? 1 : isCurrentEdge ? 0.95 : isExplored ? 0.72 : 0.45}
              className={isPreviewPath || isCurrentEdge ? 'map-trail-active' : undefined}
            />
          );
        })}

        {/* Hand-Inked Map Nodes */}
        {visibleNodes.map((node) => {
          const isCurrent = node.id === state.currentNodeId;
          const isSelected = node.id === inspected?.id;
          const isReachable = canTravelToNode(state, node.id) && !isCurrent;
          const isLocked = Boolean(node.lockedByBossId && !state.map.nodes[node.lockedByBossId]?.cleared);
          const hasBloodstain = state.bloodstain?.nodeId === node.id;
          const isCleared = !node.active && node.cleared && node.type !== 'bonfire' && node.type !== 'shop';
          const isNearby =
            isCurrent ||
            node.visited ||
            isReachable ||
            node.connections.some((cid) => state.map.nodes[cid]?.visited);
          const radius = node.type === 'boss' ? 26 : node.type === 'bonfire' ? 22 : 17;
          const iconSize = node.type === 'boss' ? 28 : node.type === 'bonfire' ? 24 : 20;

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              style={{ cursor: 'pointer' }}
              opacity={isNearby || node.type === 'boss' || node.type === 'bonfire' ? 1 : 0.52}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId((cur) => (cur === node.id ? null : cur))}
              onClick={(e) => {
                e.stopPropagation();
                handleNodeClick(node);
              }}
              data-testid={`map-node-${node.id}`}
            >
              <circle r={radius + 10} fill="transparent" />

              {node.type === 'bonfire' && node.lit && (
                <circle r={radius + 15} fill="url(#bonfireInkGlow)" className="map-bonfire-flicker" />
              )}

              {node.secret && (
                <circle
                  r={radius + 5}
                  fill="rgba(242, 193, 78, 0.16)"
                  stroke="#c89222"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              )}

              {isReachable && (
                <circle
                  r={radius + 5}
                  fill="rgba(184, 72, 18, 0.14)"
                  stroke="#9c350d"
                  strokeWidth="2.4"
                  className="map-node-reachable-ring"
                />
              )}

              {isCurrent && (
                <circle
                  r={radius + 6}
                  fill="rgba(168, 52, 16, 0.16)"
                  stroke="#7a1c12"
                  strokeWidth="2.8"
                  strokeDasharray="16 4 8 3"
                />
              )}

              {isSelected && !isCurrent && (
                <circle r={radius + 4} fill="rgba(58, 38, 22, 0.14)" stroke="#2b1a0e" strokeWidth="2.4" />
              )}

              {node.type === 'boss' && (
                <circle
                  r={radius}
                  fill={node.active ? 'rgba(128, 24, 24, 0.24)' : 'rgba(58, 44, 32, 0.14)'}
                  stroke={node.active ? '#7a1919' : '#5e4937'}
                  strokeWidth="2.2"
                  strokeDasharray="6 3"
                />
              )}

              <g
                transform={`translate(${-iconSize / 2}, ${-iconSize / 2})`}
                opacity={isCleared ? 0.34 : isLocked ? 0.5 : 1}
              >
                <MapNodeGlyph type={node.type} size={iconSize} color={NODE_INK_COLORS[node.type]} />
              </g>

              {isCleared && (
                <g stroke="#4a3321" strokeWidth="2.2" opacity="0.65" strokeLinecap="round">
                  <line x1="-10" y1="-10" x2="10" y2="10" />
                  <line x1="10" y1="-10" x2="-10" y2="10" />
                </g>
              )}

              {hasBloodstain && (
                <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                  <circle r="9" fill="#8f1818" stroke="#f0d9b8" strokeWidth="1.5" />
                  <path d="M0 -4 C2.5 -1 3.5 1 3.5 2.5 A3.5 3.5 0 0 1 -3.5 2.5 C-3.5 1 -2.5 -1 0 -4 Z" fill="#ffb8b8" />
                </g>
              )}

              {isCurrent && (
                <g transform={`translate(${-radius - 10}, ${-radius - 18})`} pointerEvents="none" data-testid="map-hero-pawn">
                  <g className="map-hero-pawn">
                    <ellipse cx="18" cy="36" rx="11" ry="3.5" fill="rgba(26, 15, 8, 0.55)" />
                    <image href={getHeroArt(state.classId)} x="0" y="0" width="36" height="38" preserveAspectRatio="xMidYMax meet" />
                  </g>
                </g>
              )}

              {(cam.zoom >= 0.72 || node.type === 'boss' || node.type === 'bonfire' || isCurrent || isSelected) && (
                <text
                  y={radius + 14}
                  textAnchor="middle"
                  fill={isCurrent ? '#6e160d' : '#2c1c10'}
                  fontSize={node.type === 'boss' ? '12.5' : '10.5'}
                  fontFamily="Georgia, serif"
                  fontWeight={isCurrent || isSelected || node.type === 'boss' ? 800 : 700}
                >
                  {node.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Minimal Diegetic Parchment Cartographer Controls (NO heavy black bottom bar!) */}
      <div className="atlas-whisper-nav" onClick={(e) => e.stopPropagation()}>
        <div className="atlas-area-links">
          {CONTINENT_LABELS.map((a) => (
            <button
              key={a.idx}
              type="button"
              className="atlas-ink-btn"
              title={a.label}
              onClick={() => setCam({ cx: a.cx, cy: a.cy, zoom: 0.78 })}
            >
              {a.short}
            </button>
          ))}
        </div>
        <div className="atlas-zoom-controls">
          <span className="atlas-ink-stat">
            👑 {bossesSlainCount}/{totalBossesCount}
          </span>
          <button
            type="button"
            className="atlas-ink-btn"
            title="Center on Hero"
            onClick={() =>
              currentNode && setCam({ cx: currentNode.x, cy: currentNode.y, zoom: 1.0 })
            }
          >
            ◎
          </button>
          <button
            type="button"
            className="atlas-ink-btn"
            title="Zoom In"
            onClick={() => setCam((p) => ({ ...p, zoom: Math.min(1.8, +(p.zoom + 0.2).toFixed(2)) }))}
          >
            +
          </button>
          <button
            type="button"
            className="atlas-ink-btn"
            title="Zoom Out"
            onClick={() => setCam((p) => ({ ...p, zoom: Math.max(0.32, +(p.zoom - 0.2).toFixed(2)) }))}
          >
            −
          </button>
        </div>
      </div>

      {/* Contextual Node Popover */}
      {inspected && (
        <div
          className="map-node-popover"
          style={{ right: '18px', top: '54px' }}
          onClick={(e) => e.stopPropagation()}
          data-testid="map-node-popover"
        >
          <div className="map-travel-title-row">
            <MapNodeGlyph type={inspected.type} size={18} color="#f2c14e" />
            <strong className="map-travel-name">
              {inspected.secret ? '✦ ' : ''}
              {inspected.name}
            </strong>
          </div>

          {inspected.lockedByBossId && !state.map.nodes[inspected.lockedByBossId]?.cleared && (
            <div className="map-bloodstain-tag">
              Sealed — Slay {state.map.nodes[inspected.lockedByBossId]?.name} first
            </div>
          )}

          {state.bloodstain?.nodeId === inspected.id && (
            <div className="map-bloodstain-tag">{state.bloodstain.souls} Bloodstain Souls</div>
          )}

          {inspectedEnemies.length > 0 && inspected.active ? (
            <div className="map-popover-details" data-testid="map-loot-preview">
              <div style={{ color: '#f2c14e', fontWeight: 700 }}>
                {inspectedEnemies.map((e) => e.name).join(' + ')}
              </div>
              {inspectedDropNames.length > 0 && (
                <div className="map-drop-chips">
                  {inspectedDropNames.slice(0, 3).map((name) => (
                    <span key={name} className="map-drop-chip">
                      {name}
                    </span>
                  ))}
                  {inspectedDropNames.length > 3 && (
                    <span className="map-drop-more">+{inspectedDropNames.length - 3} more</span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="map-popover-details">
              {inspected.type === 'bonfire' && 'Rest, Level Up, Relics & Forge'}
              {inspected.type === 'shop' && 'Peddler — Cards & Relics'}
              {inspected.type === 'event' && (inspected.active ? 'Mysterious Shrine' : 'Visited')}
              {inspected.type === 'treasure' &&
                (inspected.active ? (inspected.secret ? 'Hidden Illusory Vault!' : 'Unopened Cache') : 'Looted')}
              {(inspected.type === 'minion' || inspected.type === 'elite' || inspected.type === 'boss') &&
                !inspected.active &&
                'Cleared'}
            </div>
          )}

          {canAct && (
            <button
              type="button"
              className="btn btn-primary map-travel-btn"
              onClick={() => onTravel(inspected.id)}
              data-testid="btn-travel"
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
