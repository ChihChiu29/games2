import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme } from '../../theme';
import { NativeGradient } from './NativeVisuals';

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
    const h = height ?? (isSketch ? 11 : 10);
    const radius = isSketch ? 6 : isGlass ? 99 : 8;
    const trackBg = isSketch
      ? '#FFFFFF'
      : isGlass
        ? 'rgba(226, 212, 198, 0.55)'
        : '#EFE3D4';
    const trackBorder = isSketch
      ? '#483D6B'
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
            borderWidth: isSketch ? 1.75 : 1,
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
            backgroundColor: isSketch ? 'transparent' : color,
            borderRadius: Math.max(2, radius - 2),
            paddingRight: isSketch ? 1.5 : 2,
            alignItems: 'flex-end',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {isSketch && (
            <NativeGradient
              colors={fillColor ? [fillColor, '#FDE97A'] : ['#FF9EBB', '#FDE97A', '#6EE0B8']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isSketch ? (
            <View
              style={{
                width: 2.5,
                height: h - 3,
                borderRadius: 1,
                backgroundColor: '#483D6B',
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
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
            <View style={{ position: 'absolute', left: '25%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.24)' }} />
            <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.30)' }} />
            <View style={{ position: 'absolute', left: '75%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.24)' }} />
          </View>
        )}
      </View>
    );
  }

  // 'goal' or 'compact' bar
  const isGoal = variant === 'goal';
  const h = height ?? (isGoal ? 16 : 13);
  const radius = isSketch ? 7 : isGoal ? 10 : 9;
  const trackBg = isSketch
    ? '#FFFFFF'
    : isGlass
      ? (isGoal ? 'rgba(243, 229, 204, 0.78)' : COLORS.track)
      : (isGoal ? '#F3E5CC' : COLORS.track);
  const trackBorder = isSketch
    ? '#483D6B'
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
          borderWidth: isSketch ? 2 : 1,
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
          height: Math.max(2, h - (isSketch ? 4 : 2)),
          width: `${pct}%`,
          backgroundColor: isSketch ? 'transparent' : color,
          borderRadius: Math.max(2, radius - 2),
          borderRightWidth: isSketch && pct > 0 && pct < 100 ? 1.75 : 0,
          borderRightColor: '#483D6B',
          overflow: 'hidden',
        }}
      >
        {isSketch && (
          <NativeGradient
            colors={isGoal ? ['#FF9EBB', '#FDE97A', '#6EE0B8'] : [color, '#FDE97A']}
            angle={90}
            noiseAlpha={0.08}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
      {isSketch && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          <View style={{ position: 'absolute', left: '25%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.22)' }} />
          <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.28)' }} />
          <View style={{ position: 'absolute', left: '75%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(72, 61, 107, 0.22)' }} />
        </View>
      )}
    </View>
  );
}
