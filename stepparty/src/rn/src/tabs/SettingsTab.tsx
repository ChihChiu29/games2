import React, { useEffect, useState } from 'react';
import { AppState, Image, Linking, ScrollView, Share, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SKETCH_BRUSH_RULE_URI, SKETCH_WASHI_TAPE_URI } from '../assets/sketchThemeAssets';
import { PetSprite } from '../components/PetSprite';
import { useDialog } from '../dialogs/DialogHost';
import { HOW_TO_PLAY_DIALOG_ID, HowToPlayDialog } from '../dialogs/HowToPlayDialog';
import {
  PERMISSION_SETUP_DIALOG_ID,
  PermissionSetupDialog,
} from '../dialogs/PermissionSetupDialog';
import { t3 } from '../i18n';
import { PawPartyBridge, type FallbackApkRelease } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { PlatformBridge } from '../platformBridge';
import {
  applyUiTheme,
  COLORS,
  getUiTheme,
  styles,
  subscribeUiTheme,
  type UiTheme,
} from '../theme';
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
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const dialog = useDialog();
  const [editName, setEditName] = useState(state.profile.displayName);
  const [editRoom, setEditRoom] = useState(state.profile.roomId);
  const msgsKey = state.profile.customMessages.join('\u0000');
  const [editMsgs, setEditMsgs] = useState<string[]>([0, 1, 2, 3, 4].map(i => state.profile.customMessages[i] ?? ''));
  const [bgSyncEnabled, setBgSyncEnabled] = useState<boolean>(true);
  const [bgSyncInterval, setBgSyncInterval] = useState<number>(15);
  const [hcReady, setHcReady] = useState<boolean>(false);
  const [hcBgSupported, setHcBgSupported] = useState<boolean>(false);
  const [hcBgGranted, setHcBgGranted] = useState<boolean | null>(null);
  const [batteryUnrestricted, setBatteryUnrestricted] = useState<boolean | null>(null);
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => getUiTheme());
  const workSupported = PlatformBridge.work.isAvailable();

  useEffect(() => subscribeUiTheme(t => setUiTheme(t)), []);

  useEffect(() => {
    let active = true;
    const refreshPermStatus = () => {
      PlatformBridge.perm
        .getStatus()
        .then(st => {
          if (active && st) {
            setHcReady(st.healthConnect);
            setHcBgSupported(st.healthBackgroundSupported !== false);
            setHcBgGranted(st.healthBackground);
            setBatteryUnrestricted(st.ignoringBatteryOptimizations);
          }
        })
        .catch(() => {});
    };
    if (workSupported) {
      PlatformBridge.work
        .getConfig()
        .then(cfg => {
          if (!active) return;
          setBgSyncEnabled(cfg.enabled);
          setBgSyncInterval(cfg.intervalMinutes);
        })
        .catch(() => {});
    }
    refreshPermStatus();
    const sub = AppState?.addEventListener?.('change', next => {
      if (next === 'active') refreshPermStatus();
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, [workSupported]);

  const handleConfigureBgSync = async (nextEnabled: boolean, nextInterval?: number) => {
    if (!workSupported) {
      notify.toast(
        t3(lang, 'Requires App Shell v4.33+', '需要主程式 v4.33+ 才能調整背景同步', '앱 셸 v4.33+가 필요합니다'),
        'info',
      );
      return;
    }
    try {
      const updated = await PlatformBridge.work.configure({
        enabled: nextEnabled,
        intervalMinutes: nextInterval ?? bgSyncInterval,
      });
      setBgSyncEnabled(updated.enabled);
      setBgSyncInterval(updated.intervalMinutes);
      notify.toast(
        updated.enabled
          ? t3(
              lang,
              `🔄 Background sync ON (every ${updated.intervalMinutes}m)`,
              `🔄 已開啟背景同步（每 ${updated.intervalMinutes} 分鐘）`,
              `🔄 백그라운드 동기화 켜짐 (${updated.intervalMinutes}분마다)`,
            )
          : t3(
              lang,
              '⏸️ Background sync OFF (saves battery; syncs when app opens)',
              '⏸️ 已關閉背景同步（更省電，打開 App 時同步）',
              '⏸️ 백그라운드 동기화 꺼짐 (배터리 절약)',
            ),
        'info',
      );
    } catch {
      notify.toast(
        t3(lang, 'Failed to update background sync', '更新背景同步設定失敗', '백그라운드 동기화 설정 실패'),
        'error',
      );
    }
  };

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
        message: t3(
          lang,
          `Join my PawParty room! Room ID: ${code} 🐾`,
          `快來加入我的爪步派對房間！房間代碼：${code} 🐾`,
          `내 포파티 방에 함께 걸어요! 방 코드: ${code} 🐾`,
        ),
      });
    } catch {
      notify.toast(t3(lang, `Room ID: ${code}`, `房間代碼：${code}`, `방 코드: ${code}`), 'info');
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
      {/* Multi-page Illustrated Tutorial Dialog Launcher */}
      <TouchableOpacity
        style={[styles.card, { marginBottom: 10 }]}
        onPress={() =>
          dialog.openDialog({
            id: HOW_TO_PLAY_DIALOG_ID,
            render: (close, liveState) => {
              const s = liveState ?? state;
              const liveStepsPerDraw =
                s.gachaState.effectiveStepsPerDraw > 0
                  ? s.gachaState.effectiveStepsPerDraw
                  : s.gachaSeason.stepsPerDraw;
              return (
                <HowToPlayDialog
                  lang={s.language}
                  stepsPerDraw={liveStepsPerDraw}
                  onClose={close}
                />
              );
            },
          })
        }
      >
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>
              📖 {t3(lang, 'How PawParty Works', '玩法說明與圖解教學', '포파티 이용 가이드')}
            </Text>
            <Text style={[styles.mutedText, { marginTop: 2 }]}>
              {t3(
                lang,
                '5-page illustrated guide (race, pets, park, postcards & sync)',
                '5 頁圖文教學（步數賽、寵物加成、公園、明信片與同步）',
                '5페이지 일러스트 가이드 (레이스, 펫, 파크, 엽서, 동기화)',
              )}
            </Text>
          </View>
          <Text style={[styles.mutedText, { fontSize: 16, marginLeft: 8 }]}>›</Text>
        </View>
      </TouchableOpacity>

      {/* Appearance / Theme Picker */}
      <View style={[styles.card, { marginBottom: 10 }, uiTheme === 'sketch' && { marginTop: 6, overflow: 'visible' }]}>
        {uiTheme === 'sketch' && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -11,
              left: 0,
              right: 0,
              alignItems: 'center',
            }}
          >
            <Image
              source={{ uri: SKETCH_WASHI_TAPE_URI }}
              resizeMode="contain"
              style={{
                width: 96,
                height: 20,
                transform: [{ rotate: '1.5deg' }],
              }}
            />
          </View>
        )}
        <Text style={styles.sectionTitle}>
          🎨 {t3(lang, 'Appearance', '介面風格', '테마 스타일')}
        </Text>
        {uiTheme === 'sketch' && (
          <View pointerEvents="none" style={{ marginTop: 3, marginBottom: 2 }}>
            <Image
              source={{ uri: SKETCH_BRUSH_RULE_URI }}
              resizeMode="stretch"
              style={{ width: 112, height: 9, opacity: 0.72 }}
            />
          </View>
        )}
        <Text style={[styles.mutedText, { marginTop: 2, marginBottom: 8 }]}>
          {t3(
            lang,
            'Switch between warm glass, classic, or paper journal style.',
            '自由切換暖光玻璃、經典或手帳風介面。',
            '웜 글래스, 클래식, 다이어리 스타일 중 선택하세요.',
          )}
        </Text>
        <View style={[styles.rowCenter, { gap: 6 }]}>
          {([
            {
              key: 'glass' as UiTheme,
              label: t3(lang, '✨ Glass', '✨ 暖光玻璃', '✨ 글래스'),
            },
            {
              key: 'classic' as UiTheme,
              label: t3(lang, '☀️ Classic', '☀️ 經典', '☀️ 클래식'),
            },
            {
              key: 'sketch' as UiTheme,
              label: t3(lang, '📓 Journal', '📓 手帳風', '📓 다이어리'),
            },
          ]).map(opt => {
            const active = uiTheme === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  active ? styles.primaryBtn : styles.outlineBtn,
                  { flex: 1, paddingVertical: 9, paddingHorizontal: 4 },
                ]}
                onPress={() => {
                  if (uiTheme === opt.key) return;
                  applyUiTheme(opt.key, true);
                  notify.toast(
                    opt.key === 'glass'
                      ? t3(lang, 'Switched to Warm Glass', '已切換至暖光玻璃風格', '웜 글래스 테마로 변경됨')
                      : opt.key === 'sketch'
                        ? t3(lang, 'Switched to Paper Journal', '已切換至手帳風', '다이어리 테마로 변경됨')
                        : t3(lang, 'Switched to Classic', '已切換至經典風格', '클래식 테마로 변경됨'),
                    'info',
                  );
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    active ? styles.primaryBtnText : styles.outlineBtnText,
                    { fontSize: 12 },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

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
            <Text style={styles.actionPillText}>📷 {t3(lang, 'Photo', '換照片', '사진')}</Text>
          </TouchableOpacity>
        </View>
        {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 10 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
            <Text style={styles.primaryBtnText}>{t3(lang, 'Allow Health Connect', '授權 Health Connect', 'Health Connect 허용')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.outlineBtn, { marginTop: 8 }]}
          onPress={() =>
            dialog.openDialog({
              id: PERMISSION_SETUP_DIALOG_ID,
              render: (close, liveState) => (
                <PermissionSetupDialog state={liveState ?? state} onClose={close} />
              ),
            })
          }
        >
          <Text style={styles.outlineBtnText}>
            🛡️ {t3(lang, 'Permissions & Step Setup Checklist', '權限與步數設定檢查表', '권한 및 걸음 수 설정 체크리스트')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Profile & Room (Primary Settings Card — above Updates!) */}
      <View style={[styles.card, { marginBottom: 10 }]}>
        <Text style={styles.sectionTitle}>👤 {t3(lang, 'Profile & Room', '基本設定與房間', '프로필 및 방 설정')}</Text>
        <Text style={styles.fieldLabel}>{t3(lang, 'Display Name', '暱稱', '닉네임')}</Text>
        <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder={t3(lang, 'Display Name', '暱稱', '닉네임')} maxLength={24} />
        <Text style={styles.fieldLabel}>{t3(lang, 'Room ID', '房間代碼', '방 코드')}</Text>
        <View style={[styles.rowCenter, { gap: 8 }]}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={editRoom}
            onChangeText={t => setEditRoom(t.toUpperCase())}
            placeholder={t3(lang, 'Room ID', '房間代碼', '방 코드')}
            autoCapitalize="characters"
            maxLength={20}
          />
          <TouchableOpacity style={styles.actionPill} onPress={handleShareRoomCode}>
            <Text style={styles.actionPillText}>📤 {t3(lang, 'Share', '分享', '공유')}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.fieldLabel}>{t3(lang, 'My 5 Running Messages', '我的 5 句跑步對話', '내 러닝 말풍선 5개')}</Text>
        {editMsgs.map((m, idx) => (
          <TextInput
            key={idx}
            style={[styles.input, { marginTop: 6 }]}
            value={m}
            onChangeText={val => setEditMsgs(prev => prev.map((x, i) => (i === idx ? val : x)))}
            placeholder={`${t3(lang, 'Message', '跑步對話', '메시지')} ${idx + 1}`}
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
          <Text style={styles.primaryBtnText}>{state.isLoading ? '...' : t3(lang, 'Save Settings', '儲存設定', '설정 저장')}</Text>
        </TouchableOpacity>
        <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 10 }]}>
          ID: {state.profile.userId.slice(0, 12)}
        </Text>
      </View>

      {/* Notifications Status & Quick Test */}
      <View style={[styles.card, { marginBottom: 10 }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>
            🔔 {t3(lang, 'Notifications', '系統通知', '알림 설정')}
          </Text>
          <View
            style={[
              styles.chip,
              state.notificationsEnabled === false
                ? { backgroundColor: '#FDECEC' }
                : styles.chipDone,
            ]}
          >
            <Text
              style={[
                styles.chipText,
                state.notificationsEnabled === false
                  ? { color: '#C0392B' }
                  : styles.chipTextDone,
              ]}
            >
              {state.notificationsEnabled === false
                ? t3(lang, '⚠️ Disabled', '⚠️ 未開啟', '⚠️ 꺼짐')
                : t3(lang, '✓ Enabled', '✓ 已開啟', '✓ 켜짐')}
            </Text>
          </View>
        </View>
        <Text style={styles.mutedText}>
          {t3(
            lang,
            'Receive alerts when friends @mention you, share postcards, or cheer for your pet.',
            '當朋友 @標記你、分享明信片或幫你加油時，立刻發送系統通知。',
            '친구가 @멘션하거나 엽서를 공유하거나 응원할 때 바로 알림을 받아요.',
          )}
        </Text>
        <View style={[styles.rowBetween, { marginTop: 8, gap: 8 }]}>
          <TouchableOpacity
            style={[styles.outlineBtn, { flex: 1 }]}
            onPress={() => PawPartyBridge.openNotificationSettings()}
          >
            <Text style={styles.outlineBtnText}>
              ⚙️ {t3(lang, 'Notification Settings', '開啟通知設定', '알림 설정 열기')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.smallPrimaryBtn, { paddingHorizontal: 14, paddingVertical: 10 }]}
            onPress={async () => {
              const ok = await PawPartyBridge.sendTestNotification();
              if (ok) {
                notify.toast(
                  t3(lang, '🔔 Test notification sent!', '🔔 已發送測試通知！', '🔔 테스트 알림을 보냈어요!'),
                  'success',
                );
              } else {
                notify.toast(
                  t3(lang, '⚠️ Notifications disabled — tap Settings to allow', '⚠️ 通知未開啟 — 請點擊設定允許通知', '⚠️ 알림이 꺼져 있어요 — 설정에서 허용해 주세요'),
                  'warning',
                );
                PawPartyBridge.openNotificationSettings();
              }
            }}
          >
            <Text style={styles.primaryBtnText}>
              🔔 {t3(lang, 'Test', '測試', '테스트')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Background Step Sync (OTA-Controlled via Generic PlatformBridge.work) */}
      <View style={[styles.card, { marginBottom: 10 }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>
            🔄 {t3(lang, 'Background Step Sync', '背景自動同步', '백그라운드 동기화')}
          </Text>
          <TouchableOpacity
            style={[
              styles.chip,
              bgSyncEnabled ? styles.chipDone : { backgroundColor: '#F2ECE7' },
            ]}
            onPress={() => handleConfigureBgSync(!bgSyncEnabled)}
          >
            <Text
              style={[
                styles.chipText,
                bgSyncEnabled ? styles.chipTextDone : { color: COLORS.muted },
              ]}
            >
              {bgSyncEnabled
                ? t3(lang, '✓ On', '✓ 開啟', '✓ 켜짐')
                : t3(lang, 'Off', '關閉', '꺼짐')}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.mutedText}>
          {bgSyncEnabled
            ? t3(
                lang,
                `Syncs steps & Home Widget every ${bgSyncInterval} min in the background. Instant @mention pushes still arrive via FCM even if turned off.`,
                `每 ${bgSyncInterval} 分鐘在背景同步步數與桌面小工具。即使關閉，好友 @標記與明信片即時推播仍會正常送達。`,
                `${bgSyncInterval}분마다 백그라운드에서 걸음 수와 위젯을 동기화합니다. 꺼도 @멘션 즉시 푸시는 정상 도착해요.`,
              )
            : t3(
                lang,
                'Disabled to save battery — steps sync whenever you open PawParty. Instant FCM pushes still work.',
                '已關閉以節省電力 — 打開爪步派對時再同步步數，即時推播仍正常運作。',
                '배터리 절약을 위해 꺼짐 — 앱을 열 때 동기화되며 즉시 푸시는 유지됩니다.',
              )}
        </Text>
        {bgSyncEnabled && (
          <View style={[styles.rowCenter, { marginTop: 8, gap: 6, flexWrap: 'wrap' }]}>
            {[15, 30, 60, 180].map(mins => {
              const active = bgSyncInterval === mins;
              const label = mins >= 60 ? `${mins / 60}h` : `${mins}m`;
              return (
                <TouchableOpacity
                  key={mins}
                  style={[
                    styles.actionPill,
                    active && { backgroundColor: COLORS.coral },
                  ]}
                  onPress={() => handleConfigureBgSync(true, mins)}
                >
                  <Text style={[styles.actionPillText, active && { color: '#FFFFFF' }]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {bgSyncEnabled && hcReady && hcBgSupported && hcBgGranted === false && (
          <TouchableOpacity
            style={[styles.outlineBtn, { marginTop: 8 }]}
            onPress={async () => {
              const launched = await PlatformBridge.perm.requestHealthBackground();
              if (!launched) {
                PlatformBridge.system.openSettings('health_connect');
              }
            }}
          >
            <Text style={styles.outlineBtnText}>
              💚 {t3(lang, 'Allow Health Connect Background Read', '開啟 Health Connect 背景讀取權限', 'Health Connect 백그라운드 읽기 허용')}
            </Text>
          </TouchableOpacity>
        )}
        {bgSyncEnabled && batteryUnrestricted !== null && (
          <TouchableOpacity
            style={[styles.outlineBtn, { marginTop: 8 }]}
            onPress={() => {
              PlatformBridge.system.openSettings('battery').catch(() => {});
            }}
          >
            <Text style={styles.outlineBtnText}>
              🔋{' '}
              {batteryUnrestricted
                ? t3(
                    lang,
                    'Unrestricted Battery: ✓ On (Optional)',
                    '電池不受限制：✓ 已開啟（選用）',
                    '배터리 최적화 제외: ✓ 켜짐 (선택)',
                  )
                : t3(
                    lang,
                    'Optional: Allow Unrestricted Battery for Background Sync',
                    '選用：設定電池不受限制以穩定背景同步',
                    '선택: 백그라운드 동기화용 배터리 최적화 제외',
                  )}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Unified Versions & Updates Card (Secondary maintenance controls) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🔄 {t3(lang, 'Versions & Updates', '版本與更新', '버전 및 업데이트')}</Text>

        {/* Row 1: Content Patch */}
        <View style={styles.versionRow}>
          <View style={styles.rowBetween}>
            <Text style={styles.versionLabel}>✨ {t3(lang, 'Content Patch', '遊戲內容 (Content)', '콘텐츠 패치')}</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionPillText}>
                v{state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
              </Text>
            </View>
          </View>
          <Text style={styles.mutedText}>
            {t3(lang, 'UI, events & fixes — updates in seconds without reinstalling.', '介面、活動與修復 — 免重新安裝，點擊即可秒更新。', 'UI·이벤트·버그 수정 — 재설치 없이 몇 초 만에 업데이트돼요.')}
          </Text>
          <TouchableOpacity
            style={[styles.outlineBtn, { marginTop: 8 }]}
            disabled={checkingOta || applyingOta}
            onPress={onManualOtaCheck}
          >
            <Text style={styles.outlineBtnText}>
              {checkingOta
                ? t3(lang, 'Checking Content...', '檢查遊戲內容中...', '콘텐츠 확인 중...')
                : t3(lang, '✨ Check Content Update', '✨ 檢查遊戲內容更新', '✨ 콘텐츠 업데이트 확인')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Row 2: App Shell */}
        <View style={[styles.versionRow, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.versionLabel}>📦 {t3(lang, 'App Shell', '應用程式主體 (App Shell)', '앱 셸 (App Shell)')}</Text>
            <View style={[styles.versionPill, { backgroundColor: '#F3EEEA' }]}>
              <Text style={[styles.versionPillText, { color: COLORS.espresso }]}>
                v{state.nativeVersionName} (#{state.nativeVersionCode})
              </Text>
            </View>
          </View>
          <Text style={styles.mutedText}>
            {t3(lang, 'Core Android engine, widgets & sensors — rarely needs updating.', '底層計步、小工具與系統功能 — 僅偶爾需要更新。', '핵심 엔진·위젯·센서 — 가끔씩만 업데이트가 필요해요.')}
          </Text>

          {state.nativeUpdate ? (
            <View style={styles.shellUpdateBox}>
              <Text style={styles.playerName}>
                🎉 {t3(lang, `New App Shell v${state.nativeUpdate.versionName}`, `有新版主體 v${state.nativeUpdate.versionName}`, `새 앱 셸 v${state.nativeUpdate.versionName}`)}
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
                    ? `${t3(lang, 'Downloading', '下載中', '다운로드 중')} ${Math.round(Math.max(0, Math.min(1, state.nativeUpdateProgress ?? 0)) * 100)}%`
                    : t3(lang, `⬇️ Install App Shell v${state.nativeUpdate.versionName}`, `⬇️ 下載並安裝主體 v${state.nativeUpdate.versionName}`, `⬇️ 앱 셸 설치 v${state.nativeUpdate.versionName}`)}
                </Text>
              </TouchableOpacity>
            </View>
          ) : fallbackApkUpdate ? (
            <View style={styles.shellUpdateBox}>
              <Text style={styles.playerName}>
                🎉 {t3(lang, `New App Shell v${fallbackApkUpdate.versionName}`, `有新版主體 v${fallbackApkUpdate.versionName}`, `새 앱 셸 v${fallbackApkUpdate.versionName}`)}
              </Text>
              {!!fallbackApkUpdate.releaseNotes && (
                <Text style={styles.mutedText}>{fallbackApkUpdate.releaseNotes}</Text>
              )}
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 8 }]}
                onPress={() => {
                  Linking.openURL(fallbackApkUpdate.downloadUrl).catch(() => {});
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {t3(lang, `⬇️ Download APK v${fallbackApkUpdate.versionName}`, `⬇️ 下載主體 APK v${fallbackApkUpdate.versionName}`, `⬇️ APK 다운로드 v${fallbackApkUpdate.versionName}`)}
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
                  ? t3(lang, 'Checking App Shell...', '檢查主體版本中...', '앱 셸 확인 중...')
                  : t3(lang, '📦 Check App Shell Update', '📦 檢查主體版本更新', '📦 앱 셸 업데이트 확인')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
