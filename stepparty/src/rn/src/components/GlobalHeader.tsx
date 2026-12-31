import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { langButtonLabel, t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { getUiTheme, styles as shared } from '../theme';
import type { PawPartyState } from '../types';
import { PetSprite } from './PetSprite';
import { SVG_SPIRAL_BINDER } from './ui/JournalSvgs';
import { NativeSvg } from './ui/NativeVisuals';
import {
  SVG_CELESTIAL_HEADER_TRIM,
  SVG_RELIEF_HEADER_WAVE,
  SVG_STAINED_HEADER_TRIM,
  SVG_UKIYOE_HEADER_TRIM,
} from './ui/ThemeSvgs';

interface GlobalHeaderProps {
  state: PawPartyState;
}

/**
 * Persistent top chrome shared across ALL 5 tabs (single source of truth for
 * brand/version/room + Language, BGM, and Sync controls — zero duplication).
 */
export function GlobalHeader({ state }: GlobalHeaderProps) {
  const lang = state.language;
  const theme = getUiTheme();
  const isDarkGlass = theme === 'darkglass';
  const isRelief = theme === 'relief';
  const isSketch = theme === 'sketch';
  const isClassic = theme === 'classic';
  const isCelestial = theme === 'celestial';
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';
  const isDark = isCelestial || isDarkGlass;

  const pillThemeStyle = isDarkGlass
    ? {
        backgroundColor: 'rgba(28, 40, 68, 0.76)',
        borderColor: 'rgba(186, 214, 255, 0.28)',
        borderWidth: 1.25,
      }
    : isRelief
      ? {
          backgroundColor: '#FAF8F4',
          borderColor: '#FFFFFF',
          borderBottomColor: '#AFA699',
          borderRightColor: '#BDB4A7',
          borderWidth: 1.5,
          borderBottomWidth: 3,
          borderRightWidth: 2,
          borderRadius: 20,
          elevation: 4,
          shadowColor: '#7A7165',
          shadowOffset: { width: 1, height: 3 },
          shadowOpacity: 0.28,
          shadowRadius: 4,
        }
      : isClassic
    ? { backgroundColor: '#FAF3E9', borderColor: '#E6D6C4' }
    : isSketch
      ? {
          backgroundColor: '#EEF4FF',
          borderColor: '#483D6B',
          borderBottomWidth: 2.5,
          borderRadius: 10,
          borderWidth: 1.75,
        }
      : isCelestial
        ? {
            backgroundColor: '#121116',
            borderColor: 'rgba(232, 217, 178, 0.56)',
            borderWidth: 1.25,
          }
        : isUkiyoe
          ? {
              backgroundColor: '#FAF2E1',
              borderColor: '#1A2636',
              borderWidth: 1.75,
              borderBottomWidth: 2.5,
              borderRadius: 4,
            }
          : isStained
            ? {
                backgroundColor: '#FFFDF8',
                borderColor: '#161824',
                borderWidth: 2,
                borderBottomWidth: 3,
                borderRadius: 7,
              }
            : null;

  return (
    <View
      style={[
        headerStyles.bar,
        isDarkGlass && {
          backgroundColor: 'rgba(12, 18, 36, 0.84)',
          borderBottomColor: 'rgba(186, 214, 255, 0.22)',
          borderBottomWidth: 1.25,
        },
        isRelief && {
          backgroundColor: '#F4F1EB',
          borderBottomWidth: 0,
          paddingBottom: 12,
          overflow: 'visible',
          zIndex: 10,
        },
        isClassic && { backgroundColor: '#FFFFFF', borderBottomColor: '#EBDCCB' },
        isSketch && {
          backgroundColor: '#FFFFFF',
          borderBottomColor: '#483D6B',
          borderBottomWidth: 2,
          overflow: 'visible',
          zIndex: 10,
        },
        isCelestial && {
          backgroundColor: 'rgba(8, 7, 11, 0.96)',
          borderBottomColor: 'rgba(232, 217, 178, 0.45)',
          borderBottomWidth: 1,
          overflow: 'visible',
          zIndex: 10,
        },
        isUkiyoe && {
          backgroundColor: '#FAF2E1',
          borderBottomColor: '#1A2636',
          borderBottomWidth: 1.5,
          paddingBottom: 14,
          overflow: 'visible',
          zIndex: 10,
        },
        isStained && {
          backgroundColor: 'rgba(255, 253, 248, 0.96)',
          borderBottomColor: '#161824',
          borderBottomWidth: 2,
          paddingBottom: 14,
          overflow: 'visible',
          zIndex: 10,
        },
      ]}
    >
      <View style={[shared.rowCenter, { flex: 1, flexShrink: 1, marginRight: 8 }]}>
        <View
          style={[
            headerStyles.appIcon,
            isDarkGlass && {
              backgroundColor: 'rgba(30, 44, 76, 0.86)',
              borderColor: 'rgba(186, 214, 255, 0.36)',
              borderWidth: 1.5,
            },
            isRelief && {
              backgroundColor: '#FAF8F4',
              borderColor: '#FFFFFF',
              borderBottomColor: '#AFA699',
              borderRightColor: '#BDB4A7',
              borderWidth: 1.5,
              borderBottomWidth: 3,
              borderRightWidth: 2,
              borderRadius: 18,
              elevation: 4,
              shadowColor: '#7A7165',
              shadowOffset: { width: 1, height: 3 },
              shadowOpacity: 0.28,
              shadowRadius: 4,
            },
            isSketch && {
              backgroundColor: '#FDE97A',
              borderColor: '#483D6B',
              borderBottomWidth: 2.5,
              borderRadius: 10,
              borderWidth: 1.75,
            },
            isCelestial && {
              backgroundColor: '#141319',
              borderColor: '#EFE6CE',
              borderWidth: 1.5,
            },
            isUkiyoe && {
              backgroundColor: '#1A3B5D',
              borderColor: '#C83E2B',
              borderWidth: 2,
              borderBottomColor: '#1A2636',
              borderBottomWidth: 3,
              borderRadius: 5,
            },
            isStained && {
              backgroundColor: '#1E5FD6',
              borderColor: '#07070B',
              borderWidth: 2.5,
              borderBottomWidth: 3.5,
              borderRadius: 8,
            },
          ]}
        >
          <PetSprite avatarType="preset" avatarId="shiba" size={30} animate={false} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={[shared.brandTitle, { lineHeight: 20 }]} numberOfLines={1}>
            {t3(lang, 'PawParty', '爪步派對', '포파티')}
          </Text>
          <View style={[shared.versionPill, { marginLeft: 0, marginTop: 2, alignSelf: 'flex-start' }]}>
            <Text style={shared.versionPillText} numberOfLines={1}>
              v{state.nativeVersionName} · {state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
            </Text>
          </View>
        </View>
      </View>

      <View style={shared.rowCenter}>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Toggle Language', '切換語言', '언어 전환')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={[headerStyles.pill, pillThemeStyle]}
          onPress={() => PawPartyBridge.toggleLanguage()}
        >
          <Text style={shared.iconPillText}>{langButtonLabel(lang)}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Toggle Music', '切換音樂', '음악 켜기/끄기')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={[headerStyles.pill, pillThemeStyle]}
          onPress={() => PawPartyBridge.toggleBgm()}
        >
          <Text style={[shared.iconPillText, isDark && { fontSize: 13 }]}>
            {isDark ? (state.bgmEnabled ? '♪' : '⊘') : state.bgmEnabled ? '🎵' : '🔇'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Sync Steps', '同步步數', '걸음 동기화')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={[headerStyles.pill, pillThemeStyle]}
          onPress={() => PawPartyBridge.syncSteps()}
        >
          <Text style={shared.iconPillText}>{state.isSyncing ? '⏳' : '↻'}</Text>
        </TouchableOpacity>
      </View>
      {isSketch && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 6,
            right: 6,
            bottom: -10,
            height: 16,
            zIndex: 4,
          }}
        >
          <NativeSvg xml={SVG_SPIRAL_BINDER} scaleMode="stretch" style={{ width: '100%', height: 16 }} />
        </View>
      )}
      {isCelestial && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -11,
            height: 14,
            zIndex: 4,
          }}
        >
          <NativeSvg xml={SVG_CELESTIAL_HEADER_TRIM} scaleMode="stretch" style={{ width: '100%', height: 14 }} />
        </View>
      )}
      {isUkiyoe && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -2,
            height: 14,
            zIndex: 4,
          }}
        >
          <NativeSvg xml={SVG_UKIYOE_HEADER_TRIM} scaleMode="stretch" style={{ width: '100%', height: 14 }} />
        </View>
      )}
      {isStained && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -2,
            height: 12,
            zIndex: 4,
          }}
        >
          <NativeSvg xml={SVG_STAINED_HEADER_TRIM} scaleMode="stretch" style={{ width: '100%', height: 12 }} />
        </View>
      )}
      {isRelief && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -5,
            height: 14,
            zIndex: 4,
          }}
        >
          <NativeSvg xml={SVG_RELIEF_HEADER_WAVE} scaleMode="stretch" style={{ width: '100%', height: 14 }} />
        </View>
      )}
    </View>
  );
}

const headerStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 250, 247, 0.56)',
    borderBottomWidth: 1.25,
    borderBottomColor: 'rgba(255, 255, 255, 0.82)',
  },
  appIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 253, 250, 0.88)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  pill: {
    backgroundColor: 'rgba(255, 253, 250, 0.66)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 16,
    minHeight: 34,
    minWidth: 34,
    paddingHorizontal: 9,
    marginLeft: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
