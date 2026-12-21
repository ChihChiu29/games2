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
    const timer = setInterval(() => {
      setFrame(prev => (prev === 1 ? 2 : 1));
    }, 260);
    return () => clearInterval(timer);
  }, [animate]);

  let uri: string;
  if (avatarType === 'custom' && avatarBase64) {
    uri = `data:image/webp;base64,${avatarBase64}`;
  } else if (frame === 2 && frame2Url) {
    uri = frame2Url;
  } else if (frame1Url) {
    uri = frame1Url;
  } else {
    const safeId = (avatarId || 'shiba').replace(/[^a-zA-Z0-9_]/g, '');
    const resName = `ic_char_${safeId}_${frame}`;
    uri = Platform.OS === 'web' ? `/drawables/${resName}.png` : resName;
  }

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Image
        source={{ uri }}
        resizeMode="contain"
        style={[
          { width: size, height: size },
          avatarType === 'custom' && { borderRadius: size / 2 },
          silhouette && { tintColor: '#9E938B', opacity: 0.55 },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
