import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, ScrollView, StyleSheet, Text, TouchableOpacity, View, type TextStyle } from 'react-native';
import { NativeSvg } from '../components/ui/NativeVisuals';
import { SVG_RELIEF_TIP_RIBBON } from '../components/ui/ThemeSvgs';
import { COLORS, getUiTheme } from '../theme';

export type NotifyTone = 'info' | 'success' | 'warning' | 'error' | 'update';

export interface BannerItem {
  id: string;
  tone: NotifyTone;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  dismissible?: boolean;
  onDismiss?: () => void;
  priority?: number; // higher shows first
}

interface ToastItem {
  id: number;
  tone: NotifyTone;
  message: string;
}

interface NotificationActionsValue {
  toast: (message: string, tone?: NotifyTone, durationMs?: number) => void;
  setBanner: (banner: BannerItem) => void;
  dismissBanner: (id: string) => void;
}

const NotificationActionsContext = createContext<NotificationActionsValue | null>(null);
const ToastStateContext = createContext<ToastItem | null>(null);
const BannerStateContext = createContext<BannerItem[]>([]);

/**
 * Unified In-App Notification Library (design_principle.md §4):
 * - Tier 1: Toast (`notify.toast`) — ephemeral pill above bottom tab bar
 * - Tier 2: Global Top Banner (`notify.setBanner`) — actionable bar visible on ANY tab
 *
 * Actions live in a stable context so calling `notify.toast()` only re-renders
 * `<ToastOverlay />` and NEVER re-renders App, tabs, or dialogs.
 */
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [currentToast, setCurrentToast] = useState<ToastItem | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastSeq = useRef(0);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const toast = useCallback((message: string, tone: NotifyTone = 'success', durationMs = 2400) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    const id = ++toastSeq.current;
    setCurrentToast({ id, tone, message });
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null;
      setCurrentToast(prev => (prev?.id === id ? null : prev));
    }, durationMs);
  }, []);

  const setBanner = useCallback((banner: BannerItem) => {
    setBanners(prev => {
      const next = prev.filter(b => b.id !== banner.id);
      next.push(banner);
      next.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
      return next;
    });
  }, []);

  const dismissBanner = useCallback((id: string) => {
    setBanners(prev => prev.filter(b => b.id !== id));
  }, []);

  const actions = useMemo(
    () => ({ toast, setBanner, dismissBanner }),
    [toast, setBanner, dismissBanner],
  );

  return (
    <NotificationActionsContext.Provider value={actions}>
      <BannerStateContext.Provider value={banners}>
        <ToastStateContext.Provider value={currentToast}>
          {children}
        </ToastStateContext.Provider>
      </BannerStateContext.Provider>
    </NotificationActionsContext.Provider>
  );
}

/**
 * Single reusable Toast renderer — mounted in the main screen when no dialog is open,
 * and inside DialogHost's <Modal> when a dialog IS open (so toasts are never hidden
 * behind Android's Modal window).
 */
export function ToastOverlay({ inModal = false }: { inModal?: boolean }) {
  const currentToast = useContext(ToastStateContext);
  if (!currentToast) return null;
  return (
    <View pointerEvents="none" style={[notifyStyles.toastWrap, inModal && { bottom: 28 }]}>
      <View
        style={[
          notifyStyles.toastPill,
          currentToast.tone === 'error' && notifyStyles.toastError,
          currentToast.tone === 'warning' && notifyStyles.toastWarn,
        ]}
      >
        <Text
          style={[
            notifyStyles.toastText,
            currentToast.tone === 'error' && { color: '#FFF' },
            currentToast.tone === 'warning' && { color: COLORS.espresso },
          ]}
        >
          {currentToast.message}
        </Text>
      </View>
    </View>
  );
}

export function useNotify(): NotificationActionsValue {
  const ctx = useContext(NotificationActionsContext);
  if (!ctx) throw new Error('useNotify must be used inside NotificationProvider');
  return ctx;
}

/**
 * Strictly 1-line horizontal marquee text: measures unconstrained single-line text width
 * and smoothly scrolls left-to-right (ping-pong) whenever the text overflows the banner width.
 */
function BannerMarqueeText({ text, style }: { text: string; style: (TextStyle | false | undefined)[] }) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    translateX.stopAnimation();
    translateX.setValue(0);
    const overflow = contentWidth - containerWidth;
    if (containerWidth <= 0 || overflow <= 2) return;

    const scrollLeftMs = Math.max(1800, Math.round(overflow * 24));
    const scrollRightMs = Math.max(1200, Math.round(overflow * 16));
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1100),
        Animated.timing(translateX, {
          toValue: -overflow,
          duration: scrollLeftMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.delay(1000),
        Animated.timing(translateX, {
          toValue: 0,
          duration: scrollRightMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      translateX.setValue(0);
    };
  }, [containerWidth, contentWidth, text, translateX]);

  return (
    <View
      style={{ width: '100%', height: 24, overflow: 'hidden', justifyContent: 'center' }}
      onLayout={e => {
        const w = Math.floor(e.nativeEvent.layout.width);
        if (w !== containerWidth) setContainerWidth(w);
      }}
    >
      <ScrollView
        horizontal
        scrollEnabled={false}
        pointerEvents="none"
        showsHorizontalScrollIndicator={false}
        style={{ height: 24 }}
        contentContainerStyle={{ alignItems: 'center', height: 24 }}
        onContentSizeChange={w => {
          const rounded = Math.ceil(w);
          if (rounded !== contentWidth) setContentWidth(rounded);
        }}
      >
        <Animated.View style={{ transform: [{ translateX }] }}>
          <Text style={style} numberOfLines={1}>
            {text}
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/**
 * Renders the highest-priority global banner:
 * - High-priority actionable banners (`priority >= 50`: updates, offline, errors) dock beneath GlobalHeader.
 * - Low-priority informational tips (`priority < 50`) float cleanly above the bottom nav bar with
 *   `ellipsizeMode="tail"` so they NEVER cause a 36px full-screen layout shift or clip mid-glyph.
 */
export function GlobalBannerSlot() {
  const banners = useContext(BannerStateContext);
  const { dismissBanner } = useNotify();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard?.addListener?.('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard?.addListener?.('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub?.remove?.();
      hideSub?.remove?.();
    };
  }, []);

  if (banners.length === 0) return null;
  const top = banners[0];
  const isUpdate = top.tone === 'update';
  const isError = top.tone === 'error';
  const isWarn = top.tone === 'warning';
  const isFloatingTip = (top.priority ?? 0) < 50;
  if (isFloatingTip && keyboardVisible) return null;

  const uiTheme = getUiTheme();
  const isDarkGlass = uiTheme === 'darkglass';
  const isRelief = uiTheme === 'relief';
  const isSketch = uiTheme === 'sketch';
  const isClassic = uiTheme === 'classic';
  const isCelestial = uiTheme === 'celestial';
  const isUkiyoe = uiTheme === 'ukiyoe';
  const isDark = isCelestial || isDarkGlass;

  return (
    <View
      style={[
        isFloatingTip ? notifyStyles.floatingTipBanner : notifyStyles.banner,
        isFloatingTip && isSketch && {
          borderRadius: 12,
          backgroundColor: '#FFF9E0',
          borderWidth: 1.75,
          borderColor: '#23203A',
          borderBottomWidth: 3,
          borderBottomColor: '#23203A',
        },
        isFloatingTip && isClassic && {
          borderRadius: 16,
          backgroundColor: '#E8F9F0',
          borderWidth: 1.25,
          borderColor: '#A7E2C5',
        },
        isFloatingTip && isDarkGlass && {
          borderRadius: 18,
          backgroundColor: 'rgba(18, 28, 52, 0.92)',
          borderWidth: 1.25,
          borderColor: 'rgba(186, 214, 255, 0.30)',
        },
        isFloatingTip && isRelief && {
          borderRadius: 0,
          backgroundColor: 'transparent',
          borderWidth: 0,
          height: 44,
          paddingHorizontal: 18,
        },
        isFloatingTip && isCelestial && {
          borderRadius: 10,
          backgroundColor: 'rgba(13, 12, 17, 0.94)',
          borderWidth: 1.25,
          borderColor: 'rgba(232, 217, 178, 0.50)',
        },
        isFloatingTip && isUkiyoe && {
          borderRadius: 4,
          backgroundColor: '#FAF2E1',
          borderWidth: 1.75,
          borderColor: '#1A2636',
        },
        isUpdate && notifyStyles.bannerUpdate,
        isError && notifyStyles.bannerError,
        isWarn && notifyStyles.bannerWarn,
      ]}
    >
      {isFloatingTip && isRelief && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <NativeSvg xml={SVG_RELIEF_TIP_RIBBON} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
        </View>
      )}
      <TouchableOpacity
        disabled={!top.onAction}
        style={{ flex: 1, alignSelf: 'stretch', overflow: 'hidden', justifyContent: 'center' }}
        onPress={top.onAction}
      >
        {isFloatingTip ? (
          <Text
            style={[
              notifyStyles.bannerText,
              isDark && { color: COLORS.espresso },
              isRelief && { color: '#2B2623' },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {top.message}
          </Text>
        ) : (
          <BannerMarqueeText
            text={top.message}
            style={[
              notifyStyles.bannerText,
              isUpdate && { color: '#FFF' },
              isError && { color: '#B02A1E' },
              isWarn && { color: '#8A5300' },
            ]}
          />
        )}
      </TouchableOpacity>
      {!!top.actionLabel && !!top.onAction && (
        <TouchableOpacity
          onPress={top.onAction}
          style={[
            notifyStyles.bannerAction,
            isUpdate && { backgroundColor: 'rgba(255,255,255,0.22)' },
            isFloatingTip && isRelief && {
              backgroundColor: '#FAF8F4',
              borderRadius: 16,
              borderWidth: 1.25,
              borderColor: '#FFFFFF',
              borderBottomWidth: 2.5,
              borderBottomColor: '#AFA699',
              borderRightWidth: 1.5,
              borderRightColor: '#BDB4A7',
              elevation: 3,
            },
          ]}
        >
          <Text
            style={[
              notifyStyles.bannerActionText,
              isUpdate && { color: '#FFF' },
              isFloatingTip && isRelief && { color: '#8C5937' },
            ]}
          >
            {top.actionLabel}
          </Text>
        </TouchableOpacity>
      )}
      {top.dismissible !== false && (
        <TouchableOpacity
          onPress={() => {
            top.onDismiss?.();
            dismissBanner(top.id);
          }}
          style={{ paddingLeft: 10, paddingVertical: 2 }}
        >
          <Text
            style={[
              notifyStyles.bannerDismiss,
              isUpdate && { color: '#FFF' },
              isError && { color: '#B02A1E' },
              isFloatingTip && isRelief && { color: '#706860' },
            ]}
          >
            ✕
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const notifyStyles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    overflow: 'hidden',
    backgroundColor: '#E1F7EE',
    borderBottomWidth: 1,
    borderBottomColor: '#C5EBDC',
    paddingHorizontal: 14,
  },
  floatingTipBanner: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 82,
    zIndex: 40,
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(232, 255, 244, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 12,
  },
  bannerUpdate: {
    backgroundColor: COLORS.coral,
    borderBottomColor: '#D95638',
  },
  bannerError: {
    backgroundColor: '#FDECEC',
    borderBottomColor: '#F5C6C6',
  },
  bannerWarn: {
    backgroundColor: '#FFF4DC',
    borderBottomColor: '#F3D699',
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#157A5C',
  },
  bannerAction: {
    marginLeft: 8,
    backgroundColor: 'rgba(21, 122, 92, 0.14)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  bannerActionText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#157A5C',
  },
  bannerDismiss: {
    fontSize: 13,
    fontWeight: '800',
    color: '#157A5C',
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 72,
    alignItems: 'center',
    zIndex: 999,
  },
  toastPill: {
    backgroundColor: '#3B2820',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  toastError: {
    backgroundColor: '#C0392B',
  },
  toastWarn: {
    backgroundColor: COLORS.gold,
  },
  toastText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});
