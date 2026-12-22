import React, { useRef } from 'react';
import { Animated, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { t3 } from '../i18n';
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
 * Standalone Pet Care dialog — identical behavior & styling from Party or Pets.
 * Supports 1..3 walking squad management (Join/Leave Squad + Set as Lead).
 */
export function PetCareDialog({ pet, state, onClose }: PetCareDialogProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const pokeScale = useRef(new Animated.Value(1)).current;

  const ph = state.gachaState.petHearts[pet.id];
  const hearts = ph?.hearts ?? (pet.seasonId === 'starter' ? 3.0 : 0);
  const boost = ph?.boostPercent ?? 0;
  const squad = state.profile.equippedPetIds ?? (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
  const inSquad = squad.includes(pet.id);
  const isLead = state.profile.avatarType === 'preset' && state.profile.avatarId === pet.id;
  const squadFull = squad.length >= 3;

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
        <View style={{ gap: 8 }}>
          <View style={[styles.rowBetween, { gap: 8 }]}>
            <TouchableOpacity
              disabled={(!inSquad && squadFull) || (inSquad && squad.length <= 1)}
              style={[
                inSquad ? styles.outlineBtn : styles.primaryBtn,
                { flex: 1 },
                ((!inSquad && squadFull) || (inSquad && squad.length <= 1)) && styles.disabledBtn,
              ]}
              onPress={() => {
                PawPartyBridge.toggleWalkSquadPet(pet.id);
                notify.toast(
                  inSquad
                    ? t3(lang, `Removed from Walk Squad`, `已移出散步小隊`, `산책 팀에서 제외했어요`)
                    : t3(lang, `🐾 Joined Walk Squad (${squad.length + 1}/3)!`, `🐾 已加入散步小隊 (${squad.length + 1}/3)！`, `🐾 산책 팀에 합류 (${squad.length + 1}/3)!`),
                );
              }}
            >
              <Text style={inSquad ? styles.outlineBtnText : styles.primaryBtnText}>
                {inSquad
                  ? t3(lang, `Leave Squad (${squad.length}/3)`, `移出小隊 (${squad.length}/3)`, `팀 제외 (${squad.length}/3)`)
                  : squadFull
                    ? t3(lang, `Squad Full (3/3)`, `小隊已滿 (3/3)`, `팀 가득 참 (3/3)`)
                    : t3(lang, `+ Walk Together (${squad.length}/3)`, `+ 加入散步小隊 (${squad.length}/3)`, `+ 함께 걷기 (${squad.length}/3)`)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={isLead}
              style={[styles.primaryBtn, { flex: 1 }, isLead && styles.disabledBtn]}
              onPress={() => {
                PawPartyBridge.equipAvatar({
                  avatarType: 'preset',
                  avatarId: pet.id,
                  avatarFrame1Url: pet.frame1Url,
                  avatarFrame2Url: pet.frame2Url,
                  displayLabel: isZh ? pet.nameZh : pet.nameEn,
                });
                notify.toast(
                  t3(lang, `👑 ${pet.nameEn} is now Lead Pet!`, `👑 已設 ${pet.nameZh} 為主寵物！`, `👑 ${pet.nameEn}을(를) 대표 펫으로 설정!`),
                );
                onClose();
              }}
            >
              <Text style={styles.primaryBtnText}>
                {isLead
                  ? t3(lang, '👑 Lead Pet', '👑 目前主寵物', '👑 대표 펫')
                  : t3(lang, '👑 Set as Lead', '👑 設為主寵物', '👑 대표 펫 설정')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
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
        {t3(lang, 'Pet Boost', '單隻步數加成', '펫 부스트')}: {boost > 0 ? `+${boost}%` : `${boost}%`}
        {ph?.inCurrentBanner
          ? t3(lang, ' (incl. Featured +5% 🔥)', ' (含當期 +5% 🔥)', ' (이번 배너 +5% 🔥)')
          : ''}
      </Text>

      <TouchableOpacity
        style={{ marginVertical: 10, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          triggerBounce();
          if (hearts >= 5.0) {
            notify.toast(
              t3(lang, '💖 Already max 5.00♥!', '💖 已經滿心 5.00♥ 啦！', '💖 이미 최대 5.00♥ 달성!'),
              'info',
              1400,
            );
          } else {
            PawPartyBridge.pokePet(pet.id);
            const cute = isZh
              ? ['💖 貼貼！好開心～ (+0.02♥)', '✨ 蹭蹭你～ (+0.02♥)', '💕 喜歡散步！ (+0.02♥)']
              : lang === 'ko'
                ? ['💖 좋아해요~ (+0.02♥)', '✨ 부비부비~ (+0.02♥)', '💕 산책 좋아요! (+0.02♥)']
                : ['💖 Yay! So happy~ (+0.02♥)', '✨ Nuzzle~ (+0.02♥)', '💕 Loves walks! (+0.02♥)'];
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
        {t3(
          lang,
          'Up to 3 pets can walk together (boosts stack up to +45%)! Tap pet to poke; reach 5♥ for a souvenir postcard.',
          '最多可帶 3 隻寵物一起散步（加成疊加最高 +45%）！點擊戳戳互動，達 5♥ 解鎖專屬紀念明信片。',
          '최대 3마리까지 함께 산책할 수 있어요 (부스트 합산 최대 +45%)! 펫을 탭해 쓰다듬고 5♥ 달성 시 기념 엽서를 받으세요.',
        )}
      </Text>

      {hearts >= 5.0 ? (
        <View style={[styles.chip, styles.chipDone, { marginTop: 12 }]}>
          <Text style={[styles.chipText, styles.chipTextDone]}>
            🌟 {t3(lang, 'MAX ♥ Reached!', '已滿心 MAX ♥', '최대 ♥ 달성!')}
          </Text>
        </View>
      ) : ownedSnacks.length > 0 ? (
        <View style={{ width: '100%', marginTop: 12 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
            🍓 {t3(lang, 'Feed Snacks', '餵食點心', '간식 주기')}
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
          {t3(
            lang,
            'No snacks in bag — poke or walk together to grow hearts!',
            '目前沒有點心可餵，戳戳互動或帶去散步也能增加愛心喔！',
            '가방에 간식이 없어요 — 쓰다듬거나 함께 걸으며 하트를 키워보세요!',
          )}
        </Text>
      )}
    </AppDialog>
  );
}
