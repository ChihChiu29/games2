import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useDialog } from '../dialogs/DialogHost';
import { t3 } from '../i18n';
import {
  fetchLatestGithubApkRelease,
  PawPartyBridge,
  type FallbackApkRelease,
} from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import type { OtaCheckResult, PawPartyState } from '../types';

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
 * Click-to-update orchestrator for both Content Patch (OTA) and App Shell (APK) updates.
 * Drives GlobalBannerSlot priority 100 (OTA) and priority 90 (App Shell) without auto-updating.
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
  const latestStateRef = useRef<PawPartyState | null>(null);
  latestStateRef.current = state;

  // Periodic silent check-only OTA poll on mount & foreground resume (every 15 min)
  useEffect(() => {
    let lastOtaCheckMs = Date.now();
    const runSilentOtaCheck = (ver?: string, code?: number) => {
      PawPartyBridge.checkOtaAvailable(
        ver ?? latestStateRef.current?.activeJsVersion,
        code ?? latestStateRef.current?.nativeVersionCode,
      )
        .then(res => {
          if (res?.updated) setOtaBanner(res);
        })
        .catch(() => {});
    };

    if (state?.initialized) {
      runSilentOtaCheck(state.activeJsVersion, state.nativeVersionCode);
    }

    const appStateSub = AppState?.addEventListener?.('change', nextState => {
      if (nextState === 'active' && Date.now() - lastOtaCheckMs >= 15 * 60_000) {
        lastOtaCheckMs = Date.now();
        runSilentOtaCheck();
      }
    });
    return () => {
      appStateSub?.remove?.();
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
                title={isZh ? `有新版主體 v${res.versionName}` : `New App Shell v${res.versionName}`}
                message={
                  res.releaseNotes ||
                  (isZh
                    ? '可直接在設定頁點擊「下載並安裝主體」進行更新。'
                    : 'Tap "Install App Shell" in Settings to update.')
                }
                onClose={close}
              />
            ),
          });
        } else {
          notify.toast(
            isZh
              ? `📦 主體已是最新版本 (v${state.nativeVersionName})！`
              : `📦 App Shell is up to date (v${state.nativeVersionName})!`,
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
              title={
                isZh
                  ? `有新版主體 v${res.latest!.versionName}`
                  : `New App Shell v${res.latest!.versionName}`
              }
              message={
                res.latest!.releaseNotes ||
                (isZh
                  ? '點擊「下載 APK」透過瀏覽器下載並安裝新版主體！'
                  : 'Tap "Download APK" to download and install the new App Shell!')
              }
              cancelLabel={isZh ? '稍後' : 'Later'}
              confirmLabel={isZh ? '下載 APK' : 'Download APK'}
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
          isZh
            ? `📦 主體已是最新版本 (v${state.nativeVersionName})！`
            : `📦 App Shell is up to date (v${state.nativeVersionName})!`,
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
          isZh ? '無法連線檢查遊戲內容版本' : 'Could not reach update server',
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
              title={
                isZh
                  ? `發現遊戲內容更新 v${res.version}`
                  : `Content Patch v${res.version} Available`
              }
              message={
                (isZh ? res.changelogZh : res.changelogEn) ||
                (isZh
                  ? '無需重新安裝主體程式，是否立即下載並套用？'
                  : 'No app reinstall needed — download and apply now?')
              }
              cancelLabel={isZh ? '稍後' : 'Later'}
              confirmLabel={isZh ? '立即更新' : 'Update Now'}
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
            ? isZh
              ? `✨ 遊戲內容已是最新版本 (v${res.version})`
              : `✨ Content Patch is up to date (v${res.version})`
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
