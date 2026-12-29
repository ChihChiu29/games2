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
  const isCelestial = theme === 'celestial';
  const isPixel = theme === 'pixel';

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const floorPct = minPct ?? (variant === 'rail' ? 5 : variant === 'goal' ? 3 : 0);
  const pct = clamped <= 0 && floorPct === 0 ? 0 : Math.min(100, Math.max(floorPct, Math.round(clamped * 100)));

  if (variant === 'rail') {
    const h = height ?? (isPixel ? 12 : isSketch ? 11 : 10);
    const radius = isPixel ? 2 : isSketch ? 6 : isGlass || isCelestial ? 99 : 8;
    const trackBg = isPixel
      ? '#2B3047'
      : isCelestial
        ? 'rgba(10, 14, 36, 0.84)'
        : isSketch
          ? '#FFFFFF'
          : isGlass
            ? 'rgba(226, 212, 198, 0.55)'
            : '#EFE3D4';
    const trackBorder = isPixel
      ? '#222639'
      : isCelestial
        ? 'rgba(240, 204, 118, 0.52)'
        : isSketch
          ? '#483D6B'
          : isGlass
            ? 'rgba(255, 255, 255, 0.85)'
            : '#D7BEA2';
    const color = fillColor ?? COLORS.coral;
    const useGradient = isSketch || isCelestial || isPixel;

    return (
      <View
        style={[
          {
            height: h,
            borderRadius: radius,
            backgroundColor: trackBg,
            borderWidth: isPixel ? 2 : isSketch ? 1.75 : 1,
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
            backgroundColor: useGradient ? 'transparent' : color,
            borderRadius: isPixel ? 0 : Math.max(2, radius - 2),
            paddingRight: isSketch || isPixel ? 1.5 : 2,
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
          {isCelestial && (
            <NativeGradient
              colors={fillColor ? ['#7C5CFF', fillColor, '#FFE6A3'] : ['#7C5CFF', '#5AE6C4', '#FFD770']}
              angle={90}
              noiseAlpha={0.06}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isPixel && (
            <>
              <NativeGradient
                colors={fillColor ? [fillColor, '#F7C948'] : ['#E84A5F', '#F79D48', '#F7C948']}
                angle={90}
                style={StyleSheet.absoluteFill}
              />
              {/* Crisp 16-bit top highlight pixel stripe */}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 2,
                  backgroundColor: 'rgba(255, 255, 255, 0.45)',
                }}
              />
            </>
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
          ) : isPixel ? (
            <View
              style={{
                width: 3,
                height: h - 2,
                backgroundColor: '#FFF7CC',
              }}
            />
          ) : (
            /* Glossy specular orb at the runner's exact stride point */
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: isCelestial
                  ? '#FFF7D6'
                  : isGlass
                    ? 'rgba(255, 255, 255, 0.85)'
                    : 'rgba(255, 253, 248, 0.82)',
              }}
            />
          )}
        </View>
        {(isSketch || isPixel) && (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
            {(isPixel ? ['10%', '20%', '30%', '40%', '50%', '60%', '70%', '80%', '90%'] : ['25%', '50%', '75%']).map(
              pos => (
                <View
                  key={pos}
                  style={{
                    position: 'absolute',
                    left: pos as any,
                    top: 0,
                    bottom: 0,
                    width: isPixel ? 1.5 : 1,
                    backgroundColor: isPixel ? 'rgba(34, 38, 57, 0.55)' : 'rgba(72, 61, 107, 0.26)',
                  }}
                />
              ),
            )}
          </View>
        )}
      </View>
    );
  }

  // 'goal' or 'compact' bar
  const isGoal = variant === 'goal';
  const h = height ?? (isPixel ? (isGoal ? 18 : 14) : isGoal ? 16 : 13);
  const radius = isPixel ? 2 : isSketch ? 7 : isGoal ? 10 : 9;
  const trackBg = isPixel
    ? '#2B3047'
    : isCelestial
      ? 'rgba(10, 14, 36, 0.86)'
      : isSketch
        ? '#FFFFFF'
        : isGlass
          ? (isGoal ? 'rgba(243, 229, 204, 0.78)' : COLORS.track)
          : (isGoal ? '#F3E5CC' : COLORS.track);
  const trackBorder = isPixel
    ? '#222639'
    : isCelestial
      ? 'rgba(240, 204, 118, 0.55)'
      : isSketch
        ? '#483D6B'
        : isGlass
          ? (isGoal ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.78)')
          : (isGoal ? '#E5CFA8' : '#E2D2BF');
  const color = fillColor ?? (isGoal ? COLORS.gold : COLORS.coral);
  const useGradient = isSketch || isCelestial || isPixel;

  return (
    <View
      style={[
        {
          height: h,
          borderRadius: radius,
          backgroundColor: trackBg,
          borderWidth: isPixel || isSketch ? 2 : 1,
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
          height: Math.max(2, h - (isPixel || isSketch ? 4 : 2)),
          width: `${pct}%`,
          backgroundColor: useGradient ? 'transparent' : color,
          borderRadius: isPixel ? 0 : Math.max(2, radius - 2),
          borderRightWidth: (isSketch || isPixel) && pct > 0 && pct < 100 ? 1.75 : 0,
          borderRightColor: isPixel ? '#222639' : '#483D6B',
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
        {isCelestial && (
          <NativeGradient
            colors={isGoal ? ['#7C5CFF', '#5AE6C4', '#FFD770'] : ['#B983FF', '#FFD770']}
            angle={90}
            noiseAlpha={0.06}
            style={StyleSheet.absoluteFill}
          />
        )}
        {isPixel && (
          <>
            <NativeGradient
              colors={isGoal ? ['#38B764', '#99E65F', '#F7C948'] : ['#E84A5F', '#F7C948']}
              angle={90}
              style={StyleSheet.absoluteFill}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 2.5,
                backgroundColor: 'rgba(255, 255, 255, 0.42)',
              }}
            />
          </>
        )}
      </View>
      {(isSketch || isPixel) && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          {(isPixel ? ['10%', '20%', '30%', '40%', '50%', '60%', '70%', '80%', '90%'] : ['25%', '50%', '75%']).map(
            pos => (
              <View
                key={pos}
                style={{
                  position: 'absolute',
                  left: pos as any,
                  top: 0,
                  bottom: 0,
                  width: isPixel ? 1.5 : 1,
                  backgroundColor: isPixel ? 'rgba(34, 38, 57, 0.55)' : 'rgba(72, 61, 107, 0.25)',
                }}
              />
            ),
          )}
        </View>
      )}
    </View>
  );
}
