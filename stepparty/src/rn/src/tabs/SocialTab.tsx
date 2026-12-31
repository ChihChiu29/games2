import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop } from '../components/ui';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { getUiTheme, styles } from '../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../types';
import { GroupChatPane } from './social/GroupChatPane';
import { PostcardsPane } from './social/PostcardsPane';

interface SocialTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  unreadPostcards: number;
  requestedSubTab?: number | null;
  onConsumedSubTab?: () => void;
}

export function SocialTab({
  state,
  allUnlockedSkins,
  combinedPostcards,
  unreadPostcards,
  requestedSubTab,
  onConsumedSubTab,
}: SocialTabProps) {
  const lang = state.language;
  const isRelief = getUiTheme() === 'relief';
  const [socialSub, setSocialSub] = useState<number>(requestedSubTab ?? 0); // 0=Group Chat, 1=Postcards

  useEffect(() => {
    if (requestedSubTab === 0 || requestedSubTab === 1) {
      setSocialSub(requestedSubTab);
      onConsumedSubTab?.();
    }
  }, [requestedSubTab, onConsumedSubTab]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, socialSub === 0 && styles.subTabActive, isRelief && socialSub === 0 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => setSocialSub(0)}
        >
          {socialSub === 0 && <ReliefBackdrop kind="pill" />}
          <Text style={[styles.subTabText, socialSub === 0 && styles.subTabTextActive]}>
            💬 {t3(lang, 'Group Chat', '房間群聊', '그룹 채팅')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, socialSub === 1 && styles.subTabActive, isRelief && socialSub === 1 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => {
            setSocialSub(1);
            PawPartyBridge.loadPostcards();
          }}
        >
          {socialSub === 1 && <ReliefBackdrop kind="pill" />}
          <Text style={[styles.subTabText, socialSub === 1 && styles.subTabTextActive]}>
            ✉️ {t3(lang, 'Postcards', '明信片', '엽서')}
            {unreadPostcards > 0 ? ` (${unreadPostcards})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {socialSub === 0 ? (
        <GroupChatPane
          state={state}
          allUnlockedSkins={allUnlockedSkins}
          combinedPostcards={combinedPostcards}
        />
      ) : (
        <PostcardsPane
          state={state}
          allUnlockedSkins={allUnlockedSkins}
          combinedPostcards={combinedPostcards}
        />
      )}
    </View>
  );
}
