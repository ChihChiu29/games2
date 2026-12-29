import { useEffect, useId, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { StatusId } from '../../engine/types';
import { STANCE_GLOSSARY, STATUS_GLOSSARY, type GlossaryEntry } from '../glossary';
import { OstySkullShieldIcon, StatusSigilIcon } from './GameIcons';
import { rectFromElement, useHoverPreview } from './HoverPreview';

const DEBUFF_STATUSES = new Set<string>([
  'vulnerable',
  'weak',
  'frail',
  'poison',
  'doom',
  'constricted',
  'entangled',
  'no_draw',
  'hex',
  'confused',
  'wraith_drain',
  'choked',
  'mark',
  'lock_on',
  'corpse_explosion',
  'shackled',
  'bias',
  'fasting',
  'no_block',
  'draw_reduction',
]);

/* ═══════════════════════════════════════════════════════════════════════════
   1. FORGED WAR-PLAQUE END TURN BUTTON
   ═══════════════════════════════════════════════════════════════════════════ */

interface EndTurnPlaqueProps {
  ready: boolean;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}

export function EndTurnPlaque({ ready, busy, disabled, onClick }: EndTurnPlaqueProps) {
  const uid = useId().replace(/:/g, '');
  const stateCls = busy ? 'is-busy' : ready ? 'end-turn-ready' : '';

  return (
    <button
      type="button"
      className={`end-turn-btn end-turn-plaque ${stateCls}`}
      disabled={disabled}
      onClick={onClick}
      data-testid="btn-end-turn"
    >
      <svg
        className="end-turn-plaque-svg"
        viewBox="0 0 184 54"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`et-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            {ready ? (
              <>
                <stop offset="0%" stopColor="#9c4214" />
                <stop offset="48%" stopColor="#5c210b" />
                <stop offset="100%" stopColor="#2c1007" />
              </>
            ) : busy ? (
              <>
                <stop offset="0%" stopColor="#282428" />
                <stop offset="100%" stopColor="#141114" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#3c2d20" />
                <stop offset="52%" stopColor="#231912" />
                <stop offset="100%" stopColor="#150f0b" />
              </>
            )}
          </linearGradient>
          <linearGradient id={`et-rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
            {ready ? (
              <>
                <stop offset="0%" stopColor="#ffe599" />
                <stop offset="50%" stopColor="#e59c38" />
                <stop offset="100%" stopColor="#a65b1c" />
              </>
            ) : busy ? (
              <>
                <stop offset="0%" stopColor="#6c656c" />
                <stop offset="100%" stopColor="#3c373c" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#d4b072" />
                <stop offset="50%" stopColor="#8d6b3b" />
                <stop offset="100%" stopColor="#523a1e" />
              </>
            )}
          </linearGradient>
        </defs>

        {/* Outer forged notched iron-and-brass body */}
        <path
          d="M 14 3 L 170 3 L 181 27 L 170 51 L 14 51 L 3 27 Z"
          fill={`url(#et-bg-${uid})`}
          stroke={`url(#et-rim-${uid})`}
          strokeWidth="2.2"
        />
        {/* Inner engraved filigree frame */}
        <path
          d="M 17.5 7.5 L 166.5 7.5 L 175.5 27 L 166.5 46.5 L 17.5 46.5 L 8.5 27 Z"
          fill="none"
          stroke={ready ? 'rgba(255, 224, 140, 0.45)' : 'rgba(196, 158, 96, 0.24)'}
          strokeWidth="1"
        />
        {/* Top metallic bevel sheen */}
        <path
          d="M 19 8.5 L 165 8.5"
          stroke={ready ? 'rgba(255, 236, 178, 0.5)' : 'rgba(255, 236, 198, 0.16)'}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        {/* Four brass corner rivets */}
        <circle cx="20" cy="12" r="1.8" fill={`url(#et-rim-${uid})`} />
        <circle cx="164" cy="12" r="1.8" fill={`url(#et-rim-${uid})`} />
        <circle cx="20" cy="42" r="1.8" fill={`url(#et-rim-${uid})`} />
        <circle cx="164" cy="42" r="1.8" fill={`url(#et-rim-${uid})`} />
        {/* Side finial diamonds */}
        <polygon points="8.5,27 12.5,23.5 16.5,27 12.5,30.5" fill={`url(#et-rim-${uid})`} />
        <polygon points="167.5,27 171.5,23.5 175.5,27 171.5,30.5" fill={`url(#et-rim-${uid})`} />
      </svg>

      <span className="end-turn-plaque-content">
        <svg
          className={`end-turn-emblem ${busy ? 'spinning' : ''}`}
          viewBox="0 0 20 20"
          width="16"
          height="16"
          aria-hidden="true"
        >
          {/* Hourglass / Turn-Bell sigil */}
          <path
            d="M5 2.5 H15 M5 17.5 H15 M6.5 2.5 C6.5 6.8 10 8.6 10 10 C10 11.4 6.5 13.2 6.5 17.5 M13.5 2.5 C13.5 6.8 10 8.6 10 10 C10 11.4 13.5 13.2 13.5 17.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.2 15.8 L10 12.6 L11.8 15.8 Z"
            fill="currentColor"
            opacity={busy ? 0.45 : 0.9}
          />
        </svg>
        <span className="end-turn-label">{busy ? 'Enemy Turn' : 'End Turn'}</span>
      </span>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. SOULSBORNE ORNATE HEALTH GAUGE (FORGED IRON + KITE-SHIELD CREST)
   ═══════════════════════════════════════════════════════════════════════════ */

interface HealthGaugeProps {
  hp: number;
  maxHp: number;
  block: number;
  boneArmor?: number;
  safeHpPct?: number;
  dangerSlicePct?: number;
  isHero?: boolean;
}

export function HealthGauge({
  hp,
  maxHp,
  block,
  boneArmor = 0,
  safeHpPct = 0,
  dangerSlicePct = 0,
  isHero = false,
}: HealthGaugeProps) {
  const uid = useId().replace(/:/g, '');
  const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const armored = block > 0 || boneArmor > 0;
  const isLowHp = hp > 0 && hpPct <= 30;
  const rimLight = armored ? '#bfe6ff' : isHero ? '#f3cf86' : '#c89e64';
  const rimMid = armored ? '#5aa4de' : isHero ? '#a77434' : '#7b5a34';
  const rimDark = armored ? '#1e4266' : isHero ? '#4a2e12' : '#352212';

  return (
    <div
      className={`hp-bar-wrap hp-gauge-ornate ${isHero ? 'is-hero' : 'is-enemy'} ${armored ? 'armored' : ''} ${isLowHp ? 'is-low-hp' : ''}`}
    >
      {/* Sculpted Left Spear Finial (or Forged Kite-Shield Crest when Block > 0) */}
      {block > 0 ? (
        <span
          className="hp-shield-stamp hp-shield-crest"
          data-testid={isHero ? 'hero-block-stamp' : undefined}
        >
          <svg viewBox="0 0 30 32" width="28" height="30" aria-hidden="true">
            <defs>
              <linearGradient id={`sh-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#72c4ff" />
                <stop offset="48%" stopColor="#26649c" />
                <stop offset="100%" stopColor="#0f2842" />
              </linearGradient>
              <linearGradient id={`sh-rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e6f6ff" />
                <stop offset="55%" stopColor="#7ebce8" />
                <stop offset="100%" stopColor="#2e587c" />
              </linearGradient>
            </defs>
            <path
              d="M15 1.5 L27 5.5 V15 C27 22.5 21.8 27.4 15 30.5 C8.2 27.4 3 22.5 3 15 V5.5 Z"
              fill={`url(#sh-bg-${uid})`}
              stroke={`url(#sh-rim-${uid})`}
              strokeWidth="2.1"
            />
            <path
              d="M15 4.4 L24 7.5 V14.8 C24 20.6 19.9 24.5 15 27 C10.1 24.5 6 20.6 6 14.8 V7.5 Z"
              fill="none"
              stroke="rgba(226, 246, 255, 0.38)"
              strokeWidth="1"
            />
            <circle cx="15" cy="4.2" r="1.2" fill="#eef9ff" />
          </svg>
          <span className="hp-shield-num">{block}</span>
        </span>
      ) : (
        <svg className="hp-finial hp-finial-left" viewBox="0 0 18 24" width="16" height="22" aria-hidden="true">
          <defs>
            <linearGradient id={`fl-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={rimLight} />
              <stop offset="55%" stopColor={rimMid} />
              <stop offset="100%" stopColor={rimDark} />
            </linearGradient>
          </defs>
          <path d="M17 3 L8 7 L1 12 L8 17 L17 21 L13 12 Z" fill={`url(#fl-${uid})`} stroke="#140b06" strokeWidth="1.1" />
          <polygon points="5,12 9.5,9.5 12.5,12 9.5,14.5" fill="#fff0c6" opacity="0.85" />
        </svg>
      )}

      {/* Main Sculpted Gothic Blade-Trough */}
      <div className={`hp-bar-track ${armored ? 'hp-bar-armored' : ''}`}>
        <div className="hp-bar-trail" style={{ width: `${hpPct}%` }} />
        <div className="hp-bar-fill" style={{ width: `${hpPct}%` }} />
        {dangerSlicePct > 0 && (
          <div
            className="hp-bar-danger-slice"
            style={{ left: `${safeHpPct}%`, width: `${dangerSlicePct}%` }}
            data-testid="hp-danger-slice"
          />
        )}
        <div className="hp-bar-ticks" aria-hidden="true" />
        <div className="hp-bar-bevel" aria-hidden="true" />

        {/* Full-width Forged Gothic Filigree Frame Overlay */}
        <svg
          className="hp-bar-frame-svg"
          viewBox="0 0 200 22"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`hp-rim-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={rimLight} />
              <stop offset="52%" stopColor={rimMid} />
              <stop offset="100%" stopColor={rimDark} />
            </linearGradient>
          </defs>
          <polygon
            points="7,1.5 193,1.5 199,11 193,20.5 7,20.5 1,11"
            fill="none"
            stroke={`url(#hp-rim-${uid})`}
            strokeWidth="2.1"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="12"
            y1="3.4"
            x2="188"
            y2="3.4"
            stroke="rgba(255, 240, 200, 0.28)"
            strokeWidth="0.9"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* Center-top Gothic Crown Notch */}
        <span className="hp-bar-crown" aria-hidden="true" />

        <span className="hp-bar-text">
          {isHero ? `${hp} / ${maxHp}` : `${hp}/${maxHp}`}
        </span>
      </div>

      {/* Sculpted Right Spear Finial (or Osty Bone Armor Crest) */}
      {boneArmor > 0 ? (
        <span
          className="hp-shield-stamp hp-bone-stamp hp-bone-crest"
          title="Osty Companion HP"
          data-testid={isHero ? 'hero-bone-stamp' : undefined}
        >
          <OstySkullShieldIcon size={25} />
          <span className="hp-shield-num">{boneArmor}</span>
        </span>
      ) : (
        <svg className="hp-finial hp-finial-right" viewBox="0 0 18 24" width="16" height="22" aria-hidden="true">
          <defs>
            <linearGradient id={`fr-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={rimLight} />
              <stop offset="55%" stopColor={rimMid} />
              <stop offset="100%" stopColor={rimDark} />
            </linearGradient>
          </defs>
          <path d="M1 3 L10 7 L17 12 L10 17 L1 21 L5 12 Z" fill={`url(#fr-${uid})`} stroke="#140b06" strokeWidth="1.1" />
          <polygon points="13,12 8.5,9.5 5.5,12 8.5,14.5" fill="#fff0c6" opacity="0.85" />
        </svg>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. ENGRAVED STATUS MEDALLIONS WITH SHARED HOVER PREVIEW
   ═══════════════════════════════════════════════════════════════════════════ */

interface StatusMedallionButtonProps {
  statusKey: string;
  sigil: string;
  count?: number;
  label?: string;
  entry: GlossaryEntry;
  tone: 'buff' | 'debuff' | 'stance';
  onInspect: (entry: GlossaryEntry) => void;
}

function StatusMedallionButton({
  statusKey,
  sigil,
  count,
  label,
  entry,
  tone,
  onInspect,
}: StatusMedallionButtonProps) {
  const hoverPreview = useHoverPreview();
  const hoverId = useId();
  const accent = entry.accent ?? (tone === 'debuff' ? '#e57373' : '#f2c14e');

  useEffect(() => {
    return () => {
      hoverPreview.hide(hoverId);
    };
  }, [hoverId, hoverPreview]);

  const handleMouseEnter = (e: ReactMouseEvent<HTMLButtonElement>) => {
    hoverPreview.show({
      id: hoverId,
      rect: rectFromElement(e.currentTarget),
      items: [{ kind: 'glossary', entry }],
    });
  };

  const handleMouseLeave = () => {
    hoverPreview.hide(hoverId);
  };

  const uid = hoverId.replace(/:/g, '');

  return (
    <button
      type="button"
      className={`status-medallion tone-${tone} ${label ? 'is-stance' : ''}`}
      style={{ '--medallion-accent': accent } as React.CSSProperties}
      data-status={statusKey}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={(e) => {
        e.stopPropagation();
        hoverPreview.hide(hoverId);
        onInspect(entry);
      }}
    >
      {/* Sculpted Silhouette-Distinct SVG Frame: Heraldic Diamond (Buff) vs Thorny Hex Seal (Debuff) vs Spear Ribbon (Stance) */}
      {tone === 'buff' && (
        <svg className="status-medallion-frame" viewBox="0 0 34 34" aria-hidden="true">
          <defs>
            <radialGradient id={`sm-b-${uid}`} cx="38%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#3c2c20" />
              <stop offset="68%" stopColor="#1b130e" />
              <stop offset="100%" stopColor="#0d0907" />
            </radialGradient>
          </defs>
          <polygon
            points="17,1.6 32.4,17 17,32.4 1.6,17"
            fill={`url(#sm-b-${uid})`}
            stroke={accent}
            strokeWidth="1.7"
          />
          <polygon
            points="17,4.8 29.2,17 17,29.2 4.8,17"
            fill="none"
            stroke="rgba(255, 236, 194, 0.28)"
            strokeWidth="0.9"
          />
          <circle cx="17" cy="2.2" r="1.4" fill="#ffe8b0" />
        </svg>
      )}
      {tone === 'debuff' && (
        <svg className="status-medallion-frame" viewBox="0 0 34 34" aria-hidden="true">
          <defs>
            <radialGradient id={`sm-d-${uid}`} cx="38%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#3f1920" />
              <stop offset="68%" stopColor="#1c0a0e" />
              <stop offset="100%" stopColor="#0c0507" />
            </radialGradient>
          </defs>
          <polygon
            points="17,1.4 22.5,5.2 29.6,5.8 29,13 32.6,17 29,21 29.6,28.2 22.5,28.8 17,32.6 11.5,28.8 4.4,28.2 5,21 1.4,17 5,13 4.4,5.8 11.5,5.2"
            fill={`url(#sm-d-${uid})`}
            stroke={accent}
            strokeWidth="1.5"
          />
        </svg>
      )}

      <span className="status-medallion-sigil" aria-hidden="true">
        <StatusSigilIcon status={sigil} size={label ? 14 : 15} />
      </span>
      {label ? (
        <span className="status-medallion-label">{label}</span>
      ) : (
        <span key={`${statusKey}-${count}`} className="status-medallion-count">
          {count}
        </span>
      )}
    </button>
  );
}

interface StatusMedallionRowProps {
  stance?: string;
  statuses: Partial<Record<StatusId, number>>;
  leading?: ReactNode;
  onInspect: (entry: GlossaryEntry) => void;
}

export function StatusMedallionRow({
  stance,
  statuses,
  leading,
  onInspect,
}: StatusMedallionRowProps) {
  const entries = Object.entries(statuses).filter(([, v]) => v !== undefined && v !== 0);
  const activeStance =
    stance && stance !== 'none'
      ? (stance as Exclude<keyof typeof STANCE_GLOSSARY, never>)
      : null;

  return (
    <div className="status-row">
      {leading}
      {activeStance && STANCE_GLOSSARY[activeStance] && (
        <StatusMedallionButton
          statusKey={`stance_${activeStance}`}
          sigil={activeStance}
          label={activeStance.toUpperCase()}
          entry={STANCE_GLOSSARY[activeStance]}
          tone="stance"
          onInspect={onInspect}
        />
      )}
      {entries.map(([k, v]) => {
        const sid = k as StatusId;
        const info = STATUS_GLOSSARY[sid];
        const tone = DEBUFF_STATUSES.has(k) ? 'debuff' : 'buff';
        const entry: GlossaryEntry = info
          ? {
              title: `${info.title} (${v})`,
              body: info.body,
              accent: info.accent,
              sigilKey: sid,
            }
          : {
              title: `${k} (${v})`,
              body: 'Active combat status.',
              sigilKey: sid,
            };
        return (
          <StatusMedallionButton
            key={k}
            statusKey={k}
            sigil={sid}
            count={v}
            entry={entry}
            tone={tone}
            onInspect={onInspect}
          />
        );
      })}
    </div>
  );
}
