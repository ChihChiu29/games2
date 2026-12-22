import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { COLORS, RARITY_THEME, styles } from '../theme';
import { PetSprite } from './PetSprite';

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
  onPress,
}: PetTileProps) {
  const rt = RARITY_THEME[rarity] ?? RARITY_THEME.common;
  const borderWidth = rarity === 'legend' ? 2 : rarity === 'common' ? 1 : 1.4;

  return (
    <TouchableOpacity
      style={[
        styles.petTile,
        unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth },
        equipped && styles.petTileActive,
      ]}
      onPress={onPress}
    >
      {equipped && (
        <View
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            backgroundColor: COLORS.coral,
            borderRadius: 8,
            paddingHorizontal: 4,
            paddingVertical: 1,
          }}
        >
          <Text style={{ color: '#FFF', fontSize: 8, fontWeight: '800' }}>✓</Text>
        </View>
      )}
      <PetSprite
        avatarType="preset"
        avatarId={id}
        frame1Url={frame1Url}
        frame2Url={frame2Url}
        size={44}
        animate={equipped}
        silhouette={!unlocked}
        rarity={unlocked && rarity !== 'common' ? rarity : undefined}
      />
      <Text style={[styles.tileLabel, unlocked && { color: rt.text }]} numberOfLines={2}>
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
