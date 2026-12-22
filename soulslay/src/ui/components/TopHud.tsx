import { formatRelicDescription, getEquippedRelics, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState } from '../../engine/types';

interface TopHudProps {
  state: GameState;
  registry: ContentRegistry;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDeck: () => void;
  onGoTitle: () => void;
}

export function TopHud({
  state,
  registry,
  muted,
  onToggleMute,
  onOpenDeck,
  onGoTitle,
}: TopHudProps) {
  const equipped = getEquippedRelics(state);
  const cls = registry.classes[state.classId];

  return (
    <header className="top-hud">
      <div className="hud-group">
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: '#f2d9b8' }}>
          {cls?.emblem} {cls?.name} <span style={{ color: 'var(--text-muted)' }}>Lv.{state.level}</span>
          {state.ngPlus > 0 && (
            <span style={{ color: 'var(--gold)', marginLeft: 5 }}>NG+{state.ngPlus}</span>
          )}
        </span>
        <span className="hud-pill hud-hp" data-testid="hud-hp">
          ♥ {state.hp}/{state.maxHp}
        </span>
        <span className="hud-pill hud-souls" data-testid="hud-souls">
          ✦ {state.souls} Souls
        </span>
        {state.bloodstain && (
          <span
            className="hud-pill hud-bloodstain"
            title={`Dropped ${state.bloodstain.souls} Souls at ${state.map.nodes[state.bloodstain.nodeId]?.name}`}
            data-testid="hud-bloodstain"
          >
            🩸 {state.bloodstain.souls}
          </span>
        )}
      </div>

      <div className="hud-relics" aria-label="Equipped Relics">
        {equipped.map((r) => {
          const def = registry.relics[r.defId];
          if (!def) return null;
          const lvl = getRelicLevel(r.copies);
          return (
            <span
              key={r.defId}
              className="relic-chip"
              title={`${def.name} (Lv.${lvl}, ${r.copies} copies): ${formatRelicDescription(def, r.copies)}`}
            >
              <span>{def.icon}</span>
              <span className="relic-lvl">L{lvl}</span>
            </span>
          );
        })}
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          ({equipped.length}/{state.maxRelicEquip})
        </span>
      </div>

      <div className="hud-group">
        <button className="btn btn-sm" onClick={onOpenDeck} data-testid="btn-deck">
          Deck ({state.deck.length})
        </button>
        <button className="btn btn-sm" onClick={onToggleMute} title="Toggle Audio">
          {muted ? '🔇' : '🔊'}
        </button>
        <button className="btn btn-sm" onClick={onGoTitle} title="Main Menu">
          Menu
        </button>
      </div>
    </header>
  );
}
