import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { getUiTheme, styles } from '../../theme';
import { SVG_HAND_FLOWER, SVG_HAND_STAR, SVG_RIBBON_YELLOW, SVG_SQUIGGLE_LINE } from './JournalSvgs';
import { NativeSvg } from './NativeVisuals';
import {
  SVG_CELESTIAL_DIVIDER,
  SVG_GOLD_SPARKLE,
  SVG_PIXEL_ARROW,
  SVG_PIXEL_DIAMOND,
  SVG_PIXEL_RULE,
} from './ThemeSvgs';

interface SectionHeaderProps {
  title: string;
  /** Use larger roomTitle typography instead of sectionTitle. */
  large?: boolean;
  /** Optional right-side chip, badge, or action button. */
  right?: React.ReactNode;
  /** Show accent ribbon/banner treatment in stylized themes. */
  accent?: boolean;
  accentWidth?: number;
  titleStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

/**
 * Consistent section/card header with theme-specific SVG ornaments:
 *  - Journal ('sketch'): jagged yellow sticky-note ribbon / flower + pink squiggle
 *  - Celestial ('celestial'): gold sparkle + constellation-diamond underline
 *  - Pixel ('pixel'): dark RPG title bar with gold cursor / pixel diamond + dashed rule
 */
export function SectionHeader({
  title,
  large = false,
  right,
  accent = false,
  accentWidth,
  titleStyle,
  style,
}: SectionHeaderProps) {
  const theme = getUiTheme();
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isPixel = theme === 'pixel';
  const showStickerTag = (accent || large) && isSketch;
  const showPixelBanner = (accent || large) && isPixel;

  return (
    <View style={style}>
      <View style={styles.rowBetween}>
        {showStickerTag ? (
          /* Hand-drawn jagged yellow sticky-note SVG ribbon ("My Goals" / "To do List" style) */
          <View
            style={{
              paddingLeft: 12,
              paddingRight: 16,
              paddingVertical: 5,
              alignSelf: 'flex-start',
              flexShrink: 1,
              marginRight: right ? 8 : 0,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <NativeSvg
              xml={SVG_RIBBON_YELLOW}
              scaleMode="stretch"
              style={StyleSheet.absoluteFill}
            />
            <NativeSvg
              xml={SVG_HAND_STAR}
              style={{ width: 15, height: 15, marginRight: 5, flexShrink: 0 }}
            />
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 14.5 : 13.5, color: '#352C52', flexShrink: 1 },
                titleStyle,
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          </View>
        ) : showPixelBanner ? (
          /* Classic 16-bit handheld RPG dark-slate title banner with gold pixel cursor */
          <View
            style={{
              backgroundColor: '#2B3047',
              borderWidth: 2,
              borderColor: '#222639',
              borderBottomWidth: 3.5,
              borderRadius: 3,
              paddingLeft: 6,
              paddingRight: 8,
              paddingVertical: 4,
              alignSelf: 'flex-start',
              flexShrink: 1,
              marginRight: right ? 6 : 0,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <NativeSvg
              xml={SVG_PIXEL_ARROW}
              style={{ width: 10, height: 10, marginRight: 4, flexShrink: 0 }}
            />
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 13.5 : 13, color: '#FFF7CC', flexShrink: 1 },
                titleStyle,
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          </View>
        ) : (
          <View style={[right ? { flex: 1, marginRight: 8 } : null]}>
            <View style={styles.rowCenter}>
              {isSketch && (
                <NativeSvg
                  xml={SVG_HAND_FLOWER}
                  style={{ width: 15, height: 15, marginRight: 5, flexShrink: 0 }}
                />
              )}
              {isCelestial && (
                <NativeSvg
                  xml={SVG_GOLD_SPARKLE}
                  style={{ width: 15, height: 15, marginRight: 5, flexShrink: 0 }}
                />
              )}
              {isPixel && (
                <NativeSvg
                  xml={SVG_PIXEL_DIAMOND}
                  style={{ width: 13, height: 13, marginRight: 5, flexShrink: 0 }}
                />
              )}
              <Text
                style={[
                  large ? styles.roomTitle : styles.sectionTitle,
                  right ? { flexShrink: 1 } : null,
                  titleStyle,
                ]}
              >
                {title}
              </Text>
            </View>
            {isSketch && (
              <NativeSvg
                xml={SVG_SQUIGGLE_LINE}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 72, height: 6, marginTop: 1, marginLeft: 18 }}
              />
            )}
            {isCelestial && (
              <NativeSvg
                xml={SVG_CELESTIAL_DIVIDER}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 96, height: 7, marginTop: 2, marginLeft: 18 }}
              />
            )}
            {isPixel && (
              <NativeSvg
                xml={SVG_PIXEL_RULE}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 88, height: 4, marginTop: 3, marginLeft: 18 }}
              />
            )}
          </View>
        )}
        {right}
      </View>
    </View>
  );
}
