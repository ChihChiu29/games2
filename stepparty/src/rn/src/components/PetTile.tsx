import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, getUiTheme, RARITY_THEME, styles } from '../theme';
import { PetSprite } from './PetSprite';
import { NativeSvg } from './ui/NativeVisuals';
import { SVG_RELIEF_PET_TILE, SVG_RELIEF_PET_TILE_ACTIVE } from './ui/ThemeSvgs';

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
  const borderWidth = rarity === 'legend' ? 2 : rarity === 'common' ? 1 : 1.4;
  const inSquad = equipped || (squadSlot !== undefined && squadSlot > 0);
  const isRelief = getUiTheme() === 'relief';

  return (
    <TouchableOpacity
      style={[
        styles.petTile,
        !isRelief && unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth },
        !isRelief && inSquad && styles.petTileActive,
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
          unlocked && { color: isRelief ? (rarity === 'common' ? '#2A2522' : rt.text) : rt.text },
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
