import React from 'react';
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme, styles } from '../../theme';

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
  const tapeColor = tape === 'right' ? '#FFB5C8' : '#FDE97A';

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    getVariantStyle(variant),
    noPadding && { padding: 0, overflow: 'hidden' },
    showTape && { marginTop: 8, overflow: 'visible' },
    style,
  ];

  const content = (
    <>
      {showTape && (
        /* Kawaii pastel doodle tape strip with crisp indigo ink outline */
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -10,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 2,
          }}
        >
          <View
            style={{
              width: 78,
              height: 15,
              borderRadius: 4,
              backgroundColor: tapeColor,
              borderWidth: 1.75,
              borderColor: '#483D6B',
              transform: [{ rotate: rotateDeg }],
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-evenly',
            }}
          >
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
          </View>
        </View>
      )}
      {isSketch && variant === 'featured' && !noPadding && (
        /* Cute corner thumbtack dots inspired by bullet journal note cards */
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 7,
            left: 8,
            right: 8,
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#6E6299', borderWidth: 1, borderColor: '#483D6B' }} />
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#6E6299', borderWidth: 1, borderColor: '#483D6B' }} />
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
