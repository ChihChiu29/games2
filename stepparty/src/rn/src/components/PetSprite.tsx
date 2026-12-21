import React, { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

interface PetSpriteProps {
  avatarType: string;
  avatarId: string;
  avatarBase64?: string | null;
  frame1Url?: string | null;
  frame2Url?: string | null;
  size?: number;
  animate?: boolean;
  silhouette?: boolean;
}

// Single shared fixed-pace clock (400ms per frame) so every pet on the Party page runs at the exact same steady pace
const TICK_MS = 400;
let sharedFrame: 1 | 2 = 1;
let sharedTimer: ReturnType<typeof setInterval> | null = null;
const frameListeners = new Set<(f: 1 | 2) => void>();

function subscribeSharedFrame(listener: (f: 1 | 2) => void): () => void {
  frameListeners.add(listener);
  listener(sharedFrame);
  if (!sharedTimer) {
    sharedTimer = setInterval(() => {
      sharedFrame = sharedFrame === 1 ? 2 : 1;
      frameListeners.forEach(fn => fn(sharedFrame));
    }, TICK_MS);
  }
  return () => {
    frameListeners.delete(listener);
    if (frameListeners.size === 0 && sharedTimer) {
      clearInterval(sharedTimer);
      sharedTimer = null;
    }
  };
}

/**
 * Native 2-frame animated running sticker using Android res/drawable (`ic_char_<id>_1/2`)
 * or remote HTTPS URLs (for exclusive & future monthly banner pets), or custom Base64 photos.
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
}) => {
  const [frame, setFrame] = useState<1 | 2>(1);

  useEffect(() => {
    if (!animate) {
      setFrame(1);
      return;
    }
    return subscribeSharedFrame(setFrame);
  }, [animate]);

  const imgStyle = [
    { width: size, height: size },
    avatarType === 'custom' && { borderRadius: size / 2 },
    silhouette && { tintColor: '#9E938B', opacity: 0.55 },
  ];

  // For remote 2-frame pets, keep both frames mounted and toggle opacity so they never flicker or lag behind bundled pets
  if (avatarType !== 'custom' && frame1Url && frame2Url) {
    return (
      <View style={[styles.wrap, { width: size, height: size }]}>
        <Image
          source={{ uri: frame1Url }}
          resizeMode="contain"
          style={[imgStyle, styles.stacked, { opacity: frame === 1 ? (silhouette ? 0.55 : 1) : 0 }]}
        />
        <Image
          source={{ uri: frame2Url }}
          resizeMode="contain"
          style={[imgStyle, styles.stacked, { opacity: frame === 2 ? (silhouette ? 0.55 : 1) : 0 }]}
        />
      </View>
    );
  }

  let uri: string;
  if (avatarType === 'custom' && avatarBase64) {
    uri = `data:image/webp;base64,${avatarBase64}`;
  } else if (frame1Url) {
    uri = frame1Url;
  } else {
    const safeId = (avatarId || 'shiba').replace(/[^a-zA-Z0-9_]/g, '');
    const resName = `ic_char_${safeId}_${frame}`;
    uri = Platform.OS === 'web' ? `/drawables/${resName}.png` : resName;
  }

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Image source={{ uri }} resizeMode="contain" style={imgStyle} />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stacked: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
