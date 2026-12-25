import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PetSprite } from '../../components/PetSprite';
import { PostcardView } from '../../components/PostcardView';
import { ConfirmDialog } from '../../dialogs/ConfirmDialog';
import { useDialog } from '../../dialogs/DialogHost';
import { PostcardComposerDialog, PostcardViewerDialog } from '../../dialogs/PostcardDialogs';
import { t3 } from '../../i18n';
import { PawPartyBridge } from '../../nativeBridge';
import { useNotify } from '../../notifications/NotificationCenter';
import { ChatOutbox, usePendingChatMessages } from '../../services/chatOutbox';
import { ChatService } from '../../services/chatService';
import { OptimisticSync, useOptimisticOverlay, usePostReactionOverrides } from '../../services/optimisticSync';
import { PostcardService } from '../../services/postcardService';
import { COLORS, formatRelativeTime, REACTION_EMOJIS, styles } from '../../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../../types';

interface GroupChatPaneProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
}

function buildMentionRegex(displayName: string): RegExp | null {
  const clean = displayName.trim();
  if (!clean) return null;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-zA-Z0-9._+-])[@＠]${escaped}(?=$|[^a-zA-Z0-9_])`, 'i');
}

/**
 * Isolated per-post reaction bar so tapping an emoji ONLY re-renders these 5 pills (~2ms)
 * instead of re-rendering every message/avatar/postcard in the ScrollView.
 */
const PostReactionBar = React.memo(function PostReactionBar({
  roomId,
  postId,
  reactions,
  likedBy,
  myUserId,
  getLatestState,
}: {
  roomId: string;
  postId: string;
  reactions?: Record<string, string[]>;
  likedBy: string[];
  myUserId: string;
  getLatestState: () => PawPartyState;
}) {
  const overrides = usePostReactionOverrides(roomId, postId);
  return (
    <View style={[styles.rowCenter, { flexWrap: 'wrap', gap: 5 }]}>
      {REACTION_EMOJIS.map(em => {
        const users = reactions?.[em] ?? (em === '❤️' ? likedBy : []);
        const serverReacted = users.includes(myUserId);
        const reacted = Object.prototype.hasOwnProperty.call(overrides, em)
          ? overrides[em]
          : serverReacted;
        const count = Math.max(
          0,
          users.length + (reacted === serverReacted ? 0 : reacted ? 1 : -1),
        );
        return (
          <TouchableOpacity
            key={em}
            style={[styles.reactionPill, reacted && styles.reactionPillActive]}
            onPress={() => {
              OptimisticSync.enqueueReaction(getLatestState, postId, em, !reacted);
            }}
          >
            <Text style={[styles.reactionText, reacted && styles.reactionTextActive]}>
              {em}
              {count > 0 ? ` ${count}` : ''}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

export function GroupChatPane({
  state,
  allUnlockedSkins,
  combinedPostcards,
}: GroupChatPaneProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const dialog = useDialog();
  const notify = useNotify();

  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [attachedPostcardId, setAttachedPostcardId] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [showMentionBar, setShowMentionBar] = useState(false);
  const [stagedMentionUids, setStagedMentionUids] = useState<string[]>([]);
  const [showAttachTray, setShowAttachTray] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const chatScrollRef = useRef<ScrollView | null>(null);
  const chatInputRef = useRef<TextInput | null>(null);
  const mentionFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stagedMentionUidsRef = useRef<string[]>([]);
  stagedMentionUidsRef.current = stagedMentionUids;
  const isNearBottomRef = useRef(true);
  const hasInitialScrollRef = useRef(false);
  const prevMsgCountRef = useRef(0);

  const roomMembers = useMemo(
    () => (state.roomCurrent?.players ?? []).filter(p => p.userId !== state.profile.userId),
    [state.roomCurrent?.players, state.profile.userId],
  );
  const roomMembersRef = useRef(roomMembers);
  roomMembersRef.current = roomMembers;
  const chatDraftRef = useRef(chatDraft);
  chatDraftRef.current = chatDraft;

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

  const chatMessages = useMemo(() => [...state.bulletinPosts].reverse(), [state.bulletinPosts]);
  const pendingMessages = usePendingChatMessages(state.profile.roomId || '');
  // Reaction taps are handled inside isolated PostReactionBar -> skip re-rendering the entire chat list on emoji tap!
  const optimistic = useOptimisticOverlay(state.profile.roomId || '', { includeReactions: false });
  const visibleChatMessages = useMemo(
    () => chatMessages.filter(p => !optimistic.hiddenPostIds.has(p.id)),
    [chatMessages, optimistic.hiddenPostIds],
  );
  const latestStateRef = useRef(state);
  latestStateRef.current = state;
  const getLatestState = useRef(() => latestStateRef.current).current;

  const attachedCard = useMemo(
    () =>
      attachedPostcardId
        ? combinedPostcards.find(x => x.card.id === attachedPostcardId)?.card ??
          state.receivedPostcards.find(p => p.id === attachedPostcardId) ??
          null
        : null,
    [attachedPostcardId, combinedPostcards, state.receivedPostcards],
  );

  useEffect(() => {
    hasInitialScrollRef.current = false;
    isNearBottomRef.current = true;
    PawPartyBridge.markChatRead();
  }, []);

  useEffect(() => {
    if ((state.unreadChatCount ?? 0) > 0) {
      PawPartyBridge.markChatRead();
    }
  }, [state.unreadChatCount, chatMessages.length]);

  useEffect(() => {
    if (chatMessages.length === 0) return;
    const isNewMessage = chatMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = chatMessages.length;
    if (!hasInitialScrollRef.current || isNewMessage || isNearBottomRef.current) {
      const animated = hasInitialScrollRef.current && isNewMessage;
      const t = setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated });
      }, 40);
      return () => clearTimeout(t);
    }
  }, [chatMessages.length]);

  const clearMentionTimer = () => {
    if (mentionFlushTimerRef.current) {
      clearTimeout(mentionFlushTimerRef.current);
      mentionFlushTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearMentionTimer();
  }, []);

  const appendMentionTokens = (base: string, uids: string[]) => {
    let next = base;
    for (const uid of uids) {
      const cleanName = roomMembersRef.current.find(m => m.userId === uid)?.displayName.trim();
      if (!cleanName) continue;
      const rx = buildMentionRegex(cleanName);
      if (rx && rx.test(next)) continue;
      const sep = next.length === 0 || /\s$/.test(next) ? '' : ' ';
      next = `${next}${sep}@${cleanName} `;
    }
    return next;
  };

  const commitStagedMentions = (closeBar = true, focusInput = closeBar) => {
    clearMentionTimer();
    const uids = stagedMentionUidsRef.current;
    stagedMentionUidsRef.current = [];
    if (uids.length > 0) {
      setChatDraft(prev => appendMentionTokens(prev, uids));
      setStagedMentionUids([]);
    }
    if (closeBar) {
      setMentionQuery(null);
      setShowMentionBar(false);
      if (focusInput) {
        setTimeout(() => chatInputRef.current?.focus(), 20);
      }
    }
  };

  const handleChatTextChange = (next: string) => {
    let merged = next;
    if (stagedMentionUidsRef.current.length > 0) {
      clearMentionTimer();
      const uids = stagedMentionUidsRef.current;
      stagedMentionUidsRef.current = [];
      setStagedMentionUids([]);
      const prevDraft = chatDraftRef.current;
      if (next.startsWith(prevDraft)) {
        const typedSuffix = next.slice(prevDraft.length);
        merged = `${appendMentionTokens(prevDraft, uids)}${typedSuffix}`;
      } else {
        merged = appendMentionTokens(next, uids);
      }
    }
    setChatDraft(merged);
    const m = merged.match(/(?:^|[^a-zA-Z0-9._+-])[@＠]([^\s@＠]{0,20})$/);
    if (m && roomMembersRef.current.length > 0) {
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

    // Inline @query autocomplete: immediately complete the typed query and close
    if (completingQuery) {
      clearMentionTimer();
      stagedMentionUidsRef.current = [];
      setStagedMentionUids([]);
      setChatDraft(prev => {
        const trailing = prev.match(/^(.*?(?:^|[^a-zA-Z0-9._+-]))[@＠][^\s@＠]{0,20}$/s);
        if (trailing) return `${trailing[1]}${token} `;
        const sep = prev.length === 0 || /\s$/.test(prev) ? '' : ' ';
        return `${prev}${sep}${token} `;
      });
      setMentionQuery(null);
      setShowMentionBar(false);
      setTimeout(() => chatInputRef.current?.focus(), 20);
      return;
    }

    // Multi-tag mode (opened via @ button):
    // If already present in draft text, toggle off immediately; otherwise stage for batch auto-inject after 1.2s pause
    const alreadyInDraft = activeMentionIds.includes(uid);
    if (alreadyInDraft) {
      setChatDraft(prev => {
        const rx = buildMentionRegex(cleanName);
        if (!rx) return prev;
        const match = rx.exec(prev);
        if (!match) return prev;
        const prefixLen = match[1].length;
        const tokenStart = match.index + prefixLen;
        const tokenEnd = match.index + match[0].length;
        const before = prev.slice(0, tokenStart);
        const after = prev.slice(tokenEnd).replace(/^\s+/, '');
        return `${before}${after}`.replace(/\s{2,}/g, ' ').trimStart();
      });
      return;
    }

    const cur = stagedMentionUidsRef.current;
    const next = cur.includes(uid) ? cur.filter(x => x !== uid) : [...cur, uid];
    stagedMentionUidsRef.current = next;
    setStagedMentionUids(next);
    clearMentionTimer();
    if (next.length > 0) {
      mentionFlushTimerRef.current = setTimeout(() => {
        commitStagedMentions(true, true);
      }, 1200);
    }
  };

  const handleTagAll = () => {
    clearMentionTimer();
    const unmentionedUids = roomMembers
      .filter(m => !activeMentionIds.includes(m.userId))
      .map(m => m.userId);
    if (unmentionedUids.length === 0) {
      setShowMentionBar(false);
      return;
    }
    stagedMentionUidsRef.current = unmentionedUids;
    setStagedMentionUids(unmentionedUids);
    commitStagedMentions(true);
  };

  const busy = isSending;
  const canSendChat =
    (chatDraft.trim().length > 0 || stagedMentionUids.length > 0 || !!attachedPostcardId) && !busy;

  const queueOfflineMessage = async (text: string, mentionIds: string[] = activeMentionIds) => {
    const queued = await ChatOutbox.enqueue({
      roomId: state.profile.roomId || '',
      text,
      attachedPostcardId,
      mentionedUserIds: mentionIds,
    });
    if (queued) {
      setChatDraft('');
      setAttachedPostcardId(null);
      setMentionQuery(null);
      setShowMentionBar(false);
      setShowAttachTray(false);
      notify.toast(
        t3(
          lang,
          '📡 Saved — will send automatically when back online',
          '📡 已暫存，恢復連線後將自動發送',
          '📡 임시 저장됨 — 온라인 시 자동 전송됩니다',
        ),
        'info',
        2600,
      );
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const handleSendChat = async () => {
    // If user tapped Send while staged @mentions haven't auto-injected yet, fold them in cleanly
    clearMentionTimer();
    let effectiveDraft = chatDraft;
    let effectiveMentionIds = [...activeMentionIds];
    if (stagedMentionUidsRef.current.length > 0) {
      for (const uid of stagedMentionUidsRef.current) {
        const member = roomMembers.find(m => m.userId === uid);
        const cleanName = member?.displayName.trim();
        if (cleanName) {
          const rx = buildMentionRegex(cleanName);
          if (!rx || !rx.test(effectiveDraft)) {
            const sep = effectiveDraft.length === 0 || /\s$/.test(effectiveDraft) ? '' : ' ';
            effectiveDraft = `${effectiveDraft}${sep}@${cleanName} `;
          }
          if (!effectiveMentionIds.includes(uid)) effectiveMentionIds.push(uid);
        }
      }
      setStagedMentionUids([]);
      stagedMentionUidsRef.current = [];
    }

    const text = effectiveDraft.trim();
    if ((!text && !attachedPostcardId) || busy) return;

    setIsSending(true);
    try {
      // Offline-first (§1 & §5): queue locally immediately instead of failing or locking the composer
      if (state.isOffline) {
        await queueOfflineMessage(text, effectiveMentionIds);
        return;
      }

      const ok = await ChatService.postBulletin(
        state,
        text,
        attachedCard,
        effectiveMentionIds,
        attachedPostcardId,
      );
      if (ok) {
        // Physical postcard model: posting a postcard to chat consumes it from your inventory
        if (attachedCard || attachedPostcardId) {
          PostcardService.consumeOwnedPostcard(state, attachedCard ?? attachedPostcardId!, {
            silent: true,
          }).catch(() => {});
        }
        setChatDraft('');
        setAttachedPostcardId(null);
        setMentionQuery(null);
        setShowMentionBar(false);
        setShowAttachTray(false);
        setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 120);
      } else {
        await queueOfflineMessage(text, effectiveMentionIds);
      }
    } catch {
      // Network drop / 12s timeout — seamlessly queue as pending so the user's message & photo are never lost
      await queueOfflineMessage(text, effectiveMentionIds);
    } finally {
      setIsSending(false);
    }
  };

  return (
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
          💬{' '}
          {t3(
            lang,
            `Room Group Chat · Keeps latest 500 messages (${chatMessages.length})`,
            `房間群聊 · 保留最新 500 則訊息（目前 ${chatMessages.length} 則）`,
            `방 그룹 채팅 · 최근 500개 메시지 보관 (${chatMessages.length}개)`,
          )}
        </Text>

        {visibleChatMessages.length === 0 && pendingMessages.length === 0 ? (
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
          visibleChatMessages.map(post => {
            const isSelf = post.authorUserId === state.profile.userId;
            const mentionsMe = (post.mentionedUserIds ?? []).includes(state.profile.userId);
            return (
              <View
                key={post.id}
                style={[
                  styles.card,
                  {
                    marginTop: 8,
                    backgroundColor: isSelf ? '#FFF4ED' : mentionsMe ? '#FFF9E6' : COLORS.card,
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
                                OptimisticSync.enqueueDeletePost(getLatestState, post);
                                notify.toast(t3(lang, 'Post deleted', '貼文已刪除', '게시물이 삭제되었습니다'), 'info');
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

                <View style={[styles.rowBetween, { marginTop: 8, flexWrap: 'wrap', gap: 5 }]}>
                  <PostReactionBar
                    roomId={state.profile.roomId || ''}
                    postId={post.id}
                    reactions={post.reactions}
                    likedBy={post.likedBy}
                    myUserId={state.profile.userId}
                    getLatestState={getLatestState}
                  />
                  {(() => {
                    const visibleComments = (post.comments ?? []).filter(
                      c => !optimistic.hiddenCommentIds.has(c.id),
                    );
                    const pendingReps = (optimistic.pendingRepliesByPost.get(post.id) ?? []).filter(
                      rep =>
                        !visibleComments.some(
                          c =>
                            c.authorUserId === rep.authorUserId &&
                            c.text.trim() === rep.text.trim() &&
                            Math.abs(c.createdAtMs - rep.createdAtMs) < 120_000,
                        ),
                    );
                    const totalReplies = visibleComments.length + pendingReps.length;
                    return (
                      <TouchableOpacity
                        style={styles.reactionPill}
                        onPress={() => {
                          setCommentPostId(commentPostId === post.id ? null : post.id);
                          setCommentDraft('');
                        }}
                      >
                        <Text style={styles.reactionText}>
                          💬 {totalReplies > 0 ? totalReplies : t3(lang, 'Reply', '回覆', '답글')}
                        </Text>
                      </TouchableOpacity>
                    );
                  })()}
                </View>

                {(() => {
                  const visibleComments = (post.comments ?? []).filter(
                    c => !optimistic.hiddenCommentIds.has(c.id),
                  );
                  const pendingReps = (optimistic.pendingRepliesByPost.get(post.id) ?? []).filter(
                    rep =>
                      !visibleComments.some(
                        c =>
                          c.authorUserId === rep.authorUserId &&
                          c.text.trim() === rep.text.trim() &&
                          Math.abs(c.createdAtMs - rep.createdAtMs) < 120_000,
                      ),
                  );
                  if (visibleComments.length === 0 && pendingReps.length === 0) return null;
                  return (
                    <View style={styles.commentsBox}>
                      {visibleComments.map(c => (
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
                                        OptimisticSync.enqueueDeleteReply(getLatestState, post.id, c.id);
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
                      {pendingReps.map(rep => (
                        <View key={rep.id} style={[styles.rowBetween, { marginTop: 4, opacity: 0.78 }]}>
                          <Text style={[styles.commentLine, { flex: 1 }]}>
                            <Text style={styles.commentAuthor}>{rep.authorDisplayName}: </Text>
                            {rep.text}{' '}
                            <Text style={{ fontSize: 10, color: '#C86D3B' }}>⏳</Text>
                          </Text>
                          <TouchableOpacity
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={{ paddingHorizontal: 6, paddingVertical: 2 }}
                            onPress={() => OptimisticSync.enqueueDeleteReply(getLatestState, post.id, rep.id)}
                          >
                            <Text style={{ fontSize: 12, color: COLORS.muted }}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  );
                })()}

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
                      style={[
                        styles.smallPrimaryBtn,
                        commentDraft.trim().length === 0 && styles.disabledBtn,
                      ]}
                      onPress={() => {
                        const ok = OptimisticSync.enqueueReply(getLatestState, post, commentDraft);
                        if (ok) {
                          setCommentDraft('');
                          setCommentPostId(null);
                        }
                      }}
                    >
                      <Text style={styles.primaryBtnText}>
                        {t3(lang, 'Send', '送出', '전송')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Offline Pending Messages (auto-sent when connectivity returns) */}
        {pendingMessages.map(pm => {
          const pmCard = pm.attachedPostcardId
            ? combinedPostcards.find(x => x.card.id === pm.attachedPostcardId)?.card ??
              state.receivedPostcards.find(p => p.id === pm.attachedPostcardId) ??
              null
            : null;
          return (
            <View
              key={pm.localId}
              style={[
                styles.card,
                {
                  marginTop: 8,
                  backgroundColor: '#FFF8F2',
                  borderColor: '#E8B898',
                  borderStyle: 'dashed',
                  opacity: pm.status === 'sending' ? 0.85 : 0.92,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                  <PetSprite
                    avatarType={state.profile.avatarType}
                    avatarId={state.profile.avatarId}
                    avatarBase64={state.profile.avatarBase64}
                    frame1Url={state.profile.avatarFrame1Url}
                    size={32}
                    animate={false}
                  />
                  <View style={{ marginLeft: 8, flex: 1 }}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {state.profile.displayName} ({t3(lang, 'You', '你', '나')})
                    </Text>
                    <Text style={[styles.rawStepsText, { color: '#C86D3B', fontWeight: '700' }]}>
                      {pm.status === 'sending'
                        ? t3(lang, '⏳ Sending...', '⏳ 發送中...', '⏳ 전송 중...')
                        : t3(
                            lang,
                            '⏳ Pending — will send when online',
                            '⏳ 等待連線中，恢復網路後自動發送',
                            '⏳ 전송 대기 중 — 온라인 시 자동 전송',
                          )}
                    </Text>
                  </View>
                </View>
                {pm.status !== 'sending' && (
                  <View style={[styles.rowCenter, { gap: 8 }]}>
                    <TouchableOpacity
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() => {
                        const roomId = latestStateRef.current.profile.roomId || '';
                        const alreadyFlushing = ChatOutbox.isFlushing(roomId);
                        ChatOutbox.flush(
                          () => latestStateRef.current,
                          count => {
                            const latest = latestStateRef.current;
                            if (latest.isOffline) PawPartyBridge.syncSteps();
                            notify.toast(
                              t3(
                                latest.language,
                                `✅ Sent ${count} queued message${count > 1 ? 's' : ''}!`,
                                `✅ 已發送 ${count} 則待傳訊息！`,
                                `✅ 대기 중이던 메시지 ${count}개를 전송했어요!`,
                              ),
                              'success',
                            );
                          },
                          { ignoreIsOfflineFlag: true },
                        )
                          .then(sent => {
                            if (sent === 0 && !alreadyFlushing) {
                              const l = latestStateRef.current.language;
                              notify.toast(
                                t3(
                                  l,
                                  '📡 Still offline — will retry automatically',
                                  '📡 仍處於離線狀態，恢復網路後將自動重試',
                                  '📡 아직 오프라인이에요 — 온라인 시 자동 재시도합니다',
                                ),
                                'info',
                              );
                            }
                          })
                          .catch(() => {});
                      }}
                    >
                      <Text style={{ fontSize: 15 }}>↻</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() => ChatOutbox.remove(state.profile.roomId || '', pm.localId)}
                    >
                      <Text style={{ fontSize: 14, color: COLORS.muted }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
              {!!pm.text && <Text style={styles.postBody}>{pm.text}</Text>}
              {pmCard ? (
                <PostcardView postcard={pmCard} mode="card" isZh={isZh} />
              ) : pm.attachedPostcardId ? (
                <Text style={[styles.mutedText, { marginTop: 4 }]}>
                  🖼️ {t3(lang, 'Attached Postcard (queued)', '已附加明信片（等待發送）', '엽서 첨부됨 (전송 대기)')}
                </Text>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      <View
        style={{
          backgroundColor: COLORS.card,
          borderTopWidth: 1,
          borderTopColor: COLORS.border,
          paddingHorizontal: 10,
          paddingVertical: 8,
        }}
      >
        {!!attachedPostcardId && (
          <View
            style={[
              styles.rowBetween,
              { marginBottom: 6, backgroundColor: '#FFF4ED', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
            ]}
          >
            <Text style={[styles.mutedText, { marginTop: 0, color: COLORS.coral, fontWeight: '700' }]} numberOfLines={1}>
              🖼️ {t3(lang, 'Attached Postcard', '已附加明信片', '엽서 첨부됨')}
              {attachedCard?.message ? `: ${attachedCard.message.slice(0, 22)}` : ''}
            </Text>
            <TouchableOpacity onPress={() => setAttachedPostcardId(null)}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.muted }}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {showMentionBar && (
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {roomMembers.length === 0 ? (
              <Text style={[styles.mutedText, { marginTop: 0 }]}>
                {t3(lang, 'No other members in room yet', '房間裡還沒有其他夥伴喔', '방에 다른 멤버가 아직 없어요')}
              </Text>
            ) : filteredMentionMembers.length === 0 ? (
              <Text style={[styles.mutedText, { marginTop: 0 }]}>
                {t3(lang, 'No matching member', '找不到符合的夥伴', '일치하는 멤버가 없어요')}
              </Text>
            ) : (
              <>
                {mentionQuery === null && stagedMentionUids.length > 0 && (
                  <TouchableOpacity
                    style={[styles.smallPrimaryBtn, { marginRight: 6, paddingVertical: 4, paddingHorizontal: 10 }]}
                    onPress={() => commitStagedMentions(true)}
                  >
                    <Text style={[styles.primaryBtnText, { fontSize: 11 }]}>
                      ✓ {t3(lang, `Done (${stagedMentionUids.length})`, `完成 (${stagedMentionUids.length})`, `완료 (${stagedMentionUids.length})`)}
                    </Text>
                  </TouchableOpacity>
                )}
                {mentionQuery === null && roomMembers.length > 1 && (
                  <TouchableOpacity
                    style={[styles.actionPill, { marginRight: 6, backgroundColor: '#E1F7EE' }]}
                    onPress={handleTagAll}
                  >
                    <Text style={[styles.actionPillText, { color: '#157A5C' }]}>
                      👥 {t3(lang, 'All', '全部', '전체')}
                    </Text>
                  </TouchableOpacity>
                )}
                {filteredMentionMembers.map(m => {
                  const isTagged = activeMentionIds.includes(m.userId);
                  const isStaged = stagedMentionUids.includes(m.userId);
                  const highlighted = isTagged || isStaged;
                  return (
                    <TouchableOpacity
                      key={m.userId}
                      style={[
                        styles.actionPill,
                        { marginRight: 6 },
                        isTagged && { backgroundColor: COLORS.coral },
                        isStaged && !isTagged && { backgroundColor: '#2E9E6F' },
                      ]}
                      onPress={() => insertMention(m.userId, m.displayName)}
                    >
                      <Text style={[styles.actionPillText, highlighted && { color: '#FFFFFF' }]}>
                        {highlighted ? '✓ ' : ''}@{m.displayName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </>
            )}
          </ScrollView>
        )}

        {showAttachTray && (
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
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
              <Text style={styles.primaryBtnText}>✨ {t3(lang, 'New Postcard', '新建明信片', '새 엽서')}</Text>
            </TouchableOpacity>
            {combinedPostcards
              .filter(
                x =>
                  !x.inTransit &&
                  !pendingMessages.some(pm => pm.attachedPostcardId === x.card.id),
              )
              .slice(0, 12)
              .map(({ card: pc }) => {
              const selected = attachedPostcardId === pc.id;
              return (
                <TouchableOpacity
                  key={pc.id}
                  style={[styles.actionPill, { marginRight: 6 }, selected && { backgroundColor: COLORS.coral }]}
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

        <View style={[styles.rowCenter, { gap: 6 }]}>
          <TouchableOpacity
            style={[styles.actionPill, (showAttachTray || !!attachedPostcardId) && { backgroundColor: '#FFE5D8' }]}
            onPress={() => {
              commitStagedMentions(true, false);
              setShowAttachTray(v => !v);
              if (!showAttachTray) PawPartyBridge.loadPostcards();
            }}
          >
            <Text style={styles.actionPillText}>📷</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.actionPill,
              (showMentionBar || activeMentionIds.length > 0 || stagedMentionUids.length > 0) && { backgroundColor: '#FFE5D8' },
            ]}
            onPress={() => {
              if (showMentionBar) {
                commitStagedMentions(true);
              } else {
                setMentionQuery(null);
                setShowMentionBar(true);
                setShowAttachTray(false);
              }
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
            <Text style={styles.primaryBtnText}>{busy ? '...' : t3(lang, 'Send', '發送', '전송')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
