import React, { useCallback, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, getUiTheme, styles } from '../../theme';
import {
  buildCardShapeSvg,
  getCardShapeMinPadding,
  hasCustomCardShape,
} from './CardShapes';
import {
  SVG_HAND_FLOWER,
  SVG_HAND_HEART,
  SVG_HAND_STAR,
  SVG_RAINBOW_CORNER,
  SVG_TORN_TAPE_PINK,
  SVG_TORN_TAPE_YELLOW,
} from './JournalSvgs';
import { HAS_NATIVE_SVG, NativeGradient, NativeSvg } from './NativeVisuals';
import {
  SVG_CELESTIAL_CARD_PLATE,
  SVG_CRESCENT_MEDALLION,
  SVG_DARKGLASS_CARD_GLASS,
  SVG_GOLD_CORNER_BR,
  SVG_GOLD_CORNER_TL,
  SVG_STAINED_CARD_GLASS,
  SVG_STAINED_CORNER_BR,
  SVG_STAINED_CORNER_TL,
  SVG_STAINED_ROSE,
  SVG_UKIYOE_CARD_FRAME,
  SVG_UKIYOE_CORNER_BR,
  SVG_UKIYOE_CORNER_TL,
  SVG_UKIYOE_SEAL,
} from './ThemeSvgs';

export type SurfaceCardVariant =
  | 'default'
  | 'featured'
  | 'self'
  | 'goal'
  | 'goalDone'
  | 'mention'
  | 'inset';

interface SurfaceCardProps {
  variant?: SurfaceCardVariant;
  /** Optional decorative washi tape shown in Paper Journal ('sketch') theme. */
  tape?: boolean | 'left' | 'right';
  /** Remove default inner padding (useful for flush headers like Gacha canopy). */
  noPadding?: boolean;
  /** When set, renders as a TouchableOpacity with the exact same themed surface. */
  onPress?: () => void;
  activeOpacity?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

function getVariantStyle(variant: SurfaceCardVariant): ViewStyle | null {
  const theme = getUiTheme();
  const isGlass = theme === 'glass';
  const isDarkGlass = theme === 'darkglass';
  const isRelief = theme === 'relief';
  const isClassic = theme === 'classic';
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';

  switch (variant) {
    case 'featured':
      return styles.roomCardHighlight;
    case 'self':
      return styles.selfCard;
    case 'goal':
      if (isRelief) {
        return {
          backgroundColor: '#F7F4EE',
          borderColor: '#FFFFFF',
          borderBottomColor: '#B5ACA0',
          borderRightColor: '#C2B9AC',
          borderWidth: 1.5,
          borderBottomWidth: 3.5,
          borderRightWidth: 2.5,
          borderRadius: 24,
        };
      }
      if (isDarkGlass) {
        return {
          backgroundColor: 'rgba(20, 32, 60, 0.56)',
          borderColor: 'rgba(196, 224, 255, 0.30)',
          borderTopColor: 'rgba(232, 244, 255, 0.52)',
          borderBottomColor: 'rgba(110, 152, 224, 0.16)',
        };
      }
      if (isGlass) {
        return {
          backgroundColor: 'rgba(255, 250, 240, 0.62)',
          borderColor: 'rgba(255, 255, 255, 0.90)',
          borderBottomColor: 'rgba(255, 255, 255, 0.56)',
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#FFFDF8',
          borderColor: '#EBD8C3',
          borderBottomColor: '#D6BFA4',
        };
      }
      if (isCelestial) {
        return {
          backgroundColor: 'rgba(10, 9, 14, 0.80)',
          borderColor: 'rgba(245, 233, 206, 0.66)',
          borderBottomColor: 'rgba(214, 194, 145, 0.44)',
        };
      }
      if (isUkiyoe) {
        return {
          backgroundColor: 'rgba(252, 246, 234, 0.94)',
          borderColor: '#1A2636',
          borderBottomColor: '#1A2636',
          borderRightColor: '#1A2636',
          borderLeftWidth: 5,
          borderLeftColor: '#2A6F68',
        };
      }
      if (isStained) {
        return {
          backgroundColor: 'rgba(255, 253, 248, 0.86)',
          borderColor: '#161824',
          borderBottomColor: '#161824',
          borderRightColor: '#161824',
          borderLeftWidth: 5,
          borderLeftColor: '#18965A',
        };
      }
      return {
        backgroundColor: '#FFFFFF',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderLeftWidth: 5,
        borderLeftColor: '#58C9A4',
      };
    case 'goalDone':
      if (isDarkGlass) {
        return {
          backgroundColor: 'rgba(14, 46, 52, 0.58)',
          borderColor: 'rgba(76, 224, 179, 0.42)',
          borderTopColor: 'rgba(167, 243, 208, 0.62)',
          borderBottomColor: 'rgba(76, 224, 179, 0.22)',
        };
      }
      if (isGlass) {
        return {
          backgroundColor: 'rgba(226, 255, 242, 0.64)',
          borderColor: 'rgba(255, 255, 255, 0.90)',
          borderBottomColor: 'rgba(255, 255, 255, 0.56)',
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#EDFBF3',
          borderColor: '#A7E2C5',
          borderBottomColor: '#7AC8A3',
        };
      }
      if (isCelestial) {
        return {
          backgroundColor: 'rgba(12, 20, 18, 0.82)',
          borderColor: '#A9D8C9',
          borderBottomColor: 'rgba(169, 216, 201, 0.54)',
        };
      }
      if (isUkiyoe) {
        return {
          backgroundColor: 'rgba(241, 248, 243, 0.94)',
          borderColor: '#1A2636',
          borderBottomColor: '#1A2636',
          borderRightColor: '#1A2636',
          borderLeftWidth: 5,
          borderLeftColor: '#D49A2A',
        };
      }
      if (isStained) {
        return {
          backgroundColor: 'rgba(236, 252, 244, 0.88)',
          borderColor: '#161824',
          borderBottomColor: '#161824',
          borderRightColor: '#161824',
          borderLeftWidth: 5,
          borderLeftColor: '#E6A817',
        };
      }
      return {
        backgroundColor: '#EEFCF5',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderLeftWidth: 5,
        borderLeftColor: '#3EC498',
      };
    case 'mention':
      if (isDarkGlass) {
        return {
          backgroundColor: 'rgba(46, 42, 26, 0.74)',
          borderColor: 'rgba(255, 209, 102, 0.56)',
          borderWidth: 1.5,
        };
      }
      if (isGlass) {
        return {
          backgroundColor: 'rgba(255, 249, 230, 0.80)',
          borderColor: '#F5C451',
          borderWidth: 1.5,
        };
      }
      if (isClassic) {
        return {
          backgroundColor: '#FFF9E6',
          borderColor: '#F5C451',
          borderWidth: 1.5,
        };
      }
      if (isCelestial) {
        return {
          backgroundColor: 'rgba(22, 19, 15, 0.84)',
          borderColor: '#F5E9CE',
          borderWidth: 1.75,
        };
      }
      if (isUkiyoe) {
        return {
          backgroundColor: 'rgba(253, 243, 224, 0.96)',
          borderColor: '#1A2636',
          borderBottomColor: '#1A2636',
          borderRightColor: '#1A2636',
          borderWidth: 2,
          borderLeftWidth: 5,
          borderLeftColor: '#D49A2A',
        };
      }
      if (isStained) {
        return {
          backgroundColor: 'rgba(255, 248, 226, 0.90)',
          borderColor: '#161824',
          borderBottomColor: '#161824',
          borderRightColor: '#161824',
          borderWidth: 2.5,
          borderLeftWidth: 5,
          borderLeftColor: '#E6A817',
        };
      }
      return {
        backgroundColor: '#FFF8C7',
        borderColor: '#483D6B',
        borderBottomColor: '#483D6B',
        borderRightColor: '#483D6B',
        borderWidth: 2,
        borderLeftWidth: 5,
        borderLeftColor: '#FDE058',
      };
    case 'inset':
      return {
        backgroundColor: isDarkGlass
          ? 'rgba(14, 21, 40, 0.64)'
          : isUkiyoe
            ? 'rgba(244, 234, 213, 0.90)'
            : isStained
              ? 'rgba(255, 253, 248, 0.78)'
              : isCelestial
                ? 'rgba(8, 7, 11, 0.78)'
                : isSketch
                  ? '#F2F6FF'
                  : isClassic
                    ? '#FAF3E9'
                    : 'rgba(255, 252, 248, 0.54)',
        borderColor: isDarkGlass
          ? 'rgba(186, 214, 255, 0.22)'
          : isUkiyoe
            ? '#1A2636'
            : isStained
              ? '#161824'
              : isCelestial
                ? 'rgba(245, 233, 206, 0.36)'
                : isSketch
                  ? '#483D6B'
                  : isClassic
                    ? '#E9D6C0'
                    : 'rgba(255, 255, 255, 0.80)',
        borderBottomColor: isDarkGlass
          ? 'rgba(130, 170, 235, 0.16)'
          : isUkiyoe
            ? '#1A2636'
            : isStained
              ? '#161824'
              : isCelestial
                ? 'rgba(245, 233, 206, 0.36)'
                : isSketch
                  ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.80)',
        borderRightColor: isDarkGlass
          ? 'rgba(130, 170, 235, 0.16)'
          : isUkiyoe
            ? '#1A2636'
          : isStained
            ? '#161824'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.36)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.80)',
        borderWidth: isUkiyoe || isStained ? 1.75 : isSketch ? 1.5 : 1.25,
        borderBottomWidth: isUkiyoe || isStained ? 2.5 : isSketch ? 2.5 : 1.25,
        borderRightWidth: isUkiyoe || isStained ? 2 : isSketch ? 1.5 : 1.25,
        borderRadius: isUkiyoe ? 4 : isStained ? 7 : isSketch ? 9 : isClassic ? 14 : 16,
        padding: 10,
      };
    case 'default':
    default:
      return null;
  }
}

/**
 * Unified themed card primitive used across all StepParty tabs.
 * Preserves Warm Glass & Classic 1:1 while guaranteeing Paper Journal consistency.
 */
export function SurfaceCard({
  variant = 'default',
  tape = false,
  noPadding = false,
  onPress,
  activeOpacity = 0.85,
  style,
  children,
}: SurfaceCardProps) {
  const theme = getUiTheme();
  const isDarkGlass = theme === 'darkglass';
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';
  const useSvgShape = HAS_NATIVE_SVG && hasCustomCardShape(theme, noPadding);
  const showTape = Boolean(tape) && isSketch && !useSvgShape;
  const rotateDeg = tape === 'right' ? '1.8deg' : '-1.8deg';
  const isOrnamentVariant =
    variant === 'featured' || variant === 'self' || variant === 'goal' || variant === 'goalDone';
  const hasCornerSticker = (isSketch || isCelestial || isUkiyoe || isStained) && !noPadding && isOrnamentVariant;
  const [layoutSize, setLayoutSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const qw = Math.round(width / 2) * 2;
    const qh = Math.round(height / 2) * 2;
    if (qw > 0 && qh > 0) {
      setLayoutSize(prev => (prev.w === qw && prev.h === qh ? prev : { w: qw, h: qh }));
    }
  }, []);

  let shapeOverrideStyle: ViewStyle | null = null;
  if (useSvgShape) {
    const minPad = getCardShapeMinPadding(theme, variant);
    const flatCaller = StyleSheet.flatten(style) as ViewStyle | undefined;
    const basePad = typeof flatCaller?.padding === 'number' ? flatCaller.padding : 0;
    const baseVert = typeof flatCaller?.paddingVertical === 'number' ? flatCaller.paddingVertical : basePad;
    const baseHoriz = typeof flatCaller?.paddingHorizontal === 'number' ? flatCaller.paddingHorizontal : basePad;
    const curTop = typeof flatCaller?.paddingTop === 'number' ? flatCaller.paddingTop : baseVert;
    const curBot = typeof flatCaller?.paddingBottom === 'number' ? flatCaller.paddingBottom : baseVert;
    const curLeft = typeof flatCaller?.paddingLeft === 'number' ? flatCaller.paddingLeft : baseHoriz;
    const curRight = typeof flatCaller?.paddingRight === 'number' ? flatCaller.paddingRight : baseHoriz;

    shapeOverrideStyle = {
      backgroundColor: 'transparent',
      borderWidth: 0,
      borderTopWidth: 0,
      borderBottomWidth: 0,
      borderLeftWidth: 0,
      borderRightWidth: 0,
      borderRadius: 0,
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
      overflow: 'visible',
      paddingTop: Math.max(curTop, minPad.paddingTop),
      paddingBottom: Math.max(curBot, minPad.paddingBottom),
      paddingLeft: Math.max(curLeft, minPad.paddingLeft),
      paddingRight: Math.max(curRight, minPad.paddingRight),
    };
  }

  const shapeXml =
    useSvgShape && layoutSize.w > 0 && layoutSize.h > 0
      ? buildCardShapeSvg(theme, variant, layoutSize.w, layoutSize.h)
      : '';

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    getVariantStyle(variant),
    noPadding && { padding: 0, overflow: 'hidden' },
    (showTape || hasCornerSticker) && { overflow: 'visible' },
    showTape && { marginTop: 8 },
    style,
    shapeOverrideStyle,
  ];

  const content = (
    <>
      {Boolean(shapeXml) && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <NativeSvg xml={shapeXml} scaleMode="stretch" style={StyleSheet.absoluteFill} />
        </View>
      )}
      {!useSvgShape && isSketch && variant === 'inset' && (
        <NativeGradient
          colors={['#F6F9FF', '#EBF2FF']}
          angle={180}
          cornerRadius={8}
          noiseAlpha={0.06}
          style={StyleSheet.absoluteFill}
        />
      )}
      {!useSvgShape && isDarkGlass && !noPadding && (
        /* Crystalline diagonal specular sheen & luminous top-bevel glass reflection */
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: variant === 'inset' ? 16 : 24, overflow: 'hidden' }]}
        >
          <NativeSvg
            xml={SVG_DARKGLASS_CARD_GLASS}
            scaleMode="stretch"
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      {!useSvgShape && isCelestial && variant !== 'inset' && !noPadding && (
        /* Engraved tarot-plate inner frame & celestial compass watermark */
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: 5, overflow: 'hidden' }]}
        >
          <NativeSvg
            xml={SVG_CELESTIAL_CARD_PLATE}
            scaleMode="stretch"
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      {!useSvgShape && isStained && variant !== 'inset' && !noPadding && (
        /* Sunlit low-alpha leaded stained-glass facet texture inside every card */
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: 7, overflow: 'hidden' }]}
        >
          <NativeSvg
            xml={SVG_STAINED_CARD_GLASS}
            scaleMode="stretch"
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      {showTape && (
        /* Hand-drawn torn-edge SVG washi tape strip */
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -12,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 3,
          }}
        >
          <View style={{ width: 92, height: 21, transform: [{ rotate: rotateDeg }] }}>
            <NativeSvg
              xml={tape === 'right' ? SVG_TORN_TAPE_PINK : SVG_TORN_TAPE_YELLOW}
              scaleMode="stretch"
              style={{ width: 92, height: 21 }}
            />
          </View>
        </View>
      )}
      {!useSvgShape && isSketch && variant === 'featured' && !noPadding && (
        <>
          {/* Hand-inked pastel rainbow peeking in the bottom-right corner */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 2,
              bottom: 2,
              width: 72,
              height: 44,
              opacity: 0.42,
            }}
          >
            <NativeSvg xml={SVG_RAINBOW_CORNER} style={{ width: 72, height: 44 }} />
          </View>
          {/* Hand-drawn yellow star sticker tucked at top-right */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -9,
              right: 10,
              width: 24,
              height: 24,
              zIndex: 3,
              transform: [{ rotate: '10deg' }],
            }}
          >
            <NativeSvg xml={SVG_HAND_STAR} style={{ width: 24, height: 24 }} />
          </View>
        </>
      )}
      {!useSvgShape && isSketch && variant === 'self' && !noPadding && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -8,
            right: 10,
            width: 22,
            height: 22,
            zIndex: 3,
            transform: [{ rotate: '8deg' }],
          }}
        >
          <NativeSvg xml={SVG_HAND_HEART} style={{ width: 22, height: 22 }} />
        </View>
      )}
      {!useSvgShape && isSketch && (variant === 'goal' || variant === 'goalDone') && !noPadding && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -9,
            right: 10,
            width: 22,
            height: 22,
            zIndex: 3,
          }}
        >
          <NativeSvg xml={SVG_HAND_FLOWER} style={{ width: 22, height: 22 }} />
        </View>
      )}
      {isCelestial && !noPadding && isOrnamentVariant && (
        <>
          {!useSvgShape && (
            <>
              {/* Fine gold filigree top-left & bottom-right tarot corner ornaments */}
              <View
                pointerEvents="none"
                style={{ position: 'absolute', top: 3, left: 3, width: 26, height: 26, opacity: 0.85 }}
              >
                <NativeSvg xml={SVG_GOLD_CORNER_TL} style={{ width: 26, height: 26 }} />
              </View>
              <View
                pointerEvents="none"
                style={{ position: 'absolute', bottom: 3, right: 3, width: 26, height: 26, opacity: 0.78 }}
              >
                <NativeSvg xml={SVG_GOLD_CORNER_BR} style={{ width: 26, height: 26 }} />
              </View>
            </>
          )}
          {/* Floating celestial medallion only for fallback non-SVG cards */}
          {!useSvgShape && variant !== 'goal' && variant !== 'goalDone' && (
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: -11, right: 14, width: 24, height: 24, zIndex: 3 }}
            >
              <NativeSvg xml={SVG_CRESCENT_MEDALLION} style={{ width: 24, height: 24 }} />
            </View>
          )}
        </>
      )}
      {!useSvgShape && isUkiyoe && variant !== 'inset' && !noPadding && (
        /* Authentic Edo woodblock inner print rule (版画枠) */
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: 4, overflow: 'hidden' }]}
        >
          <NativeSvg
            xml={SVG_UKIYOE_CARD_FRAME}
            scaleMode="stretch"
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      {isUkiyoe && !noPadding && isOrnamentVariant && (
        <>
          {!useSvgShape && (
            <>
              {/* Edo Raimon corner fretwork */}
              <View
                pointerEvents="none"
                style={{ position: 'absolute', top: 3, left: 3, width: 16, height: 16, opacity: 0.85 }}
              >
                <NativeSvg xml={SVG_UKIYOE_CORNER_TL} style={{ width: 16, height: 16 }} />
              </View>
              <View
                pointerEvents="none"
                style={{ position: 'absolute', bottom: 3, right: 3, width: 16, height: 16, opacity: 0.85 }}
              >
                <NativeSvg xml={SVG_UKIYOE_CORNER_BR} style={{ width: 16, height: 16 }} />
              </View>
            </>
          )}
          {/* Carved vermilion Hanko seal (落款印) only for fallback non-SVG cards */}
          {!useSvgShape && variant !== 'goal' && variant !== 'goalDone' && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: variant === 'featured' ? 19 : 13,
                right: 16,
                width: 19,
                height: 19,
                zIndex: 3,
              }}
            >
              <NativeSvg xml={SVG_UKIYOE_SEAL} style={{ width: 19, height: 19 }} />
            </View>
          )}
        </>
      )}
      {isStained && !noPadding && isOrnamentVariant && (
        <>
          {!useSvgShape && (
            <>
              {/* Leaded stained-glass mosaic corners */}
              <View
                pointerEvents="none"
                style={{ position: 'absolute', top: 0, left: 0, width: 22, height: 22, opacity: 0.92 }}
              >
                <NativeSvg xml={SVG_STAINED_CORNER_TL} style={{ width: 22, height: 22 }} />
              </View>
              <View
                pointerEvents="none"
                style={{ position: 'absolute', bottom: 0, right: 0, width: 22, height: 22, opacity: 0.92 }}
              >
                <NativeSvg xml={SVG_STAINED_CORNER_BR} style={{ width: 22, height: 22 }} />
              </View>
            </>
          )}
          {/* Floating gothic rose-window medallion only for fallback non-SVG cards */}
          {!useSvgShape && variant !== 'goal' && variant !== 'goalDone' && (
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: -11, right: 16, width: 24, height: 24, zIndex: 3 }}
            >
              <NativeSvg xml={SVG_STAINED_ROSE} style={{ width: 24, height: 24 }} />
            </View>
          )}
        </>
      )}
      {children}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={activeOpacity}
        onPress={onPress}
        onLayout={useSvgShape ? handleLayout : undefined}
        style={cardStyle}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <View onLayout={useSvgShape ? handleLayout : undefined} style={cardStyle}>
      {content}
    </View>
  );
}

/** Helper to read theme-consistent divider color without hardcoding hex in tabs. */
export function getDividerColor(): string {
  const theme = getUiTheme();
  if (theme === 'celestial') return 'rgba(245, 233, 206, 0.30)';
  if (theme === 'ukiyoe') return 'rgba(26, 59, 93, 0.24)';
  if (theme === 'stained') return 'rgba(22, 24, 36, 0.24)';
  return theme === 'sketch' ? '#D5DFF5' : theme === 'classic' ? '#EFE3D4' : COLORS.border;
}
