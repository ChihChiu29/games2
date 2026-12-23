import { useState } from 'react';
import { canTravelToNode } from '../../engine/game';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, MapNode } from '../../engine/types';
import { getHeroArt } from '../artMap';

interface WorldMapScreenProps {
  state: GameState;
  registry: ContentRegistry;
  onTravel: (nodeId: string) => void;
}

const NODE_ICONS: Record<MapNode['type'], string> = {
  bonfire: '🔥',
  minion: '⚔',
  elite: '☠',
  boss: '👑',
  shop: '🪙',
  event: '❓',
  treasure: '🎁',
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
  const [selectedId, setSelectedId] = useState<string>(state.currentNodeId);
  const nodes = Object.values(state.map.nodes);
  const selected = state.map.nodes[selectedId] ?? state.map.nodes[state.currentNodeId];
  const reachable = canTravelToNode(state, selected.id);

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
    // Double-tap a reachable node directly on the parchment map to travel immediately!
    if (selectedId === node.id && canTravelToNode(state, node.id)) {
      if (
        node.id !== state.currentNodeId ||
        node.type === 'bonfire' ||
        node.type === 'shop'
      ) {
        onTravel(node.id);
        return;
      }
    }
    setSelectedId(node.id);
  };

  // Preview enemies & fixed card drops for the selected combat node
  const selectedEnemies = (selected.enemyIds ?? [])
    .map((id) => registry.enemies[id])
    .filter(Boolean);
  const selectedDropNames = Array.from(
    new Set(
      selectedEnemies.flatMap((e) =>
        (e.dropCardIds ?? []).map((cid) => registry.cards[cid]?.name ?? cid),
      ),
    ),
  );

  const isCurrentSelected = selected.id === state.currentNodeId;
  const canEnterCurrent =
    isCurrentSelected && (selected.type === 'bonfire' || selected.type === 'shop');
  const canAct = canEnterCurrent || (!isCurrentSelected && reachable);

  const actionLabel = canEnterCurrent
    ? selected.type === 'bonfire'
      ? '🔥 Enter Bonfire'
      : '🪙 Open Shop'
    : selected.active &&
        (selected.type === 'minion' || selected.type === 'elite' || selected.type === 'boss')
      ? '⚔ Engage Battle'
      : 'Travel →';

  return (
    <div className="map-parchment-stage">
      <svg
        viewBox="-48 0 1156 545"
        className="map-svg"
        preserveAspectRatio="xMidYMid meet"
        aria-label="World Map Parchment"
      >
        <defs>
          {/* Subtle ember glow for lit bonfires */}
          <radialGradient id="bonfireInkGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(232, 118, 28, 0.48)" />
            <stop offset="100%" stopColor="rgba(232, 118, 28, 0)" />
          </radialGradient>
        </defs>

        {/* Subtle hand-drawn parchment topography doodles (NO boxes!) */}
        <g opacity="0.16" stroke="#3b2919" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Ashen Outskirts mountain ridges (upper left) */}
          <path d="M 18 92 L 48 58 L 74 86 L 96 66 L 124 94" strokeWidth="2" />
          <path d="M 48 58 L 56 84" strokeWidth="1.2" />
          <path d="M 96 66 L 102 88" strokeWidth="1.2" />

          {/* Ruined watchtower sketch (bottom left) */}
          <path d="M 52 400 L 52 362 L 70 362 L 70 400" strokeWidth="1.8" />
          <path d="M 48 362 L 54 355 L 60 362 L 66 355 L 74 362" strokeWidth="1.6" />
          <path d="M 40 400 L 82 400" strokeWidth="1.6" />

          {/* Winding river / chasm divider between Ashen Outskirts and Sunken Crypt */}
          <path
            d="M 566 36 Q 548 125 574 215 Q 596 300 562 410"
            strokeWidth="2.4"
            strokeDasharray="10 6"
          />

          {/* Sunken Crypt archway & tombstones (upper right) */}
          <path d="M 905 92 L 905 62 A 18 18 0 0 1 941 62 L 941 92" strokeWidth="2" />
          <path d="M 894 92 L 954 92" strokeWidth="1.8" />
          <path d="M 968 90 L 968 76 L 978 76 L 978 90" strokeWidth="1.5" />

          {/* Hand-inked Compass Rose (lower right) */}
          <g transform="translate(1015, 392)">
            <circle r="24" strokeWidth="1.4" />
            <circle r="19" strokeWidth="0.9" strokeDasharray="3 3" />
            <path d="M 0 -28 L 5 -6 L 28 0 L 5 6 L 0 28 L -5 6 L -28 0 L -5 -6 Z" strokeWidth="1.3" />
            <text x="0" y="-32" textAnchor="middle" fontSize="10" fill="#3b2919" stroke="none" fontFamily="Georgia, serif" fontWeight="700">
              N
            </text>
          </g>
        </g>

        {/* Inked Legend (top-left) & Run Stats (top-right) — clear of bottom travel strip */}
        <text
          x="-28"
          y="20"
          fill="#2d1d11"
          fontSize="11"
          fontWeight="700"
          fontFamily="sans-serif"
          opacity="0.82"
        >
          🔥 Bonfire · ⚔ Minion · ☠ Elite · 👑 Boss · 🪙 Shop · ❓ Event · 🎁 Cache · 🔒 Shortcut
        </text>
        <text
          x="1088"
          y="20"
          textAnchor="end"
          fill="#2d1d11"
          fontSize="11"
          fontWeight="700"
          fontFamily="sans-serif"
          opacity="0.82"
        >
          ⚔ {state.stats.battlesWon} Won · 👑 {state.stats.bossesSlain} · ☠ {state.stats.deaths}
        </text>

        {/* Hand-inked Region Titles directly on parchment (NO dashed boxes!) */}
        <g fontFamily="Georgia, serif" fill="#3a2616">
          <text x="275" y="50" textAnchor="middle" fontSize="16" fontWeight="700" letterSpacing="3" opacity="0.84">
            I. ASHEN OUTSKIRTS
          </text>
          <path d="M 165 57 Q 275 62 385 57" stroke="#4f3620" strokeWidth="1.2" fill="none" opacity="0.45" />

          <text x="795" y="50" textAnchor="middle" fontSize="16" fontWeight="700" letterSpacing="3" opacity="0.84">
            II. SUNKEN CRYPT
          </text>
          <path d="M 695 57 Q 795 62 895 57" stroke="#4f3620" strokeWidth="1.2" fill="none" opacity="0.45" />
        </g>

        {/* Locked Shortcut Preview (🔒) */}
        {lockedShortcuts.map(({ from, to, key }) => (
          <g key={key} opacity="0.58">
            <path
              d={curvedEdgePath(from, to)}
              fill="none"
              stroke="#5c432c"
              strokeWidth="2"
              strokeDasharray="2 7"
              strokeLinecap="round"
            />
            <text
              x={(from.x + to.x) / 2}
              y={(from.y + to.y) / 2 - 4}
              textAnchor="middle"
              fontSize="13"
            >
              🔒
            </text>
          </g>
        ))}

        {/* Inked Curved StS Dotted Trails */}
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
              opacity={isCurrentEdge ? 0.92 : 0.65}
            />
          );
        })}

        {/* Hand-Inked StS Map Nodes (Directly on Parchment — NO filled dark boxes!) */}
        {nodes.map((node) => {
          const isCurrent = node.id === state.currentNodeId;
          const isSelected = node.id === selected.id;
          const isReachable = canTravelToNode(state, node.id) && !isCurrent;
          const hasBloodstain = state.bloodstain?.nodeId === node.id;
          const isCleared = !node.active && node.cleared && node.type !== 'bonfire' && node.type !== 'shop';
          const radius = node.type === 'boss' ? 28 : node.type === 'bonfire' ? 24 : 20;

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => handleNodeClick(node)}
              data-testid={`map-node-${node.id}`}
            >
              {/* Invisible generous touch hit area */}
              <circle r={radius + 10} fill="transparent" />

              {/* Warm ember halo for lit Bonfires */}
              {node.type === 'bonfire' && node.lit && (
                <circle r={radius + 14} fill="url(#bonfireInkGlow)" />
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

              {/* Selected node crisp ink ring */}
              {isSelected && !isCurrent && (
                <circle
                  r={radius + 4}
                  fill="rgba(58, 38, 22, 0.12)"
                  stroke="#2b1a0e"
                  strokeWidth="2.4"
                />
              )}

              {/* Subtle boss wax seal backdrop so Boss stands out unmistakably */}
              {node.type === 'boss' && (
                <circle
                  r={radius}
                  fill={node.active ? 'rgba(128, 24, 24, 0.22)' : 'rgba(58, 44, 32, 0.14)'}
                  stroke={node.active ? '#7a1919' : '#5e4937'}
                  strokeWidth="2"
                  strokeDasharray="6 3"
                />
              )}

              {/* Node Icon directly on parchment */}
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={node.type === 'boss' ? 28 : node.type === 'bonfire' ? 23 : 20}
                opacity={isCleared ? 0.36 : 1}
                style={{
                  filter: isCleared
                    ? 'grayscale(0.9)'
                    : 'drop-shadow(0 1px 1px rgba(42, 26, 14, 0.55))',
                }}
              >
                {NODE_ICONS[node.type]}
              </text>

              {/* Hand-inked X across cleared combat/event sites */}
              {isCleared && (
                <g stroke="#4a3321" strokeWidth="2.2" opacity="0.65" strokeLinecap="round">
                  <line x1="-10" y1="-10" x2="10" y2="10" />
                  <line x1="10" y1="-10" x2="-10" y2="10" />
                </g>
              )}

              {/* Crimson Bloodstain badge */}
              {hasBloodstain && (
                <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                  <circle r="10" fill="#8f1818" stroke="#f0d9b8" strokeWidth="1.5" />
                  <text textAnchor="middle" dominantBaseline="central" fontSize="11">
                    🩸
                  </text>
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

        {/* Node & trail rendering ends cleanly above the bottom floating travel strip */}
      </svg>

      {/* Compact Floating Bottom-Center Travel Ribbon (NO permanent sidebar!) */}
      <div className="map-travel-strip">
        <div className="map-travel-info">
          <div className="map-travel-title-row">
            <span className="map-travel-icon">{NODE_ICONS[selected.type]}</span>
            <strong className="map-travel-name">{selected.name}</strong>
            <span className="map-travel-type">{selected.type}</span>
            {state.bloodstain?.nodeId === selected.id && (
              <span className="map-bloodstain-tag">🩸 {state.bloodstain.souls} Souls</span>
            )}
          </div>
          {selectedEnemies.length > 0 && selected.active ? (
            <div className="map-travel-sub" data-testid="map-loot-preview">
              <span style={{ color: '#f2c14e', fontWeight: 700 }}>
                ⚔ {selectedEnemies.map((e) => e.name).join(' + ')}
              </span>
              {selectedDropNames.length > 0 && (
                <span style={{ color: '#d8cbb8' }}>
                  {' '}· 🃏 Drops: {selectedDropNames.join(', ')}
                </span>
              )}
            </div>
          ) : (
            <div className="map-travel-sub">
              {selected.type === 'bonfire' && 'Rest, Level Up, Relics, Card Forge, or Warp.'}
              {selected.type === 'shop' && 'Spend Souls on Cards and Relics.'}
              {selected.type === 'event' && (selected.active ? 'Mysterious shrine awaits.' : 'Already visited.')}
              {selected.type === 'treasure' && (selected.active ? 'Unopened cache of Souls, Cards & Relic.' : 'Already looted.')}
              {(selected.type === 'minion' || selected.type === 'elite' || selected.type === 'boss') &&
                !selected.active &&
                'Cleared. Safe to pass.'}
            </div>
          )}
        </div>

        {canAct ? (
          <button
            type="button"
            className="btn btn-primary map-travel-btn"
            onClick={() => onTravel(selected.id)}
            data-testid="btn-travel"
          >
            {actionLabel}
          </button>
        ) : (
          <span className="map-travel-hint">
            {isCurrentSelected ? '✦ Camped here' : '🧭 Follow inked trails'}
          </span>
        )}
      </div>
    </div>
  );
}
