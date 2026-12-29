import React from 'react';
import { Image, PixelRatio, StyleSheet, Text, View } from 'react-native';
import { getUiTheme } from '../theme';
import type { PostcardData } from '../types';
import { PetSprite } from './PetSprite';
import { NativeShader, PIXEL_AGSL_SHADER } from './ui/NativeVisuals';

const FRAME_PALETTE: Record<string, { border: string; bg: string; emoji: string }> = {
  pusheen: { border: '#D6B4FC', bg: '#FAF5FF', emoji: '🐱' },
  corner: { border: '#9BE0C4', bg: '#F3FBF7', emoji: '🍡' },
  santa: { border: '#E56B6F', bg: '#FFF3F3', emoji: '🎅' },
  starry: { border: '#F5C156', bg: '#FFFBF0', emoji: '🌟' },
  sunny: { border: '#FFB997', bg: '#FFF8F2', emoji: '🐾' },
};

export function postcardImageUri(pc: PostcardData): string | null {
  if (pc.souvenirImageUrl) return pc.souvenirImageUrl;
  if (pc.localPhotoPath) return `file://${pc.localPhotoPath}`;
  if (pc.photoBase64) return `data:image/webp;base64,${pc.photoBase64}`;
  return null;
}

interface Props {
  postcard: PostcardData;
  mode: 'mini' | 'card' | 'modal';
  isZh?: boolean;
}

/**
 * Renders any PawParty postcard:
 * - Standalone baked postcards (`isBaked === true`): renders the self-contained framed picture directly.
 * - Unbaked postcards (5♥ souvenirs or legacy pre-v4.3 cards): draws the matching banner frame,
 *   stamp badge, and messenger pet so every postcard always has its frame (including Party Showoff minis).
 */
export const PostcardView: React.FC<Props> = ({ postcard, mode, isZh }) => {
  const uri = postcardImageUri(postcard);
  const palette = FRAME_PALETTE[postcard.frameThemeId] ?? FRAME_PALETTE.sunny;
  const isPixel = getUiTheme() === 'pixel';
  const pixelUniforms = isPixel
    ? {
        pixelSize:
          mode === 'mini'
            ? Math.max(3, Math.round(PixelRatio.get() * 1.6))
            : Math.max(4, Math.round(PixelRatio.get() * 2.2)),
        colorLevels: 18.0,
        scanlineAlpha: 0.06,
        alphaCutoff: 0.0,
      }
    : undefined;

  // Standalone baked postcard: frame, stamp, messenger pet, and caption are already baked into the image!
  if (postcard.isBaked && uri) {
    if (mode === 'mini') {
      return (
        <View
          style={[
            styles.miniBakedWrap,
            isPixel && { borderRadius: 2, borderWidth: 2, borderColor: '#6F8F7E', backgroundColor: '#0F1714' },
          ]}
        >
          <NativeShader
            enabled={isPixel}
            agsl={PIXEL_AGSL_SHADER}
            uniforms={pixelUniforms}
            style={styles.miniBakedImg}
          >
            <Image source={{ uri }} style={styles.miniBakedImg} resizeMode="cover" />
          </NativeShader>
        </View>
      );
    }
    return (
      <View
        style={[
          styles.bakedWrap,
          isPixel && { borderRadius: 3, borderWidth: 2, borderColor: '#6F8F7E', backgroundColor: '#0F1714' },
        ]}
      >
        <NativeShader
          enabled={isPixel}
          agsl={PIXEL_AGSL_SHADER}
          uniforms={pixelUniforms}
          style={[styles.bakedImg, mode === 'modal' && styles.bakedImgModal]}
        >
          <Image
            source={{ uri }}
            style={[styles.bakedImg, mode === 'modal' && styles.bakedImgModal]}
            resizeMode="contain"
          />
        </NativeShader>
      </View>
    );
  }

  // Mini Showoff thumbnail (Party page) for unbaked souvenirs / legacy cards
  if (mode === 'mini') {
    return (
      <View
        style={[
          styles.miniFrame,
          { borderColor: isPixel ? '#6F8F7E' : palette.border, backgroundColor: isPixel ? '#0F1714' : palette.bg },
          isPixel && { borderRadius: 2 },
        ]}
      >
        <View style={[styles.miniInner, { borderColor: isPixel ? '#496155' : palette.border }, isPixel && { borderRadius: 1 }]}>
          {uri ? (
            <NativeShader
              enabled={isPixel}
              agsl={PIXEL_AGSL_SHADER}
              uniforms={pixelUniforms}
              style={styles.fill}
            >
              <Image source={{ uri }} style={styles.fill} resizeMode="cover" />
            </NativeShader>
          ) : (
            <Text style={{ fontSize: 12 }}>{palette.emoji}</Text>
          )}
          <View style={styles.miniPetBadge}>
            <PetSprite
              avatarType="preset"
              avatarId={postcard.messengerSkinId}
              frame1Url={postcard.messengerFrame1Url}
              frame2Url={postcard.messengerFrame2Url}
              size={16}
              animate={false}
            />
          </View>
        </View>
      </View>
    );
  }

  // Full framed card / modal view for unbaked 5♥ souvenirs or legacy cards
  const imgHeight = mode === 'modal' ? 190 : 165;
  return (
    <View style={[styles.cardFrame, { borderColor: palette.border, backgroundColor: palette.bg }]}>
      <View style={[styles.cardInner, { height: imgHeight, borderColor: palette.border }]}>
        {uri ? (
          <NativeShader
            enabled={isPixel}
            agsl={PIXEL_AGSL_SHADER}
            uniforms={pixelUniforms}
            style={styles.fill}
          >
            <Image
              source={{ uri }}
              style={styles.fill}
              resizeMode={postcard.isSouvenir ? 'cover' : 'contain'}
            />
          </NativeShader>
        ) : (
          <Text style={styles.fallbackEmoji}>{palette.emoji}</Text>
        )}

        {/* Postage stamp badge */}
        <View style={[styles.stampBadge, { borderColor: palette.border }]}>
          <Text style={styles.stampText}>
            {postcard.isSouvenir
              ? (isZh ? '⭐ 5♥ 專屬紀念' : '⭐ 5♥ SOUVENIR')
              : `${palette.emoji} ${isZh ? '航空郵件' : 'AIR MAIL'}`}
          </Text>
        </View>

        {/* Messenger pet in bottom-right */}
        <View style={styles.petCorner}>
          <PetSprite
            avatarType="preset"
            avatarId={postcard.messengerSkinId}
            frame1Url={postcard.messengerFrame1Url}
            frame2Url={postcard.messengerFrame2Url}
            size={48}
            animate={mode === 'modal'}
          />
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footerRow}>
        <Text style={styles.senderText} numberOfLines={1}>
          {postcard.isSouvenir ? `💖 ${postcard.fromDisplayName}` : `✉️ ${postcard.fromDisplayName}`}
        </Text>
        {postcard.isSouvenir && <Text style={styles.heartsText}>♥♥♥♥♥</Text>}
      </View>
      {!!postcard.message && (
        <Text style={styles.msgText} numberOfLines={mode === 'modal' ? 4 : 2}>
          {postcard.message}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  miniBakedWrap: {
    width: 56,
    height: 42,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#EADAD0',
  },
  miniBakedImg: { width: '100%', height: '100%' },
  bakedWrap: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FAF4EE',
    marginTop: 6,
  },
  bakedImg: { width: '100%', height: 210 },
  bakedImgModal: { height: 240 },
  miniFrame: {
    width: 56,
    height: 42,
    borderRadius: 8,
    borderWidth: 2,
    padding: 2,
  },
  miniInner: {
    flex: 1,
    borderRadius: 5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
  },
  miniPetBadge: {
    position: 'absolute',
    right: 1,
    bottom: 0,
  },
  cardFrame: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 2.5,
    padding: 8,
    marginTop: 6,
  },
  cardInner: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
  },
  fallbackEmoji: { fontSize: 32 },
  stampBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stampText: { fontSize: 9, fontWeight: '800', color: '#3B2820' },
  petCorner: { position: 'absolute', right: 4, bottom: 2 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  senderText: { fontSize: 12, fontWeight: '800', color: '#3B2820', flex: 1 },
  heartsText: { fontSize: 10, color: '#F06A4B', marginLeft: 6 },
  msgText: { fontSize: 11, color: '#7B675C', marginTop: 2, lineHeight: 15 },
});
