import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PetSprite } from '../components/PetSprite';
import { PostcardView } from '../components/PostcardView';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useDialog } from '../dialogs/DialogHost';
import {
  PostcardComposerDialog,
  PostcardViewerDialog,
} from '../dialogs/PostcardDialogs';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { ChatService } from '../services/chatService';
import { COLORS, formatRelativeTime, REACTION_EMOJIS, styles } from '../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../types';

interface SocialTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  unreadPostcards: number;
  requestedSubTab?: number | null;
  onConsumedSubTab?: () => void;
}

function buildMentionRegex(displayName: string): RegExp | null {
  const clean = displayName.trim();
  if (!clean) return null;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-zA-Z0-9._+-])[@＠]${escaped}(?=$|[^a-zA-Z0-9_])`, 'i');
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
  const isZh = lang === 'zh';
  const dialog = useDialog();
  const notify = useNotify();
  const [socialSub, setSocialSub] = useState<number>(requestedSubTab ?? 0); // 0=Group Chat, 1=Postcards

  useEffect(() => {
    if (requestedSubTab === 0 || requestedSubTab === 1) {
      setSocialSub(requestedSubTab);
      onConsumedSubTab?.();
    }
  }, [requestedSubTab, onConsumedSubTab]);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  // Group Chat persistent composer state (direct 1-tap posting + @mentions + postcard attach)
  const [chatDraft, setChatDraft] = useState('');
  const [attachedPostcardId, setAttachedPostcardId] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [showMentionBar, setShowMentionBar] = useState(false);
  const [showAttachTray, setShowAttachTray] = useState(false);
  const chatScrollRef = useRef<ScrollView | null>(null);
  const chatInputRef = useRef<TextInput | null>(null);
  const isNearBottomRef = useRef(true);
  const hasInitialScrollRef = useRef(false);
  const prevMsgCountRef = useRef(0);

  const roomMembers = useMemo(
    () => (state.roomCurrent?.players ?? []).filter(p => p.userId !== state.profile.userId),
    [state.roomCurrent?.players, state.profile.userId],
  );

  // Derive active mentioned user IDs directly from chatDraft (boundary-aware & case-insensitive)
  // so deleting "@Name" immediately clears it, "@Cato" never matches "@Cat", and emails are ignored.
  const activeMentionIds = useMemo(() => {
    return roomMembers
      .filter(m => {
        const rx = buildMentionRegex(m.displayName);
        return rx ? rx.test(chatDraft) : false;
      })
      .map(m => m.userId);
  }, [chatDraft, roomMembers]);

  const filteredMentionMembers = useMemo(() => {
    const q = (mentionQuery ?? '').trim().toLowerCase();
    if (!q) return roomMembers;
    return roomMembers.filter(m => m.displayName.toLowerCase().includes(q));
  }, [roomMembers, mentionQuery]);

  // Chronological order (oldest -> newest at bottom, like a real group chat)
  const chatMessages = useMemo(
    () => [...state.bulletinPosts].reverse(),
    [state.bulletinPosts],
  );

  const attachedCard = useMemo(
    () =>
      attachedPostcardId
        ? combinedPostcards.find(x => x.card.id === attachedPostcardId)?.card ??
          state.receivedPostcards.find(p => p.id === attachedPostcardId) ??
          null
        : null,
    [attachedPostcardId, combinedPostcards, state.receivedPostcards],
  );

  // Reset initial-scroll lock & clear unread chat counter whenever viewing Group Chat
  useEffect(() => {
    if (socialSub === 0) {
      hasInitialScrollRef.current = false;
      isNearBottomRef.current = true;
      PawPartyBridge.markChatRead();
    }
  }, [socialSub]);

  // Keep unread counter cleared when new messages arrive while Group Chat is open
  useEffect(() => {
    if (socialSub === 0 && (state.unreadChatCount ?? 0) > 0) {
      PawPartyBridge.markChatRead();
    }
  }, [socialSub, state.unreadChatCount, chatMessages.length]);

  // Auto-scroll to bottom when new chat messages arrive (or on initial open)
  useEffect(() => {
    if (socialSub !== 0 || chatMessages.length === 0) return;
    const isNewMessage = chatMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = chatMessages.length;
    if (!hasInitialScrollRef.current || isNewMessage || isNearBottomRef.current) {
      const animated = hasInitialScrollRef.current && isNewMessage;
      const t = setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated });
      }, 40);
      return () => clearTimeout(t);
    }
  }, [socialSub, chatMessages.length]);

  const handleChatTextChange = (next: string) => {
    setChatDraft(next);
    // Detect active @query (ASCII '@' or full-width '＠' from CJK/Korean IMEs); ignores emails like a@b
    const m = next.match(/(?:^|[^a-zA-Z0-9._+-])[@＠]([^\s@＠]{0,20})$/);
    if (m && roomMembers.length > 0) {
      setMentionQuery(m[1]);
      setShowMentionBar(true);
      setShowAttachTray(false);
    } else if (mentionQuery !== null) {
      setMentionQuery(null);
      setShowMentionBar(false);
    }
  };

  const insertMention = (uid: string, displayName: string) => {
    const cleanName = displayName.trim() || 'Friend';
    const token = `@${cleanName}`;
    const completingQuery = mentionQuery !== null;
    setChatDraft(prev => {
      // Only replace a trailing @query when actively completing a typed "@..." / "＠..." query
      if (completingQuery) {
        const trailing = prev.match(/^(.*?(?:^|[^a-zA-Z0-9._+-]))[@＠][^\s@＠]{0,20}$/s);
        if (trailing) {
          return `${trailing[1]}${token} `;
        }
      }
      // Otherwise (opened via @ button): toggle-remove using boundary-aware match, or append
      const rx = buildMentionRegex(cleanName);
      if (rx) {
        const match = rx.exec(prev);
        if (match) {
          const prefixLen = match[1].length;
          const tokenStart = match.index + prefixLen;
          const tokenEnd = match.index + match[0].length;
          const before = prev.slice(0, tokenStart);
          const after = prev.slice(tokenEnd).replace(/^\s+/, '');
          return `${before}${after}`.replace(/\s{2,}/g, ' ').trimStart();
        }
      }
      const sep = prev.length === 0 || /\s$/.test(prev) ? '' : ' ';
      return `${prev}${sep}${token} `;
    });
    setMentionQuery(null);
    setShowMentionBar(false);
    setTimeout(() => chatInputRef.current?.focus(), 20);
  };

  const handleSendChat = async () => {
    const text = chatDraft.trim();
    if ((!text && !attachedPostcardId) || state.isPostingBulletin) return;

    const ok = await PawPartyBridge.postBulletin(text, attachedPostcardId, activeMentionIds);
    if (ok !== false) {
      setChatDraft('');
      setAttachedPostcardId(null);
      setMentionQuery(null);
      setShowMentionBar(false);
      setShowAttachTray(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const canSendChat = (chatDraft.trim().length > 0 || !!attachedPostcardId) && !state.isPostingBulletin;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, socialSub === 0 && styles.subTabActive]}
          onPress={() => setSocialSub(0)}
        >
          <Text style={[styles.subTabText, socialSub === 0 && styles.subTabTextActive]}>
            💬 {t3(lang, 'Group Chat', '房間群聊', '그룹 채팅')}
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
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={chatScrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={[styles.pad, { paddingBottom: 14 }]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={64}
            onScroll={e => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              const distanceFromBottom =
                contentSize.height - (contentOffset.y + layoutMeasurement.height);
              isNearBottomRef.current = distanceFromBottom < 90;
              if (distanceFromBottom >= 90) {
                hasInitialScrollRef.current = true;
              }
            }}
            onLayout={() => {
              if (!hasInitialScrollRef.current && chatMessages.length > 0) {
                chatScrollRef.current?.scrollToEnd({ animated: false });
              }
            }}
            onContentSizeChange={() => {
              if (!hasInitialScrollRef.current || isNearBottomRef.current) {
                chatScrollRef.current?.scrollToEnd({ animated: false });
              }
            }}
          >
            <Text style={[styles.rawStepsText, { textAlign: 'center', marginBottom: 8 }]}>
              💬 {t3(
                lang,
                `Room Group Chat · Keeps latest 500 messages (${chatMessages.length})`,
                `房間群聊 · 保留最新 500 則訊息（目前 ${chatMessages.length} 則）`,
                `방 그룹 채팅 · 최근 500개 메시지 보관 (${chatMessages.length}개)`,
              )}
            </Text>

            {chatMessages.length === 0 ? (
              <View style={[styles.card, { marginTop: 10, alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>💬</Text>
                <Text style={[styles.mutedText, { marginTop: 6 }]}>
                  {t3(
                    lang,
                    'No messages yet — say hi to your walking party!',
                    '還沒有訊息，跟派對夥伴打聲招呼吧！',
                    '아직 메시지가 없어요 — 파티 친구들에게 인사해 보세요!',
                  )}
                </Text>
              </View>
            ) : (
              chatMessages.map(post => {
                const isSelf = post.authorUserId === state.profile.userId;
                const mentionsMe = (post.mentionedUserIds ?? []).includes(state.profile.userId);
                return (
                  <View
                    key={post.id}
                    style={[
                      styles.card,
                      {
                        marginTop: 8,
                        backgroundColor: isSelf
                          ? '#FFF4ED'
                          : mentionsMe
                            ? '#FFF9E6'
                            : COLORS.card,
                        borderColor: mentionsMe ? '#F5C451' : isSelf ? '#F7D2C2' : COLORS.border,
                        borderWidth: mentionsMe ? 1.5 : 1,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                        <PetSprite
                          avatarType={post.authorAvatarType}
                          avatarId={post.authorAvatarId}
                          avatarBase64={post.authorAvatarBase64}
                          frame1Url={post.authorFrame1Url}
                          size={32}
                          animate={false}
                        />
                        <View style={{ marginLeft: 8, flex: 1 }}>
                          <View style={styles.rowCenter}>
                            <Text style={styles.playerName} numberOfLines={1}>
                              {isSelf
                                ? `${post.authorDisplayName} (${t3(lang, 'You', '你', '나')})`
                                : post.authorDisplayName}
                            </Text>
                            {mentionsMe && (
                              <View style={[styles.chip, { marginLeft: 6, paddingVertical: 1, paddingHorizontal: 6 }]}>
                                <Text style={[styles.chipText, { fontSize: 10 }]}>
                                  @{t3(lang, 'You', '標記你', '나')}
                                </Text>
                              </View>
                            )}
                          </View>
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
                                  title={t3(lang, 'Delete this message?', '刪除這則訊息？', '이 메시지를 삭제할까요?')}
                                  message={t3(lang, 'This action cannot be undone.', '刪除後將無法復原喔！', '삭제 후에는 복구할 수 없습니다.')}
                                  cancelLabel={t3(lang, 'Cancel', '取消', '취소')}
                                  confirmLabel={t3(lang, 'Delete', '確認刪除', '삭제')}
                                  destructive
                                  onConfirm={() => {
                                    ChatService.deletePost(state, post)
                                      .then(ok => {
                                        if (ok) {
                                          notify.toast(t3(lang, 'Post deleted', '貼文已刪除', '게시물이 삭제되었습니다'), 'info');
                                        }
                                      })
                                      .catch(() => {
                                        notify.toast(t3(lang, 'Failed to delete post', '刪除貼文失敗，請稍後再試', '게시물 삭제에 실패했습니다'), 'error');
                                      });
                                  }}
                                  onClose={close}
                                />
                              ),
                            })
                          }
                        >
                          <Text style={{ fontSize: 15 }}>🗑️</Text>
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
                              onPress={() => {
                                ChatService.toggleReaction(state, post.id, em).catch(() => {
                                  notify.toast(t3(lang, 'Failed to update reaction', '更新表情失敗，請稍後再試', '반응 업데이트에 실패했습니다'), 'error');
                                });
                              }}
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
                          💬 {(post.comments?.length ?? 0) > 0 ? post.comments!.length : t3(lang, 'Reply', '回覆', '답글')}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Replies List */}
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
                                        title={t3(lang, 'Delete this reply?', '刪除這則回覆？', '이 답글을 삭제할까요?')}
                                        message={c.text}
                                        cancelLabel={t3(lang, 'Cancel', '取消', '취소')}
                                        confirmLabel={t3(lang, 'Delete', '確認刪除', '삭제')}
                                        destructive
                                        onConfirm={() => {
                                          ChatService.deleteReply(state, post.id, c.id).catch(() => {
                                            notify.toast(t3(lang, 'Failed to delete reply', '刪除回覆失敗，請稍後再試', '답글 삭제에 실패했습니다'), 'error');
                                          });
                                        }}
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
                          placeholder={t3(lang, 'Write a reply...', '寫一句回覆...', '답글 입력...')}
                          maxLength={80}
                        />
                        <TouchableOpacity
                          disabled={commentDraft.trim().length === 0}
                          style={[styles.smallPrimaryBtn, commentDraft.trim().length === 0 && styles.disabledBtn]}
                          onPress={() => {
                            const draft = commentDraft;
                            ChatService.addReply(state, post, draft)
                              .then(() => {
                                setCommentDraft('');
                                setCommentPostId(null);
                              })
                              .catch(() => {
                                notify.toast(t3(lang, 'Failed to send reply', '回覆送出失敗，請稍後再試', '답글 전송에 실패했습니다'), 'error');
                              });
                          }}
                        >
                          <Text style={styles.primaryBtnText}>{t3(lang, 'Send', '送出', '전송')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Persistent Bottom Group Chat Composer Bar */}
          <View
            style={{
              backgroundColor: COLORS.card,
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            {/* Attached Postcard Chip */}
            {!!attachedPostcardId && (
              <View style={[styles.rowBetween, { marginBottom: 6, backgroundColor: '#FFF4ED', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }]}>
                <Text style={[styles.mutedText, { marginTop: 0, color: COLORS.coral, fontWeight: '700' }]} numberOfLines={1}>
                  🖼️ {t3(lang, 'Attached Postcard', '已附加明信片', '엽서 첨부됨')}
                  {attachedCard?.message ? `: ${attachedCard.message.slice(0, 22)}` : ''}
                </Text>
                <TouchableOpacity onPress={() => setAttachedPostcardId(null)}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.muted }}>✕</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* @Mention Quick-Tag Strip */}
            {showMentionBar && (
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="always"
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 6 }}
              >
                {roomMembers.length === 0 ? (
                  <Text style={[styles.mutedText, { marginTop: 0 }]}>
                    {t3(lang, 'No other members in room yet', '房間裡還沒有其他夥伴喔', '방에 다른 멤버가 아직 없어요')}
                  </Text>
                ) : filteredMentionMembers.length === 0 ? (
                  <Text style={[styles.mutedText, { marginTop: 0 }]}>
                    {t3(lang, 'No matching member', '找不到符合的夥伴', '일치하는 멤버가 없어요')}
                  </Text>
                ) : (
                  filteredMentionMembers.map(m => {
                    const isTagged = activeMentionIds.includes(m.userId);
                    return (
                      <TouchableOpacity
                        key={m.userId}
                        style={[
                          styles.actionPill,
                          { marginRight: 6 },
                          isTagged && { backgroundColor: COLORS.coral },
                        ]}
                        onPress={() => insertMention(m.userId, m.displayName)}
                      >
                        <Text
                          style={[
                            styles.actionPillText,
                            isTagged && { color: '#FFFFFF' },
                          ]}
                        >
                          @{m.displayName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            )}

            {/* Compact Postcard Attachment Tray */}
            {showAttachTray && (
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="always"
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 6 }}
              >
                <TouchableOpacity
                  style={[styles.smallPrimaryBtn, { marginRight: 6, paddingVertical: 6 }]}
                  onPress={() => {
                    setShowAttachTray(false);
                    dialog.openDialog({
                      id: 'chat_create_postcard',
                      render: (close, live) => (
                        <PostcardComposerDialog
                          state={live ?? state}
                          allUnlockedSkins={allUnlockedSkins}
                          mode="moment"
                          onMomentPostcardCreated={cardId => {
                            setAttachedPostcardId(cardId);
                            PawPartyBridge.loadPostcards();
                          }}
                          onClose={close}
                        />
                      ),
                    });
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    ✨ {t3(lang, 'New Postcard', '新建明信片', '새 엽서')}
                  </Text>
                </TouchableOpacity>
                {combinedPostcards.slice(0, 12).map(({ card: pc }) => {
                  const selected = attachedPostcardId === pc.id;
                  return (
                    <TouchableOpacity
                      key={pc.id}
                      style={[
                        styles.actionPill,
                        { marginRight: 6 },
                        selected && { backgroundColor: COLORS.coral },
                      ]}
                      onPress={() => {
                        setAttachedPostcardId(selected ? null : pc.id);
                        setShowAttachTray(false);
                      }}
                    >
                      <Text style={[styles.actionPillText, selected && { color: '#FFFFFF' }]}>
                        {pc.isSouvenir ? '⭐' : '✉️'} {pc.message ? pc.message.slice(0, 10) : pc.fromDisplayName.slice(0, 10)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {/* Main 1-Tap Input Row: [📷] [@] [Message...] [Send] */}
            <View style={[styles.rowCenter, { gap: 6 }]}>
              <TouchableOpacity
                style={[styles.actionPill, (showAttachTray || !!attachedPostcardId) && { backgroundColor: '#FFE5D8' }]}
                onPress={() => {
                  setShowAttachTray(v => !v);
                  setShowMentionBar(false);
                  if (!showAttachTray) PawPartyBridge.loadPostcards();
                }}
              >
                <Text style={styles.actionPillText}>📷</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionPill, (showMentionBar || activeMentionIds.length > 0) && { backgroundColor: '#FFE5D8' }]}
                onPress={() => {
                  setMentionQuery(null);
                  setShowMentionBar(v => !v);
                  setShowAttachTray(false);
                }}
              >
                <Text style={styles.actionPillText}>@</Text>
              </TouchableOpacity>
              <TextInput
                ref={chatInputRef}
                style={[styles.input, { flex: 1, paddingVertical: 7, fontSize: 13 }]}
                value={chatDraft}
                onChangeText={handleChatTextChange}
                placeholder={t3(lang, 'Message your party... (@ to tag)', '傳訊息給派對夥伴...（輸入 @ 標記）', '파티에 메시지 보내기... (@로 태그)')}
                maxLength={240}
                returnKeyType="send"
                onSubmitEditing={handleSendChat}
              />
              <TouchableOpacity
                disabled={!canSendChat}
                style={[styles.smallPrimaryBtn, { paddingHorizontal: 14, paddingVertical: 8 }, !canSendChat && styles.disabledBtn]}
                onPress={handleSendChat}
              >
                <Text style={styles.primaryBtnText}>
                  {state.isPostingBulletin ? '...' : t3(lang, 'Send', '發送', '전송')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={[styles.rowBetween, { marginBottom: 8 }]}>
            <Text style={styles.mutedText}>
              {t3(lang, `${combinedPostcards.length} postcards`, `共 ${combinedPostcards.length} 張明信片`, `엽서 ${combinedPostcards.length}장`)}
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
              <Text style={styles.primaryBtnText}>✉️ {t3(lang, 'Send Postcard', '寄明信片', '엽서 보내기')}</Text>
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
                      render: (close, live) => <PostcardViewerDialog card={pc} state={live ?? state} onClose={close} />,
                    })
                  }
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {inTransit
                        ? t3(lang, `✈️ In transit to ${pc.toDisplayName}`, `✈️ 寄送中給 ${pc.toDisplayName}`, `✈️ ${pc.toDisplayName}님께 배송 중`)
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
      )}
    </View>
  );
}
