import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PetSprite } from '../components/PetSprite';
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

export function PetsTab({ state, allUnlockedSkins, onPickCustomAvatar }: PetsTabProps) {
  const isZh = state.language === 'zh';
  const dialog = useDialog();
  const notify = useNotify();
  const exclusiveSkins = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() === 'exclusive');

  const openPetCare = (sk: GachaSkin) => {
    dialog.openDialog({
      id: `pet_care_${sk.id}`,
      render: (close, live) => <PetCareDialog pet={sk} state={live ?? state} onClose={close} />,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.pad}>
      {/* Gacha Banner Header */}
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

      {/* Exclusive Pets */}
      {exclusiveSkins.length > 0 && (
        <View style={[styles.card, { marginTop: 10 }]}>
          <Text style={styles.sectionTitle}>✨ {isZh ? '限定專屬' : 'Exclusive'} ({exclusiveSkins.length})</Text>
          <View style={styles.grid4}>
            {exclusiveSkins.map(sk => {
              const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
              const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
              const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.legend;
              return (
                <TouchableOpacity
                  key={sk.id}
                  style={[
                    styles.petTile,
                    { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: 1.5 },
                    equipped && styles.petTileActive,
                  ]}
                  onPress={() => openPetCare(sk)}
                >
                  <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} rarity={sk.rarity} />
                  <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                  <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Current Banner */}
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
            const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
            const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
            const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;
            return (
              <TouchableOpacity
                key={sk.id}
                style={[
                  styles.petTile,
                  unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: sk.rarity === 'legend' ? 2 : 1.3 },
                  equipped && styles.petTileActive,
                ]}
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
              >
                <PetSprite
                  avatarType="preset"
                  avatarId={sk.id}
                  frame1Url={sk.frame1Url}
                  frame2Url={sk.frame2Url}
                  size={44}
                  animate={equipped}
                  silhouette={!unlocked}
                  rarity={unlocked ? sk.rarity : undefined}
                />
                <Text style={[styles.tileLabel, unlocked && { color: rt.text }]} numberOfLines={2}>
                  {unlocked ? (isZh ? sk.nameZh : sk.nameEn) : '???'}
                </Text>
                {unlocked && <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* All Unlocked Pets */}
      <View style={[styles.card, { marginTop: 10 }]}>
        <Text style={styles.sectionTitle}>⭐ {isZh ? '已解鎖寵物' : 'Unlocked Pets'} ({allUnlockedSkins.length})</Text>
        {allUnlockedSkins.length === 0 ? (
          <Text style={styles.mutedText}>
            {isZh ? '尚未抽到扭蛋寵物，先試試抽一次吧！' : 'No gacha pets unlocked yet — try your first draw above!'}
          </Text>
        ) : (
          <View style={styles.grid4}>
            {allUnlockedSkins.map(sk => {
              const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
              const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
              const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;
              return (
                <TouchableOpacity
                  key={sk.id}
                  style={[
                    styles.petTile,
                    { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: sk.rarity === 'legend' ? 2 : 1.3 },
                    equipped && styles.petTileActive,
                  ]}
                  onPress={() => openPetCare(sk)}
                >
                  <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} rarity={sk.rarity} />
                  <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                  <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Snacks Bag */}
      <View style={[styles.card, { marginTop: 10 }]}>
        <Text style={styles.sectionTitle}>
          🎒 {isZh ? '點心袋' : 'Snacks Bag'} ({Object.values(state.gachaState.foodInventory).reduce((a, b) => a + b, 0)})
        </Text>
        <Text style={styles.mutedText}>
          {isZh ? '點擊點心可送給好友，或點擊寵物餵食！' : 'Tap a snack to gift a friend, or tap any pet to feed!'}
        </Text>
        {state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0).length === 0 ? (
          <Text style={[styles.mutedText, { marginTop: 8 }]}>
            {isZh ? '點心袋空空的～把寵物養到 3♥ 以上每小時有機會幫忙尋寶喔！' : 'Bag is empty — pets above 3♥ forage snacks every hour!'}
          </Text>
        ) : (
          <View style={styles.grid4}>
            {state.foodCatalog
              .filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0)
              .map(f => {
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

      {/* Starter / Basic Pets + Custom Photo Avatar */}
      <View style={[styles.card, { marginTop: 10 }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>🐾 {isZh ? '基本角色' : 'Starter Pets'}</Text>
          <TouchableOpacity style={styles.actionPill} onPress={onPickCustomAvatar}>
            <Text style={styles.actionPillText}>📷 {isZh ? '自訂頭像' : 'Custom Photo'}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.grid4}>
          {state.starterPresets.map(pr => {
            const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === pr.id;
            const h = state.gachaState.petHearts[pr.id]?.hearts ?? 3.0;
            return (
              <TouchableOpacity
                key={pr.id}
                style={[styles.petTile, equipped && styles.petTileActive]}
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
              >
                <PetSprite avatarType="preset" avatarId={pr.id} size={44} animate={equipped} />
                <Text style={styles.tileLabel} numberOfLines={1}>{pr.label}</Text>
                <Text style={styles.heartText}>♥{h.toFixed(1)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}
