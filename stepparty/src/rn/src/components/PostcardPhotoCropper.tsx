import React, { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, styles as shared } from '../theme';
import { PetSprite } from './PetSprite';

const FRAME_PALETTES: Record<string, { border: string; bg: string; emoji: string }> = {
  pusheen: { border: '#D6B4FC', bg: '#FAF5FF', emoji: '🐱' },
  corner: { border: '#9BE0C4', bg: '#F3FBF7', emoji: '🌿' },
  santa: { border: '#E56B6F', bg: '#FFF3F3', emoji: '🎄' },
  starry: { border: '#F5C156', bg: '#FFFBF0', emoji: '⭐' },
};

export interface PostcardPhotoCropperProps {
  photoBase64: string;
  frameThemeId: string;
  messengerSkinId: string;
  messengerFrame1Url?: string | null;
  messengerFrame2Url?: string | null;
  senderName: string;
  message: string;
  zoom: number;
  panX: number;
  panY: number;
  isZh: boolean;
  onChangeTransform: (next: { zoom: number; panX: number; panY: number }) => void;
  onGestureActiveChange?: (active: boolean) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Interactive 3:2 live postcard preview with 1-finger drag-to-pan, 2-finger pinch-to-zoom,
 * and one-handed - / + / Reset buttons. Transform math matches PostcardExporter.kt 1:1.
 */
export function PostcardPhotoCropper({
  photoBase64,
  frameThemeId,
  messengerSkinId,
  messengerFrame1Url,
  messengerFrame2Url,
  senderName,
  message,
  zoom,
  panX,
  panY,
  isZh,
  onChangeTransform,
  onGestureActiveChange,
}: PostcardPhotoCropperProps) {
  const palette = FRAME_PALETTES[frameThemeId] ?? FRAME_PALETTES.pusheen;
  const [boxSize, setBoxSize] = useState({ w: 280, h: 186 });

  const stateRef = useRef({ zoom, panX, panY, w: boxSize.w, h: boxSize.h });
  stateRef.current = { zoom, panX, panY, w: boxSize.w, h: boxSize.h };

  const gestureStart = useRef({
    panX: 0,
    panY: 0,
    panOriginDx: 0,
    panOriginDy: 0,
    zoom: 1,
    pinchDist: 0,
    wasPinching: false,
  });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: evt => {
          onGestureActiveChange?.(true);
          const { panX: px, panY: py, zoom: z } = stateRef.current;
          const touches = evt.nativeEvent.touches ?? [];
          let dist = 0;
          if (touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            dist = Math.hypot(dx, dy);
          }
          gestureStart.current = {
            panX: px,
            panY: py,
            panOriginDx: 0,
            panOriginDy: 0,
            zoom: z,
            pinchDist: dist,
            wasPinching: touches.length >= 2,
          };
        },
        onPanResponderMove: (evt, gs) => {
          const touches = evt.nativeEvent.touches ?? [];
          const { w, h } = stateRef.current;
          const safeW = Math.max(1, w);
          const safeH = Math.max(1, h);

          if (touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            const dist = Math.hypot(dx, dy);
            if (!gestureStart.current.wasPinching || gestureStart.current.pinchDist <= 10) {
              gestureStart.current.wasPinching = true;
              gestureStart.current.pinchDist = dist;
              gestureStart.current.zoom = stateRef.current.zoom;
              return;
            }
            const nextZoom = clamp(gestureStart.current.zoom * (dist / gestureStart.current.pinchDist), 1, 4);
            const maxPan = Math.max(0.5, (nextZoom - 1) * 0.5 + 0.35);
            onChangeTransform({
              zoom: Number(nextZoom.toFixed(3)),
              panX: clamp(stateRef.current.panX, -maxPan, maxPan),
              panY: clamp(stateRef.current.panY, -maxPan, maxPan),
            });
          } else {
            // Re-anchor smoothly when transitioning from 2-finger pinch back to 1-finger pan
            if (gestureStart.current.wasPinching || gestureStart.current.pinchDist > 0) {
              gestureStart.current.wasPinching = false;
              gestureStart.current.pinchDist = 0;
              gestureStart.current.panX = stateRef.current.panX;
              gestureStart.current.panY = stateRef.current.panY;
              gestureStart.current.panOriginDx = gs.dx;
              gestureStart.current.panOriginDy = gs.dy;
              return;
            }
            const curZoom = stateRef.current.zoom;
            const maxPan = Math.max(0.5, (curZoom - 1) * 0.5 + 0.35);
            const deltaX = gs.dx - gestureStart.current.panOriginDx;
            const deltaY = gs.dy - gestureStart.current.panOriginDy;
            const nextPanX = clamp(gestureStart.current.panX + deltaX / safeW, -maxPan, maxPan);
            const nextPanY = clamp(gestureStart.current.panY + deltaY / safeH, -maxPan, maxPan);
            onChangeTransform({
              zoom: curZoom,
              panX: Number(nextPanX.toFixed(4)),
              panY: Number(nextPanY.toFixed(4)),
            });
          }
        },
        onPanResponderRelease: () => {
          gestureStart.current.pinchDist = 0;
          gestureStart.current.wasPinching = false;
          onGestureActiveChange?.(false);
        },
        onPanResponderTerminate: () => {
          gestureStart.current.pinchDist = 0;
          gestureStart.current.wasPinching = false;
          onGestureActiveChange?.(false);
        },
      }),
    [onChangeTransform, onGestureActiveChange],
  );

  const stepZoom = (delta: number) => {
    const nextZoom = clamp(Number((zoom + delta).toFixed(2)), 1, 4);
    const maxPan = Math.max(0.5, (nextZoom - 1) * 0.5 + 0.35);
    onChangeTransform({
      zoom: nextZoom,
      panX: clamp(panX, -maxPan, maxPan),
      panY: clamp(panY, -maxPan, maxPan),
    });
  };

  return (
    <View style={{ width: '100%', marginTop: 10 }}>
      <View style={[cropStyles.frame, { borderColor: palette.border, backgroundColor: palette.bg }]}>
        <View
          {...panResponder.panHandlers}
          onLayout={e => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) setBoxSize({ w: width, h: height });
          }}
          style={[cropStyles.viewport, { borderColor: palette.border }]}
        >
          <Image
            source={{ uri: `data:image/webp;base64,${photoBase64}` }}
            style={[
              cropStyles.img,
              {
                transform: [
                  { translateX: panX * boxSize.w },
                  { translateY: panY * boxSize.h },
                  { scale: zoom },
                ],
              },
            ]}
            resizeMode="contain"
          />

          {/* Postage stamp overlay */}
          <View pointerEvents="none" style={[cropStyles.stamp, { borderColor: palette.border }]}>
            <Text style={cropStyles.stampText}>
              {palette.emoji} {isZh ? '航空郵件' : 'AIR MAIL'}
            </Text>
          </View>

          {/* Messenger pet overlay */}
          <View pointerEvents="none" style={cropStyles.petCorner}>
            <PetSprite
              avatarType="preset"
              avatarId={messengerSkinId}
              frame1Url={messengerFrame1Url}
              frame2Url={messengerFrame2Url}
              size={44}
              animate={false}
            />
          </View>
        </View>

        <View style={cropStyles.footerRow}>
          <Text style={cropStyles.senderText} numberOfLines={1}>
            ✉️ {senderName}
          </Text>
          {!!message && (
            <Text style={cropStyles.msgText} numberOfLines={1}>
              「{message}」
            </Text>
          )}
        </View>
      </View>

      {/* One-handed zoom & reset controls */}
      <View style={[shared.rowBetween, { marginTop: 8 }]}>
        <Text style={shared.rawStepsText}>
          {isZh ? '👆 拖曳移動・雙指或按鈕縮放' : '👆 Drag to pan · Pinch or +/- to zoom'}
        </Text>
        <View style={[shared.rowCenter, { gap: 4 }]}>
          <TouchableOpacity
            style={cropStyles.ctrlBtn}
            onPress={() => stepZoom(-0.25)}
          >
            <Text style={cropStyles.ctrlText}>−</Text>
          </TouchableOpacity>
          <Text style={cropStyles.zoomLabel}>{zoom.toFixed(1)}x</Text>
          <TouchableOpacity
            style={cropStyles.ctrlBtn}
            onPress={() => stepZoom(0.25)}
          >
            <Text style={cropStyles.ctrlText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={cropStyles.ctrlBtn}
            onPress={() => onChangeTransform({ zoom: 1, panX: 0, panY: 0 })}
          >
            <Text style={cropStyles.ctrlText}>↺</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const cropStyles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 2,
    padding: 6,
  },
  viewport: {
    width: '100%',
    aspectRatio: 1.5,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFDF9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  stamp: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stampText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  petCorner: {
    position: 'absolute',
    right: 4,
    bottom: 2,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
    paddingHorizontal: 2,
  },
  senderText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  msgText: {
    fontSize: 11,
    color: COLORS.muted,
    marginLeft: 6,
    flexShrink: 1,
  },
  ctrlBtn: {
    backgroundColor: COLORS.peach,
    borderRadius: 10,
    minWidth: 28,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  ctrlText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.coral,
  },
  zoomLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.espresso,
    minWidth: 30,
    textAlign: 'center',
  },
});
