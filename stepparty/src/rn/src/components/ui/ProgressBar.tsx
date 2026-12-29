import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme } from '../../theme';
import { NativeGradient, NativeSvg } from './NativeVisuals';
import { SVG_UKIYOE_BAR_WAVES } from './ThemeSvgs';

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
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const floorPct = minPct ?? (variant === 'rail' ? 5 : variant === 'goal' ? 3 : 0);
  const pct = clamped <= 0 && floorPct === 0 ? 0 : Math.min(100, Math.max(floorPct, Math.round(clamped * 100)));

  if (variant === 'rail') {
    const h = height ?? (isUkiyoe || isStained ? 12 : isSketch ? 11 : 10);
    const radius = isUkiyoe ? 3 : isStained ? 4 : isSketch ? 6 : isGlass || isCelestial ? 99 : 8;
    const trackBg = isUkiyoe
      ? '#EAE0CA'
      : isStained
        ? '#F2EDE2'
        : isCelestial
          ? '#08070B'
          : isSketch
            ? '#FFFFFF'
            : isGlass
              ? 'rgba(226, 212, 198, 0.55)'
              : '#EFE3D4';
    const trackBorder = isUkiyoe
      ? '#1A2636'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.58)'
          : isSketch
            ? '#483D6B'
            : isGlass
              ? 'rgba(255, 255, 255, 0.85)'
              : '#D7BEA2';
    const color = fillColor ?? COLORS.coral;
    const useGradient = isSketch || isCelestial || isUkiyoe || isStained;

    return (
      <View
        style={[
          {
            height: h,
            borderRadius: radius,
            backgroundColor: trackBg,
            borderWidth: isUkiyoe || isStained ? 1.75 : isSketch ? 1.75 : 1,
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
            borderRadius: isUkiyoe || isStained ? 0 : Math.max(2, radius - 2),
            paddingRight: isSketch || isUkiyoe || isStained ? 1.5 : 2,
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
              colors={fillColor ? ['#A68B4C', fillColor, '#FAF2DC'] : ['#B89658', '#E5CF9A', '#FAF2DC']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isUkiyoe && (
            <>
              <NativeGradient
                colors={fillColor ? ['#143559', fillColor, '#E3B34C'] : ['#143559', '#2A6F68', '#C83E2B', '#D49A2A']}
                angle={90}
                noiseAlpha={0.07}
                style={StyleSheet.absoluteFill}
              />
              <NativeSvg
                xml={SVG_UKIYOE_BAR_WAVES}
                scaleMode="stretch"
                style={StyleSheet.absoluteFill}
              />
            </>
          )}
          {isStained && (
            <NativeGradient
              colors={['#1E5FD6', '#D92B3A', '#F2B830', '#28B872']}
              angle={90}
              noiseAlpha={0.05}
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
          ) : isUkiyoe ? (
            <View
              style={{
                width: 3,
                height: h - 2,
                backgroundColor: '#FAF3E3',
              }}
            />
          ) : isStained ? (
            <View
              style={{
                width: 2.5,
                height: h,
                backgroundColor: '#07070B',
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
                  ? '#F5EFE0'
                  : isGlass
                    ? 'rgba(255, 255, 255, 0.85)'
                    : 'rgba(255, 253, 248, 0.82)',
              }}
            />
          )}
        </View>
        {(isSketch || isUkiyoe || isStained || isCelestial) && (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
            {(isStained
              ? ['16%', '33%', '50%', '66%', '83%']
              : ['25%', '50%', '75%']
            ).map(pos => (
              <View
                key={pos}
                style={{
                  position: 'absolute',
                  left: pos as any,
                  top: 0,
                  bottom: 0,
                  width: isStained ? 2.5 : isUkiyoe ? 1.5 : 1,
                  backgroundColor: isStained
                    ? '#161824'
                    : isUkiyoe
                      ? 'rgba(26, 38, 54, 0.36)'
                      : isCelestial
                        ? 'rgba(9, 8, 13, 0.55)'
                        : 'rgba(72, 61, 107, 0.26)',
                }}
              />
            ))}
          </View>
        )}
      </View>
    );
  }

  // 'goal' or 'compact' bar
  const isGoal = variant === 'goal';
  const h = height ?? (isUkiyoe || isStained ? (isGoal ? 17 : 14) : isGoal ? 16 : 13);
  const radius = isUkiyoe ? 3 : isStained ? 5 : isSketch ? 7 : isGoal ? 10 : 9;
  const trackBg = isUkiyoe
    ? '#EAE0CA'
    : isStained
      ? '#F2EDE2'
      : isCelestial
        ? '#08070B'
        : isSketch
          ? '#FFFFFF'
          : isGlass
            ? (isGoal ? 'rgba(243, 229, 204, 0.78)' : COLORS.track)
            : (isGoal ? '#F3E5CC' : COLORS.track);
  const trackBorder = isUkiyoe
    ? '#1A2636'
    : isStained
      ? '#161824'
      : isCelestial
        ? 'rgba(245, 233, 206, 0.58)'
        : isSketch
          ? '#483D6B'
          : isGlass
            ? (isGoal ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.78)')
            : (isGoal ? '#E5CFA8' : '#E2D2BF');
  const color = fillColor ?? (isGoal ? COLORS.gold : COLORS.coral);
  const useGradient = isSketch || isCelestial || isUkiyoe || isStained;

  return (
    <View
      style={[
        {
          height: h,
          borderRadius: radius,
          backgroundColor: trackBg,
          borderWidth: isUkiyoe || isStained || isSketch ? 2 : 1,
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
          height: Math.max(2, h - (isUkiyoe || isStained || isSketch ? 4 : 2)),
          width: `${pct}%`,
          backgroundColor: useGradient ? 'transparent' : color,
          borderRadius: isUkiyoe || isStained ? 0 : Math.max(2, radius - 2),
          borderRightWidth: (isSketch || isUkiyoe || isStained) && pct > 0 && pct < 100 ? 2 : 0,
          borderRightColor: isStained ? '#07070B' : isUkiyoe ? '#1A2636' : '#483D6B',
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
            colors={isGoal ? ['#B89658', '#E5CF9A', '#FAF2DC'] : ['#B89658', '#F5E9CE']}
            angle={90}
            noiseAlpha={0.07}
            style={StyleSheet.absoluteFill}
          />
        )}
        {isUkiyoe && (
          <>
            <NativeGradient
              colors={isGoal ? ['#143559', '#2A6F68', '#D49A2A'] : ['#143559', '#C83E2B']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
            <NativeSvg
              xml={SVG_UKIYOE_BAR_WAVES}
              scaleMode="stretch"
              style={StyleSheet.absoluteFill}
            />
          </>
        )}
        {isStained && (
          <NativeGradient
            colors={isGoal ? ['#1E5FD6', '#D92B3A', '#F2B830', '#28B872'] : ['#D92B3A', '#F2B830']}
            angle={90}
            noiseAlpha={0.05}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
      {(isSketch || isUkiyoe || isStained || isCelestial) && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          {(isStained
            ? ['16%', '33%', '50%', '66%', '83%']
            : ['25%', '50%', '75%']
          ).map(pos => (
            <View
              key={pos}
              style={{
                position: 'absolute',
                left: pos as any,
                top: 0,
                bottom: 0,
                width: isStained ? 2.5 : isUkiyoe ? 1.5 : 1,
                backgroundColor: isStained
                  ? '#161824'
                  : isUkiyoe
                    ? 'rgba(26, 38, 54, 0.36)'
                    : isCelestial
                      ? 'rgba(9, 8, 13, 0.55)'
                      : 'rgba(72, 61, 107, 0.25)',
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}
