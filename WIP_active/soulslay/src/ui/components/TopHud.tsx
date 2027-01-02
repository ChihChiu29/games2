import { formatRelicDescription, getBottledCardDisplayName, getCopiesForNextLevel, getEquippedRelics, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState } from '../../engine/types';
import { getHeroArt, getHeroPortraitFocus } from '../artMap';
import { getRelicKeywords, type GlossaryEntry } from '../glossary';
import { BloodDropIcon, CardStackIcon, HeartIcon, HourglassSpeedIcon, LanternEyeIcon, MenuBarsIcon, RelicArtIcon, SoulFlameIcon, VolumeIcon } from './GameIcons';
import { rectFromElement, useHoverPreview } from './HoverPreview';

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
  const heroArt = getHeroArt(state.classId);
  const portraitFocus = getHeroPortraitFocus(state.classId);
  const hoverPreview = useHoverPreview();

  const hpPct = state.maxHp > 0 ? Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100)) : 0;
  const isLowHp = hpPct > 0 && hpPct <= 30;

  return (
    <header className="top-hud">
      {/* Left Wing: Sculpted Hero Portrait Medallion + Tapered Vitality & Souls Ribbon */}
      <div className="hud-hero-wing">
        <div className="hud-portrait-medallion" aria-hidden="true">
          <div className="hud-portrait-clip">
            <img
              src={heroArt}
              alt=""
              className="hud-portrait-img"
              style={{
                width: portraitFocus.w,
                transform: `translate(-${portraitFocus.x}, -${portraitFocus.y})`,
              }}
              draggable={false}
            />
          </div>
          <svg className="hud-portrait-frame" viewBox="0 0 48 48" aria-hidden="true">
            <polygon
              points="13,2 35,2 46,13 46,35 35,46 13,46 2,35 2,13"
              fill="none"
              stroke="url(#hudBronzeRim)"
              strokeWidth="2.4"
            />
            <polygon
              points="15,5 33,5 43,15 43,33 33,43 15,43 5,33 5,15"
              fill="none"
              stroke="rgba(255, 224, 158, 0.28)"
              strokeWidth="0.9"
            />
            <circle cx="24" cy="2.5" r="1.6" fill="#f2c97d" />
            <circle cx="24" cy="45.5" r="1.6" fill="#c99342" />
            <circle cx="2.5" cy="24" r="1.5" fill="#d9a552" />
            <circle cx="45.5" cy="24" r="1.5" fill="#d9a552" />
            <defs>
              <linearGradient id="hudBronzeRim" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f3cf86" />
                <stop offset="48%" stopColor="#a77434" />
                <stop offset="100%" stopColor="#5a3918" />
              </linearGradient>
            </defs>
          </svg>
          <span className="hud-level-seal" title={`Level ${state.level}`}>
            {state.level}
          </span>
        </div>

        <div className="hud-vital-ribbon">
          <div className="hud-vital-top">
            <span className="hud-name">
              {cls?.name}
              {state.ngPlus > 0 && <span className="hud-ng">NG+{state.ngPlus}</span>}
            </span>

            <span className="hud-souls-vessel" data-testid="hud-souls" title="Souls">
              <SoulFlameIcon size={16} style={{ color: '#5ae6dc' }} />
              <span className="hud-souls-num">{state.souls}</span>
            </span>

            {state.bloodstain && (
              <button
                type="button"
                className="hud-ghost-btn hud-bloodstain-inline"
                onMouseEnter={(e) =>
                  hoverPreview.show({
                    id: 'hud-bloodstain',
                    rect: rectFromElement(e.currentTarget),
                    items: [
                      {
                        kind: 'glossary',
                        entry: {
                          title: `Bloodstain (${state.bloodstain!.souls} Souls)`,
                          body: `Dropped at ${state.map.nodes[state.bloodstain!.nodeId]?.name ?? 'your death site'}. Reclaim them before dying again.`,
                          accent: '#ff7b7b',
                        },
                      },
                    ],
                  })
                }
                onMouseLeave={() => hoverPreview.hide('hud-bloodstain')}
                onClick={() =>
                  onInspect({
                    title: `Bloodstain (${state.bloodstain!.souls} Souls)`,
                    body: `Dropped at ${state.map.nodes[state.bloodstain!.nodeId]?.name ?? 'your death site'}. Win or return there to reclaim them before dying again!`,
                    accent: '#ff7b7b',
                  })
                }
                data-testid="hud-bloodstain"
              >
                <BloodDropIcon size={13} style={{ color: '#ff7474' }} />
                <span>{state.bloodstain.souls}</span>
              </button>
            )}
          </div>

          {/* Forged Souls-like Vitality Gauge */}
          <div
            className={`hud-hp-gauge ${isLowHp ? 'is-low-hp' : ''}`}
            data-testid="hud-hp"
            title={`Vitality: ${state.hp} / ${state.maxHp}`}
          >
            <span className="hud-hp-clasp" aria-hidden="true">
              <HeartIcon size={15} style={{ color: '#ff5d52' }} />
            </span>
            <div className="hud-hp-track">
              <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
              <div className="hud-hp-bevel" />
              <span className="hud-hp-text">
                {state.hp}/{state.maxHp}
              </span>
            </div>
            <span className="hud-hp-finial" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Center: Wrought-Iron Relic Rail (Unwrapped Graphical Relic Illustrations, NO circle borders!) */}
      <div
        className={`hud-relics ${equipped.length > 0 ? 'has-relics' : ''}`}
        aria-label="Equipped Relics"
      >
        {equipped.length > 0 && <span className="hud-relic-spine" aria-hidden="true" />}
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
          const bottledName = getBottledCardDisplayName(r, state, registry);
          const baseDesc = formatRelicDescription(def, r.copies, state);
          const desc = bottledName ? `${baseDesc} (Sealed: ${bottledName})` : baseDesc;
          const relicKeywords = getRelicKeywords(def, desc);
          const relicEntry: GlossaryEntry = {
            title: `${def.name} — ${levelNote}`,
            body: desc,
            accent: '#d9a441',
            relicId: def.id,
            keywords: relicKeywords,
          };
          return (
            <button
              type="button"
              key={r.defId}
              className={`relic-icon-btn ${isProc ? 'relic-proc-flash' : ''}`}
              title={`${def.name} — ${def.nonScalable ? 'Non-Scalable / Max Rank' : `Level ${lvl}`}`}
              onMouseEnter={(e) =>
                hoverPreview.show({
                  id: `hud-relic-${r.defId}`,
                  rect: rectFromElement(e.currentTarget),
                  items: [
                    { kind: 'glossary', entry: relicEntry },
                    ...relicKeywords.map((kw) => ({ kind: 'glossary' as const, entry: kw })),
                  ],
                })
              }
              onMouseLeave={() => hoverPreview.hide(`hud-relic-${r.defId}`)}
              onClick={() => {
                hoverPreview.hide(`hud-relic-${r.defId}`);
                onInspect(relicEntry);
              }}
              data-testid={`hud-relic-${r.defId}`}
            >
              <RelicArtIcon defId={r.defId} size={28} />
              {lvl > 1 && <span className="relic-lvl-num">{lvl}</span>}
            </button>
          );
        })}
      </div>

      {/* Right Wing: Forged Grimoire Deck Crest & Runic Cast-Iron Seals */}
      <div className="hud-utility-wing">
        {otaReadyVersion && (
          <button
            type="button"
            className="hud-rune-seal hud-ota-btn"
            onClick={onApplyOta}
            data-testid="btn-apply-ota"
            title={`Apply update v${otaReadyVersion}`}
          >
            ↻ v{otaReadyVersion}
          </button>
        )}

        <button
          type="button"
          className="hud-deck-crest"
          onClick={onOpenDeck}
          data-testid="btn-deck"
          title="View Deck"
        >
          <CardStackIcon size={19} accent="#f2cc84" />
          <span className="hud-deck-count">{state.deck.length}</span>
        </button>

        <span className="hud-wing-divider" aria-hidden="true" />

        <button
          type="button"
          className={`hud-rune-seal hud-mode-seal ${state.gameMode === 'dev' ? 'is-dev' : ''}`}
          onClick={onToggleGameMode}
          title="Toggle Mode: PROD (Fog of War, clean HUD) / DEV (full map & dev tools)"
          data-testid="btn-game-mode"
        >
          <LanternEyeIcon size={14} revealed={state.gameMode === 'dev'} />
          <span>{state.gameMode === 'dev' ? 'DEV' : 'PROD'}</span>
        </button>

        <button
          type="button"
          className={`hud-rune-seal ${fastMode ? 'is-active' : ''}`}
          onClick={onToggleFastMode}
          title="Toggle Animation Speed (1x / 2x)"
          data-testid="btn-speed"
        >
          <HourglassSpeedIcon size={14} fast={fastMode} />
          <span>{fastMode ? '2×' : '1×'}</span>
        </button>

        <button
          type="button"
          className={`hud-rune-seal is-icon-only ${muted ? 'is-muted' : ''}`}
          onClick={onToggleMute}
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          <VolumeIcon size={16} muted={muted} />
        </button>

        <button
          type="button"
          className="hud-rune-seal is-icon-only"
          onClick={onGoTitle}
          title="Main Menu"
        >
          <MenuBarsIcon size={16} />
        </button>
      </div>
    </header>
  );
}
