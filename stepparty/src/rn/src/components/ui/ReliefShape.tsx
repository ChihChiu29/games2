import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getUiTheme } from '../../theme';
import { NativeSvg } from './NativeVisuals';
import {
  SVG_RELIEF_BADGE_BRONZE,
  SVG_RELIEF_BADGE_CURVY,
  SVG_RELIEF_PEBBLE_ICON,
  SVG_RELIEF_PILL,
  SVG_RELIEF_PILL_BRONZE,
  SVG_RELIEF_PILL_DARK,
  SVG_RELIEF_STAT_PLAQUE,
} from './ThemeSvgs';

export type ReliefShapeKind =
  | 'pill'
  | 'pillBronze'
  | 'pillDark'
  | 'badge'
  | 'badgeBronze'
  | 'pebble'
  | 'plaque';

const SHAPE_XML: Record<ReliefShapeKind, string> = {
  pill: SVG_RELIEF_PILL,
  pillBronze: SVG_RELIEF_PILL_BRONZE,
  pillDark: SVG_RELIEF_PILL_DARK,
  badge: SVG_RELIEF_BADGE_CURVY,
  badgeBronze: SVG_RELIEF_BADGE_BRONZE,
  pebble: SVG_RELIEF_PEBBLE_ICON,
  plaque: SVG_RELIEF_STAT_PLAQUE,
};

/**
 * Reusable zero-overhead curvy 阳刻 SVG backdrop for buttons, badges, pills & pet frames.
 * Renders only when the active theme is `'relief'`.
 */
export function ReliefBackdrop({ kind = 'badge' }: { kind?: ReliefShapeKind }) {
  if (getUiTheme() !== 'relief') return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <NativeSvg xml={SHAPE_XML[kind]} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

/** Shared transparent reset so RN borders/backgrounds don't fight the curvy SVG contour. */
export const RELIEF_TRANSPARENT_BOX = {
  backgroundColor: 'transparent',
  borderWidth: 0,
  borderBottomWidth: 0,
  borderRightWidth: 0,
  borderTopWidth: 0,
  borderLeftWidth: 0,
  elevation: 0,
  shadowOpacity: 0,
} as const;
