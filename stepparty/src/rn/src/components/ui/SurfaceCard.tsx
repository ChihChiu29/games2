import React from 'react';
import { Image, StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native';
import { SKETCH_WASHI_TAPE_URI } from '../../assets/sketchThemeAssets';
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
        backgroundColor: 'rgba(255, 252, 243, 0.96)',
        borderColor: '#C9B599',
        borderBottomColor: '#B8A080',
        borderRightColor: '#C3AE90',
        borderLeftWidth: 4,
        borderLeftColor: '#7DA87E',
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
        backgroundColor: 'rgba(238, 248, 238, 0.96)',
        borderColor: '#98C4AA',
        borderBottomColor: '#78AD8E',
        borderRightColor: '#8BB99E',
        borderLeftWidth: 4,
        borderLeftColor: '#4E9970',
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
        backgroundColor: 'rgba(255, 247, 224, 0.97)',
        borderColor: '#D6A640',
        borderBottomColor: '#B88928',
        borderRightColor: '#C79834',
        borderWidth: 1.25,
        borderLeftWidth: 4,
        borderLeftColor: '#C98A28',
      };
    case 'inset':
      return {
        backgroundColor: isSketch ? '#F4EBDA' : isClassic ? '#FAF3E9' : 'rgba(255, 252, 248, 0.54)',
        borderColor: isSketch ? '#CDBB9E' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderBottomColor: isSketch ? '#BFA98B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderRightColor: isSketch ? '#C7B396' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
        borderWidth: isSketch ? 1 : 1.25,
        borderBottomWidth: isSketch ? 1.5 : 1.25,
        borderRightWidth: isSketch ? 1 : 1.25,
        borderRadius: isSketch ? 6 : isClassic ? 14 : 16,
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
  const rotateDeg = tape === 'right' ? '1.6deg' : '-1.8deg';

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    getVariantStyle(variant),
    noPadding && { padding: 0, overflow: 'hidden' },
    showTape && { marginTop: 6, overflow: 'visible' },
    style,
  ];

  const content = (
    <>
      {showTape && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -11,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 2,
          }}
        >
          <Image
            source={{ uri: SKETCH_WASHI_TAPE_URI }}
            resizeMode="contain"
            style={{
              width: 96,
              height: 20,
              transform: [{ rotate: rotateDeg }],
            }}
          />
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
  return theme === 'sketch' ? '#DFD3C0' : theme === 'classic' ? '#EFE3D4' : COLORS.border;
}
