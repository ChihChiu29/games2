import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useDialog } from '../dialogs/DialogHost';
import { t3 } from '../i18n';
import {
  fetchLatestGithubApkRelease,
  PawPartyBridge,
  type FallbackApkRelease,
} from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { ConnectivityService } from '../services/connectivityService';
import type { OtaCheckResult, PawPartyState } from '../types';
import { isAppActive, onAppResume } from '../utils/appLifecycle';

export interface UpdatesChannelSlice {
  nativeVersionName: string;
  nativeVersionCode: number;
  activeJsVersion: string;
  isUsingOta: boolean;
  nativeUpdate: PawPartyState['nativeUpdate'];
  availableOtaUpdate: PawPartyState['availableOtaUpdate'];
  isCheckingNativeUpdate: boolean;
  isDownloadingNativeUpdate: boolean;
  nativeUpdateProgress: number;
}

/**
 * Update orchestrator for both Content Patch (OTA) and App Shell (APK) updates.
 * Auto-applies OTA Content Patches on cold start & foreground resume with a progress modal
 * (falling back to GlobalBannerSlot priority 100 on failure/mid-session push), and drives
 * click-to-update App Shell (APK) banners at priority 90.
 */
export function useUpdateOrchestrator(state: PawPartyState | null, updates: UpdatesChannelSlice) {
  const dialog = useDialog();
  const notify = useNotify();
  const lang = state?.language ?? 'en';
  const isZh = lang === 'zh';

  const [otaBanner, setOtaBanner] = useState<OtaCheckResult | null>(null);
  const [fallbackApkUpdate, setFallbackApkUpdate] = useState<FallbackApkRelease | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [applyingOta, setApplyingOta] = useState(false);
  const [checkingShell, setCheckingShell] = useState(false);
  const checkingShellRef = useRef(false);
  const autoUpdatingRef = useRef(false);
  const attemptedAutoVersionsRef = useRef<Set<string>>(new Set());
  const latestStateRef = useRef<PawPartyState | null>(null);
  latestStateRef.current = state;
  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  // Auto-check & auto-apply OTA Content Patch on app open (cold start) and foreground resume (background -> active).
  // Shows a clean "New update detected — Auto-updating..." dialog, downloads & verifies SHA-256, and reloads automatically.
  // Fails safely back to the manual banner with per-session version dedup so it never loops.
  useEffect(() => {
    if (!state?.initialized || Platform.OS === 'web') return;
    let cancelled = false;
    let lastCheckMs = 0;

    const checkAndAutoApplyOta = async () => {
      if (cancelled || autoUpdatingRef.current) return;
      if (!isAppActive()) return;
      const cur = latestStateRef.current;
      if (!cur || !cur.initialized || ConnectivityService.isOffline(cur)) return;

      lastCheckMs = Date.now();
      const res = await PawPartyBridge.checkOtaAvailable(
        cur.activeJsVersion,
        cur.nativeVersionCode,
      ).catch(() => null);
      if (cancelled || !res?.updated || !res.version || res.version === cur.activeJsVersion) return;

      setOtaBanner(res);
      if (attemptedAutoVersionsRef.current.has(res.version)) return;
      if (!isAppActive()) return;

      attemptedAutoVersionsRef.current.add(res.version);
      autoUpdatingRef.current = true;
      setApplyingOta(true);

      const shownAtMs = Date.now();
      const curLang = latestStateRef.current?.language ?? cur.language;
      const targetVer = res.version;
      dialogRef.current.openDialog({
        id: 'auto_ota_updating',
        dismissible: false,
        render: () => (
          <AppDialog
            icon="✨"
            title={t3(
              curLang,
              `New Update v${targetVer} Detected`,
              `偵測到新版內容 v${targetVer}`,
              `새 업데이트 v${targetVer} 감지됨`,
            )}
            subtitle={t3(
              curLang,
              'Auto-updating now — this takes just a second...',
              '正在自動套用最新更新，請稍候幾秒鐘…',
              '자동으로 업데이트하고 있어요. 잠시만 기다려 주세요...',
            )}
            dismissible={false}
            onClose={() => {}}
            centerBody
          >
            <View style={{ alignItems: 'center', paddingVertical: 14, gap: 10 }}>
              <ActivityIndicator size="large" color="#E8725A" />
              <Text style={{ fontSize: 12.5, color: '#7D6A5B', textAlign: 'center' }}>
                {t3(
                  curLang,
                  'Downloading & verifying content patch…',
                  '下載並驗證遊戲內容套件中…',
                  '콘텐츠 패치를 다운로드 및 확인 중…',
                )}
              </Text>
            </View>
          </AppDialog>
        ),
      });

      try {
        const applied = await PawPartyBridge.checkOtaUpdate();
        if (applied?.updated) {
          // Ensure user briefly sees the "New Update vX.XX Detected" message (~1.2s min) before reload
          const remainingMs = 1200 - (Date.now() - shownAtMs);
          if (remainingMs > 0) {
            await new Promise(r => setTimeout(r, remainingMs));
          }
          PawPartyBridge.reloadApp();
          return;
        }
        dialogRef.current.closeDialog('auto_ota_updating');
        setOtaBanner(null);
      } catch (e: any) {
        dialogRef.current.closeDialog('auto_ota_updating');
        notifyRef.current.toast(
          t3(
            curLang,
            `Auto-update paused (${String(e?.message || 'network')}) — tap Update banner to retry`,
            `自動更新暫時失敗，可點擊上方更新橫幅重試`,
            `자동 업데이트가 일시 중단되었어요 — 상단 배너에서 다시 시도해 주세요`,
          ),
          'warning',
          3500,
        );
      } finally {
        autoUpdatingRef.current = false;
        setApplyingOta(false);
      }
    };

    checkAndAutoApplyOta().catch(() => {});

    const unsubResume = onAppResume(() => {
      if (Date.now() - lastCheckMs >= 60_000) {
        checkAndAutoApplyOta().catch(() => {});
      }
    });
    return () => {
      cancelled = true;
      unsubResume();
    };
  }, [state?.initialized]);

  const activeOtaBanner = updates.availableOtaUpdate?.updated
    ? updates.availableOtaUpdate
    : otaBanner?.updated
      ? otaBanner
      : null;

  const handleApplyOtaNow = async () => {
    if (applyingOta) return;
    setApplyingOta(true);
    try {
      const res = await PawPartyBridge.checkOtaUpdate();
      if (res.updated) {
        PawPartyBridge.reloadApp();
      } else {
        setOtaBanner(null);
        notify.toast(
          res.message ||
            t3(
              lang,
              `Up to date (v${res.version})`,
              `目前已是最新版本 (v${res.version})`,
              `최신 버전입니다 (v${res.version})`,
            ),
          'info',
        );
      }
    } catch (e: any) {
      notify.toast(String(e?.message || e), 'error', 3500);
    } finally {
      setApplyingOta(false);
    }
  };

  // OTA Content Patch banner (priority 100)
  useEffect(() => {
    if (activeOtaBanner) {
      notify.setBanner({
        id: 'ota_update',
        tone: 'update',
        priority: 100,
        message: applyingOta
          ? t3(
              lang,
              `⏳ Downloading Content Patch v${activeOtaBanner.version}...`,
              `⏳ 正在下載並套用遊戲內容 v${activeOtaBanner.version}...`,
              `⏳ 콘텐츠 패치 v${activeOtaBanner.version} 다운로드 중...`,
            )
          : t3(
              lang,
              `✨ Content Patch v${activeOtaBanner.version} available — Tap to update`,
              `✨ 有新版遊戲內容 v${activeOtaBanner.version}！點擊立即更新`,
              `✨ 콘텐츠 패치 v${activeOtaBanner.version} 출시 — 탭하여 업데이트`,
            ),
        actionLabel: applyingOta ? undefined : t3(lang, 'Update', '更新', '업데이트'),
        onAction: applyingOta ? undefined : handleApplyOtaNow,
        onDismiss: () => {
          setOtaBanner(null);
          PawPartyBridge.dismissOtaBanner();
        },
      });
    } else {
      notify.dismissBanner('ota_update');
    }
  }, [activeOtaBanner?.version, applyingOta, lang]);

  // App Shell (APK) update banner (priority 90)
  useEffect(() => {
    if (updates.nativeUpdate) {
      const ver = updates.nativeUpdate.versionName;
      const downloading = !!updates.isDownloadingNativeUpdate;
      const pct = Math.max(0, Math.min(100, Math.round((updates.nativeUpdateProgress ?? 0) * 100)));
      notify.setBanner({
        id: 'shell_update',
        tone: 'update',
        priority: 90,
        message: downloading
          ? t3(
              lang,
              `⬇️ Downloading App Shell v${ver}... ${pct}%`,
              `⬇️ 正在下載新版主程式 v${ver}... ${pct}%`,
              `⬇️ 앱 셸 v${ver} 다운로드 중... ${pct}%`,
            )
          : t3(
              lang,
              `📦 New App Shell v${ver} available — tap to download & install`,
              `📦 有新版主程式 v${ver}！點擊立即下載安裝`,
              `📦 새 앱 셸 v${ver} 출시 — 탭하여 다운로드 및 설치`,
            ),
        actionLabel: downloading ? undefined : t3(lang, 'Update', '更新', '업데이트'),
        onAction: downloading ? undefined : () => PawPartyBridge.installNativeApkUpdate(),
        onDismiss: downloading ? undefined : () => PawPartyBridge.dismissUpdateBanner(),
        dismissible: !downloading,
      });
    } else {
      notify.dismissBanner('shell_update');
    }
  }, [
    updates.nativeUpdate?.versionName,
    updates.isDownloadingNativeUpdate,
    updates.nativeUpdateProgress,
    lang,
  ]);

  const handleManualShellCheck = async () => {
    if (checkingShellRef.current || state?.isCheckingNativeUpdate || !state) return;
    checkingShellRef.current = true;
    setCheckingShell(true);
    try {
      if (state.nativeVersionCode >= 75) {
        PawPartyBridge.clearMessages();
        const res = await PawPartyBridge.checkNativeApkUpdate();
        if (res?.error) {
          notify.toast(res.error, 'error', 3500);
        } else if (res?.hasUpdate) {
          dialog.openDialog({
            id: 'shell_update_info',
            render: close => (
              <ConfirmDialog
                icon="📦"
                title={t3(lang, `New App Shell v${res.versionName}`, `有新版主體 v${res.versionName}`, `새 앱 셸 v${res.versionName}`)}
                message={
                  res.releaseNotes ||
                  t3(
                    lang,
                    'Tap "Install App Shell" in Settings to update.',
                    '可直接在設定頁點擊「下載並安裝主體」進行更新。',
                    '설정에서 "앱 셸 설치"를 탭해 업데이트하세요.',
                  )
                }
                onClose={close}
              />
            ),
          });
        } else {
          notify.toast(
            t3(
              lang,
              `📦 App Shell is up to date (v${state.nativeVersionName})!`,
              `📦 主體已是最新版本 (v${state.nativeVersionName})！`,
              `📦 앱 셸이 최신 버전이에요 (v${state.nativeVersionName})!`,
            ),
            'info',
          );
        }
        return;
      }

      const res = await fetchLatestGithubApkRelease(state.nativeVersionName);
      if (res.error) {
        notify.toast(res.error, 'error', 3500);
      } else if (res.hasUpdate && res.latest) {
        setFallbackApkUpdate(res.latest);
        const url = res.latest.downloadUrl;
        dialog.openDialog({
          id: 'shell_fallback_update',
          render: close => (
            <ConfirmDialog
              icon="📦"
              title={t3(
                lang,
                `New App Shell v${res.latest!.versionName}`,
                `有新版主體 v${res.latest!.versionName}`,
                `새 앱 셸 v${res.latest!.versionName}`,
              )}
              message={
                res.latest!.releaseNotes ||
                t3(
                  lang,
                  'Tap "Download APK" to download and install the new App Shell!',
                  '點擊「下載 APK」透過瀏覽器下載並安裝新版主體！',
                  '"APK 다운로드"를 탭해 새 앱 셸을 설치해 주세요!',
                )
              }
              cancelLabel={t3(lang, 'Later', '稍後', '나중에')}
              confirmLabel={t3(lang, 'Download APK', '下載 APK', 'APK 다운로드')}
              onConfirm={() => {
                Linking.openURL(url).catch(() => {});
              }}
              onClose={close}
            />
          ),
        });
      } else {
        setFallbackApkUpdate(null);
        notify.toast(
          t3(
            lang,
            `📦 App Shell is up to date (v${state.nativeVersionName})!`,
            `📦 主體已是最新版本 (v${state.nativeVersionName})！`,
            `📦 앱 셸이 최신 버전이에요 (v${state.nativeVersionName})!`,
          ),
          'info',
        );
      }
    } finally {
      checkingShellRef.current = false;
      setCheckingShell(false);
    }
  };

  const handleManualOtaCheck = async () => {
    if (checkingOta || applyingOta) return;
    setCheckingOta(true);
    try {
      const res = await PawPartyBridge.checkOtaAvailable(
        state?.activeJsVersion,
        state?.nativeVersionCode,
      );
      if (!res) {
        notify.toast(
          t3(lang, 'Could not reach update server', '無法連線檢查遊戲內容版本', '업데이트 서버에 연결할 수 없어요'),
          'error',
        );
        return;
      }
      if (res.updated) {
        setOtaBanner(res);
        dialog.openDialog({
          id: 'ota_confirm_apply',
          render: close => (
            <ConfirmDialog
              icon="✨"
              title={t3(
                lang,
                `Content Patch v${res.version} Available`,
                `發現遊戲內容更新 v${res.version}`,
                `콘텐츠 패치 v${res.version} 출시`,
              )}
              message={
                (isZh ? res.changelogZh : res.changelogEn) ||
                t3(
                  lang,
                  'No app reinstall needed — download and apply now?',
                  '無需重新安裝主體程式，是否立即下載並套用？',
                  '재설치 없이 바로 다운로드하여 적용할까요?',
                )
              }
              cancelLabel={t3(lang, 'Later', '稍後', '나중에')}
              confirmLabel={t3(lang, 'Update Now', '立即更新', '지금 업데이트')}
              onConfirm={handleApplyOtaNow}
              onClose={close}
            />
          ),
        });
      } else {
        setOtaBanner(null);
        const isUpToDate = !res.message || res.message.toLowerCase().startsWith('up to date');
        notify.toast(
          isUpToDate
            ? t3(
                lang,
                `✨ Content Patch is up to date (v${res.version})`,
                `✨ 遊戲內容已是最新版本 (v${res.version})`,
                `✨ 콘텐츠 패치가 최신 버전이에요 (v${res.version})`,
              )
            : res.message,
          'info',
        );
      }
    } catch (e: any) {
      notify.toast(String(e?.message || e), 'error', 3500);
    } finally {
      setCheckingOta(false);
    }
  };

  return {
    checkingOta,
    applyingOta,
    checkingShell,
    fallbackApkUpdate,
    handleManualOtaCheck,
    handleManualShellCheck,
  };
}
