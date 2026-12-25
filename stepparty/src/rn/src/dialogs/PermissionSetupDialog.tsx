import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import { COLORS, styles } from '../theme';
import type { PawPartyState } from '../types';

export const PERMISSION_SETUP_DIALOG_ID = 'permission_setup';

export interface PermissionStatusSnapshot {
  notifications: boolean;
  healthConnect: boolean;
  healthBackground: boolean;
  healthBackgroundSupported?: boolean;
  activityRecognition: boolean;
  ignoringBatteryOptimizations: boolean;
}

export interface PermissionCheckItem {
  id: 'health_connect' | 'health_background' | 'notifications' | 'battery' | 'activity';
  icon: string;
  title: string;
  subtitle: string;
  granted: boolean;
  actionLabel: string;
  onFix: () => void;
}

export interface PermissionChecklistResult {
  items: PermissionCheckItem[];
  allChecked: boolean;
  grantedCount: number;
  permStatus: PermissionStatusSnapshot | null;
  bgSyncEnabled: boolean;
}

export function buildPermissionChecklist(
  state: PawPartyState,
  permStatus: PermissionStatusSnapshot | null,
  bgSyncEnabled: boolean,
): PermissionChecklistResult {
  const lang = state.language;
  const items: PermissionCheckItem[] = [];
  const hasHealthConnect =
    state.stepSourceStatus === 'HEALTH_CONNECT_READY' ||
    state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION';

  // 1. Health Connect Steps Read (when Health Connect is available on this phone)
  if (hasHealthConnect) {
    const hcGranted =
      permStatus != null
        ? permStatus.healthConnect
        : state.stepSourceStatus === 'HEALTH_CONNECT_READY';
    items.push({
      id: 'health_connect',
      icon: '💚',
      title: t3(lang, 'Health Connect Steps', 'Health Connect 讀取步數', 'Health Connect 걸음 수'),
      subtitle: t3(
        lang,
        'Required to read your daily & weekly steps accurately.',
        '必須開啟才能準確讀取你的每日與每週步數。',
        '일일 및 주간 걸음 수를 정확히 읽기 위해 필요해요.',
      ),
      granted: hcGranted,
      actionLabel: t3(lang, 'Allow', '立即授權', '허용'),
      onFix: () => PawPartyBridge.requestHealthConnect(),
    });
  } else if (state.stepSourceStatus === 'HARDWARE_SENSOR_FALLBACK' && permStatus != null) {
    // Fallback for older Android devices without Health Connect
    items.push({
      id: 'activity',
      icon: '🏃',
      title: t3(lang, 'Physical Activity Sensor', '健身運動感測器權限', '신체 활동 센서 권한'),
      subtitle: t3(
        lang,
        'Required so your phone can count your steps.',
        '必須開啟才能使用手機計步感測器記錄步數。',
        '휴대폰 만보기 센서로 걸음 수를 측정하기 위해 필요해요.',
      ),
      granted: permStatus.activityRecognition,
      actionLabel: t3(lang, 'Open Settings', '開啟設定', '설정 열기'),
      onFix: () => {
        PlatformBridge.system.openSettings('app').catch(() => {});
      },
    });
  }

  // 2. Health Connect Background Read (Android 14/15+ when Background Sync is ON)
  if (
    hasHealthConnect &&
    bgSyncEnabled &&
    permStatus != null &&
    permStatus.healthBackgroundSupported !== false
  ) {
    items.push({
      id: 'health_background',
      icon: '🔄',
      title: t3(lang, 'Background Step Read', '背景讀取步數權限', '백그라운드 걸음 읽기'),
      subtitle: t3(
        lang,
        'Lets PawParty sync your steps every 15 min even when closed.',
        '讓爪步派對在 App 關閉時也能每 15 分鐘自動同步步數。',
        '앱이 닫혀 있어도 15분마다 자동으로 걸음 수를 동기화해요.',
      ),
      granted: permStatus.healthBackground,
      actionLabel: t3(lang, 'Allow', '立即授權', '허용'),
      onFix: () => {
        PlatformBridge.perm
          .requestHealthBackground()
          .then(launched => {
            if (!launched) {
              PlatformBridge.system.openSettings('health_connect').catch(() => {});
            }
          })
          .catch(() => {
            PlatformBridge.system.openSettings('health_connect').catch(() => {});
          });
      },
    });
  }

  // 3. Notifications
  const notifGranted =
    permStatus != null ? permStatus.notifications : state.notificationsEnabled !== false;
  items.push({
    id: 'notifications',
    icon: '🔔',
    title: t3(lang, 'Notifications', '系統通知權限', '알림 권한'),
    subtitle: t3(
      lang,
      'Get alerts for @mentions, postcards, cheers & room rewards.',
      '接收好友 @標記、明信片、加油與房間獎勵通知。',
      '친구의 @멘션, 엽서, 응원 및 방 보상 알림을 받아요.',
    ),
    granted: notifGranted,
    actionLabel: t3(lang, 'Enable', '開啟通知', '켜기'),
    onFix: () => PawPartyBridge.openNotificationSettings(),
  });

  // 4. Unrestricted Battery (when Background Sync is ON & native perm bridge is available)
  if (bgSyncEnabled && permStatus != null) {
    items.push({
      id: 'battery',
      icon: '🔋',
      title: t3(lang, 'Unrestricted Battery', '電池不受限制（背景同步）', '배터리 최적화 제외'),
      subtitle: t3(
        lang,
        'Prevents Android from pausing background step sync. Find PawParty → Unrestricted.',
        '避免系統在背景暫停自動同步。在清單找到「爪步派對」→ 設為不限制。',
        '안드로이드가 백그라운드 동기화를 중단하지 않게 PawParty를 제한 없음으로 설정하세요.',
      ),
      granted: permStatus.ignoringBatteryOptimizations,
      actionLabel: t3(lang, 'Settings', '前往設定', '설정'),
      onFix: () => {
        PlatformBridge.system.openSettings('battery').catch(() => {});
      },
    });
  }

  const grantedCount = items.filter(i => i.granted).length;
  return {
    items,
    allChecked: items.length > 0 && grantedCount === items.length,
    grantedCount,
    permStatus,
    bgSyncEnabled,
  };
}

export async function fetchPermissionChecklist(
  state: PawPartyState,
): Promise<PermissionChecklistResult> {
  const [permStatus, workCfg] = await Promise.all([
    PlatformBridge.perm.getStatus().catch(() => null),
    PlatformBridge.work.isAvailable()
      ? PlatformBridge.work.getConfig().catch(() => ({ enabled: true, intervalMinutes: 15 }))
      : Promise.resolve({ enabled: true, intervalMinutes: 15 }),
  ]);
  return buildPermissionChecklist(state, permStatus, workCfg.enabled);
}

export function PermissionSetupDialog({
  state,
  initialChecklist,
  onClose,
}: {
  state: PawPartyState;
  initialChecklist?: PermissionChecklistResult | null;
  onClose: () => void;
}) {
  const lang = state.language;
  const [permStatus, setPermStatus] = useState<PermissionStatusSnapshot | null>(
    initialChecklist?.permStatus ?? null,
  );
  const [bgSyncEnabled, setBgSyncEnabled] = useState<boolean>(
    initialChecklist?.bgSyncEnabled ?? true,
  );
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [nextPerm, nextWork] = await Promise.all([
        PlatformBridge.perm.getStatus().catch(() => null),
        PlatformBridge.work.isAvailable()
          ? PlatformBridge.work.getConfig().catch(() => ({ enabled: true, intervalMinutes: 15 }))
          : Promise.resolve({ enabled: true, intervalMinutes: 15 }),
      ]);
      setPermStatus(nextPerm);
      setBgSyncEnabled(nextWork.enabled);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!initialChecklist) {
      refresh().catch(() => {});
    }
    const sub = AppState?.addEventListener?.('change', next => {
      if (next === 'active') {
        refresh().catch(() => {});
        PawPartyBridge.syncSteps();
      }
    });
    return () => {
      sub?.remove?.();
    };
  }, [initialChecklist, refresh]);

  const checklist = buildPermissionChecklist(state, permStatus, bgSyncEnabled);
  const selfPlayer = state.roomCurrent?.players?.find(p => p.userId === state.profile.userId);
  const hcGrantedButZeroSteps =
    (state.stepSourceStatus === 'HEALTH_CONNECT_READY' || permStatus?.healthConnect === true) &&
    (selfPlayer?.todaySteps ?? 0) === 0 &&
    (selfPlayer?.rawWeeklySteps ?? 0) === 0;

  return (
    <AppDialog
      onClose={onClose}
      scrollEnabled
      title={t3(
        lang,
        '🛡️ Permissions Setup',
        '🛡️ 權限與步數設定檢查',
        '🛡️ 권한 및 걸음 수 설정',
      )}
      subtitle={
        checklist.allChecked
          ? t3(
              lang,
              '🎉 All permissions are enabled! You are ready to walk.',
              '🎉 所有必備權限皆已開啟！步數與通知都會自動同步。',
              '🎉 모든 필수 권한이 켜졌어요! 이제 자동으로 동기화됩니다.',
            )
          : t3(
              lang,
              `Turn on all ${checklist.items.length} items (${checklist.grantedCount}/${checklist.items.length} ready) so steps & alerts work accurately.`,
              `請開啟以下 ${checklist.items.length} 項權限（已完成 ${checklist.grantedCount}/${checklist.items.length}），確保步數與通知完全正常。`,
              `걸음 수와 알림이 정확히 동작하도록 ${checklist.items.length}가지 권한을 모두 켜주세요 (${checklist.grantedCount}/${checklist.items.length} 완료).`,
            )
      }
      footer={
        <View style={{ width: '100%', gap: 8 }}>
          <TouchableOpacity
            style={checklist.allChecked ? styles.primaryBtn : styles.outlineBtn}
            onPress={onClose}
          >
            <Text style={checklist.allChecked ? styles.primaryBtnText : styles.outlineBtnText}>
              {checklist.allChecked
                ? t3(lang, 'Done ✓', '完成 ✓', '완료 ✓')
                : t3(lang, 'Remind Me Next Time', '下次開啟再提醒', '다음에 다시 알림')}
            </Text>
          </TouchableOpacity>
          {!checklist.allChecked && (
            <TouchableOpacity
              disabled={refreshing}
              style={{ alignItems: 'center', paddingVertical: 4 }}
              onPress={() => {
                refresh().catch(() => {});
                PawPartyBridge.syncSteps();
              }}
            >
              <Text style={[styles.rawStepsText, { color: COLORS.coral, fontWeight: '700' }]}>
                {refreshing
                  ? '...'
                  : t3(lang, '↻ Re-check Status', '↻ 重新檢查權限狀態', '↻ 상태 다시 확인')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      }
    >
      <View style={{ width: '100%', gap: 8 }}>
        {checklist.items.map(item => (
          <View
            key={item.id}
            style={[
              localStyles.itemRow,
              item.granted ? localStyles.itemRowOk : localStyles.itemRowMissing,
            ]}
          >
            <View style={localStyles.itemHeader}>
              <Text style={localStyles.itemTitle}>
                {item.granted ? '✅' : '⚠️'} {item.icon} {item.title}
              </Text>
              {item.granted ? (
                <View style={[styles.chip, styles.chipDone]}>
                  <Text style={[styles.chipText, styles.chipTextDone]}>
                    {t3(lang, 'On', '已開啟', '켜짐')}
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.smallPrimaryBtn, { paddingHorizontal: 12, paddingVertical: 6 }]}
                  onPress={item.onFix}
                >
                  <Text style={[styles.primaryBtnText, { fontSize: 12 }]}>{item.actionLabel}</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text style={localStyles.itemSubtitle}>{item.subtitle}</Text>
          </View>
        ))}

        {/* Helpful step-source troubleshooting hint when Health Connect is granted but steps are still 0 */}
        {hcGrantedButZeroSteps && (
          <View style={localStyles.tipBox}>
            <Text style={localStyles.tipTitle}>
              💡 {t3(lang, 'Still showing 0 steps?', '步數仍顯示 0 步嗎？', '아직 0걸음으로 보이나요?')}
            </Text>
            <Text style={localStyles.tipBody}>
              {t3(
                lang,
                'Health Connect needs a fitness app (like Google Fit, Samsung Health, or Fitbit) to write steps into it. Tap below to check Connected Apps in Health Connect.',
                'Health Connect 本身不會計步，需要 Google Fit、Samsung Health 或 Fitbit 將步數寫入。點擊下方打開 Health Connect 檢查「已連結的應用程式」。',
                'Health Connect에 걸음 수를 기록하려면 Google Fit 또는 Samsung Health를 연결해야 해요. 아래에서 연결된 앱을 확인하세요.',
              )}
            </Text>
            <TouchableOpacity
              style={[styles.outlineBtn, { marginTop: 8, paddingVertical: 7 }]}
              onPress={() => {
                PlatformBridge.system.openSettings('health_connect').catch(() => {});
              }}
            >
              <Text style={[styles.outlineBtnText, { fontSize: 12 }]}>
                💚 {t3(lang, 'Open Health Connect', '打開 Health Connect 檢查來源', 'Health Connect 열기')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </AppDialog>
  );
}

const localStyles = StyleSheet.create({
  itemRow: {
    width: '100%',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
  },
  itemRowOk: {
    backgroundColor: '#F3FBF5',
    borderColor: '#CBEAD4',
  },
  itemRowMissing: {
    backgroundColor: '#FFF9F2',
    borderColor: '#F3D5BE',
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  itemSubtitle: {
    marginTop: 4,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.muted,
  },
  tipBox: {
    width: '100%',
    marginTop: 2,
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#F7F5FF',
    borderWidth: 1,
    borderColor: '#DFD9F8',
  },
  tipTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  tipBody: {
    marginTop: 4,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.muted,
  },
});
