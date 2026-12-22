import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PetSprite } from '../components/PetSprite';
import { PawPartyBridge, type FallbackApkRelease } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { COLORS, styles } from '../theme';
import type { PawPartyState } from '../types';

interface SettingsTabProps {
  state: PawPartyState;
  stepSourceBadge: string;
  checkingOta: boolean;
  applyingOta: boolean;
  checkingShell: boolean;
  fallbackApkUpdate: FallbackApkRelease | null;
  onPickCustomAvatar: () => void;
  onManualOtaCheck: () => void;
  onManualShellCheck: () => void;
}

/**
 * Settings Tab — Language & BGM live ONLY in GlobalHeader (design_principle.md §2).
 * Visual priority: Quick Guide -> Avatar & Health Connect -> Profile & Room -> Versions & Updates.
 */
export function SettingsTab({
  state,
  stepSourceBadge,
  checkingOta,
  applyingOta,
  checkingShell,
  fallbackApkUpdate,
  onPickCustomAvatar,
  onManualOtaCheck,
  onManualShellCheck,
}: SettingsTabProps) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const [showGuide, setShowGuide] = useState(false);
  const [editName, setEditName] = useState(state.profile.displayName);
  const [editRoom, setEditRoom] = useState(state.profile.roomId);
  const msgsKey = state.profile.customMessages.join('\u0000');
  const [editMsgs, setEditMsgs] = useState<string[]>([0, 1, 2, 3, 4].map(i => state.profile.customMessages[i] ?? ''));

  useEffect(() => {
    setEditName(state.profile.displayName);
    setEditRoom(state.profile.roomId);
    setEditMsgs([0, 1, 2, 3, 4].map(i => state.profile.customMessages[i] ?? ''));
  }, [state.profile.displayName, state.profile.roomId, msgsKey]);

  const handleShareRoomCode = async () => {
    const code = (editRoom || state.profile.roomId).trim();
    if (!code) return;
    try {
      await Share.share({
        message: isZh
          ? `快來加入我的爪步派對房間！房間代碼：${code} 🐾`
          : `Join my PawParty room! Room ID: ${code} 🐾`,
      });
    } catch {
      notify.toast(isZh ? `房間代碼：${code}` : `Room ID: ${code}`, 'info');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.pad}>
      {/* Collapsible About Guide */}
      <TouchableOpacity style={[styles.card, { marginBottom: 10 }]} onPress={() => setShowGuide(v => !v)}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>📖 {isZh ? '玩法說明與關於' : 'How PawParty Works'}</Text>
          <Text style={styles.mutedText}>{showGuide ? '▲' : '▼'}</Text>
        </View>
        {showGuide && (
          <Text style={styles.postBody}>
            {isZh
              ? '• 每週競賽：每週日 00:00 台灣時間結算，第一名（2 人以上）獲得 +1 抽。\n• 房間共同目標：全房累積達標，每人獲得 +1 抽與 2 份稀有/史詩點心。\n• 寵物愛心 (0–5♥)：戳一戳、餵點心或一起走路增加愛心，最高 +20% 步數加成（當期角色再 +5%）。\n• 朋友圈與明信片：分享動態與明信片，養到 5♥ 可獲得專屬風景紀念明信片。'
              : '• Weekly Race: Resets Sun 00:00 TW; #1 (2+ walkers) earns +1 Gacha pull.\n• Weekly Co-op Goal: Hit the room target together for +1 pull & 2 Rare/Epic snacks.\n• Pet Hearts (0–5♥): Poke, feed snacks, or walk together for up to +20% Party boost (+5% featured).\n• Moments & Postcards: Post updates/cards, and raise any pet to 5♥ for its souvenir card.'}
          </Text>
        )}
      </TouchableOpacity>

      {/* Avatar & Health Connect Card */}
      <View style={[styles.card, { marginBottom: 10 }]}>
        <View style={styles.rowBetween}>
          <View style={[styles.rowCenter, { flex: 1 }]}>
            <PetSprite
              avatarType={state.profile.avatarType}
              avatarId={state.profile.avatarId}
              avatarBase64={state.profile.avatarBase64}
              frame1Url={state.profile.avatarFrame1Url}
              frame2Url={state.profile.avatarFrame2Url}
              size={46}
              animate
            />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={styles.sectionTitle} numberOfLines={1}>{state.profile.displayName}</Text>
              <Text style={styles.rawStepsText}>{stepSourceBadge}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.actionPill} onPress={onPickCustomAvatar}>
            <Text style={styles.actionPillText}>📷 {isZh ? '換照片' : 'Photo'}</Text>
          </TouchableOpacity>
        </View>
        {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 10 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
            <Text style={styles.primaryBtnText}>{isZh ? '授權 Health Connect' : 'Allow Health Connect'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Profile & Room (Primary Settings Card — above Updates!) */}
      <View style={[styles.card, { marginBottom: 10 }]}>
        <Text style={styles.sectionTitle}>👤 {isZh ? '基本設定與房間' : 'Profile & Room'}</Text>
        <Text style={styles.fieldLabel}>{isZh ? '暱稱' : 'Display Name'}</Text>
        <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Display Name" maxLength={24} />
        <Text style={styles.fieldLabel}>{isZh ? '房間代碼' : 'Room ID'}</Text>
        <View style={[styles.rowCenter, { gap: 8 }]}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={editRoom}
            onChangeText={t => setEditRoom(t.toUpperCase())}
            placeholder="Room ID"
            autoCapitalize="characters"
            maxLength={20}
          />
          <TouchableOpacity style={styles.actionPill} onPress={handleShareRoomCode}>
            <Text style={styles.actionPillText}>📤 {isZh ? '分享' : 'Share'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.fieldLabel}>{isZh ? '我的 5 句跑步對話' : 'My 5 Running Messages'}</Text>
        {editMsgs.map((m, idx) => (
          <TextInput
            key={idx}
            style={[styles.input, { marginTop: 6 }]}
            value={m}
            onChangeText={val => setEditMsgs(prev => prev.map((x, i) => (i === idx ? val : x)))}
            placeholder={`${isZh ? '跑步對話' : 'Message'} ${idx + 1}`}
            maxLength={40}
          />
        ))}
        <TouchableOpacity
          disabled={state.isLoading || editName.trim().length === 0}
          style={[styles.primaryBtn, { marginTop: 12 }, (state.isLoading || editName.trim().length === 0) && styles.disabledBtn]}
          onPress={() =>
            PawPartyBridge.updateProfile({
              displayName: editName.trim(),
              customMessages: editMsgs,
              roomId: editRoom.trim(),
            })
          }
        >
          <Text style={styles.primaryBtnText}>{state.isLoading ? '...' : (isZh ? '儲存設定' : 'Save Settings')}</Text>
        </TouchableOpacity>
        <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 10 }]}>
          ID: {state.profile.userId.slice(0, 12)}
        </Text>
      </View>

      {/* Unified Versions & Updates Card (Secondary maintenance controls) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🔄 {isZh ? '版本與更新' : 'Versions & Updates'}</Text>

        {/* Row 1: Content Patch */}
        <View style={styles.versionRow}>
          <View style={styles.rowBetween}>
            <Text style={styles.versionLabel}>✨ {isZh ? '遊戲內容 (Content)' : 'Content Patch'}</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionPillText}>
                v{state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
              </Text>
            </View>
          </View>
          <Text style={styles.mutedText}>
            {isZh ? '介面、活動與修復 — 免重新安裝，點擊即可秒更新。' : 'UI, events & fixes — updates in seconds without reinstalling.'}
          </Text>
          <TouchableOpacity
            style={[styles.outlineBtn, { marginTop: 8 }]}
            disabled={checkingOta || applyingOta}
            onPress={onManualOtaCheck}
          >
            <Text style={styles.outlineBtnText}>
              {checkingOta
                ? (isZh ? '檢查遊戲內容中...' : 'Checking Content...')
                : (isZh ? '✨ 檢查遊戲內容更新' : '✨ Check Content Update')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Row 2: App Shell */}
        <View style={[styles.versionRow, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.versionLabel}>📦 {isZh ? '應用程式主體 (App Shell)' : 'App Shell'}</Text>
            <View style={[styles.versionPill, { backgroundColor: '#F3EEEA' }]}>
              <Text style={[styles.versionPillText, { color: COLORS.espresso }]}>
                v{state.nativeVersionName} (#{state.nativeVersionCode})
              </Text>
            </View>
          </View>
          <Text style={styles.mutedText}>
            {isZh ? '底層計步、小工具與系統功能 — 僅偶爾需要更新。' : 'Core Android engine, widgets & sensors — rarely needs updating.'}
          </Text>

          {state.nativeUpdate ? (
            <View style={styles.shellUpdateBox}>
              <Text style={styles.playerName}>
                🎉 {isZh ? `有新版主體 v${state.nativeUpdate.versionName}` : `New App Shell v${state.nativeUpdate.versionName}`}
              </Text>
              {!!state.nativeUpdate.releaseNotes && (
                <Text style={styles.mutedText}>{state.nativeUpdate.releaseNotes}</Text>
              )}
              {state.isDownloadingNativeUpdate && (
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.round(Math.max(0, Math.min(1, state.nativeUpdateProgress ?? 0)) * 100)}%`, backgroundColor: COLORS.coral },
                    ]}
                  />
                </View>
              )}
              {!!state.nativeUpdateStatus && <Text style={styles.infoText}>{state.nativeUpdateStatus}</Text>}
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 8 }]}
                disabled={state.isDownloadingNativeUpdate}
                onPress={() => PawPartyBridge.installNativeApkUpdate()}
              >
                <Text style={styles.primaryBtnText}>
                  {state.isDownloadingNativeUpdate
                    ? `${isZh ? '下載中' : 'Downloading'} ${Math.round(Math.max(0, Math.min(1, state.nativeUpdateProgress ?? 0)) * 100)}%`
                    : (isZh ? `⬇️ 下載並安裝主體 v${state.nativeUpdate.versionName}` : `⬇️ Install App Shell v${state.nativeUpdate.versionName}`)}
                </Text>
              </TouchableOpacity>
            </View>
          ) : fallbackApkUpdate ? (
            <View style={styles.shellUpdateBox}>
              <Text style={styles.playerName}>
                🎉 {isZh ? `有新版主體 v${fallbackApkUpdate.versionName}` : `New App Shell v${fallbackApkUpdate.versionName}`}
              </Text>
              {!!fallbackApkUpdate.releaseNotes && (
                <Text style={styles.mutedText}>{fallbackApkUpdate.releaseNotes}</Text>
              )}
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 8 }]}
                onPress={() => Linking.openURL(fallbackApkUpdate.downloadUrl)}
              >
                <Text style={styles.primaryBtnText}>
                  {isZh ? `⬇️ 下載主體 APK v${fallbackApkUpdate.versionName}` : `⬇️ Download APK v${fallbackApkUpdate.versionName}`}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.outlineBtn, { marginTop: 8 }]}
              disabled={checkingShell || state.isCheckingNativeUpdate}
              onPress={onManualShellCheck}
            >
              <Text style={styles.outlineBtnText}>
                {checkingShell || state.isCheckingNativeUpdate
                  ? (isZh ? '檢查主體版本中...' : 'Checking App Shell...')
                  : (isZh ? '📦 檢查主體版本更新' : '📦 Check App Shell Update')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
