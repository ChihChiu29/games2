import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { langButtonLabel, t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { COLORS, styles as shared } from '../theme';
import type { PawPartyState } from '../types';

interface GlobalHeaderProps {
  state: PawPartyState;
}

/**
 * Persistent top chrome shared across ALL 5 tabs (single source of truth for
 * brand/version/room + Language, BGM, and Sync controls — zero duplication).
 */
export function GlobalHeader({ state }: GlobalHeaderProps) {
  const lang = state.language;

  return (
    <View style={headerStyles.bar}>
      <View style={[shared.rowCenter, { flex: 1, flexShrink: 1 }]}>
        <View style={shared.brandCircle}>
          <Text style={{ fontSize: 15 }}>🐾</Text>
        </View>
        <View style={{ flexShrink: 1 }}>
          <View style={shared.rowCenter}>
            <Text style={shared.brandTitle} numberOfLines={1}>
              {t3(lang, 'PawParty', '爪步派對', '포파티')}
            </Text>
            <View style={shared.versionPill}>
              <Text style={shared.versionPillText}>
                v{state.nativeVersionName} · {state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={shared.rowCenter}>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Toggle Language', '切換語言', '언어 전환')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={headerStyles.pill}
          onPress={() => PawPartyBridge.toggleLanguage()}
        >
          <Text style={shared.iconPillText}>{langButtonLabel(lang)}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Toggle Music', '切換音樂', '음악 켜기/끄기')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={headerStyles.pill}
          onPress={() => PawPartyBridge.toggleBgm()}
        >
          <Text style={shared.iconPillText}>{state.bgmEnabled ? '🎵' : '🔇'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={t3(lang, 'Sync Steps', '同步步數', '걸음 동기화')}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={headerStyles.pill}
          onPress={() => PawPartyBridge.syncSteps()}
        >
          <Text style={shared.iconPillText}>{state.isSyncing ? '⏳' : '↻'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const headerStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: 'rgba(255, 250, 247, 0.56)',
    borderBottomWidth: 1.25,
    borderBottomColor: 'rgba(255, 255, 255, 0.82)',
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
