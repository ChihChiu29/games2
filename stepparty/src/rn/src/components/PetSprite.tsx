import React, { useEffect, useState } from 'react';
import { AppState, type AppStateStatus, Image, PixelRatio, Platform, StyleSheet, Text, View } from 'react-native';
import { getUiTheme, subscribeUiTheme } from '../theme';
import { NativeShader, PIXEL_AGSL_SHADER } from './ui/NativeVisuals';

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

const RARITY_HALO: Record<string, string> = {
  legend: 'rgba(255, 209, 102, 0.45)',
  epic: 'rgba(180, 130, 255, 0.35)',
  rare: 'rgba(100, 181, 246, 0.30)',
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
  if (nextState === 'active') {
    startSharedClock();
  } else {
    stopSharedClock();
  }
}

function subscribeSharedFrame(listener: (f: 1 | 2) => void): () => void {
  frameListeners.add(listener);
  listener(sharedFrame);
  if (!appStateSub && Platform.OS !== 'web') {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
  if (Platform.OS === 'web' || AppState.currentState === 'active') {
    startSharedClock();
  }
  return () => {
    frameListeners.delete(listener);
    if (frameListeners.size === 0) {
      stopSharedClock();
      appStateSub?.remove();
      appStateSub = null;
    }
  };
}

/**
 * Native 2-frame animated running sticker using Android res/drawable (`ic_char_<id>_1/2`),
 * remote HTTPS URLs (for exclusive & monthly banner pets), or custom Base64 photos.
 */
export const PetSprite: React.FC<PetSpriteProps> = ({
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
  const isCustom = avatarType === 'custom' && !!avatarBase64;
  const override = !isCustom && Platform.OS !== 'web' ? SPRITE_URL_OVERRIDES[avatarId] : undefined;
  const resolvedFrame1 = override?.f1 ?? frame1Url;
  const resolvedFrame2 = override?.f2 ?? frame2Url;
  const isSingleRemote = !isCustom && !!resolvedFrame1 && !resolvedFrame2;
  const canAnimate = animate && !isCustom && !isSingleRemote;
  const [frame, setFrame] = useState<1 | 2>(1);
  const [isPixelTheme, setIsPixelTheme] = useState<boolean>(() => getUiTheme() === 'pixel');

  useEffect(() => {
    return subscribeUiTheme(t => setIsPixelTheme(t === 'pixel'));
  }, []);

  useEffect(() => {
    if (!canAnimate) {
      setFrame(1);
      return;
    }
    return subscribeSharedFrame(setFrame);
  }, [canAnimate]);

  const haloColor = !silhouette && rarity ? RARITY_HALO[rarity] : undefined;
  const bounceY = canAnimate && frame === 2 ? -2 : 0;
  const spritePixelUniforms = isPixelTheme
    ? {
        pixelSize: Math.max(4, Math.round(PixelRatio.get() * 1.75)),
        colorLevels: 20.0,
        scanlineAlpha: 0.0,
        alphaCutoff: 0.35,
      }
    : undefined;

  const imgStyle = [
    { width: size, height: size },
    isCustom && { borderRadius: size / 2, borderWidth: 2, borderColor: '#FFFFFF' },
    silhouette && { tintColor: '#9E938B', opacity: 0.55 },
  ];

  // For remote 2-frame pets, keep both frames mounted and toggle opacity with fadeDuration=0 so they never flicker
  if (!isCustom && resolvedFrame1 && resolvedFrame2) {
    return (
      <NativeShader
        enabled={isPixelTheme}
        agsl={PIXEL_AGSL_SHADER}
        uniforms={spritePixelUniforms}
        style={[styles.wrap, { width: size, height: size, transform: [{ translateY: bounceY }] }]}
      >
        {haloColor && (
          <View style={[styles.halo, { width: size * 0.92, height: size * 0.92, borderRadius: size / 2, backgroundColor: haloColor }]} />
        )}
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
      </NativeShader>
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
    <NativeShader
      enabled={isPixelTheme}
      agsl={PIXEL_AGSL_SHADER}
      uniforms={spritePixelUniforms}
      style={[styles.wrap, { width: size, height: size, transform: [{ translateY: bounceY }] }]}
    >
      {haloColor && (
        <View style={[styles.halo, { width: size * 0.92, height: size * 0.92, borderRadius: size / 2, backgroundColor: haloColor }]} />
      )}
      <Image source={{ uri }} fadeDuration={0} resizeMode="contain" style={imgStyle} />
      {silhouette && (
        <View style={styles.lockBadge}><Text style={styles.lockText}>🔒</Text></View>
      )}
    </NativeShader>
  );
};

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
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
