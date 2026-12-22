import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  const isZh = state.language === 'zh';

  return (
    <View style={headerStyles.bar}>
      <View style={[shared.rowCenter, { flex: 1, flexShrink: 1 }]}>
        <View style={shared.brandCircle}>
          <Text style={{ fontSize: 15 }}>🐾</Text>
        </View>
        <View style={{ flexShrink: 1 }}>
          <View style={shared.rowCenter}>
            <Text style={shared.brandTitle} numberOfLines={1}>
              {isZh ? '爪步派對' : 'PawParty'}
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
          accessibilityLabel={isZh ? '切換語言' : 'Toggle Language'}
          style={shared.iconPill}
          onPress={() => PawPartyBridge.toggleLanguage()}
        >
          <Text style={shared.iconPillText}>{isZh ? 'EN' : '中文'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={isZh ? '切換音樂' : 'Toggle Music'}
          style={shared.iconPill}
          onPress={() => PawPartyBridge.toggleBgm()}
        >
          <Text style={shared.iconPillText}>{state.bgmEnabled ? '🔊' : '🔇'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={isZh ? '同步步數' : 'Sync Steps'}
          style={shared.iconPill}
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
    backgroundColor: '#FFFDF9',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
});
