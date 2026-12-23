import { useState } from 'react';
import { canTravelToNode } from '../../engine/game';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, MapNode } from '../../engine/types';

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
  // Subtle organic ink curve perpendicular to segment
  const curve = ((a.x + b.y) % 2 === 0 ? 1 : -1) * 14;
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
    // Double-tap a reachable node directly on the map to travel immediately!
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

  return (
    <div className="map-layout">
      <div className="map-svg-wrap">
        <svg viewBox="0 0 1060 475" className="map-svg" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="parchmentGrad" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#32281e" />
              <stop offset="100%" stopColor="#1b1511" />
            </radialGradient>
          </defs>

          {/* StS-style Aged Parchment Scroll Sheet */}
          <rect
            x="10"
            y="10"
            width="1040"
            height="455"
            rx="10"
            fill="url(#parchmentGrad)"
            stroke="#735f49"
            strokeWidth="3"
          />
          <rect
            x="16"
            y="16"
            width="1028"
            height="443"
            rx="7"
            fill="none"
            stroke="rgba(214, 188, 148, 0.22)"
            strokeWidth="1.2"
          />

          {/* Biome Regions */}
          <rect
            x="24"
            y="24"
            width="556"
            height="427"
            rx="8"
            fill="rgba(217,119,54,0.07)"
            stroke="rgba(217,119,54,0.28)"
            strokeWidth="1.8"
            strokeDasharray="8 6"
          />
          <text x="42" y="48" fill="#e59b5c" fontSize="13.5" fontFamily="Georgia, serif" fontWeight="700">
            I. ASHEN OUTSKIRTS
          </text>

          <rect
            x="594"
            y="24"
            width="442"
            height="427"
            rx="8"
            fill="rgba(78,205,196,0.07)"
            stroke="rgba(78,205,196,0.28)"
            strokeWidth="1.8"
            strokeDasharray="8 6"
          />
          <text x="612" y="48" fill="#6adbd3" fontSize="13.5" fontFamily="Georgia, serif" fontWeight="700">
            II. SUNKEN CRYPT
          </text>

          {/* Locked Shortcut Preview (🔒) */}
          {lockedShortcuts.map(({ from, to, key }) => (
            <g key={key} opacity="0.55">
              <path
                d={curvedEdgePath(from, to)}
                fill="none"
                stroke="#9a8268"
                strokeWidth="2"
                strokeDasharray="3 6"
              />
              <text
                x={(from.x + to.x) / 2}
                y={(from.y + to.y) / 2 - 4}
                textAnchor="middle"
                fontSize="13"
                fill="#d4be9e"
              >
                🔒
              </text>
            </g>
          ))}

          {/* Inked Curved StS Trails */}
          {edges.map(({ a, b, key }) => {
            const isCurrentEdge = a.id === state.currentNodeId || b.id === state.currentNodeId;
            return (
              <path
                key={key}
                d={curvedEdgePath(a, b)}
                fill="none"
                stroke={isCurrentEdge ? '#e8953d' : '#786552'}
                strokeWidth={isCurrentEdge ? 3.5 : 2.2}
                strokeDasharray={isCurrentEdge ? '8 5' : '4 6'}
                strokeLinecap="round"
                opacity={isCurrentEdge ? 0.95 : 0.62}
              />
            );
          })}

          {/* Map Nodes */}
          {nodes.map((node) => {
            const isCurrent = node.id === state.currentNodeId;
            const isSelected = node.id === selected.id;
            const isReachable = canTravelToNode(state, node.id) && !isCurrent;
            const hasBloodstain = state.bloodstain?.nodeId === node.id;
            const radius = node.type === 'boss' ? 27 : node.type === 'bonfire' ? 23 : 20;

            let fill = '#2b221b';
            let stroke = '#85705a';
            if (node.type === 'bonfire') {
              fill = node.lit ? '#5e2d12' : '#312319';
              stroke = node.lit ? '#f2c14e' : '#9c6c46';
            } else if (node.type === 'boss') {
              fill = node.active ? '#58181e' : '#241e1c';
              stroke = node.active ? '#e55353' : '#6a5d54';
            } else if (!node.active && node.cleared) {
              fill = '#1b1714';
              stroke = '#4f4339';
            } else if (isReachable) {
              stroke = '#e8953d';
            }

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                style={{ cursor: 'pointer' }}
                onClick={() => handleNodeClick(node)}
                data-testid={`map-node-${node.id}`}
              >
                <circle cx="2" cy="4" r={radius} fill="rgba(0,0,0,0.55)" />
                {isReachable && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke="#e8953d"
                    strokeWidth="2"
                    className="map-node-reachable-ring"
                  />
                )}
                {isCurrent && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke="#f2c14e"
                    strokeWidth="2.5"
                    strokeDasharray="5 3"
                  />
                )}
                {isSelected && !isCurrent && (
                  <circle r={radius + 5} fill="none" stroke="#ffd599" strokeWidth="2.5" />
                )}
                <circle r={radius} fill={fill} stroke={stroke} strokeWidth="2.5" />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#f2e6d0"
                  fontSize={node.type === 'boss' ? 19 : 15}
                  opacity={!node.active && node.type !== 'bonfire' && node.type !== 'shop' ? 0.45 : 1}
                >
                  {NODE_ICONS[node.type]}
                </text>
                {hasBloodstain && (
                  <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                    <circle r="10" fill="#9b1c1c" stroke="#f2d6c8" strokeWidth="1.5" />
                    <text textAnchor="middle" dominantBaseline="central" fontSize="11">
                      🩸
                    </text>
                  </g>
                )}
                <text
                  y={radius + 20}
                  textAnchor="middle"
                  fill={isCurrent ? '#f2c14e' : '#e6d8c3'}
                  fontSize="11"
                  fontWeight={isCurrent ? 700 : 600}
                >
                  {node.name}
                </text>
              </g>
            );
          })}

          {/* Compact Icon Legend */}
          <text x="34" y="441" fill="#b8a792" fontSize="10.5" fontFamily="sans-serif">
            🔥 Bonfire  ·  ⚔ Minion  ·  ☠ Elite  ·  👑 Boss  ·  🪙 Shop  ·  ❓ Event  ·  🎁 Cache  ·  🔒 Shortcut
          </text>
        </svg>
      </div>

      <aside className="map-sidebar">
        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--ember)', fontWeight: 700 }}>
          {selected.type.toUpperCase()}
        </div>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 17 }}>
          {NODE_ICONS[selected.type]} {selected.name}
        </h3>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {selected.type === 'bonfire' &&
            'Rest (refill HP & respawn minions), Level Up, manage Relics, Reinforce cards, or Warp.'}
          {selected.type === 'minion' &&
            (selected.active
              ? 'Active enemy site. Respawns when you rest at a Bonfire.'
              : 'Cleared! Safe to pass until you rest.')}
          {selected.type === 'elite' &&
            (selected.active
              ? 'One-time Mini-Boss! High-tier loot & unlocks a shortcut.'
              : 'Slain permanently.')}
          {selected.type === 'boss' &&
            (selected.active
              ? 'Region Boss! Drops +1 Relic Slot, rare loot & unlocks NG+.'
              : 'Boss vanquished.')}
          {selected.type === 'shop' && 'Spend Souls on Cards and Relics.'}
          {selected.type === 'event' && (selected.active ? 'One-time mysterious shrine.' : 'Visited.')}
          {selected.type === 'treasure' &&
            (selected.active ? 'One-time cache: Souls, Cards & Relic.' : 'Looted.')}
        </div>

        {/* Enemy & Fixed Card Drop Preview for farming routes! */}
        {selectedEnemies.length > 0 && selected.active && (
          <div className="map-loot-preview" data-testid="map-loot-preview">
            <div style={{ fontSize: 11, color: '#f2c14e', fontWeight: 700 }}>
              ⚔ {selectedEnemies.map((e) => e.name).join(' + ')}
            </div>
            {selectedDropNames.length > 0 && (
              <div style={{ fontSize: 11, color: '#cfc2b0', marginTop: 3 }}>
                🃏 Drops: {selectedDropNames.join(', ')}
              </div>
            )}
          </div>
        )}

        {state.bloodstain?.nodeId === selected.id && (
          <div
            style={{
              padding: '6px 8px',
              borderRadius: 4,
              background: 'rgba(155, 28, 28, 0.35)',
              border: '2px solid #d64545',
              fontSize: 12,
            }}
          >
            🩸 Bloodstain: <strong>{state.bloodstain.souls} Souls</strong>
          </div>
        )}

        <button
          className="btn btn-primary"
          disabled={!reachable}
          onClick={() => onTravel(selected.id)}
          data-testid="btn-travel"
        >
          {selected.id === state.currentNodeId
            ? selected.type === 'bonfire'
              ? 'Enter Bonfire'
              : selected.type === 'shop'
                ? 'Open Shop'
                : 'You Are Here'
            : reachable
              ? selected.active &&
                (selected.type === 'minion' || selected.type === 'elite' || selected.type === 'boss')
                ? 'Engage Battle'
                : 'Travel Here'
              : 'Move to Adjacent Node'}
        </button>

        <div style={{ marginTop: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
          <div>Tip: Double-tap adjacent nodes to travel.</div>
          <div style={{ marginTop: 4 }}>
            ⚔ {state.stats.battlesWon} Won · 👑 {state.stats.bossesSlain} · ☠ {state.stats.deaths}
          </div>
        </div>
      </aside>
    </div>
  );
}
