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

const CELESTIAL_RARITY_TILE: Record<string, { bg: string; border: string; text: string }> = {
  legend: {
    bg: 'rgba(64, 48, 22, 0.36)',
    border: 'rgba(244, 213, 130, 0.38)',
    text: '#FDE68A',
  },
  epic: {
    bg: 'rgba(46, 26, 74, 0.36)',
    border: 'rgba(206, 162, 255, 0.32)',
    text: '#E9D5FF',
  },
  rare: {
    bg: 'rgba(20, 40, 72, 0.36)',
    border: 'rgba(130, 190, 255, 0.30)',
    text: '#BAE6FD',
  },
  common: {
    bg: 'rgba(18, 15, 34, 0.34)',
    border: 'rgba(245, 233, 206, 0.16)',
    text: '#F4ECE0',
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
  awakeningLevel?: number; // 1..5 (badge shown when >= 2)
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
  awakeningLevel = 1,
  onPress,
}: PetTileProps) {
  const rt = RARITY_THEME[rarity] ?? RARITY_THEME.common;
  const dgt = DARKGLASS_RARITY_TILE[rarity] ?? DARKGLASS_RARITY_TILE.common;
  const ct = CELESTIAL_RARITY_TILE[rarity] ?? CELESTIAL_RARITY_TILE.common;
  const borderWidth = rarity === 'legend' ? 2 : rarity === 'common' ? 1 : 1.4;
  const inSquad = equipped || (squadSlot !== undefined && squadSlot > 0);
  const uiTheme = getUiTheme();
  const isRelief = uiTheme === 'relief';
  const isDarkGlass = uiTheme === 'darkglass';
  const isCelestial = uiTheme === 'celestial';

  return (
    <TouchableOpacity
      style={[
        styles.petTile,
        !isRelief && !isDarkGlass && !isCelestial && unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth },
        isCelestial && unlocked && {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderBottomColor: 'transparent',
          borderWidth: 0,
          borderBottomWidth: 0,
        },
        isCelestial && !unlocked && {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderBottomColor: 'transparent',
          borderWidth: 0,
          borderBottomWidth: 0,
        },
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
        !isRelief && !isCelestial && inSquad && styles.petTileActive,
        isCelestial && inSquad && {
          backgroundColor: 'rgba(244, 213, 130, 0.10)',
          borderColor: 'transparent',
          borderWidth: 0,
          borderBottomColor: 'rgba(244, 213, 130, 0.52)',
          borderBottomWidth: 1.0,
          borderRadius: 10,
        },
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
      {unlocked && awakeningLevel >= 2 && (
        <View
          style={{
            position: 'absolute',
            top: isRelief ? 6 : 4,
            left: isRelief ? 6 : 4,
            backgroundColor: awakeningLevel >= 5 ? '#E5A823' : '#FFF4D1',
            borderRadius: 9,
            borderWidth: 1,
            borderColor: awakeningLevel >= 5 ? '#8C5806' : '#D99B26',
            paddingHorizontal: 4,
            paddingVertical: 1,
            zIndex: 4,
          }}
        >
          <Text
            style={{
              color: awakeningLevel >= 5 ? '#FFFFFF' : '#7A4B08',
              fontSize: 8,
              fontWeight: '900',
            }}
          >
            {awakeningLevel >= 5 ? '👑MAX' : `✦${awakeningLevel}`}
          </Text>
        </View>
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
          <Text style={{ color: isCelestial ? '#141118' : '#FAF8F4', fontSize: 8, fontWeight: '900' }}>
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
              : isCelestial
                ? ct.text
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
