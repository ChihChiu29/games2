import { useState } from 'react';
import { canTravelToNode } from '../../engine/game';
import type { GameState, MapNode } from '../../engine/types';

interface WorldMapScreenProps {
  state: GameState;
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

export function WorldMapScreen({ state, onTravel }: WorldMapScreenProps) {
  const [selectedId, setSelectedId] = useState<string>(state.currentNodeId);
  const nodes = Object.values(state.map.nodes);
  const selected = state.map.nodes[selectedId] ?? state.map.nodes[state.currentNodeId];
  const reachable = canTravelToNode(state, selected.id);

  // Deduplicate edges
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

  return (
    <div className="map-layout">
      <div className="map-svg-wrap">
        <svg viewBox="0 0 1060 470" className="map-svg" preserveAspectRatio="xMidYMid meet">
          {/* Biome zones */}
          <rect
            x="25"
            y="25"
            width="555"
            height="420"
            rx="16"
            fill="rgba(217,119,54,0.06)"
            stroke="rgba(217,119,54,0.22)"
            strokeDasharray="6 6"
          />
          <text x="45" y="52" fill="#d97736" fontSize="14" fontFamily="Georgia, serif" opacity="0.85">
            ASHEN OUTSKIRTS
          </text>

          <rect
            x="595"
            y="25"
            width="440"
            height="420"
            rx="16"
            fill="rgba(78,205,196,0.06)"
            stroke="rgba(78,205,196,0.22)"
            strokeDasharray="6 6"
          />
          <text x="615" y="52" fill="#4ecdc4" fontSize="14" fontFamily="Georgia, serif" opacity="0.85">
            SUNKEN CRYPT
          </text>

          {/* Connections */}
          {edges.map(({ a, b, key }) => {
            const isCurrentEdge =
              a.id === state.currentNodeId || b.id === state.currentNodeId;
            return (
              <line
                key={key}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={isCurrentEdge ? '#e8872c' : '#4a4054'}
                strokeWidth={isCurrentEdge ? 3 : 2}
                strokeDasharray={isCurrentEdge ? undefined : '5 5'}
                opacity={isCurrentEdge ? 0.9 : 0.6}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isCurrent = node.id === state.currentNodeId;
            const isSelected = node.id === selected.id;
            const isReachable = canTravelToNode(state, node.id);
            const hasBloodstain = state.bloodstain?.nodeId === node.id;
            const radius = node.type === 'boss' ? 28 : node.type === 'bonfire' ? 24 : 21;

            let fill = '#201a26';
            let stroke = '#5a4e66';
            if (node.type === 'bonfire') {
              fill = node.lit ? '#4c2610' : '#2a1d19';
              stroke = node.lit ? '#f2a649' : '#85583a';
            } else if (node.type === 'boss') {
              fill = node.active ? '#4a141c' : '#1b1620';
              stroke = node.active ? '#e04848' : '#554b60';
            } else if (!node.active && node.cleared) {
              fill = '#17141c';
              stroke = '#3c3545';
            } else if (isReachable) {
              stroke = '#e8872c';
            }

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedId(node.id)}
                data-testid={`map-node-${node.id}`}
              >
                {isCurrent && (
                  <circle
                    r={radius + 7}
                    fill="none"
                    stroke="#f2c14e"
                    strokeWidth="2.5"
                    strokeDasharray="4 3"
                  />
                )}
                {isSelected && !isCurrent && (
                  <circle r={radius + 5} fill="none" stroke="#e8872c" strokeWidth="2" />
                )}
                <circle r={radius} fill={fill} stroke={stroke} strokeWidth="2.5" />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#f0e6d2"
                  fontSize={node.type === 'boss' ? 20 : 16}
                  opacity={!node.active && node.type !== 'bonfire' && node.type !== 'shop' ? 0.45 : 1}
                >
                  {NODE_ICONS[node.type]}
                </text>
                {hasBloodstain && (
                  <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                    <circle r="10" fill="#9b1c1c" stroke="#ffb3b3" strokeWidth="1.5" />
                    <text textAnchor="middle" dominantBaseline="central" fontSize="11">
                      🩸
                    </text>
                  </g>
                )}
                <text
                  y={radius + 14}
                  textAnchor="middle"
                  fill={isCurrent ? '#f2c14e' : '#d2c7d8'}
                  fontSize="11"
                  fontWeight={isCurrent ? 700 : 500}
                >
                  {node.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <aside className="map-sidebar">
        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--ember)' }}>
          {selected.type.toUpperCase()}
        </div>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 18 }}>
          {NODE_ICONS[selected.type]} {selected.name}
        </h3>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {selected.type === 'bonfire' &&
            'Rest to restore HP (respawns minions), Level Up attributes, manage Relics, forge cards, or Fast Travel.'}
          {selected.type === 'minion' &&
            (selected.active
              ? 'Active enemy site. Drops Souls and Luck-scaled Card/Relic rewards. Respawns when you rest.'
              : 'Cleared! Safe to pass through until you rest at a Bonfire.')}
          {selected.type === 'elite' &&
            (selected.active
              ? 'One-time Mini-Boss! Guarantees high-tier Card & Relic rewards and opens a shortcut.'
              : 'Slain permanently.')}
          {selected.type === 'boss' &&
            (selected.active
              ? 'Region Boss! Grants a Relic Pouch (+1 Equip Slot), rare loot, and unlocks New Game+.'
              : 'Boss vanquished.')}
          {selected.type === 'shop' && 'Spend Souls on Cards and Relics.'}
          {selected.type === 'event' &&
            (selected.active ? 'One-time mysterious shrine event.' : 'Already visited.')}
          {selected.type === 'treasure' &&
            (selected.active ? 'One-time cache containing Souls, Cards, and a Relic.' : 'Looted.')}
        </div>

        {state.bloodstain?.nodeId === selected.id && (
          <div
            style={{
              padding: '6px 8px',
              borderRadius: 6,
              background: 'rgba(155, 28, 28, 0.35)',
              border: '1px solid #d64545',
              fontSize: 12,
            }}
          >
            🩸 Bloodstain here: <strong>{state.bloodstain.souls} Souls</strong>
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
              : 'Move to Adjacent Node First'}
        </button>

        <div style={{ marginTop: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
          <div>Battles Won: {state.stats.battlesWon}</div>
          <div>Bosses Slain: {state.stats.bossesSlain}</div>
          <div>Deaths: {state.stats.deaths}</div>
        </div>
      </aside>
    </div>
  );
}
