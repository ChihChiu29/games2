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
  unreadChatMessages: number;
  unreadPostcards: number;
  requestedSubTab?: number | null;
  onConsumedSubTab?: () => void;
  isActive?: boolean;
}

export function SocialTab({
  state,
  allUnlockedSkins,
  combinedPostcards,
  unreadChatMessages,
  unreadPostcards,
  requestedSubTab,
  onConsumedSubTab,
  isActive = true,
}: SocialTabProps) {
  const lang = state.language;
  const isRelief = getUiTheme() === 'relief';
  const [socialSub, setSocialSub] = useState<number>(requestedSubTab ?? 0); // 0=Group Chat, 1=Postcards
  const [mountedSubs, setMountedSubs] = useState<Record<number, boolean>>({
    [requestedSubTab ?? 0]: true,
  });

  useEffect(() => {
    setMountedSubs(prev => (prev[socialSub] ? prev : { ...prev, [socialSub]: true }));
  }, [socialSub]);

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
            {unreadChatMessages > 0 ? ` (${unreadChatMessages})` : ''}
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

      <View style={{ flex: 1 }}>
        {mountedSubs[0] && (
          <View style={{ flex: 1, display: socialSub === 0 ? 'flex' : 'none' }}>
            <GroupChatPane
              state={state}
              allUnlockedSkins={allUnlockedSkins}
              combinedPostcards={combinedPostcards}
              isActive={isActive && socialSub === 0}
            />
          </View>
        )}
        {mountedSubs[1] && (
          <View style={{ flex: 1, display: socialSub === 1 ? 'flex' : 'none' }}>
            <PostcardsPane
              state={state}
              allUnlockedSkins={allUnlockedSkins}
              combinedPostcards={combinedPostcards}
            />
          </View>
        )}
      </View>
    </View>
  );
}
