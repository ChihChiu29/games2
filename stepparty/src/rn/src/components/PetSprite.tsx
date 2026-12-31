import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, type AppStateStatus, Easing, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { HAS_NATIVE_SPRITE, NativeSvg, PawSpriteNative } from './ui/NativeVisuals';

interface PetSpriteProps {
  avatarType: string;
  avatarId: string;
  avatarBase64?: string | null;
  frame1Url?: string | null;
  frame2Url?: string | null;
  size?: number;
  animate?: boolean;
  silhouette?: boolean;
  rarity?: 'common' | 'rare' | 'epic' | 'legend';
}

interface FlowAuraConfig {
  svg: string;
  durationMs: number;
}

function buildFlowAuraSvg(idPrefix: string, c1: string, c2: string, c3: string, peak1: number, peak2: number, peak3: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <radialGradient id="${idPrefix}a" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${c1}" stop-opacity="${peak1}"/>
      <stop offset="52%" stop-color="${c1}" stop-opacity="${(peak1 * 0.38).toFixed(2)}"/>
      <stop offset="100%" stop-color="${c1}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${idPrefix}b" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${c2}" stop-opacity="${peak2}"/>
      <stop offset="52%" stop-color="${c2}" stop-opacity="${(peak2 * 0.36).toFixed(2)}"/>
      <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${idPrefix}c" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="${peak3}"/>
      <stop offset="52%" stop-color="${c3}" stop-opacity="${(peak3 * 0.36).toFixed(2)}"/>
      <stop offset="100%" stop-color="${c3}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="37" cy="39" r="33" fill="url(#${idPrefix}a)"/>
  <circle cx="64" cy="44" r="31" fill="url(#${idPrefix}b)"/>
  <circle cx="48" cy="65" r="30" fill="url(#${idPrefix}c)"/>
</svg>`;
}

const FLOW_AURA: Record<'legend' | 'epic' | 'rare', FlowAuraConfig> = {
  legend: {
    svg: buildFlowAuraSvg('fl', '#F59E0B', '#FB7185', '#FDE047', 0.68, 0.56, 0.60),
    durationMs: 5600,
  },
  epic: {
    svg: buildFlowAuraSvg('fe', '#A855F7', '#EC4899', '#818CF8', 0.62, 0.50, 0.52),
    durationMs: 7200,
  },
  rare: {
    svg: buildFlowAuraSvg('fr', '#38BDF8', '#2DD4BF', '#60A5FA', 0.56, 0.46, 0.48),
    durationMs: 8800,
  },
};

// Pure-OTA sprite hotfix overrides (cache-busted URLs so repaired sprites from `banners/`
// always act as the single source of truth — including on postcards — without an APK rebuild)
const PUSHEEN_BASE = 'https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/banners/2026-12-pusheen-cats/sprites';
const SPRITE_URL_OVERRIDES: Record<string, { f1: string; f2: string }> = {
  chii_momonga: {
    f1: 'https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/banners/2026-12-santa-fluffy/sprites/ic_char_chii_momonga_1.png?v=2',
    f2: 'https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/banners/2026-12-santa-fluffy/sprites/ic_char_chii_momonga_2.png?v=2',
  },
  push_boba: { f1: `${PUSHEEN_BASE}/ic_char_push_boba_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_boba_2.png?v=2` },
  push_chef: { f1: `${PUSHEEN_BASE}/ic_char_push_chef_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_chef_2.png?v=2` },
  push_donut: { f1: `${PUSHEEN_BASE}/ic_char_push_donut_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_donut_2.png?v=2` },
  push_gamer: { f1: `${PUSHEEN_BASE}/ic_char_push_gamer_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_gamer_2.png?v=2` },
  push_pizza: { f1: `${PUSHEEN_BASE}/ic_char_push_pizza_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_pizza_2.png?v=2` },
  push_ramen: { f1: `${PUSHEEN_BASE}/ic_char_push_ramen_1.png?v=2`, f2: `${PUSHEEN_BASE}/ic_char_push_ramen_2.png?v=2` },
};

// Single shared fixed-pace clock (380ms per frame) so every animated pet runs at the exact same steady pace.
// Pauses while app is backgrounded and guards against TimingModule catch-up bursts on Android resume.
const TICK_MS = 380;
const MIN_TICK_GAP_MS = 300;
let sharedFrame: 1 | 2 = 1;
let sharedTimer: ReturnType<typeof setInterval> | null = null;
let lastTickMs = 0;
let appStateSub: { remove: () => void } | null = null;
const frameListeners = new Set<(f: 1 | 2) => void>();
const appActiveListeners = new Set<(active: boolean) => void>();
let isAppCurrentlyActive = Platform.OS === 'web' || AppState.currentState === 'active';

function ensureAppStateSub() {
  if (!appStateSub && Platform.OS !== 'web') {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
}

function maybeReleaseAppStateSub() {
  if (frameListeners.size === 0 && appActiveListeners.size === 0) {
    appStateSub?.remove();
    appStateSub = null;
  }
}

function startSharedClock() {
  if (sharedTimer || frameListeners.size === 0) return;
  lastTickMs = Date.now();
  sharedTimer = setInterval(() => {
    const now = Date.now();
    if (now - lastTickMs < MIN_TICK_GAP_MS) return;
    lastTickMs = now;
    sharedFrame = sharedFrame === 1 ? 2 : 1;
    frameListeners.forEach(fn => fn(sharedFrame));
  }, TICK_MS);
}

function stopSharedClock() {
  if (sharedTimer) {
    clearInterval(sharedTimer);
    sharedTimer = null;
  }
}

function handleAppStateChange(nextState: AppStateStatus) {
  const active = nextState === 'active';
  isAppCurrentlyActive = active;
  if (active) {
    startSharedClock();
  } else {
    stopSharedClock();
  }
  appActiveListeners.forEach(fn => fn(active));
}

function subscribeSharedFrame(listener: (f: 1 | 2) => void): () => void {
  frameListeners.add(listener);
  listener(sharedFrame);
  ensureAppStateSub();
  if (isAppCurrentlyActive) {
    startSharedClock();
  }
  return () => {
    frameListeners.delete(listener);
    if (frameListeners.size === 0) {
      stopSharedClock();
    }
    maybeReleaseAppStateSub();
  };
}

function subscribeAppActive(listener: (active: boolean) => void): () => void {
  appActiveListeners.add(listener);
  listener(isAppCurrentlyActive);
  ensureAppStateSub();
  return () => {
    appActiveListeners.delete(listener);
    maybeReleaseAppStateSub();
  };
}

const FlowColorAura: React.FC<{ rarity: 'rare' | 'epic' | 'legend'; size: number; animate: boolean }> = React.memo(
  ({ rarity, size, animate }) => {
    const cfg = FLOW_AURA[rarity];
    const glowSize = Math.round(size * 1.18);
    const spin = useRef(new Animated.Value(0)).current;
    const [appActive, setAppActive] = useState(isAppCurrentlyActive);

    useEffect(() => {
      if (!animate) return;
      return subscribeAppActive(setAppActive);
    }, [animate]);

    useEffect(() => {
      if (!animate || !appActive) {
        spin.stopAnimation();
        return;
      }
      spin.setValue(0);
      const loop = Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: cfg.durationMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loop.start();
      return () => {
        loop.stop();
      };
    }, [animate, appActive, cfg.durationMs, spin]);

    const rotate = spin.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '360deg'],
    });

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.flowAura,
          {
            width: glowSize,
            height: glowSize,
            transform: animate ? [{ rotate }] : undefined,
          },
        ]}
      >
        <NativeSvg xml={cfg.svg} scaleMode="contain" style={{ width: glowSize, height: glowSize }} />
      </Animated.View>
    );
  },
);

function sanitizeSpriteUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('data:')) return null;
  return trimmed;
}

/**
 * Native 2-frame animated running sticker using Android res/drawable (`ic_char_<id>_1/2`),
 * remote HTTPS URLs (for exclusive & monthly banner pets), or custom Base64 photos.
 */
export const PetSprite: React.FC<PetSpriteProps> = React.memo(({
  avatarType,
  avatarId,
  avatarBase64,
  frame1Url,
  frame2Url,
  size = 52,
  animate = true,
  silhouette = false,
  rarity,
}) => {
  const cleanBase64 =
    typeof avatarBase64 === 'string' && avatarBase64.trim() !== '' && avatarBase64.trim() !== 'null'
      ? avatarBase64
      : null;
  const isCustom = avatarType === 'custom' && !!cleanBase64;
  const override = !isCustom && Platform.OS !== 'web' ? SPRITE_URL_OVERRIDES[avatarId] : undefined;
  const resolvedFrame1 = override?.f1 ?? sanitizeSpriteUrl(frame1Url);
  const resolvedFrame2 = override?.f2 ?? sanitizeSpriteUrl(frame2Url);
  const isSingleRemote = !isCustom && !!resolvedFrame1 && !resolvedFrame2;
  const useNativeBundled = !isCustom && !resolvedFrame1 && HAS_NATIVE_SPRITE && !!PawSpriteNative;
  const canAnimate = animate && !isCustom && !isSingleRemote && !useNativeBundled;
  const [frame, setFrame] = useState<1 | 2>(1);

  useEffect(() => {
    if (!canAnimate) {
      setFrame(1);
      return;
    }
    return subscribeSharedFrame(setFrame);
  }, [canAnimate]);

  const flowRarity =
    !silhouette && (rarity === 'rare' || rarity === 'epic' || rarity === 'legend')
      ? rarity
      : undefined;
  const bounceY = canAnimate && frame === 2 ? -2 : 0;

  const renderAura = () => {
    if (!flowRarity) return null;
    return <FlowColorAura rarity={flowRarity} size={size} animate={animate} />;
  };

  const imgStyle = [
    { width: size, height: size },
    isCustom && { borderRadius: size / 2, borderWidth: 2, borderColor: '#FFFFFF' },
    silhouette && { tintColor: '#9E938B', opacity: 0.55 },
  ];

  // For remote 2-frame pets, keep both frames mounted and toggle opacity with fadeDuration=0 so they never flicker
  if (!isCustom && resolvedFrame1 && resolvedFrame2) {
    return (
      <View
        style={[styles.wrap, { width: size, height: size, transform: [{ translateY: bounceY }] }]}
      >
        {renderAura()}
        <Image
          source={{ uri: resolvedFrame1 }}
          fadeDuration={0}
          resizeMode="contain"
          style={[imgStyle, styles.stacked, { opacity: frame === 1 ? (silhouette ? 0.55 : 1) : 0 }]}
        />
        <Image
          source={{ uri: resolvedFrame2 }}
          fadeDuration={0}
          resizeMode="contain"
          style={[imgStyle, styles.stacked, { opacity: frame === 2 ? (silhouette ? 0.55 : 1) : 0 }]}
        />
        {silhouette && (
          <View style={styles.lockBadge}><Text style={styles.lockText}>🔒</Text></View>
        )}
      </View>
    );
  }

  // Native Android 2-frame sprite view for bundled drawables: zero JS setState / bridge traffic on tick!
  if (useNativeBundled && PawSpriteNative) {
    const cleaned = (avatarId || '').replace(/[^a-zA-Z0-9_]/g, '');
    const safeId = avatarType === 'custom' || !cleaned || cleaned === 'custom' ? 'shiba' : cleaned;
    return (
      <View style={[styles.wrap, { width: size, height: size }]}>
        {renderAura()}
        <PawSpriteNative
          avatarId={safeId}
          animate={animate}
          silhouette={silhouette}
          pointerEvents="none"
          style={{ width: size, height: size }}
        />
        {silhouette && (
          <View style={styles.lockBadge}><Text style={styles.lockText}>🔒</Text></View>
        )}
      </View>
    );
  }

  let uri: string;
  if (isCustom && avatarBase64) {
    uri = `data:image/webp;base64,${avatarBase64}`;
  } else if (resolvedFrame1) {
    uri = resolvedFrame1;
  } else {
    const cleaned = (avatarId || '').replace(/[^a-zA-Z0-9_]/g, '');
    const safeId = avatarType === 'custom' || !cleaned || cleaned === 'custom' ? 'shiba' : cleaned;
    const resName = `ic_char_${safeId}_${frame}`;
    uri = Platform.OS === 'web' ? `/drawables/${resName}.png` : resName;
  }

  return (
    <View
      style={[styles.wrap, { width: size, height: size, transform: [{ translateY: bounceY }] }]}
    >
      {renderAura()}
      <Image source={{ uri }} fadeDuration={0} resizeMode="contain" style={imgStyle} />
      {silhouette && (
        <View style={styles.lockBadge}><Text style={styles.lockText}>🔒</Text></View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowAura: {
    position: 'absolute',
  },
  stacked: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  lockBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 8,
    paddingHorizontal: 2,
  },
  lockText: {
    fontSize: 9,
  },
});
