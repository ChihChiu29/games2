import React from 'react';
import { Image, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { SKETCH_BRUSH_RULE_URI } from '../../assets/sketchThemeAssets';
import { COLORS, getUiTheme, styles } from '../../theme';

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
  const ruleWidth = accentWidth ?? (large ? 132 : 112);
  const showBrushRule = (accent || large) && isSketch;

  return (
    <View style={style}>
      <View style={styles.rowBetween}>
        <View style={[styles.rowCenter, right ? { flex: 1, marginRight: 8 } : null]}>
          {isSketch && (
            <View
              style={{
                width: 3.5,
                height: large ? 16 : 13,
                borderRadius: 2,
                backgroundColor: COLORS.coral,
                opacity: 0.82,
                marginRight: 7,
              }}
            />
          )}
          <Text
            style={[
              large ? styles.roomTitle : styles.sectionTitle,
              right ? { flexShrink: 1 } : null,
              isSketch ? { letterSpacing: 0.3 } : null,
              titleStyle,
            ]}
          >
            {title}
          </Text>
        </View>
        {right}
      </View>
      {showBrushRule && (
        <View pointerEvents="none" style={{ marginTop: 3, marginBottom: 2, marginLeft: 10 }}>
          <Image
            source={{ uri: SKETCH_BRUSH_RULE_URI }}
            resizeMode="stretch"
            style={{ width: ruleWidth, height: large ? 9 : 8, opacity: 0.68 }}
          />
        </View>
      )}
    </View>
  );
}
