import { useState } from 'react';
import { canTravelToNode } from '../../engine/game';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, MapNode } from '../../engine/types';
import { getBiomeBg, getHeroArt } from '../artMap';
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
  const curve = ((a.x + b.y) % 2 === 0 ? 1 : -1) * 16;
  const len = Math.max(1, Math.hypot(dx, dy));
  const cx = mx - (dy / len) * curve;
  const cy = my + (dx / len) * curve;
  return `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
}

export function WorldMapScreen({ state, registry, onTravel }: WorldMapScreenProps) {
  // Start with NO floating panel cluttering the parchment map!
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const nodes = Object.values(state.map.nodes);
  const inspected = inspectedId ? state.map.nodes[inspectedId] ?? null : null;

  // Deduplicate active connections
  const edges: Array<{ a: MapNode; b: MapNode; key: string }> = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    for (const cid of n.connections) {
      const target = state.map.nodes[cid];
      if (!target) continue;
      const key = [n.id, target.id].sort().join('--');
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ a: n, b: target, key });
      }
    }
  }

  // Collect locked shortcuts for visual preview
  const lockedShortcuts: Array<{ from: MapNode; to: MapNode; key: string }> = [];
  for (const n of nodes) {
    if (n.unlocksShortcut && !n.cleared) {
      const from = state.map.nodes[n.unlocksShortcut.fromNodeId];
      const to = state.map.nodes[n.unlocksShortcut.toNodeId];
      if (from && to && !from.connections.includes(to.id)) {
        lockedShortcuts.push({ from, to, key: `lock_${from.id}_${to.id}` });
      }
    }
  }

  const handleNodeClick = (node: MapNode) => {
    const canEnter =
      node.id === state.currentNodeId
        ? node.type === 'bonfire' || node.type === 'shop'
        : canTravelToNode(state, node.id);

    // Double-tap a reachable node (or current Bonfire/Shop) to travel/enter immediately!
    if (inspectedId === node.id && canEnter) {
      onTravel(node.id);
      return;
    }
    setInspectedId(node.id);
  };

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

  // Position anchored callout smartly beside the inspected node (never off-screen!)
  const popoverStyle = inspected
    ? (() => {
        const xPct = ((inspected.x + 48) / 1156) * 100;
        const yPct = (inspected.y / 495) * 100;
        const openLeft = xPct > 56;
        const clampedTop = Math.max(12, Math.min(72, yPct - 8));
        return openLeft
          ? { right: `${Math.max(3, 100 - xPct + 4)}%`, top: `${clampedTop}%` }
          : { left: `${Math.max(3, xPct + 4)}%`, top: `${clampedTop}%` };
      })()
    : undefined;

  return (
    <div
      className="map-parchment-stage"
      onClick={() => setInspectedId(null)}
    >
      <svg
        viewBox="-48 -28 1156 525"
        className="map-svg"
        preserveAspectRatio="xMidYMid meet"
        aria-label="World Map Parchment"
      >
        <defs>
          <radialGradient id="bonfireInkGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(232, 118, 28, 0.52)" />
            <stop offset="100%" stopColor="rgba(232, 118, 28, 0)" />
          </radialGradient>
          <filter id="paperGrain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          {/* Antique etched-sepia filter so biome dioramas blend into the aged parchment */}
          <filter id="parchmentEtch" x="0%" y="0%" width="100%" height="100%">
            <feColorMatrix
              type="matrix"
              values="0.55 0.42 0.14 0 0.08
                      0.44 0.36 0.12 0 0.04
                      0.28 0.22 0.08 0 0.01
                      0    0    0    1 0"
            />
          </filter>
          {/* Biome region clips split cleanly along the winding chasm divider */}
          <clipPath id="clipOutskirts">
            <path d="M -48 -28 L 566 -28 Q 548 125 574 225 Q 596 320 562 497 L -48 497 Z" />
          </clipPath>
          <clipPath id="clipCrypt">
            <path d="M 566 -28 L 1108 -28 L 1108 497 L 562 497 Q 596 320 574 225 Q 548 125 566 -28 Z" />
          </clipPath>
        </defs>

        {/* Faded Antique Biome Illustrations etched directly into each parchment region */}
        <g pointerEvents="none" style={{ mixBlendMode: 'multiply' }}>
          <image
            href={getBiomeBg('ashen_outskirts')}
            x="-48"
            y="-28"
            width="660"
            height="525"
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#clipOutskirts)"
            filter="url(#parchmentEtch)"
            opacity="0.28"
          />
          <image
            href={getBiomeBg('sunken_crypt')}
            x="530"
            y="-28"
            width="580"
            height="525"
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#clipCrypt)"
            filter="url(#parchmentEtch)"
            opacity="0.28"
          />
        </g>

        {/* Subtle aged parchment fiber grain overlay */}
        <rect
          x="-48"
          y="-28"
          width="1156"
          height="525"
          filter="url(#paperGrain)"
          opacity="0.09"
          pointerEvents="none"
        />

        {/* Winding inked biome divider & subtle compass rose */}
        <g opacity="0.26" stroke="#3b2919" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 566 -12 Q 548 125 574 225 Q 596 320 562 478"
            strokeWidth="2.6"
            strokeDasharray="10 6"
          />
          <g transform="translate(1015, 412)">
            <circle r="24" strokeWidth="1.4" />
            <circle r="19" strokeWidth="0.9" strokeDasharray="3 3" />
            <path d="M 0 -28 L 5 -6 L 28 0 L 5 6 L 0 28 L -5 6 L -28 0 L -5 -6 Z" strokeWidth="1.3" />
            <text
              x="0"
              y="-32"
              textAnchor="middle"
              fontSize="10"
              fill="#3b2919"
              stroke="none"
              fontFamily="Georgia, serif"
              fontWeight="700"
            >
              N
            </text>
          </g>
        </g>

        {/* Hand-inked Region Titles directly on parchment */}
        <g fontFamily="Georgia, serif" fill="#3a2616">
          <text x="275" y="42" textAnchor="middle" fontSize="16" fontWeight="700" letterSpacing="3" opacity="0.84">
            I. ASHEN OUTSKIRTS
          </text>
          <path d="M 165 49 Q 275 54 385 49" stroke="#4f3620" strokeWidth="1.2" fill="none" opacity="0.45" />

          <text x="795" y="42" textAnchor="middle" fontSize="16" fontWeight="700" letterSpacing="3" opacity="0.84">
            II. SUNKEN CRYPT
          </text>
          <path d="M 695 49 Q 795 54 895 49" stroke="#4f3620" strokeWidth="1.2" fill="none" opacity="0.45" />
        </g>

        {/* Locked Shortcut Preview */}
        {lockedShortcuts.map(({ from, to, key }) => (
          <g key={key} opacity="0.52">
            <path
              d={curvedEdgePath(from, to)}
              fill="none"
              stroke="#5c432c"
              strokeWidth="2"
              strokeDasharray="2 7"
              strokeLinecap="round"
            />
            <g transform={`translate(${(from.x + to.x) / 2 - 7}, ${(from.y + to.y) / 2 - 10})`}>
              <rect x="2" y="6" width="10" height="8" rx="1.5" fill="#4a3523" />
              <path d="M4.5 6V4a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="#4a3523" strokeWidth="1.6" />
            </g>
          </g>
        ))}

        {/* Inked Curved StS Dotted Trails (marching-ink pulse on active outgoing trails!) */}
        {edges.map(({ a, b, key }) => {
          const isCurrentEdge = a.id === state.currentNodeId || b.id === state.currentNodeId;
          return (
            <path
              key={key}
              d={curvedEdgePath(a, b)}
              fill="none"
              stroke={isCurrentEdge ? '#8c2f0c' : '#4a3523'}
              strokeWidth={isCurrentEdge ? 3.2 : 2.1}
              strokeDasharray={isCurrentEdge ? '7 6' : '3 7'}
              strokeLinecap="round"
              opacity={isCurrentEdge ? 0.94 : 0.62}
              className={isCurrentEdge ? 'map-trail-active' : undefined}
            />
          );
        })}

        {/* Hand-Inked StS Map Nodes (Custom SVG Game Icons directly on Parchment!) */}
        {nodes.map((node) => {
          const isCurrent = node.id === state.currentNodeId;
          const isSelected = node.id === inspected?.id;
          const isReachable = canTravelToNode(state, node.id) && !isCurrent;
          const hasBloodstain = state.bloodstain?.nodeId === node.id;
          const isCleared = !node.active && node.cleared && node.type !== 'bonfire' && node.type !== 'shop';
          const radius = node.type === 'boss' ? 28 : node.type === 'bonfire' ? 24 : 20;
          const iconSize = node.type === 'boss' ? 30 : node.type === 'bonfire' ? 26 : 23;

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              style={{ cursor: 'pointer' }}
              onClick={(e) => {
                e.stopPropagation();
                handleNodeClick(node);
              }}
              data-testid={`map-node-${node.id}`}
            >
              {/* Generous touch target */}
              <circle r={radius + 11} fill="transparent" />

              {/* Flickering ember halo for lit Bonfires */}
              {node.type === 'bonfire' && node.lit && (
                <circle r={radius + 16} fill="url(#bonfireInkGlow)" className="map-bonfire-flicker" />
              )}

              {/* Pulsing ember ink ring on reachable nodes */}
              {isReachable && (
                <circle
                  r={radius + 5}
                  fill="rgba(184, 72, 18, 0.12)"
                  stroke="#9c350d"
                  strokeWidth="2.4"
                  className="map-node-reachable-ring"
                />
              )}

              {/* Hand-drawn StS ink circle around the player's current node */}
              {isCurrent && (
                <>
                  <circle
                    r={radius + 6}
                    fill="rgba(168, 52, 16, 0.14)"
                    stroke="#7a1c12"
                    strokeWidth="2.8"
                    strokeDasharray="18 4 10 3"
                  />
                  <circle
                    r={radius + 1}
                    fill="none"
                    stroke="#b84a14"
                    strokeWidth="1.5"
                    opacity="0.7"
                  />
                </>
              )}

              {/* Inspected node crisp ink ring */}
              {isSelected && !isCurrent && (
                <circle
                  r={radius + 4}
                  fill="rgba(58, 38, 22, 0.14)"
                  stroke="#2b1a0e"
                  strokeWidth="2.4"
                />
              )}

              {/* Boss wax seal ring */}
              {node.type === 'boss' && (
                <circle
                  r={radius}
                  fill={node.active ? 'rgba(128, 24, 24, 0.22)' : 'rgba(58, 44, 32, 0.14)'}
                  stroke={node.active ? '#7a1919' : '#5e4937'}
                  strokeWidth="2"
                  strokeDasharray="6 3"
                />
              )}

              {/* Custom Hand-Inked SVG Game Icon directly on parchment */}
              <g
                transform={`translate(${-iconSize / 2}, ${-iconSize / 2})`}
                opacity={isCleared ? 0.34 : 1}
                style={{
                  filter: isCleared
                    ? 'grayscale(0.9)'
                    : 'drop-shadow(0 1px 1px rgba(42, 26, 14, 0.5))',
                }}
              >
                <MapNodeGlyph type={node.type} size={iconSize} color={NODE_INK_COLORS[node.type]} />
              </g>

              {/* Hand-inked X across cleared combat/event sites */}
              {isCleared && (
                <g stroke="#4a3321" strokeWidth="2.4" opacity="0.65" strokeLinecap="round">
                  <line x1="-11" y1="-11" x2="11" y2="11" />
                  <line x1="11" y1="-11" x2="-11" y2="11" />
                </g>
              )}

              {/* Crimson Bloodstain wax drop */}
              {hasBloodstain && (
                <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                  <circle r="10" fill="#8f1818" stroke="#f0d9b8" strokeWidth="1.5" />
                  <path d="M0 -5 C3 -1 4 1.5 4 3 A4 4 0 0 1 -4 3 C-4 1.5 -3 -1 0 -5 Z" fill="#ffb8b8" />
                </g>
              )}

              {/* Diegetic Paper-Standee Hero Pawn standing at the current node! */}
              {isCurrent && (
                <g
                  transform={`translate(${-radius - 12}, ${-radius - 20})`}
                  pointerEvents="none"
                  data-testid="map-hero-pawn"
                >
                  <g className="map-hero-pawn">
                    <ellipse cx="18" cy="36" rx="11" ry="3.5" fill="rgba(26, 15, 8, 0.55)" />
                    <image
                      href={getHeroArt(state.classId)}
                      x="0"
                      y="0"
                      width="36"
                      height="38"
                      preserveAspectRatio="xMidYMax meet"
                    />
                  </g>
                </g>
              )}

              {/* Inked Node Label */}
              <text
                y={radius + 17}
                textAnchor="middle"
                fill={isCurrent ? '#6e160d' : '#2c1c10'}
                fontSize="11.5"
                fontFamily="Georgia, serif"
                fontWeight={isCurrent || isSelected ? 800 : 700}
              >
                {node.name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Anchored Contextual Node Popover — ONLY visible when a node is tapped! */}
      {inspected && popoverStyle && (
        <div
          className="map-node-popover"
          style={popoverStyle}
          onClick={(e) => e.stopPropagation()}
          data-testid="map-node-popover"
        >
          <div className="map-travel-title-row">
            <MapNodeGlyph type={inspected.type} size={18} color="#f2c14e" />
            <strong className="map-travel-name">{inspected.name}</strong>
          </div>

          {state.bloodstain?.nodeId === inspected.id && (
            <div className="map-bloodstain-tag">🩸 {state.bloodstain.souls} Bloodstain Souls</div>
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
              {inspected.type === 'shop' && 'Hollow Peddler — Cards & Relics'}
              {inspected.type === 'event' && (inspected.active ? 'Mysterious Shrine' : 'Visited')}
              {inspected.type === 'treasure' && (inspected.active ? 'Unopened Cache' : 'Looted')}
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
