import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PetTile } from '../components/PetTile';
import { useDialog } from '../dialogs/DialogHost';
import { GiftSnackDialog } from '../dialogs/EventDialogs';
import { PetCareDialog } from '../dialogs/PetCareDialog';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { COLORS, fmtNum, RARITY_THEME, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';

interface PetsTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  onPickCustomAvatar: () => void;
}

/**
 * Pets Tab — 3 focused subtabs per design.md §2.2 using shared <PetTile>:
 *   0 = Collection (Exclusive + Unlocked + Starters + Custom Photo — zero duplication!)
 *   1 = Gacha (Current Banner draw + featured +5% showcase)
 *   2 = Snacks (Inventory bag — tap to gift a friend)
 */
export function PetsTab({ state, allUnlockedSkins, onPickCustomAvatar }: PetsTabProps) {
  const isZh = state.language === 'zh';
  const dialog = useDialog();
  const notify = useNotify();
  const [sub, setSub] = useState<number>(0); // 0=Collection, 1=Gacha, 2=Snacks

  const exclusiveSkins = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() === 'exclusive');
  const regularUnlocked = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() !== 'exclusive');
  const ownedSnacks = state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0);
  const totalSnacks = Object.values(state.gachaState.foodInventory).reduce((a, b) => a + b, 0);

  const openPetCare = (sk: GachaSkin) => {
    dialog.openDialog({
      id: `pet_care_${sk.id}`,
      render: (close, live) => <PetCareDialog pet={sk} state={live ?? state} onClose={close} />,
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, sub === 0 && styles.subTabActive]}
          onPress={() => setSub(0)}
        >
          <Text style={[styles.subTabText, sub === 0 && styles.subTabTextActive]}>
            🐾 {isZh ? '圖鑑' : 'Pets'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, sub === 1 && styles.subTabActive]}
          onPress={() => setSub(1)}
        >
          <Text style={[styles.subTabText, sub === 1 && styles.subTabTextActive]}>
            🎁 {isZh ? '扭蛋' : 'Gacha'}{state.gachaState.availableTickets > 0 ? ` (${state.gachaState.availableTickets})` : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, sub === 2 && styles.subTabActive]}
          onPress={() => setSub(2)}
        >
          <Text style={[styles.subTabText, sub === 2 && styles.subTabTextActive]}>
            🍓 {isZh ? '點心' : 'Snacks'}{totalSnacks > 0 ? ` (${totalSnacks})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {sub === 0 && (
        <ScrollView contentContainerStyle={styles.pad}>
          {/* Exclusive Pets */}
          {exclusiveSkins.length > 0 && (
            <View style={[styles.card, { marginBottom: 10 }]}>
              <Text style={styles.sectionTitle}>✨ {isZh ? '限定專屬' : 'Exclusive'} ({exclusiveSkins.length})</Text>
              <View style={styles.grid4}>
                {exclusiveSkins.map(sk => (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={isZh ? sk.nameZh : sk.nameEn}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={state.gachaState.petHearts[sk.id]?.hearts ?? 0}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    equipped={state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id}
                    onPress={() => openPetCare(sk)}
                  />
                ))}
              </View>
            </View>
          )}

          {/* Unlocked Gacha Pets */}
          <View style={[styles.card, { marginBottom: 10 }]}>
            <Text style={styles.sectionTitle}>⭐ {isZh ? '已解鎖寵物' : 'Unlocked Pets'} ({regularUnlocked.length})</Text>
            {regularUnlocked.length === 0 ? (
              <Text style={styles.mutedText}>
                {isZh ? '尚未抽到扭蛋寵物，去「扭蛋」分頁試試手氣吧！' : 'No gacha pets yet — check the Gacha tab!'}
              </Text>
            ) : (
              <View style={styles.grid4}>
                {regularUnlocked.map(sk => (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={isZh ? sk.nameZh : sk.nameEn}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={state.gachaState.petHearts[sk.id]?.hearts ?? 0}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    equipped={state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id}
                    onPress={() => openPetCare(sk)}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Starter Pets + Custom Photo Avatar */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>🐾 {isZh ? '基本角色' : 'Starter Pets'}</Text>
              <TouchableOpacity style={styles.actionPill} onPress={onPickCustomAvatar}>
                <Text style={styles.actionPillText}>📷 {isZh ? '自訂頭像' : 'Custom Photo'}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.grid4}>
              {state.starterPresets.map(pr => (
                <PetTile
                  key={pr.id}
                  id={pr.id}
                  label={pr.label}
                  hearts={state.gachaState.petHearts[pr.id]?.hearts ?? 3.0}
                  equipped={state.profile.avatarType === 'preset' && state.profile.avatarId === pr.id}
                  onPress={() =>
                    openPetCare({
                      id: pr.id,
                      nameEn: pr.label,
                      nameZh: pr.label,
                      rarity: 'common',
                      stars: '',
                      frame1Url: null,
                      frame2Url: null,
                      souvenirPostcardUrl: null,
                      seasonId: 'starter',
                      hasBundledDrawable: true,
                    })
                  }
                />
              ))}
            </View>
          </View>
        </ScrollView>
      )}

      {sub === 1 && (
        <ScrollView contentContainerStyle={styles.pad}>
          {/* Gacha Draw Card */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>
                {state.gachaSeason.themeIcon} {state.gachaSeason.seasonId}{' '}
                {isZh ? state.gachaSeason.titleZh : state.gachaSeason.titleEn}
              </Text>
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>🎟️ {state.gachaState.availableTickets}</Text>
              </View>
            </View>
            <View style={[styles.rowBetween, { marginTop: 6 }]}>
              <Text style={styles.mutedText}>
                {fmtNum(state.gachaState.stepsIntoCurrentTicket)} / {fmtNum(state.gachaState.effectiveStepsPerDraw)}{' '}
                {isZh ? '步' : 'steps'}
              </Text>
              <Text
                style={[
                  styles.mutedText,
                  state.gachaState.starDust >= state.gachaSeason.pityThreshold && {
                    color: COLORS.coral,
                    fontWeight: '800',
                  },
                ]}
              >
                ✨ {state.gachaState.starDust}/{state.gachaSeason.pityThreshold}
                {state.gachaState.starDust >= state.gachaSeason.pityThreshold
                  ? (isZh ? ' (保底就緒!)' : ' (Pity Ready!)')
                  : ''}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(100, Math.round((state.gachaState.stepsIntoCurrentTicket / Math.max(1, state.gachaState.effectiveStepsPerDraw)) * 100))}%`,
                    backgroundColor: COLORS.coral,
                  },
                ]}
              />
            </View>
            <TouchableOpacity
              disabled={state.gachaState.availableTickets <= 0 || state.isDrawingGacha}
              style={[styles.primaryBtn, { marginTop: 10 }, state.gachaState.availableTickets <= 0 && styles.disabledBtn]}
              onPress={() => PawPartyBridge.drawGacha()}
            >
              <Text style={styles.primaryBtnText}>
                {state.isDrawingGacha
                  ? '...'
                  : state.gachaState.availableTickets > 0
                    ? (isZh ? '🎁 抽一次扭蛋 (1 張券)' : '🎁 Draw Gacha (1 Ticket)')
                    : (isZh ? '繼續走路收集抽獎券！' : 'Walk more to earn tickets!')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Current Banner Roster */}
          <View style={[styles.card, { marginTop: 10 }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>
                {state.gachaSeason.themeIcon} {isZh ? '當期扭蛋角色' : 'Current Banner'}
              </Text>
              <View style={styles.chip}>
                <Text style={styles.chipText}>🔥 {isZh ? '當期 +5%' : 'Featured +5%'}</Text>
              </View>
            </View>
            <View style={styles.grid4}>
              {state.gachaSeason.skins.map(sk => {
                const unlocked = state.gachaState.unlockedSkinIds.includes(sk.id);
                return (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={isZh ? sk.nameZh : sk.nameEn}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={state.gachaState.petHearts[sk.id]?.hearts ?? 0}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    unlocked={unlocked}
                    equipped={state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id}
                    onPress={() => {
                      if (unlocked) {
                        openPetCare(sk);
                      } else {
                        notify.toast(
                          isZh ? '🔒 走路收集抽獎券來抽扭蛋解鎖喔！' : '🔒 Walk to earn tickets and draw Gacha to unlock!',
                          'info',
                        );
                      }
                    }}
                  />
                );
              })}
            </View>
          </View>
        </ScrollView>
      )}

      {sub === 2 && (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              🎒 {isZh ? '點心袋' : 'Snacks Bag'} ({totalSnacks})
            </Text>
            <Text style={styles.mutedText}>
              {isZh ? '點擊點心可送給好友，或在「圖鑑」點寵物餵食！' : 'Tap a snack to gift a friend, or tap any pet in Pets to feed!'}
            </Text>
            {ownedSnacks.length === 0 ? (
              <Text style={[styles.mutedText, { marginTop: 10 }]}>
                {isZh ? '點心袋空空的～把寵物養到 3♥ 以上每小時有機會幫忙尋寶喔！' : 'Bag is empty — pets above 3♥ forage snacks every hour!'}
              </Text>
            ) : (
              <View style={styles.grid4}>
                {ownedSnacks.map(f => {
                  const rt = RARITY_THEME[f.rarity] ?? RARITY_THEME.common;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.petTile, { backgroundColor: rt.bg, borderColor: rt.border }]}
                      onPress={() =>
                        dialog.openDialog({
                          id: `gift_snack_${f.id}`,
                          render: (close, live) => <GiftSnackDialog foodId={f.id} state={live ?? state} onClose={close} />,
                        })
                      }
                    >
                      <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
                      <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? f.nameZh : f.nameEn}</Text>
                      <Text style={styles.heartText}>×{state.gachaState.foodInventory[f.id]} (+{f.heartGain}♥)</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
