import React from 'react';
import * as RN from 'react-native';
import {
  Image,
  Platform,
  StyleProp,
  UIManager,
  View,
  ViewStyle,
} from 'react-native';

const requireNativeComponentSafe = (
  RN as unknown as { requireNativeComponent?: <P>(name: string) => React.ComponentType<P> }
).requireNativeComponent;

type NativeSvgNativeProps = {
  xml: string;
  tintColor?: string;
  scaleMode?: 'contain' | 'cover' | 'stretch';
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
};

type NativeGradientNativeProps = {
  colors: string;
  stops?: string;
  angle?: number;
  mode?: 'linear' | 'radial' | 'sweep';
  cornerRadius?: number;
  strokeWidth?: number;
  strokeColor?: string;
  noiseAlpha?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
};

type NativeBlurNativeProps = {
  blurRadius?: number;
  tintColor?: string;
  cornerRadius?: number;
  borderColor?: string;
  borderWidth?: number;
  sheenAlpha?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
};

function hasNativeViewManager(name: string): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    const getCfg = (UIManager as unknown as { getViewManagerConfig?: (n: string) => unknown }).getViewManagerConfig;
    return typeof getCfg === 'function' && Boolean(getCfg(name));
  } catch {
    return false;
  }
}

export const HAS_NATIVE_SVG = hasNativeViewManager('PawSvgView');
export const HAS_NATIVE_GRADIENT = hasNativeViewManager('PawGradientView');
export const HAS_NATIVE_BLUR = hasNativeViewManager('PawBlurView');

const PawSvgNative =
  HAS_NATIVE_SVG && requireNativeComponentSafe
    ? requireNativeComponentSafe<NativeSvgNativeProps>('PawSvgView')
    : null;
const PawGradientNative =
  HAS_NATIVE_GRADIENT && requireNativeComponentSafe
    ? requireNativeComponentSafe<NativeGradientNativeProps>('PawGradientView')
    : null;
const PawBlurNative =
  HAS_NATIVE_BLUR && requireNativeComponentSafe
    ? requireNativeComponentSafe<NativeBlurNativeProps>('PawBlurView')
    : null;

export interface NativeSvgProps {
  xml: string;
  tintColor?: string;
  scaleMode?: 'contain' | 'cover' | 'stretch';
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
}

/**
 * Renders inline `<svg>...</svg>` natively via AndroidSVG on APK v4.36+,
 * via SVG data-URI `<Image>` on web preview, and safely no-ops on older APKs.
 */
export const NativeSvg: React.FC<NativeSvgProps> = ({
  xml,
  tintColor,
  scaleMode = 'contain',
  style,
  pointerEvents = 'none',
}) => {
  if (!xml) return null;
  if (PawSvgNative) {
    return (
      <PawSvgNative
        xml={xml}
        tintColor={tintColor}
        scaleMode={scaleMode}
        style={style}
        pointerEvents={pointerEvents}
      />
    );
  }
  if (Platform.OS === 'web') {
    const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const objectFit = scaleMode === 'cover' ? 'cover' : scaleMode === 'stretch' ? 'fill' : 'contain';
    return (
      <View style={style} pointerEvents={pointerEvents}>
        {React.createElement('img', {
          src: uri,
          alt: '',
          draggable: false,
          style: {
            width: '100%',
            height: '100%',
            objectFit,
            display: 'block',
            pointerEvents: 'none',
          },
        })}
      </View>
    );
  }
  return null;
};

export interface NativeGradientProps {
  colors: string[];
  stops?: number[];
  angle?: number;
  mode?: 'linear' | 'radial' | 'sweep';
  cornerRadius?: number;
  strokeWidth?: number;
  strokeColor?: string;
  noiseAlpha?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
}

/**
 * Multi-stop Linear/Radial/Sweep gradient + optional subtle paper grain.
 * Native Android Canvas on APK v4.36+; CSS linear-gradient on web; solid first-color fallback on older APKs.
 */
export const NativeGradient: React.FC<NativeGradientProps> = ({
  colors,
  stops,
  angle = 135,
  mode = 'linear',
  cornerRadius = 0,
  strokeWidth = 0,
  strokeColor,
  noiseAlpha = 0,
  style,
  pointerEvents = 'none',
}) => {
  if (!colors || colors.length === 0) return null;
  if (PawGradientNative) {
    return (
      <PawGradientNative
        colors={colors.join(',')}
        stops={stops && stops.length === colors.length ? stops.join(',') : undefined}
        angle={angle}
        mode={mode}
        cornerRadius={cornerRadius}
        strokeWidth={strokeWidth}
        strokeColor={strokeColor}
        noiseAlpha={noiseAlpha}
        style={style}
        pointerEvents={pointerEvents}
      />
    );
  }
  if (Platform.OS === 'web') {
    const grad =
      mode === 'radial'
        ? `radial-gradient(circle, ${colors.join(', ')})`
        : `linear-gradient(${angle}deg, ${colors.join(', ')})`;
    return (
      <View
        pointerEvents={pointerEvents}
        style={[
          {
            borderRadius: cornerRadius,
            borderWidth: strokeWidth,
            borderColor: strokeColor,
            backgroundImage: grad,
          } as any,
          style,
        ]}
      />
    );
  }
  return (
    <View
      pointerEvents={pointerEvents}
      style={[
        {
          backgroundColor: colors[0],
          borderRadius: cornerRadius,
          borderWidth: strokeWidth,
          borderColor: strokeColor,
        },
        style,
      ]}
    />
  );
};

export interface NativeBlurProps {
  blurRadius?: number;
  tintColor?: string;
  cornerRadius?: number;
  borderColor?: string;
  borderWidth?: number;
  sheenAlpha?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
}

/**
 * Frosted-glass surface backed by Android 12+ RenderEffect on APK v4.36+,
 * CSS backdrop-filter on web, and translucent tinted glass on older APKs.
 */
export const NativeBlur: React.FC<NativeBlurProps> = ({
  blurRadius = 16,
  tintColor = '#CCFFF9F2',
  cornerRadius = 16,
  borderColor = '#BFFFFFFF',
  borderWidth = 1,
  sheenAlpha = 0.22,
  style,
  pointerEvents = 'none',
}) => {
  if (PawBlurNative) {
    return (
      <PawBlurNative
        blurRadius={blurRadius}
        tintColor={tintColor}
        cornerRadius={cornerRadius}
        borderColor={borderColor}
        borderWidth={borderWidth}
        sheenAlpha={sheenAlpha}
        style={style}
        pointerEvents={pointerEvents}
      />
    );
  }
  return (
    <View
      pointerEvents={pointerEvents}
      style={[
        {
          backgroundColor: tintColor,
          borderRadius: cornerRadius,
          borderColor,
          borderWidth,
          ...(Platform.OS === 'web'
            ? ({ backdropFilter: `blur(${blurRadius}px)` } as any)
            : {}),
        },
        style,
      ]}
    />
  );
};
