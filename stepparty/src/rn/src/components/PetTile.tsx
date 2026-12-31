import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, getUiTheme, RARITY_THEME, styles } from '../theme';
import { PetSprite } from './PetSprite';
import { NativeSvg } from './ui/NativeVisuals';
import { SVG_DARKGLASS_TILE_GLASS, SVG_RELIEF_PET_TILE, SVG_RELIEF_PET_TILE_ACTIVE } from './ui/ThemeSvgs';

const DARKGLASS_RARITY_TILE: Record<string, { bg: string; border: string; topBorder: string; text: string }> = {
  legend: {
    bg: 'rgba(72, 52, 20, 0.62)',
    border: 'rgba(251, 191, 36, 0.56)',
    topBorder: 'rgba(254, 240, 138, 0.78)',
    text: '#FDE68A',
  },
  epic: {
    bg: 'rgba(54, 30, 88, 0.60)',
    border: 'rgba(192, 132, 252, 0.52)',
    topBorder: 'rgba(233, 213, 255, 0.74)',
    text: '#E9D5FF',
  },
  rare: {
    bg: 'rgba(20, 50, 88, 0.60)',
    border: 'rgba(96, 165, 250, 0.52)',
    topBorder: 'rgba(191, 219, 254, 0.74)',
    text: '#BAE6FD',
  },
  common: {
    bg: 'rgba(22, 34, 62, 0.56)',
    border: 'rgba(186, 214, 255, 0.28)',
    topBorder: 'rgba(232, 244, 255, 0.52)',
    text: '#E8F0FF',
  },
};

export interface PetTileProps {
  id: string;
  label: string;
  rarity?: 'common' | 'rare' | 'epic' | 'legend';
  stars?: string;
  hearts?: number;
  frame1Url?: string | null;
  frame2Url?: string | null;
  unlocked?: boolean;
  equipped?: boolean;
  squadSlot?: number; // 1, 2, or 3 when part of the walking squad
  onPress: () => void;
}

/**
 * Single reusable Pet Tile component (design_principle.md §2 — zero duplication
 * across Exclusive, Unlocked, Current Banner, and Starter grids).
 */
export function PetTile({
  id,
  label,
  rarity = 'common',
  stars = '',
  hearts,
  frame1Url = null,
  frame2Url = null,
  unlocked = true,
  equipped = false,
  squadSlot,
  onPress,
}: PetTileProps) {
  const rt = RARITY_THEME[rarity] ?? RARITY_THEME.common;
  const dgt = DARKGLASS_RARITY_TILE[rarity] ?? DARKGLASS_RARITY_TILE.common;
  const borderWidth = rarity === 'legend' ? 2 : rarity === 'common' ? 1 : 1.4;
  const inSquad = equipped || (squadSlot !== undefined && squadSlot > 0);
  const uiTheme = getUiTheme();
  const isRelief = uiTheme === 'relief';
  const isDarkGlass = uiTheme === 'darkglass';

  return (
    <TouchableOpacity
      style={[
        styles.petTile,
        !isRelief && !isDarkGlass && unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth },
        isDarkGlass && unlocked && {
          backgroundColor: dgt.bg,
          borderColor: dgt.border,
          borderTopColor: dgt.topBorder,
          borderWidth,
          overflow: 'hidden',
        },
        isDarkGlass && !unlocked && {
          backgroundColor: 'rgba(14, 22, 42, 0.48)',
          borderColor: 'rgba(160, 194, 245, 0.20)',
          borderTopColor: 'rgba(210, 232, 255, 0.34)',
          overflow: 'hidden',
        },
        !isRelief && inSquad && styles.petTileActive,
        isDarkGlass && inSquad && { borderTopColor: 'rgba(255, 190, 178, 0.80)' },
        isRelief && {
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderBottomWidth: 0,
          paddingVertical: 9,
          paddingHorizontal: 5,
          overflow: 'visible',
        },
      ]}
      onPress={onPress}
    >
      {isDarkGlass && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <NativeSvg xml={SVG_DARKGLASS_TILE_GLASS} scaleMode="stretch" style={StyleSheet.absoluteFill} />
        </View>
      )}
      {isRelief && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <NativeSvg
            xml={inSquad ? SVG_RELIEF_PET_TILE_ACTIVE : SVG_RELIEF_PET_TILE}
            scaleMode="stretch"
            style={{ width: '100%', height: '100%' }}
          />
        </View>
      )}
      {isRelief && unlocked && rarity !== 'common' && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: rt.border,
            borderWidth: 1,
            borderColor: '#FFFFFF',
          }}
        />
      )}
      {inSquad && (
        <View
          style={{
            position: 'absolute',
            top: isRelief ? 6 : 4,
            right: isRelief ? 6 : 4,
            backgroundColor: isRelief ? '#2A2522' : COLORS.coral,
            borderRadius: 10,
            borderWidth: isRelief ? 1 : 0,
            borderColor: '#FAF8F4',
            paddingHorizontal: 5,
            paddingVertical: 1,
            ...(isRelief ? { elevation: 3 } : {}),
          }}
        >
          <Text style={{ color: '#FAF8F4', fontSize: 8, fontWeight: '900' }}>
            {squadSlot ? `✓${squadSlot}` : '✓'}
          </Text>
        </View>
      )}
      <PetSprite
        avatarType="preset"
        avatarId={id}
        frame1Url={frame1Url}
        frame2Url={frame2Url}
        size={44}
        animate={inSquad}
        silhouette={!unlocked}
        rarity={unlocked && rarity !== 'common' ? rarity : undefined}
      />
      <Text
        style={[
          styles.tileLabel,
          unlocked && {
            color: isDarkGlass
              ? dgt.text
              : isRelief
                ? (rarity === 'common' ? '#2A2522' : rt.text)
                : rt.text,
          },
        ]}
        numberOfLines={2}
      >
        {unlocked ? label : '???'}
      </Text>
      {unlocked && hearts !== undefined && (
        <Text style={styles.heartText}>
          {stars ? `${stars} ` : ''}♥{hearts.toFixed(1)}
        </Text>
      )}
    </TouchableOpacity>
  );
}
