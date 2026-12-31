import React, { useEffect, useState } from 'react';
import { AppState, type AppStateStatus, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { HAS_NATIVE_SPRITE, PawSpriteNative } from './ui/NativeVisuals';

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

interface RarityAuraStyle {
  fill: string;
  border: string;
  outer: string;
  spark: string;
  sparkBorder: string;
  borderWidth: number;
  doubleSpark?: boolean;
}

const RARITY_AURA: Record<string, RarityAuraStyle> = {
  legend: {
    fill: 'rgba(251, 191, 36, 0.36)',
    border: 'rgba(217, 119, 6, 0.92)',
    outer: 'rgba(251, 191, 36, 0.22)',
    spark: '#FEF3C7',
    sparkBorder: '#D97706',
    borderWidth: 2,
    doubleSpark: true,
  },
  epic: {
    fill: 'rgba(168, 85, 247, 0.30)',
    border: 'rgba(147, 51, 234, 0.82)',
    outer: 'rgba(168, 85, 247, 0.18)',
    spark: '#F3E8FF',
    sparkBorder: '#9333EA',
    borderWidth: 1.75,
    doubleSpark: true,
  },
  rare: {
    fill: 'rgba(56, 189, 248, 0.26)',
    border: 'rgba(2, 132, 199, 0.72)',
    outer: 'rgba(56, 189, 248, 0.16)',
    spark: '#E0F2FE',
    sparkBorder: '#0284C7',
    borderWidth: 1.5,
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

  const aura = !silhouette && rarity ? RARITY_AURA[rarity] : undefined;
  const bounceY = canAnimate && frame === 2 ? -2 : 0;

  const renderAura = () => {
    if (!aura) return null;
    const inner = Math.round(size * 0.72);
    const outer = Math.round(size * 0.84);
    const sparkSize = Math.max(4, Math.round(size * 0.1));
    const sparkOffset = Math.round((size - inner) * 0.5);
    return (
      <>
        <View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              width: outer,
              height: outer,
              borderRadius: outer / 2,
              backgroundColor: aura.outer,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              width: inner,
              height: inner,
              borderRadius: inner / 2,
              backgroundColor: aura.fill,
              borderWidth: aura.borderWidth,
              borderColor: aura.border,
            },
          ]}
        />
        {size >= 36 && (
          <View
            pointerEvents="none"
            style={[
              styles.spark,
              {
                width: sparkSize,
                height: sparkSize,
                top: Math.max(1, sparkOffset - 1),
                right: Math.max(1, sparkOffset - 1),
                backgroundColor: aura.spark,
                borderColor: aura.sparkBorder,
              },
            ]}
          />
        )}
        {size >= 36 && aura.doubleSpark && (
          <View
            pointerEvents="none"
            style={[
              styles.spark,
              {
                width: Math.max(3, sparkSize - 1),
                height: Math.max(3, sparkSize - 1),
                bottom: Math.max(1, sparkOffset),
                left: Math.max(1, sparkOffset),
                backgroundColor: aura.spark,
                borderColor: aura.sparkBorder,
              },
            ]}
          />
        )}
      </>
    );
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
  halo: {
    position: 'absolute',
  },
  spark: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
    zIndex: 2,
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
