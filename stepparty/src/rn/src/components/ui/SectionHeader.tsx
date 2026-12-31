import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { getUiTheme, styles } from '../../theme';
import { SVG_HAND_FLOWER, SVG_HAND_STAR, SVG_RIBBON_YELLOW, SVG_SQUIGGLE_LINE } from './JournalSvgs';
import { NativeSvg } from './NativeVisuals';
import {
  SVG_CELESTIAL_DIVIDER,
  SVG_GOLD_SPARKLE,
  SVG_RELIEF_CREST,
  SVG_RELIEF_DIVIDER,
  SVG_RELIEF_TITLE_RIBBON,
  SVG_STAINED_DIVIDER,
  SVG_STAINED_GEM,
  SVG_UKIYOE_CREST,
  SVG_UKIYOE_TITLE_WAVE,
  SVG_UKIYOE_WAVE_DIVIDER,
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
 *  - Ukiyo-e ('ukiyoe'): Prussian-indigo woodblock title cartouche (題簽) with vermilion plum crest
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
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';
  const isRelief = theme === 'relief';
  const showStickerTag = (accent || large) && isSketch;
  const showUkiyoeCartouche = (accent || large) && isUkiyoe;
  const showStainedBanner = (accent || large) && isStained;
  const showReliefRibbon = (accent || large) && isRelief;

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
        ) : showUkiyoeCartouche ? (
          /* Sweeping Prussian-indigo brush-wave ribbon (no boxy rectangle!) */
          <View
            style={{
              backgroundColor: 'transparent',
              paddingLeft: 12,
              paddingRight: 14,
              paddingVertical: 5,
              alignSelf: 'flex-start',
              flex: right ? 1 : undefined,
              flexShrink: 1,
              marginRight: right ? 6 : 0,
              flexDirection: 'row',
              alignItems: 'center',
              overflow: 'visible',
            }}
          >
            <NativeSvg
              xml={SVG_UKIYOE_TITLE_WAVE}
              scaleMode="stretch"
              style={StyleSheet.absoluteFill}
            />
            <NativeSvg
              xml={SVG_UKIYOE_CREST}
              style={{ width: 12, height: 12, marginRight: 4, flexShrink: 0 }}
            />
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 12.5 : 13, color: '#FAF3E3', flexShrink: 1 },
                titleStyle,
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          </View>
        ) : showReliefRibbon ? (
          /* 阳刻 curvy sculpted white plaster ribbon plaque */
          <View
            style={{
              backgroundColor: 'transparent',
              paddingLeft: 10,
              paddingRight: 13,
              paddingVertical: 5,
              alignSelf: 'flex-start',
              flexShrink: 1,
              marginRight: right ? 6 : 0,
              flexDirection: 'row',
              alignItems: 'center',
              overflow: 'visible',
            }}
          >
            <NativeSvg
              xml={SVG_RELIEF_TITLE_RIBBON}
              scaleMode="stretch"
              style={StyleSheet.absoluteFill}
            />
            <NativeSvg
              xml={SVG_RELIEF_CREST}
              style={{ width: 13, height: 13, marginRight: 4, flexShrink: 0 }}
            />
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 13 : 13, color: '#24201E', flexShrink: 1 },
                titleStyle,
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          </View>
        ) : showStainedBanner ? (
          /* Gothic cathedral sapphire-glass leaded title plaque */
          <View
            style={{
              backgroundColor: '#1B3B8C',
              borderWidth: 2.5,
              borderColor: '#07070B',
              borderBottomWidth: 3.5,
              borderRadius: 6,
              paddingLeft: 7,
              paddingRight: 9,
              paddingVertical: 4,
              alignSelf: 'flex-start',
              flexShrink: 1,
              marginRight: right ? 6 : 0,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <NativeSvg
              xml={SVG_STAINED_GEM}
              style={{ width: 13, height: 13, marginRight: 5, flexShrink: 0 }}
            />
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 13.5 : 13, color: '#FFF8E6', flexShrink: 1 },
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
              {isUkiyoe && (
                <NativeSvg
                  xml={SVG_UKIYOE_CREST}
                  style={{ width: 14, height: 14, marginRight: 5, flexShrink: 0 }}
                />
              )}
              {isStained && (
                <NativeSvg
                  xml={SVG_STAINED_GEM}
                  style={{ width: 14, height: 14, marginRight: 5, flexShrink: 0 }}
                />
              )}
              {isRelief && (
                <NativeSvg
                  xml={SVG_RELIEF_CREST}
                  style={{ width: 15, height: 15, marginRight: 5, flexShrink: 0 }}
                />
              )}
              <Text
                style={[
                  large ? styles.roomTitle : styles.sectionTitle,
                  isCelestial && large ? { fontSize: 15 } : null,
                  right ? { flexShrink: 1 } : null,
                  titleStyle,
                ]}
                numberOfLines={right ? 1 : undefined}
                ellipsizeMode={right ? 'tail' : undefined}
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
            {isUkiyoe && (
              <NativeSvg
                xml={SVG_UKIYOE_WAVE_DIVIDER}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 136, height: 8, marginTop: 2, marginLeft: 18 }}
              />
            )}
            {isStained && (
              <NativeSvg
                xml={SVG_STAINED_DIVIDER}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 92, height: 6, marginTop: 3, marginLeft: 18 }}
              />
            )}
            {isRelief && (
              <NativeSvg
                xml={SVG_RELIEF_DIVIDER}
                scaleMode="stretch"
                style={{ width: accentWidth ?? 124, height: 8, marginTop: 2, marginLeft: 18 }}
              />
            )}
          </View>
        )}
        {right}
      </View>
    </View>
  );
}
