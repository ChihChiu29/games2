import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme } from '../../theme';

export type ProgressBarVariant = 'goal' | 'rail' | 'compact';

interface ProgressBarProps {
  /** Normalized progress in [0, 1] (values outside are clamped). */
  progress: number;
  variant?: ProgressBarVariant;
  /** Override fill color (defaults to COLORS.gold for goal, COLORS.coral for compact/rail). */
  fillColor?: string;
  /** Minimum visible fill percentage when > 0 or always (e.g. 3 for goal bar, 5 for runner rail). */
  minPct?: number;
  /** Override bar height. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Unified theme-aware progress bar primitive.
 * - Warm Glass: frosted pill track with crisp white specular border & stride dot.
 * - Classic: warm cream rounded bar with clean border.
 * - Paper Journal ('sketch'): matte notebook-ruled track with flatter corners & ink tick.
 */
export function ProgressBar({
  progress,
  variant = 'goal',
  fillColor,
  minPct,
  height,
  style,
}: ProgressBarProps) {
  const theme = getUiTheme();
  const isGlass = theme === 'glass';
  const isSketch = theme === 'sketch';

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const floorPct = minPct ?? (variant === 'rail' ? 5 : variant === 'goal' ? 3 : 0);
  const pct = clamped <= 0 && floorPct === 0 ? 0 : Math.min(100, Math.max(floorPct, Math.round(clamped * 100)));

  if (variant === 'rail') {
    const h = height ?? (isSketch ? 10 : 10);
    const radius = isSketch ? 3 : isGlass ? 99 : 8;
    const trackBg = isSketch
      ? '#EFE5D1'
      : isGlass
        ? 'rgba(226, 212, 198, 0.55)'
        : '#EFE3D4';
    const trackBorder = isSketch
      ? '#B9A489'
      : isGlass
        ? 'rgba(255, 255, 255, 0.85)'
        : '#D7BEA2';
    const color = fillColor ?? COLORS.coral;

    return (
      <View
        style={[
          {
            height: h,
            borderRadius: radius,
            backgroundColor: trackBg,
            borderWidth: 1,
            borderColor: trackBorder,
            overflow: 'hidden',
            justifyContent: 'center',
          },
          style,
        ]}
      >
        <View
          style={{
            height: '100%',
            width: `${pct}%`,
            backgroundColor: color,
            opacity: isSketch ? 0.88 : 1,
            borderRadius: Math.max(2, radius - 1),
            paddingRight: isSketch ? 1.5 : 2,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          {isSketch ? (
            /* Matte sepia-ink stride tick on Paper Journal ruler */
            <View
              style={{
                width: 2.5,
                height: h - 2,
                borderRadius: 1,
                backgroundColor: 'rgba(62, 47, 38, 0.62)',
              }}
            />
          ) : (
            /* Glossy specular dot at the runner's exact stride point */
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: isGlass ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 253, 248, 0.82)',
              }}
            />
          )}
        </View>
        {isSketch && (
          /* Subtle bullet-journal ruler ticks at 25%, 50%, 75% */
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
            <View style={{ position: 'absolute', left: '25%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.22)' }} />
            <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.28)' }} />
            <View style={{ position: 'absolute', left: '75%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.22)' }} />
          </View>
        )}
      </View>
    );
  }

  // 'goal' or 'compact' bar
  const isGoal = variant === 'goal';
  const h = height ?? (isGoal ? 16 : 13);
  const radius = isSketch ? 4 : isGoal ? 10 : 9;
  const trackBg = isSketch
    ? '#EFE5D1'
    : isGlass
      ? (isGoal ? 'rgba(243, 229, 204, 0.78)' : COLORS.track)
      : (isGoal ? '#F3E5CC' : COLORS.track);
  const trackBorder = isSketch
    ? '#B9A489'
    : isGlass
      ? (isGoal ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.78)')
      : (isGoal ? '#E5CFA8' : '#E2D2BF');
  const color = fillColor ?? (isGoal ? COLORS.gold : COLORS.coral);

  return (
    <View
      style={[
        {
          height: h,
          borderRadius: radius,
          backgroundColor: trackBg,
          borderWidth: 1,
          borderColor: trackBorder,
          overflow: 'hidden',
          justifyContent: 'center',
          marginTop: 8,
        },
        style,
      ]}
    >
      <View
        style={{
          height: Math.max(2, h - 2),
          width: `${pct}%`,
          backgroundColor: color,
          opacity: isSketch ? 0.86 : 1,
          borderRadius: Math.max(2, radius - 1),
          borderRightWidth: isSketch && pct > 0 && pct < 100 ? 1.5 : 0,
          borderRightColor: 'rgba(62, 47, 38, 0.42)',
        }}
      />
      {isSketch && (
        /* Habit-tracker ruler tick marks at 25%, 50%, 75% */
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          <View style={{ position: 'absolute', left: '25%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.20)' }} />
          <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.26)' }} />
          <View style={{ position: 'absolute', left: '75%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(110, 86, 64, 0.20)' }} />
        </View>
      )}
    </View>
  );
}
