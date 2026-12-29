import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { getUiTheme, styles } from '../../theme';
import { SVG_HAND_FLOWER, SVG_HAND_STAR, SVG_RIBBON_YELLOW, SVG_SQUIGGLE_LINE } from './JournalSvgs';
import { NativeSvg } from './NativeVisuals';

interface SectionHeaderProps {
  title: string;
  /** Use larger roomTitle typography instead of sectionTitle. */
  large?: boolean;
  /** Optional right-side chip, badge, or action button. */
  right?: React.ReactNode;
  /** Show the hand-drawn sticker ribbon in Paper Journal ('sketch') theme. */
  accent?: boolean;
  accentWidth?: number;
  titleStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

/**
 * Consistent section/card header with hand-drawn SVG sticker ribbon in Paper Journal ('sketch') theme.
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
  const isSketch = getUiTheme() === 'sketch';
  const showStickerTag = (accent || large) && isSketch;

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
        ) : (
          <View style={[right ? { flex: 1, marginRight: 8 } : null]}>
            <View style={styles.rowCenter}>
              {isSketch && (
                <NativeSvg
                  xml={SVG_HAND_FLOWER}
                  style={{ width: 15, height: 15, marginRight: 5 }}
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
          </View>
        )}
        {right}
      </View>
    </View>
  );
}
