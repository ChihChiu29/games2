import { useEffect, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { CardDef, CardInstance } from '../../engine/types';
import { CardView } from './CardView';
import { SwordIcon } from './GameIcons';

/** Shared physical layered cardboard backdrop for RitualButton & Sanctuary back tags */
export function CardstockPlaqueSvg({
  variant,
}: {
  variant: 'gold' | 'crimson' | 'ghost' | 'back';
}) {
  const texUrl =
    variant === 'back'
      ? 'url("./art/ui/ui_back_bookmark.webp")'
      : 'url("./art/ui/ui_btn_cardstock_9slice.webp")';

  return (
    <span
      className={`cardstock-plate plate-${variant}`}
      style={{ borderImageSource: texUrl }}
      aria-hidden="true"
    />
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
          className={`forge-ritual-stage folio-framed ${stageClassName}`.trim()}
          style={{
            ...(maxWidth ? { maxWidth, width: '92%' } : undefined),
            borderImageSource: 'url("./art/ui/ui_dialog_folio.webp")',
          }}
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
