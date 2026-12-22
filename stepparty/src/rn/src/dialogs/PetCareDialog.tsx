import React, { useRef } from 'react';
import { Animated, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { COLORS, RARITY_THEME, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';

interface PetCareDialogProps {
  pet: GachaSkin;
  state: PawPartyState;
  onClose: () => void;
}

/**
 * Standalone Pet Care dialog — identical behavior & styling whether opened from
 * Party (tapping own pet), Pets Collection, Exclusive Pets, or Starter Pets.
 */
export function PetCareDialog({ pet, state, onClose }: PetCareDialogProps) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const pokeScale = useRef(new Animated.Value(1)).current;

  const ph = state.gachaState.petHearts[pet.id];
  const hearts = ph?.hearts ?? (pet.seasonId === 'starter' ? 3.0 : 0);
  const boost = ph?.boostPercent ?? 0;
  const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === pet.id;
  const rt = RARITY_THEME[pet.rarity] ?? RARITY_THEME.common;
  const ownedSnacks = state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0);
  const fullHearts = Math.floor(hearts);
  const heartIcons = '♥'.repeat(fullHearts) + '♡'.repeat(Math.max(0, 5 - fullHearts));

  const triggerBounce = () => {
    pokeScale.setValue(0.86);
    Animated.spring(pokeScale, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AppDialog
      icon="🐾"
      title={isZh ? pet.nameZh : pet.nameEn}
      subtitle={`${isZh ? rt.labelZh : rt.labelEn} ${pet.stars}`.trim()}
      onClose={onClose}
      centerBody
      footer={
        <TouchableOpacity
          disabled={equipped}
          style={[styles.primaryBtn, equipped && styles.disabledBtn]}
          onPress={() => {
            PawPartyBridge.equipAvatar({
              avatarType: 'preset',
              avatarId: pet.id,
              avatarFrame1Url: pet.frame1Url,
              avatarFrame2Url: pet.frame2Url,
              displayLabel: isZh ? pet.nameZh : pet.nameEn,
            });
            notify.toast(isZh ? `🐾 已換上 ${pet.nameZh}！` : `🐾 Equipped ${pet.nameEn}!`);
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>
            {equipped ? (isZh ? '✓ 目前裝備中' : '✓ Equipped') : (isZh ? '換上這隻寵物' : 'Equip Pet')}
          </Text>
        </TouchableOpacity>
      }
    >
      <Text
        style={[
          styles.mutedText,
          {
            marginTop: 0,
            color: boost > 0 ? '#157A5C' : boost < 0 ? '#C0392B' : COLORS.muted,
            fontWeight: '700',
          },
        ]}
      >
        {isZh ? '派對步數加成' : 'Party Step Boost'}: {boost > 0 ? `+${boost}%` : `${boost}%`}
        {ph?.inCurrentBanner ? (isZh ? ' (含當期 +5% 🔥)' : ' (incl. Featured +5% 🔥)') : ''}
      </Text>

      <TouchableOpacity
        style={{ marginVertical: 10, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          triggerBounce();
          if (hearts >= 5.0) {
            notify.toast(isZh ? '💖 已經滿心 5.00♥ 啦！' : '💖 Already max 5.00♥!', 'info', 1400);
          } else {
            PawPartyBridge.pokePet(pet.id);
            const cute = isZh
              ? ['💖 貼貼！好開心～ (+0.01♥)', '✨ 蹭蹭你～ (+0.01♥)', '💕 喜歡散步！ (+0.01♥)']
              : ['💖 Yay! So happy~ (+0.01♥)', '✨ Nuzzle~ (+0.01♥)', '💕 Loves walks! (+0.01♥)'];
            notify.toast(cute[Math.floor(Math.random() * cute.length)], 'success', 1400);
          }
        }}
      >
        <Animated.View style={{ transform: [{ scale: pokeScale }] }}>
          <PetSprite
            avatarType="preset"
            avatarId={pet.id}
            frame1Url={pet.frame1Url}
            frame2Url={pet.frame2Url}
            size={108}
            animate
            rarity={pet.rarity}
          />
        </Animated.View>
      </TouchableOpacity>

      <Text style={[styles.heartText, { fontSize: 13 }]}>
        {heartIcons}  {hearts.toFixed(2)} / 5.00
      </Text>
      <View style={[styles.progressTrack, { width: '100%' }]}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.min(100, Math.round((hearts / 5) * 100))}%`, backgroundColor: COLORS.coral },
          ]}
        />
      </View>
      <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 6 }]}>
        {isZh
          ? '點擊寵物戳戳互動！3♥ 穩定不掉，>3♥ 每日緩慢下降 0.1♥，達 5♥ 解鎖專屬紀念明信片。'
          : 'Tap pet to poke! Stable at 3♥, gently decays 0.1♥/day above 3♥; reach 5♥ for a souvenir postcard.'}
      </Text>

      {hearts >= 5.0 ? (
        <View style={[styles.chip, styles.chipDone, { marginTop: 12 }]}>
          <Text style={[styles.chipText, styles.chipTextDone]}>
            🌟 {isZh ? '已滿心 MAX ♥' : 'MAX ♥ Reached!'}
          </Text>
        </View>
      ) : ownedSnacks.length > 0 ? (
        <View style={{ width: '100%', marginTop: 12 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
            🍓 {isZh ? '餵食點心' : 'Feed Snacks'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
            {ownedSnacks.map(f => (
              <TouchableOpacity
                key={f.id}
                style={[styles.actionPill, { marginRight: 6 }]}
                onPress={() => {
                  triggerBounce();
                  PawPartyBridge.feedPet(pet.id, f.id);
                  notify.toast(`${f.emoji} +${f.heartGain}♥ 💖`, 'success', 1500);
                }}
              >
                <Text style={styles.actionPillText}>
                  {f.emoji} ×{state.gachaState.foodInventory[f.id]} (+{f.heartGain}♥)
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : (
        <Text style={[styles.mutedText, { marginTop: 10, textAlign: 'center' }]}>
          {isZh ? '目前沒有點心可餵，戳戳互動或帶去散步也能增加愛心喔！' : 'No snacks in bag — poke or walk together to grow hearts!'}
        </Text>
      )}
    </AppDialog>
  );
}
