import { formatRelicDescription, getRelicLevel, getEquippedRelics } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState } from '../../engine/types';
import type { GlossaryEntry } from '../glossary';

interface TopHudProps {
  state: GameState;
  registry: ContentRegistry;
  muted: boolean;
  fastMode: boolean;
  otaReadyVersion: string | null;
  procRelicId: string | null;
  onApplyOta: () => void;
  onToggleFastMode: () => void;
  onToggleMute: () => void;
  onOpenDeck: () => void;
  onInspect: (entry: GlossaryEntry) => void;
  onGoTitle: () => void;
}

export function TopHud({
  state,
  registry,
  muted,
  fastMode,
  otaReadyVersion,
  procRelicId,
  onApplyOta,
  onToggleFastMode,
  onToggleMute,
  onOpenDeck,
  onInspect,
  onGoTitle,
}: TopHudProps) {
  const equipped = getEquippedRelics(state);
  const cls = registry.classes[state.classId];

  return (
    <header className="top-hud">
      <div className="hud-group">
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: '#f2e4cc' }}>
          {cls?.name} <span style={{ color: 'var(--text-muted)' }}>Lv.{state.level}</span>
          {state.ngPlus > 0 && (
            <span style={{ color: 'var(--gold)', marginLeft: 5 }}>NG+{state.ngPlus}</span>
          )}
        </span>
        <span className="hud-pill hud-hp" data-testid="hud-hp">
          ♥ {state.hp}/{state.maxHp}
        </span>
        <span className="hud-pill hud-souls" data-testid="hud-souls">
          ✦ {state.souls}
        </span>
        {state.bloodstain && (
          <button
            type="button"
            className="hud-pill hud-bloodstain"
            onClick={() =>
              onInspect({
                title: `Bloodstain (${state.bloodstain!.souls} Souls)`,
                body: `Dropped at ${state.map.nodes[state.bloodstain!.nodeId]?.name ?? 'your death site'}. Win or return there to reclaim them before dying again!`,
                accent: '#ff7b7b',
              })
            }
            data-testid="hud-bloodstain"
          >
            🩸 {state.bloodstain.souls}
          </button>
        )}
      </div>

      <div className="hud-relics" aria-label="Equipped Relics">
        {equipped.map((r) => {
          const def = registry.relics[r.defId];
          if (!def) return null;
          const lvl = getRelicLevel(r.copies);
          const isProc = procRelicId === r.defId;
          return (
            <button
              type="button"
              key={r.defId}
              className={`relic-chip ${isProc ? 'relic-proc-flash' : ''}`}
              onClick={() =>
                onInspect({
                  title: `${def.icon} ${def.name} (Lv.${lvl} · ${r.copies} ${r.copies === 1 ? 'copy' : 'copies'})`,
                  body: formatRelicDescription(def, r.copies),
                  accent: '#f2c14e',
                })
              }
              data-testid={`hud-relic-${r.defId}`}
            >
              <span>{def.icon}</span>
              <span className="relic-lvl">L{lvl}</span>
            </button>
          );
        })}
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          ({equipped.length}/{state.maxRelicEquip})
        </span>
      </div>

      <div className="hud-group">
        {otaReadyVersion && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onApplyOta}
            data-testid="btn-apply-ota"
          >
            ↻ v{otaReadyVersion}
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={onToggleFastMode}
          title="Toggle Animation Speed (1x / 2x)"
          data-testid="btn-speed"
        >
          {fastMode ? '2×' : '1×'}
        </button>
        <button type="button" className="btn btn-sm" onClick={onOpenDeck} data-testid="btn-deck">
          Deck ({state.deck.length})
        </button>
        <button type="button" className="btn btn-sm" onClick={onToggleMute} title="Toggle Audio">
          {muted ? 'Mute' : 'SFX'}
        </button>
        <button type="button" className="btn btn-sm" onClick={onGoTitle} title="Main Menu">
          Menu
        </button>
      </div>
    </header>
  );
}
