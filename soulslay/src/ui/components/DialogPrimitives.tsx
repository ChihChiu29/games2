import { useEffect, useId, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { CardDef, CardInstance } from '../../engine/types';
import { CardView } from './CardView';
import { SwordIcon } from './GameIcons';

/** Shared layered physical cut-cardstock backdrop for RitualButton & Sanctuary back tags */
export function CardstockPlaqueSvg({
  variant,
}: {
  variant: 'gold' | 'crimson' | 'ghost' | 'back';
}) {
  const uid = useId().replace(/:/g, '');
  const palette =
    variant === 'crimson'
      ? {
          rim0: '#e8a862',
          rim1: '#8f4c24',
          face0: '#6e2119',
          face1: '#3a110e',
          stitch: 'rgba(246, 198, 132, 0.42)',
          brad: '#dfad64',
          edgeOpacity: 0.96,
        }
      : variant === 'gold'
        ? {
            rim0: '#e2b268',
            rim1: '#7d562c',
            face0: '#35271d',
            face1: '#1d140f',
            stitch: 'rgba(236, 192, 114, 0.42)',
            brad: '#e2b268',
            edgeOpacity: 0.96,
          }
        : variant === 'back'
          ? {
              rim0: '#b8905a',
              rim1: '#5c4228',
              face0: '#271e18',
              face1: '#16110e',
              stitch: 'rgba(218, 178, 112, 0.34)',
              brad: '#cfa05c',
              edgeOpacity: 0.9,
            }
          : {
              rim0: '#8a7258',
              rim1: '#493a2c',
              face0: '#221c19',
              face1: '#14100f',
              stitch: 'rgba(188, 162, 126, 0.28)',
              brad: '#967c5c',
              edgeOpacity: 0.82,
            };

  if (variant === 'back') {
    return (
      <svg
        className="cardstock-btn-svg"
        viewBox="0 0 180 54"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`cb-rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.rim0} />
            <stop offset="100%" stopColor={palette.rim1} />
          </linearGradient>
          <linearGradient id={`cb-face-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.face0} />
            <stop offset="100%" stopColor={palette.face1} />
          </linearGradient>
        </defs>
        {/* Bottom thick corrugated cardboard depth edge */}
        <path
          d="M18 7 L175 7 L169 29 L175 51 L18 51 L4 29 Z"
          fill="#0c0807"
          opacity="0.72"
        />
        {/* Raw kraft cut rim */}
        <path
          d="M18 4 L175 4 L169 26 L175 48 L18 48 L4 26 Z"
          fill={`url(#cb-rim-${uid})`}
          opacity={palette.edgeOpacity}
        />
        {/* Matte charcoal cardstock face */}
        <path
          d="M20 7 L171 7 L165 26 L171 45 L20 45 L8 26 Z"
          fill={`url(#cb-face-${uid})`}
        />
        {/* Scored craft-paper dashed crease */}
        <path
          d="M23 11 L166 11 L161 26 L166 41 L23 41 L13 26 Z"
          fill="none"
          stroke={palette.stitch}
          strokeWidth="1.1"
          strokeDasharray="5 3"
        />
        <circle cx="155" cy="26" r="2.1" fill={palette.brad} stroke="#140c09" strokeWidth="0.9" />
      </svg>
    );
  }

  return (
    <svg
      className="cardstock-btn-svg"
      viewBox="0 0 240 58"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`cb-rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.rim0} />
          <stop offset="100%" stopColor={palette.rim1} />
        </linearGradient>
        <linearGradient id={`cb-face-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.face0} />
          <stop offset="100%" stopColor={palette.face1} />
        </linearGradient>
      </defs>
      {/* Thick corrugated paper depth shadow */}
      <path
        d="M16 7 L224 7 L237 31 L224 55 L16 55 L3 31 Z"
        fill="#0b0706"
        opacity="0.76"
      />
      {/* Raw kraft beveled cut edge */}
      <path
        d="M16 4 L224 4 L237 28 L224 52 L16 52 L3 28 Z"
        fill={`url(#cb-rim-${uid})`}
        opacity={palette.edgeOpacity}
      />
      {/* Matte dark cardstock face */}
      <path
        d="M18 7 L222 7 L233 28 L222 49 L18 49 L7 28 Z"
        fill={`url(#cb-face-${uid})`}
      />
      {/* Scored craft-paper dashed inner crease */}
      <path
        d="M22 11.5 L218 11.5 L227 28 L218 44.5 L22 44.5 L13 28 Z"
        fill="none"
        stroke={palette.stitch}
        strokeWidth="1.15"
        strokeDasharray="6 3"
      />
      {/* Left & right hammered brass paper brads */}
      <circle cx="21" cy="28" r="2.2" fill={palette.brad} stroke="#140c09" strokeWidth="0.9" />
      <circle cx="219" cy="28" r="2.2" fill={palette.brad} stroke="#140c09" strokeWidth="0.9" />
    </svg>
  );
}

export function SanctuaryHeader({
  title,
  icon,
  backLabel,
  onBack,
  backTestId,
  isHub = false,
}: {
  title: string;
  icon?: ReactNode;
  backLabel?: string;
  onBack?: () => void;
  backTestId?: string;
  isHub?: boolean;
}) {
  return (
    <div className={`bonfire-header ${isHub ? 'is-hub' : ''}`}>
      <div className="bonfire-header-left">
        {onBack && backLabel && (
          <button
            type="button"
            className="bonfire-back-btn"
            onClick={onBack}
            data-testid={backTestId}
          >
            <CardstockPlaqueSvg variant="back" />
            <span className="bonfire-back-inner">
              <span className="bonfire-back-arrow" aria-hidden="true">←</span>
              <span>{backLabel}</span>
            </span>
          </button>
        )}
      </div>

      <div className="bonfire-sanctuary-crest">
        <span className="bonfire-crest-rule" aria-hidden="true" />
        <h2 className="bonfire-title">
          {icon}
          {title}
        </h2>
        <span className="bonfire-crest-rule bonfire-crest-rule-r" aria-hidden="true" />
      </div>

      <div className="bonfire-header-right" />
    </div>
  );
}

export function RitualButton({
  children,
  onClick,
  disabled = false,
  variant = 'gold',
  flanked = false,
  testId,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'gold' | 'crimson' | 'ghost';
  flanked?: boolean;
  testId?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`ritual-cta-btn variant-${variant} ${flanked ? 'is-flanked' : ''} ${className}`.trim()}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      <CardstockPlaqueSvg variant={variant} />
      <span className="ritual-cta-inner">
        {flanked && <SwordIcon size={17} className="ritual-cta-sword" />}
        <span>{children}</span>
        {flanked && <SwordIcon size={17} className="ritual-cta-sword ritual-cta-sword-r" />}
      </span>
    </button>
  );
}

export function OverlayStage({
  onClose,
  modalOpen = false,
  dismissible = true,
  frameless = false,
  backdropClassName = '',
  stageClassName = '',
  testId,
  maxWidth,
  children,
}: {
  onClose?: () => void;
  modalOpen?: boolean;
  dismissible?: boolean;
  frameless?: boolean;
  backdropClassName?: string;
  stageClassName?: string;
  testId?: string;
  maxWidth?: number;
  children: ReactNode;
}) {
  useEffect(() => {
    if (modalOpen || !dismissible || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, modalOpen, dismissible]);

  return (
    <div
      className={`combat-choice-stage centered ${backdropClassName}`.trim()}
      onClick={dismissible && onClose ? onClose : undefined}
      data-testid={frameless ? testId : undefined}
    >
      {frameless ? (
        children
      ) : (
        <div
          className={`forge-ritual-stage ${stageClassName}`.trim()}
          style={maxWidth ? { maxWidth, width: '92%' } : undefined}
          onClick={(e) => e.stopPropagation()}
          data-testid={testId}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export type MedallionTone = 'gold' | 'crimson' | 'emerald' | 'spectral';

/**
 * Unified borderless dark-fantasy offering/pedestal medallion.
 * Shared across EventScreen shrine offerings and ShopScreen relic/service pedestals.
 */
export function OfferingMedallion({
  artSrc,
  artNode,
  title,
  subtitle,
  effectLabel,
  effectTone = 'gold',
  description,
  price,
  affordable = true,
  soldLabel,
  tone = 'gold',
  disabled = false,
  hasPreview = false,
  className = '',
  testId,
  onClick,
  onMouseEnter,
  onMouseLeave,
}: {
  artSrc?: string;
  artNode?: ReactNode;
  title: string;
  subtitle?: string;
  effectLabel?: string;
  effectTone?: 'gold' | 'crimson' | 'emerald' | 'spectral';
  description?: string;
  price?: number;
  affordable?: boolean;
  soldLabel?: string;
  tone?: MedallionTone;
  disabled?: boolean;
  hasPreview?: boolean;
  className?: string;
  testId?: string;
  onClick?: () => void;
  onMouseEnter?: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  onMouseLeave?: () => void;
}) {
  const isSold = Boolean(soldLabel);
  return (
    <button
      type="button"
      className={`event-shrine-offering offering-medallion tone-${tone} ${hasPreview ? 'has-preview' : ''} ${isSold ? 'is-sold' : ''} ${!disabled && !isSold ? 'can-act' : 'is-locked'} ${className}`.trim()}
      disabled={disabled || isSold}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      data-testid={testId}
    >
      <span className="event-shrine-crest">
        <span className="event-shrine-rays" aria-hidden="true" />
        <span className="event-shrine-halo" aria-hidden="true" />
        {artNode ?? (
          artSrc && (
            <img
              src={artSrc}
              alt=""
              className="event-shrine-art"
              draggable={false}
            />
          )
        )}
        {soldLabel && <span className="medallion-wax-stamp">{soldLabel}</span>}
      </span>
      <span className="event-shrine-label">{title}</span>
      {subtitle && <span className="medallion-subtitle">{subtitle}</span>}
      {effectLabel && (
        <span className={`event-shrine-effect tone-${effectTone}`}>
          {effectLabel}
        </span>
      )}
      {description && <span className="event-shrine-desc">{description}</span>}
      {price !== undefined && !isSold && (
        <span className={`medallion-price ${affordable ? '' : 'too-costly'}`}>
          ✦ {price}
        </span>
      )}
    </button>
  );
}

/**
 * Unified dark-fantasy floating whisper toast banner.
 */
export function WhisperToast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div
      className="toast-banner"
      role="status"
      aria-live="polite"
      data-testid="toast-banner"
      onClick={onDismiss}
    >
      {message}
    </div>
  );
}

export function CardConfirmRitual({
  heading,
  card,
  def,
  upgradedPreview,
  confirmLabel,
  confirmVariant = 'gold',
  cancelLabel = 'Cancel',
  modalOpen = false,
  testId,
  confirmTestId,
  onConfirm,
  onCancel,
}: {
  heading: string;
  card: CardInstance;
  def: CardDef;
  upgradedPreview?: CardInstance;
  confirmLabel: string;
  confirmVariant?: 'gold' | 'crimson';
  cancelLabel?: string;
  modalOpen?: boolean;
  testId?: string;
  confirmTestId?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <OverlayStage onClose={onCancel} modalOpen={modalOpen} testId={testId}>
      <div className="forge-ritual-heading">{heading}</div>
      <div className="forge-ritual-cards">
        <CardView card={card} def={def} />
        {upgradedPreview && (
          <>
            <svg
              width="52"
              height="32"
              viewBox="0 0 52 32"
              fill="none"
              aria-hidden="true"
              className="forge-molten-arrow"
            >
              <path
                d="M4 16 H40 M28 5 L44 16 L28 27"
                stroke="#f2c14e"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <CardView card={upgradedPreview} def={def} />
          </>
        )}
      </div>
      <div className="forge-ritual-actions">
        <RitualButton
          variant={confirmVariant}
          onClick={onConfirm}
          testId={confirmTestId}
        >
          {confirmLabel}
        </RitualButton>
        <RitualButton variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </RitualButton>
      </div>
    </OverlayStage>
  );
}
