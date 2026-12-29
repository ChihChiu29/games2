import React from 'react';
import { Image, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { SKETCH_BRUSH_RULE_URI } from '../../assets/sketchThemeAssets';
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
  const ruleWidth = accentWidth ?? (large ? 132 : 112);

  return (
    <View style={style}>
      <View style={styles.rowBetween}>
        <Text style={[large ? styles.roomTitle : styles.sectionTitle, right ? { flex: 1, marginRight: 8 } : null, titleStyle]}>
          {title}
        </Text>
        {right}
      </View>
      {accent && isSketch && (
        <View pointerEvents="none" style={{ marginTop: 3, marginBottom: 2 }}>
          <Image
            source={{ uri: SKETCH_BRUSH_RULE_URI }}
            resizeMode="stretch"
            style={{ width: ruleWidth, height: large ? 10 : 9, opacity: 0.72 }}
          />
        </View>
      )}
    </View>
  );
}
