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

type NativeShaderNativeProps = {
  enabled?: boolean;
  agsl?: string;
  inputName?: string;
  uniformsJson?: string;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
  children?: React.ReactNode;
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
export const HAS_NATIVE_SHADER = hasNativeViewManager('PawShaderView');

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
const PawShaderNative =
  HAS_NATIVE_SHADER && requireNativeComponentSafe
    ? requireNativeComponentSafe<NativeShaderNativeProps>('PawShaderView')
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

/**
 * OTA-tunable AGSL pixelation + ordered 4x4 Bayer dither + CRT scanline shader
 * for Android 13+ RuntimeShader (`screen.setShader` & `PawShaderView`).
 */
export const PIXEL_AGSL_SHADER = `
uniform shader content;
uniform float2 iResolution;
uniform float pixelSize;
uniform float colorLevels;
uniform float scanlineAlpha;
uniform float alphaCutoff;

half4 main(float2 fragCoord) {
    float ps = max(1.0, floor(pixelSize + 0.5));
    float2 cell = floor(fragCoord / ps);
    float2 rawCoord = floor((cell + 0.5) * ps) + 0.5;
    float2 sampleCoord = clamp(rawCoord, float2(0.5), max(float2(0.5), iResolution - 0.5));
    half4 col = content.eval(sampleCoord);

    if (alphaCutoff > 0.001 && float(col.a) < alphaCutoff) {
        return half4(0.0);
    }

    if (col.a > 0.01 && colorLevels > 1.5) {
        float3 unpremul = clamp(float3(col.rgb) / float(col.a), 0.0, 1.0);
        float lv = colorLevels - 1.0;
        float2 b = mod(cell, 4.0);
        float idx = b.x + b.y * 4.0;
        float dither = (mod(idx * 5.0 + b.y * 3.0, 16.0) / 16.0 - 0.5) / lv;
        float3 quant = clamp(floor((unpremul + dither) * lv + 0.5) / lv, 0.0, 1.0);
        col.rgb = half3(quant * float(col.a));
    }

    if (scanlineAlpha > 0.001) {
        float scan = mod(cell.y, 2.0);
        col.rgb *= half(1.0 - scan * scanlineAlpha);
    }
    return col;
}
`;

/**
 * Whole-window retro 16-bit CRT pixelation filter (strict integer pixel blocks,
 * contrast-preserving 2x2 sub-sampling so thin text/borders stay razor-sharp,
 * true 4x4 Bayer ordered dithering, CRT scanlines, and subtle phosphor vignette).
 */
export const SCREEN_RETRO_PIXEL_AGSL = `
uniform shader content;
uniform float2 iResolution;
uniform float pixelSize;
uniform float colorLevels;
uniform float scanlineAlpha;
uniform float vignetteStrength;

half4 main(float2 fragCoord) {
    float ps = max(2.0, floor(pixelSize + 0.5));
    float2 cell = floor(fragCoord / ps);
    float2 origin = cell * ps;
    float2 maxC = max(float2(0.5), iResolution - 0.5);

    float2 p0 = clamp(floor(origin + float2(0.25 * ps, 0.25 * ps)) + 0.5, float2(0.5), maxC);
    float2 p1 = clamp(floor(origin + float2(0.75 * ps, 0.25 * ps)) + 0.5, float2(0.5), maxC);
    float2 p2 = clamp(floor(origin + float2(0.25 * ps, 0.75 * ps)) + 0.5, float2(0.5), maxC);
    float2 p3 = clamp(floor(origin + float2(0.75 * ps, 0.75 * ps)) + 0.5, float2(0.5), maxC);

    half4 c0 = content.eval(p0);
    half4 c1 = content.eval(p1);
    half4 c2 = content.eval(p2);
    half4 c3 = content.eval(p3);

    float l0 = dot(float3(c0.rgb), float3(0.299, 0.587, 0.114));
    float l1 = dot(float3(c1.rgb), float3(0.299, 0.587, 0.114));
    float l2 = dot(float3(c2.rgb), float3(0.299, 0.587, 0.114));
    float l3 = dot(float3(c3.rgb), float3(0.299, 0.587, 0.114));
    float avgL = 0.25 * (l0 + l1 + l2 + l3);

    half4 col = c0;
    float bestD = abs(l0 - avgL);
    if (abs(l1 - avgL) > bestD) { bestD = abs(l1 - avgL); col = c1; }
    if (abs(l2 - avgL) > bestD) { bestD = abs(l2 - avgL); col = c2; }
    if (abs(l3 - avgL) > bestD) { col = c3; }

    if (col.a > 0.01 && colorLevels > 1.5) {
        float3 unpremul = clamp(float3(col.rgb) / float(col.a), 0.0, 1.0);
        float lv = colorLevels - 1.0;
        float2 b = mod(cell, 4.0);
        float bx = b.x;
        float by = b.y;
        float bayer = 0.0;
        if (by < 0.5) {
            bayer = bx < 0.5 ? 0.0 : (bx < 1.5 ? 8.0 : (bx < 2.5 ? 2.0 : 10.0));
        } else if (by < 1.5) {
            bayer = bx < 0.5 ? 12.0 : (bx < 1.5 ? 4.0 : (bx < 2.5 ? 14.0 : 6.0));
        } else if (by < 2.5) {
            bayer = bx < 0.5 ? 3.0 : (bx < 1.5 ? 11.0 : (bx < 2.5 ? 1.0 : 9.0));
        } else {
            bayer = bx < 0.5 ? 15.0 : (bx < 1.5 ? 7.0 : (bx < 2.5 ? 13.0 : 5.0));
        }
        float dither = ((bayer + 0.5) / 16.0 - 0.5) / lv;
        float3 quant = clamp(floor((unpremul + dither) * lv + 0.5) / lv, 0.0, 1.0);
        col.rgb = half3(quant * float(col.a));
    }

    if (scanlineAlpha > 0.001) {
        float scan = mod(cell.y, 2.0);
        col.rgb *= half(1.0 - scan * scanlineAlpha);
    }

    if (vignetteStrength > 0.001) {
        float2 uv = fragCoord / max(float2(1.0), iResolution) - 0.5;
        float vig = 1.0 - dot(uv, uv) * vignetteStrength;
        col.rgb *= half(clamp(vig, 0.72, 1.0));
    }
    return col;
}
`;

export interface NativeShaderProps {
  enabled: boolean;
  agsl?: string;
  inputName?: string;
  uniforms?: Record<string, number | number[]>;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
  children?: React.ReactNode;
}

/**
 * Per-subtree AGSL RuntimeShader wrapper (APK v4.37+, Android 13+).
 * Gracefully renders children inside a plain View on older APKs, Android <=12, or web.
 */
export const NativeShader: React.FC<NativeShaderProps> = ({
  enabled,
  agsl,
  inputName = 'content',
  uniforms,
  style,
  pointerEvents,
  children,
}) => {
  if (enabled && PawShaderNative) {
    return (
      <PawShaderNative
        enabled
        agsl={agsl ?? PIXEL_AGSL_SHADER}
        inputName={inputName}
        uniformsJson={uniforms ? JSON.stringify(uniforms) : undefined}
        style={style}
        pointerEvents={pointerEvents}
      >
        {children}
      </PawShaderNative>
    );
  }
  return (
    <View style={style} pointerEvents={pointerEvents}>
      {children}
    </View>
  );
};
