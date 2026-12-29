import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme, styles } from '../../theme';
import {
  SVG_HAND_FLOWER,
  SVG_HAND_HEART,
  SVG_HAND_STAR,
  SVG_RAINBOW_CORNER,
  SVG_TORN_TAPE_PINK,
  SVG_TORN_TAPE_YELLOW,
} from './JournalSvgs';
import { NativeGradient, NativeSvg } from './NativeVisuals';

export type SurfaceCardVariant =
  | 'default'
  | 'featured'
  | 'self'
  | 'goal'
  | 'goalDone'
  | 'mention'
  | 'inset';

interface SurfaceCardProps {
  variant?: SurfaceCardVariant;
  /** Optional decorative washi tape shown in Paper Journal ('sketch') theme. */
  tape?: boolean | 'left' | 'right';
  /** Remove default inner padding (useful for flush headers like Gacha canopy). */
  noPadding?: boolean;
  /** When set, renders as a TouchableOpacity with the exact same themed surface. */
  onPress?: () => void;
  activeOpacity?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

function getVariantStyle(variant: SurfaceCardVariant): ViewStyle | null {
  const theme = getUiTheme();
  const isGlass = theme === 'glass';
  const isClassic = theme === 'classic';
  const isSketch = theme === 'sketch';

  switch (variant) {
    case 'featured':
      return styles.roomCardHighlight;
    case 'self':
      return styles.selfCard;
    case 'goal':
      if (isGlass) {
        return {
          backgroundColor: 'rgba(255, 250, 240, 0.62)',
          borderColor: 'rgba(255, 255, 255, 0.90)',
          borderBottomColor: 'rgba(255, 255, 255, 0.56)',
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#FFFDF8',
          borderColor: '#EBD8C3',
          borderBottomColor: '#D6BFA4',
        };
      }
      return {
        backgroundColor: '#FFFFFF',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderLeftWidth: 5,
        borderLeftColor: '#58C9A4',
      };
    case 'goalDone':
      if (isGlass) {
        return {
          backgroundColor: 'rgba(226, 255, 242, 0.64)',
          borderColor: 'rgba(255, 255, 255, 0.90)',
          borderBottomColor: 'rgba(255, 255, 255, 0.56)',
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#EDFBF3',
          borderColor: '#A7E2C5',
          borderBottomColor: '#7AC8A3',
        };
      }
      return {
        backgroundColor: '#EEFCF5',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderLeftWidth: 5,
        borderLeftColor: '#3EC498',
      };
    case 'mention':
      if (isGlass) {
        return {
          backgroundColor: 'rgba(255, 249, 230, 0.80)',
          borderColor: '#F5C451',
          borderWidth: 1.5,
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#FFF9E6',
          borderColor: '#F5C451',
          borderWidth: 1.5,
        };
      }
      return {
        backgroundColor: '#FFF8C7',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderWidth: 2,
        borderLeftWidth: 5,
        borderLeftColor: '#FDE058',
      };
    case 'inset':
      return {
        backgroundColor: isSketch ? '#F2F6FF' : isClassic ? '#FAF3E9' : 'rgba(255, 252, 248, 0.54)',
        borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderRightColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderWidth: isSketch ? 1.5 : 1.25,
        borderBottomWidth: isSketch ? 2.5 : 1.25,
        borderRightWidth: isSketch ? 1.5 : 1.25,
        borderRadius: isSketch ? 9 : isClassic ? 14 : 16,
        padding: 10,
      };
    case 'default':
    default:
      return null;
  }
}

/**
 * Unified themed card primitive used across all StepParty tabs.
 * Preserves Warm Glass & Classic 1:1 while guaranteeing Paper Journal consistency.
 */
export function SurfaceCard({
  variant = 'default',
  tape = false,
  noPadding = false,
  onPress,
  activeOpacity = 0.85,
  style,
  children,
}: SurfaceCardProps) {
  const isSketch = getUiTheme() === 'sketch';
  const showTape = Boolean(tape) && isSketch;
  const rotateDeg = tape === 'right' ? '1.8deg' : '-1.8deg';
  const hasCornerSticker =
    isSketch && !noPadding && (variant === 'featured' || variant === 'self' || variant === 'goal' || variant === 'goalDone');

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    getVariantStyle(variant),
    noPadding && { padding: 0, overflow: 'hidden' },
    (showTape || hasCornerSticker) && { overflow: 'visible' },
    showTape && { marginTop: 8 },
    style,
  ];

  const content = (
    <>
      {isSketch && variant === 'inset' && (
        <NativeGradient
          colors={['#F6F9FF', '#EBF2FF']}
          angle={180}
          cornerRadius={8}
          noiseAlpha={0.06}
          style={StyleSheet.absoluteFill}
        />
      )}
      {showTape && (
        /* Hand-drawn torn-edge SVG washi tape strip */
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -12,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 3,
          }}
        >
          <View style={{ width: 92, height: 21, transform: [{ rotate: rotateDeg }] }}>
            <NativeSvg
              xml={tape === 'right' ? SVG_TORN_TAPE_PINK : SVG_TORN_TAPE_YELLOW}
              scaleMode="stretch"
              style={{ width: 92, height: 21 }}
            />
          </View>
        </View>
      )}
      {isSketch && variant === 'featured' && !noPadding && (
        <>
          {/* Hand-inked pastel rainbow peeking in the bottom-right corner */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 2,
              bottom: 2,
              width: 72,
              height: 44,
              opacity: 0.42,
            }}
          >
            <NativeSvg xml={SVG_RAINBOW_CORNER} style={{ width: 72, height: 44 }} />
          </View>
          {/* Hand-drawn yellow star sticker tucked at top-right */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -9,
              right: 10,
              width: 24,
              height: 24,
              zIndex: 3,
              transform: [{ rotate: '10deg' }],
            }}
          >
            <NativeSvg xml={SVG_HAND_STAR} style={{ width: 24, height: 24 }} />
          </View>
        </>
      )}
      {isSketch && variant === 'self' && !noPadding && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -8,
            right: 10,
            width: 22,
            height: 22,
            zIndex: 3,
            transform: [{ rotate: '8deg' }],
          }}
        >
          <NativeSvg xml={SVG_HAND_HEART} style={{ width: 22, height: 22 }} />
        </View>
      )}
      {isSketch && (variant === 'goal' || variant === 'goalDone') && !noPadding && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -9,
            right: 10,
            width: 22,
            height: 22,
            zIndex: 3,
          }}
        >
          <NativeSvg xml={SVG_HAND_FLOWER} style={{ width: 22, height: 22 }} />
        </View>
      )}
      {children}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={activeOpacity} onPress={onPress} style={cardStyle}>
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{content}</View>;
}

/** Helper to read theme-consistent divider color without hardcoding hex in tabs. */
export function getDividerColor(): string {
  const theme = getUiTheme();
  return theme === 'sketch' ? '#D5DFF5' : theme === 'classic' ? '#EFE3D4' : COLORS.border;
}
