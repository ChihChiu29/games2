import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PostcardView } from '../../components/PostcardView';
import { useDialog } from '../../dialogs/DialogHost';
import { PostcardComposerDialog, PostcardViewerDialog } from '../../dialogs/PostcardDialogs';
import { t3 } from '../../i18n';
import { formatRelativeTime, styles } from '../../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../../types';

interface PostcardsPaneProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
}

export function PostcardsPane({ state, allUnlockedSkins, combinedPostcards }: PostcardsPaneProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const dialog = useDialog();

  return (
    <ScrollView contentContainerStyle={styles.pad}>
      <View style={[styles.rowBetween, { marginBottom: 8 }]}>
        <Text style={styles.mutedText}>
          {t3(
            lang,
            `${combinedPostcards.length} postcards`,
            `共 ${combinedPostcards.length} 張明信片`,
            `엽서 ${combinedPostcards.length}장`,
          )}
        </Text>
        <TouchableOpacity
          style={styles.smallPrimaryBtn}
          onPress={() =>
            dialog.openDialog({
              id: 'postcard_composer',
              render: (close, live) => (
                <PostcardComposerDialog
                  state={live ?? state}
                  allUnlockedSkins={allUnlockedSkins}
                  onClose={close}
                />
              ),
            })
          }
        >
          <Text style={styles.primaryBtnText}>
            ✉️ {t3(lang, 'Send Postcard', '寄明信片', '엽서 보내기')}
          </Text>
        </TouchableOpacity>
      </View>

      {combinedPostcards.length === 0 ? (
        <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={{ fontSize: 28 }}>✉️</Text>
          <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
            {t3(
              lang,
              'No postcards yet! Raise a pet to 5♥ or send one to a friend.',
              '還沒有明信片！把寵物養到 5♥ 或和朋友互寄明信片吧。',
              '아직 엽서가 없어요! 펫을 5♥까지 키우거나 친구에게 엽서를 보내보세요.',
            )}
          </Text>
        </View>
      ) : (
        combinedPostcards.map(({ card: pc, inTransit }) => {
          const isPinned = state.gachaState.showoffPostcardIds.includes(pc.id);
          return (
            <TouchableOpacity
              key={pc.id}
              style={[styles.card, { marginBottom: 10 }]}
              onPress={() =>
                dialog.openDialog({
                  id: `postcard_view_${pc.id}`,
                  render: (close, live) => (
                    <PostcardViewerDialog card={pc} state={live ?? state} onClose={close} />
                  ),
                })
              }
            >
              <View style={styles.rowBetween}>
                <Text style={styles.playerName} numberOfLines={1}>
                  {inTransit
                    ? t3(
                        lang,
                        `✈️ In transit to ${pc.toDisplayName}`,
                        `✈️ 寄送中給 ${pc.toDisplayName}`,
                        `✈️ ${pc.toDisplayName}님께 배송 중`,
                      )
                    : pc.isSouvenir
                      ? t3(lang, '⭐ 5♥ Souvenir', '⭐ 5♥ 專屬紀念', '⭐ 5♥ 기념 엽서')
                      : `✉️ ${pc.fromDisplayName}`}
                  {isPinned ? ' 📌' : ''}
                </Text>
                <Text style={styles.rawStepsText}>{formatRelativeTime(pc.createdAtMs, lang)}</Text>
              </View>
              <PostcardView postcard={pc} mode="card" isZh={isZh} />
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}
