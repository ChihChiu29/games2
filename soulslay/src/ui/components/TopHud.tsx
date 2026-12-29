import { formatRelicDescription, getCopiesForNextLevel, getEquippedRelics, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState } from '../../engine/types';
import type { GlossaryEntry } from '../glossary';
import { BloodDropIcon, CardStackIcon, HeartIcon, HourglassSpeedIcon, LanternEyeIcon, MenuBarsIcon, RelicArtIcon, SoulFlameIcon, VolumeIcon } from './GameIcons';

interface TopHudProps {
  state: GameState;
  registry: ContentRegistry;
  muted: boolean;
  fastMode: boolean;
  otaReadyVersion: string | null;
  procRelicId: string | null;
  onApplyOta: () => void;
  onToggleGameMode: () => void;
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
  onToggleGameMode,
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
        <span className="hud-name">
          {cls?.name} <span className="hud-sub">Lv.{state.level}</span>
          {state.ngPlus > 0 && <span className="hud-ng">NG+{state.ngPlus}</span>}
        </span>

        <span className="hud-stat hud-hp-text" data-testid="hud-hp">
          <HeartIcon size={15} style={{ color: '#e8534a' }} />
          {state.hp}/{state.maxHp}
        </span>
        <span className="hud-stat hud-souls-text" data-testid="hud-souls">
          <SoulFlameIcon size={15} style={{ color: '#4ecdc4' }} />
          {state.souls}
        </span>

        {state.bloodstain && (
          <button
            type="button"
            className="hud-ghost-btn hud-bloodstain-inline"
            onClick={() =>
              onInspect({
                title: `Bloodstain (${state.bloodstain!.souls} Souls)`,
                body: `Dropped at ${state.map.nodes[state.bloodstain!.nodeId]?.name ?? 'your death site'}. Win or return there to reclaim them before dying again!`,
                accent: '#ff7b7b',
              })
            }
            data-testid="hud-bloodstain"
          >
            <BloodDropIcon size={14} style={{ color: '#ff6b6b' }} />
            {state.bloodstain.souls}
          </button>
        )}
      </div>

      {/* Unwrapped Graphical Relic Illustrations (NO circle wrappers!) */}
      <div className="hud-relics" aria-label="Equipped Relics">
        {equipped.map((r) => {
          const def = registry.relics[r.defId];
          if (!def) return null;
          const lvl = getRelicLevel(r.copies);
          const nextCopies = getCopiesForNextLevel(r.copies);
          const levelNote = def.nonScalable
            ? 'Non-Scalable / Max Rank'
            : nextCopies !== null
              ? `Level ${lvl} (${nextCopies - r.copies} more to next level)`
              : `Level ${lvl} (Max)`;
          const isProc = procRelicId === r.defId;
          return (
            <button
              type="button"
              key={r.defId}
              className={`relic-icon-btn ${isProc ? 'relic-proc-flash' : ''}`}
              title={`${def.name} — ${def.nonScalable ? 'Non-Scalable / Max Rank' : `Level ${lvl}`}`}
              onClick={() =>
                onInspect({
                  title: `${def.name} — ${levelNote}`,
                  body: formatRelicDescription(def, r.copies),
                  accent: '#9c6b1c',
                  relicId: def.id,
                })
              }
              data-testid={`hud-relic-${r.defId}`}
            >
              <RelicArtIcon defId={r.defId} size={26} />
              {lvl > 1 && <span className="relic-lvl-num">{lvl}</span>}
            </button>
          );
        })}
      </div>

      <div className="hud-group">
        {otaReadyVersion && (
          <button
            type="button"
            className="hud-ghost-btn hud-ota-btn"
            onClick={onApplyOta}
            data-testid="btn-apply-ota"
          >
            ↻ v{otaReadyVersion}
          </button>
        )}
        <button
          type="button"
          className="hud-ghost-btn"
          style={{ color: state.gameMode === 'dev' ? '#f2c14e' : '#9ed4cf' }}
          onClick={onToggleGameMode}
          title="Toggle Mode: PROD (Fog of War, clean HUD) / DEV (full map & dev tools)"
          data-testid="btn-game-mode"
        >
          <LanternEyeIcon size={15} revealed={state.gameMode === 'dev'} />
          <span>{state.gameMode === 'dev' ? 'DEV' : 'PROD'}</span>
        </button>
        <button
          type="button"
          className="hud-ghost-btn"
          onClick={onToggleFastMode}
          title="Toggle Animation Speed (1x / 2x)"
          data-testid="btn-speed"
        >
          <HourglassSpeedIcon size={15} fast={fastMode} />
          <span>{fastMode ? '2×' : '1×'}</span>
        </button>
        <button type="button" className="hud-ghost-btn" onClick={onOpenDeck} data-testid="btn-deck" title="View Deck">
          <CardStackIcon size={20} accent="#e8c88c" />
          <span>{state.deck.length}</span>
        </button>
        <button type="button" className="hud-ghost-btn" onClick={onToggleMute} title="Toggle Audio">
          <VolumeIcon size={18} muted={muted} />
        </button>
        <button type="button" className="hud-ghost-btn" onClick={onGoTitle} title="Main Menu">
          <MenuBarsIcon size={18} />
        </button>
      </div>
    </header>
  );
}
