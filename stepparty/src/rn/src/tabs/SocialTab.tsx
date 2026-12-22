import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PetSprite } from '../components/PetSprite';
import { PostcardView } from '../components/PostcardView';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useDialog } from '../dialogs/DialogHost';
import {
  MomentComposerDialog,
  PostcardComposerDialog,
  PostcardViewerDialog,
} from '../dialogs/PostcardDialogs';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { formatRelativeTime, REACTION_EMOJIS, styles } from '../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../types';

interface SocialTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  unreadPostcards: number;
}

export function SocialTab({
  state,
  allUnlockedSkins,
  combinedPostcards,
  unreadPostcards,
}: SocialTabProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const dialog = useDialog();
  const [socialSub, setSocialSub] = useState<number>(0); // 0=Moments, 1=Postcards
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, socialSub === 0 && styles.subTabActive]}
          onPress={() => setSocialSub(0)}
        >
          <Text style={[styles.subTabText, socialSub === 0 && styles.subTabTextActive]}>
            📢 {t3(lang, 'Moments', '朋友圈', '모먼트')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, socialSub === 1 && styles.subTabActive]}
          onPress={() => {
            setSocialSub(1);
            PawPartyBridge.loadPostcards();
          }}
        >
          <Text style={[styles.subTabText, socialSub === 1 && styles.subTabTextActive]}>
            ✉️ {t3(lang, 'Postcards', '明信片', '엽서')}{unreadPostcards > 0 ? ` (${unreadPostcards})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {socialSub === 0 ? (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={[styles.rowBetween, { marginBottom: 8 }]}>
            <Text style={styles.mutedText}>
              {t3(lang, 'Latest 50 room moments', '最新 50 則房間動態', '최근 방 모먼트 50개')}
            </Text>
            <TouchableOpacity
              style={styles.smallPrimaryBtn}
              onPress={() =>
                dialog.openDialog({
                  id: 'moment_composer',
                  render: (close, live) => (
                    <MomentComposerDialog
                      state={live ?? state}
                      allUnlockedSkins={allUnlockedSkins}
                      combinedPostcards={combinedPostcards}
                      onClose={close}
                    />
                  ),
                })
              }
            >
              <Text style={styles.primaryBtnText}>✏️ {t3(lang, 'New Moment', '發佈動態', '글쓰기')}</Text>
            </TouchableOpacity>
          </View>

          {state.bulletinPosts.length === 0 ? (
            <View style={[styles.card, { marginTop: 10, alignItems: 'center', paddingVertical: 24 }]}>
              <Text style={{ fontSize: 28 }}>📢</Text>
              <Text style={[styles.mutedText, { marginTop: 6 }]}>
                {isZh ? '還沒有動態，發佈第一則散步日記吧！' : 'No moments yet — share your first walk update!'}
              </Text>
            </View>
          ) : (
            state.bulletinPosts.map(post => {
              const isSelf = post.authorUserId === state.profile.userId;
              return (
                <View key={post.id} style={[styles.card, { marginTop: 10 }]}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                      <PetSprite
                        avatarType={post.authorAvatarType}
                        avatarId={post.authorAvatarId}
                        avatarBase64={post.authorAvatarBase64}
                        frame1Url={post.authorFrame1Url}
                        size={34}
                        animate={false}
                      />
                      <View style={{ marginLeft: 8, flex: 1 }}>
                        <Text style={styles.playerName} numberOfLines={1}>
                          {isSelf ? `${post.authorDisplayName} (${isZh ? '你' : 'You'})` : post.authorDisplayName}
                        </Text>
                        <Text style={styles.rawStepsText}>{formatRelativeTime(post.createdAtMs, lang)}</Text>
                      </View>
                    </View>
                    {isSelf && (
                      <TouchableOpacity
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={() =>
                          dialog.openDialog({
                            id: `delete_post_${post.id}`,
                            render: close => (
                              <ConfirmDialog
                                icon="🗑️"
                                title={isZh ? '刪除這則動態？' : 'Delete this moment?'}
                                message={isZh ? '刪除後將無法復原喔！' : 'This action cannot be undone.'}
                                cancelLabel={isZh ? '取消' : 'Cancel'}
                                confirmLabel={isZh ? '確認刪除' : 'Delete'}
                                destructive
                                onConfirm={() => PawPartyBridge.deleteBulletinPost(post.id)}
                                onClose={close}
                              />
                            ),
                          })
                        }
                      >
                        <Text style={{ fontSize: 16 }}>🗑️</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {!!post.text && <Text style={styles.postBody}>{post.text}</Text>}
                  {post.attachedPostcard && (
                    <TouchableOpacity
                      onPress={() =>
                        dialog.openDialog({
                          id: `postcard_view_${post.attachedPostcard!.id}`,
                          render: (close, live) => (
                            <PostcardViewerDialog card={post.attachedPostcard!} state={live ?? state} onClose={close} />
                          ),
                        })
                      }
                    >
                      <PostcardView postcard={post.attachedPostcard} mode="card" isZh={isZh} />
                    </TouchableOpacity>
                  )}

                  {/* Quick Emoji Reactions Row + Reply Toggle */}
                  <View style={[styles.rowBetween, { marginTop: 8, flexWrap: 'wrap', gap: 5 }]}>
                    <View style={[styles.rowCenter, { flexWrap: 'wrap', gap: 5 }]}>
                      {REACTION_EMOJIS.map(em => {
                        const users = post.reactions?.[em] ?? (em === '❤️' ? post.likedBy : []);
                        const reacted = users.includes(state.profile.userId);
                        return (
                          <TouchableOpacity
                            key={em}
                            style={[styles.reactionPill, reacted && styles.reactionPillActive]}
                            onPress={() => PawPartyBridge.toggleBulletinReaction(post.id, em)}
                          >
                            <Text style={[styles.reactionText, reacted && styles.reactionTextActive]}>
                              {em}{users.length > 0 ? ` ${users.length}` : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      style={styles.reactionPill}
                      onPress={() => {
                        setCommentPostId(commentPostId === post.id ? null : post.id);
                        setCommentDraft('');
                      }}
                    >
                      <Text style={styles.reactionText}>
                        💬 {(post.comments?.length ?? 0) > 0 ? post.comments!.length : (isZh ? '留言' : 'Reply')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Comments List */}
                  {(post.comments?.length ?? 0) > 0 && (
                    <View style={styles.commentsBox}>
                      {post.comments!.map(c => (
                        <View key={c.id} style={[styles.rowBetween, { marginTop: 4 }]}>
                          <Text style={[styles.commentLine, { flex: 1 }]}>
                            <Text style={styles.commentAuthor}>{c.authorDisplayName}: </Text>
                            {c.text}
                          </Text>
                          {c.authorUserId === state.profile.userId && (
                            <TouchableOpacity
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              style={{ paddingHorizontal: 6, paddingVertical: 2 }}
                              onPress={() =>
                                dialog.openDialog({
                                  id: `delete_comment_${c.id}`,
                                  render: close => (
                                    <ConfirmDialog
                                      icon="🗑️"
                                      title={isZh ? '刪除這則留言？' : 'Delete this reply?'}
                                      message={c.text}
                                      cancelLabel={isZh ? '取消' : 'Cancel'}
                                      confirmLabel={isZh ? '確認刪除' : 'Delete'}
                                      destructive
                                      onConfirm={() => PawPartyBridge.deleteBulletinComment(post.id, c.id)}
                                      onClose={close}
                                    />
                                  ),
                                })
                              }
                            >
                              <Text style={{ fontSize: 12 }}>✕</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Inline 1-Line Reply Composer */}
                  {commentPostId === post.id && (
                    <View style={[styles.rowCenter, { marginTop: 8, gap: 6 }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, paddingVertical: 6, fontSize: 12 }]}
                        value={commentDraft}
                        onChangeText={setCommentDraft}
                        placeholder={isZh ? '寫一句回覆...' : 'Write a short reply...'}
                        maxLength={80}
                      />
                      <TouchableOpacity
                        disabled={commentDraft.trim().length === 0}
                        style={[styles.smallPrimaryBtn, commentDraft.trim().length === 0 && styles.disabledBtn]}
                        onPress={() => {
                          PawPartyBridge.addBulletinComment(post.id, commentDraft);
                          setCommentDraft('');
                          setCommentPostId(null);
                        }}
                      >
                        <Text style={styles.primaryBtnText}>{isZh ? '送出' : 'Send'}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={[styles.rowBetween, { marginBottom: 8 }]}>
            <Text style={styles.mutedText}>
              {isZh ? `共 ${combinedPostcards.length} 張明信片` : `${combinedPostcards.length} postcards`}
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
              <Text style={styles.primaryBtnText}>✉️ {isZh ? '寄明信片' : 'Send Postcard'}</Text>
            </TouchableOpacity>
          </View>

          {combinedPostcards.length === 0 ? (
            <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
              <Text style={{ fontSize: 28 }}>✉️</Text>
              <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
                {isZh ? '還沒有明信片！把寵物養到 5♥ 或和朋友互寄明信片吧。' : 'No postcards yet! Raise a pet to 5♥ or send one to a friend.'}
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
                      render: (close, live) => <PostcardViewerDialog card={pc} state={live ?? state} onClose={close} />,
                    })
                  }
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {inTransit
                        ? (isZh ? `✈️ 寄送中給 ${pc.toDisplayName}` : `✈️ In transit to ${pc.toDisplayName}`)
                        : pc.isSouvenir
                          ? (isZh ? '⭐ 5♥ 專屬紀念' : '⭐ 5♥ Souvenir')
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
      )}
    </View>
  );
}
