import React from 'react';
import { StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { getUiTheme, styles } from '../../theme';

interface SectionHeaderProps {
  title: string;
  /** Use larger roomTitle typography instead of sectionTitle. */
  large?: boolean;
  /** Optional right-side chip, badge, or action button. */
  right?: React.ReactNode;
  /** Show the watercolor brush-stroke underline in Paper Journal ('sketch') theme. */
  accent?: boolean;
  accentWidth?: number;
  titleStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

/**
 * Consistent section/card header with optional Paper Journal watercolor brush underline.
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
          /* Bright sunshine-yellow bullet-journal sticker header tag */
          <View
            style={{
              backgroundColor: '#FDE97A',
              borderWidth: 1.75,
              borderColor: '#483D6B',
              borderBottomWidth: 3,
              borderRadius: 8,
              paddingHorizontal: 9,
              paddingVertical: 3,
              alignSelf: 'flex-start',
              flexShrink: 1,
              marginRight: right ? 8 : 0,
            }}
          >
            <Text
              style={[
                large ? styles.roomTitle : styles.sectionTitle,
                { fontSize: large ? 15.5 : 14, color: '#352C52' },
                titleStyle,
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
          </View>
        ) : (
          <View style={[styles.rowCenter, right ? { flex: 1, marginRight: 8 } : null]}>
            {isSketch && (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: '#FF7597',
                  borderWidth: 1.25,
                  borderColor: '#483D6B',
                  marginRight: 6,
                }}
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
        )}
        {right}
      </View>
    </View>
  );
}
