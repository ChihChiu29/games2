import React, { useEffect, useRef } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { useDialog } from '../dialogs/DialogHost';
import { PlatformBridge } from '../platformBridge';
import { COLORS } from '../theme';
import type { PawPartyState } from '../types';

export interface SystemAnnouncementDoc {
  id?: string;
  enabled?: boolean;
  expiresAtMs?: number;
  icon?: string;
  titleEn?: string;
  titleZh?: string;
  titleKo?: string;
  subtitleEn?: string;
  subtitleZh?: string;
  subtitleKo?: string;
  bodyEn?: string;
  bodyZh?: string;
  bodyKo?: string;
  ctaEn?: string;
  ctaZh?: string;
  ctaKo?: string;
  actionTab?: 'party' | 'pets' | 'chat' | 'history' | 'settings';
}

const KV_DISMISSED_KEY = 'dismissed_system_announcement_id';
const DIALOG_ID = 'system_announcement_dialog';
const MIN_CHECK_INTERVAL_MS = 30_000;

const TAB_INDEX: Record<string, number> = {
  party: 0,
  pets: 1,
  chat: 2,
  history: 3,
  settings: 4,
};

function pickLocalized(
  lang: string,
  en?: string,
  zh?: string,
  ko?: string,
): string {
  if (lang === 'zh') return (zh || en || ko || '').trim();
  if (lang === 'ko') return (ko || en || zh || '').trim();
  return (en || zh || ko || '').trim();
}

/**
 * Fetches server-driven system announcements from Firestore `appConfig/announcement`
 * on app launch and foreground resume, showing each announcement ID once in a themed AppDialog.
 */
export function useSystemAnnouncement(
  state: PawPartyState | null,
  onNavigateTab?: (tabIndex: number) => void,
) {
  const dialog = useDialog();
  const lang = state?.language ?? 'en';
  const isReady = Boolean(state?.profile?.userId);

  const lastCheckedRef = useRef<number>(0);
  const shownIdRef = useRef<string | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const langRef = useRef<string>(lang);
  langRef.current = lang;
  const navRef = useRef(onNavigateTab);
  navRef.current = onNavigateTab;

  useEffect(() => {
    if (!isReady || !PlatformBridge.isAvailable()) return;

    let cancelled = false;

    const checkAnnouncement = async (force: boolean) => {
      if (cancelled || inFlightRef.current) return;
      const now = Date.now();
      if (!force && now - lastCheckedRef.current < MIN_CHECK_INTERVAL_MS) return;
      lastCheckedRef.current = now;
      inFlightRef.current = true;
      try {
        const res = await PlatformBridge.fs.getDoc<SystemAnnouncementDoc>('appConfig/announcement');
        if (cancelled || !res.exists || !res.data) return;
        const doc = res.data;
        const id = (doc.id ?? '').trim();
        if (!doc.enabled || !id) return;
        if (typeof doc.expiresAtMs === 'number' && doc.expiresAtMs > 0 && Date.now() > doc.expiresAtMs) {
          return;
        }
        if (shownIdRef.current === id) return;

        const dismissedId = await PlatformBridge.kv.get(KV_DISMISSED_KEY).catch(() => null);
        if (cancelled || dismissedId === id) {
          shownIdRef.current = id;
          return;
        }

        const curLang = langRef.current;
        const title = pickLocalized(curLang, doc.titleEn, doc.titleZh, doc.titleKo);
        const body = pickLocalized(curLang, doc.bodyEn, doc.bodyZh, doc.bodyKo);
        if (!title && !body) return;

        const subtitle = pickLocalized(curLang, doc.subtitleEn, doc.subtitleZh, doc.subtitleKo) || undefined;
        const cta =
          pickLocalized(curLang, doc.ctaEn, doc.ctaZh, doc.ctaKo) ||
          (curLang === 'zh' ? '太棒了！' : curLang === 'ko' ? '확인!' : 'Awesome!');
        const icon = (doc.icon ?? '').trim() || '📣';
        const targetTab = doc.actionTab ? TAB_INDEX[doc.actionTab] : undefined;

        shownIdRef.current = id;

        const persistDismiss = () => {
          PlatformBridge.kv.set(KV_DISMISSED_KEY, id).catch(() => {});
        };

        dialog.openDialog({
          id: DIALOG_ID,
          dismissible: true,
          onDismiss: persistDismiss,
          render: close => (
            <AppDialog
              icon={icon}
              title={title || 'PawParty'}
              subtitle={subtitle}
              dismissible
              onClose={() => {
                persistDismiss();
                close();
              }}
              footer={
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.ctaBtn, { backgroundColor: COLORS.coral }]}
                  onPress={() => {
                    persistDismiss();
                    close();
                    if (typeof targetTab === 'number') {
                      navRef.current?.(targetTab);
                    }
                  }}
                >
                  <Text style={styles.ctaText}>{cta}</Text>
                </TouchableOpacity>
              }
            >
              <View style={styles.bodyWrap}>
                <Text style={[styles.bodyText, { color: COLORS.espresso }]}>{body}</Text>
              </View>
            </AppDialog>
          ),
        });
      } catch {
        // Silent fail — never interrupt gameplay if offline or doc missing
      } finally {
        inFlightRef.current = false;
      }
    };

    checkAnnouncement(true);

    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        checkAnnouncement(false);
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [isReady, dialog]);
}

const styles = StyleSheet.create({
  bodyWrap: {
    paddingVertical: 6,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 23,
  },
  ctaBtn: {
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
