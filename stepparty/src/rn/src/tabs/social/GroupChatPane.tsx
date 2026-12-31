import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  InteractionManager,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ViewToken,
} from 'react-native';
import { PetSprite } from '../../components/PetSprite';
import { PostcardView } from '../../components/PostcardView';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop, SurfaceCard } from '../../components/ui';
import { NativeSvg } from '../../components/ui/NativeVisuals';
import { SVG_CELESTIAL_DIVIDER_WIDE } from '../../components/ui/ThemeSvgs';
import { ConfirmDialog } from '../../dialogs/ConfirmDialog';
import { useDialog } from '../../dialogs/DialogHost';
import { PostcardComposerDialog, PostcardViewerDialog } from '../../dialogs/PostcardDialogs';
import { t3 } from '../../i18n';
import { PawPartyBridge } from '../../nativeBridge';
import { useNotify } from '../../notifications/NotificationCenter';
import { ChatOutbox, usePendingChatMessages } from '../../services/chatOutbox';
import {
  getPostUnreadInfo,
  markPostCardSeen,
  useChatSeenVersion,
} from '../../services/chatSeenStore';
import { ChatService } from '../../services/chatService';
import { recordInteractions, sortByInteractionFreq, useInteractionFreq } from '../../services/interactionFreq';
import { OptimisticSync, useOptimisticOverlay, usePostReactionOverrides } from '../../services/optimisticSync';
import { PostcardService } from '../../services/postcardService';
import { COLORS, formatRelativeTime, getUiTheme, REACTION_EMOJIS, styles } from '../../theme';
import type { BulletinPost, GachaSkin, PawPartyState, PostcardData } from '../../types';

interface GroupChatPaneProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  isActive?: boolean;
}

function buildMentionRegex(displayName: string): RegExp | null {
  const clean = displayName.trim();
  if (!clean) return null;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-zA-Z0-9._+-])[@＠]${escaped}(?=$|[^a-zA-Z0-9_])`, 'i');
}

interface ReactionPeekState {
  emoji: string;
  names: string[];
  anchorX: number;
  anchorY: number;
  anchorHeight: number;
  containerWidth: number;
  containerHeight: number;
}

function resolveReactorNames(live: PawPartyState, userIds: string[]): string[] {
  const nameById = new Map<string, string>();
  if (live.profile.userId) {
    nameById.set(live.profile.userId, live.profile.displayName || live.profile.userId.slice(0, 8));
  }
  for (const p of live.roomCurrent?.players ?? []) {
    if (p.userId && p.displayName) nameById.set(p.userId, p.displayName);
  }
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const uid of userIds) {
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    uniqueIds.push(uid);
  }
  const needsFallback = uniqueIds.some(uid => !nameById.has(uid));
  if (needsFallback) {
    for (const post of live.bulletinPosts) {
      if (post.authorUserId && post.authorDisplayName && !nameById.has(post.authorUserId)) {
        nameById.set(post.authorUserId, post.authorDisplayName);
      }
      for (const c of post.comments ?? []) {
        if (c.authorUserId && c.authorDisplayName && !nameById.has(c.authorUserId)) {
          nameById.set(c.authorUserId, c.authorDisplayName);
        }
      }
    }
  }
  return uniqueIds.map(uid => nameById.get(uid) || uid.slice(0, 8));
}

/**
 * Isolated per-post reaction bar so tapping an emoji ONLY re-renders these 5 pills (~2ms)
 * instead of re-rendering every message/avatar/postcard in the ScrollView.
 * Long-pressing an emoji with count > 0 peeks who reacted; releasing dismisses immediately.
 */
const PostReactionBar = React.memo(function PostReactionBar({
  roomId,
  postId,
  authorUserId,
  reactions,
  likedBy,
  myUserId,
  getLatestState,
  onInteracted,
  onShowPeek,
  onHidePeek,
}: {
  roomId: string;
  postId: string;
  authorUserId?: string;
  reactions?: Record<string, string[]>;
  likedBy: string[];
  myUserId: string;
  getLatestState: () => PawPartyState;
  onInteracted?: () => void;
  onShowPeek?: (
    emoji: string,
    names: string[],
    x: number,
    y: number,
    w: number,
    h: number,
  ) => void;
  onHidePeek?: () => void;
}) {
  const overrides = usePostReactionOverrides(roomId, postId);
  const isRelief = getUiTheme() === 'relief';
  const pillRefs = useRef<Record<string, View | null>>({});
  const peekingRef = useRef(false);
  const suppressTapRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (peekingRef.current) {
        peekingRef.current = false;
        onHidePeek?.();
      }
    };
  }, [onHidePeek]);

  return (
    <View style={[styles.rowCenter, { flexWrap: 'wrap', gap: 5 }]}>
      {REACTION_EMOJIS.map(em => {
        const users = reactions?.[em] ?? (em === '❤️' ? likedBy : []);
        const serverReacted = users.includes(myUserId);
        const reacted = Object.prototype.hasOwnProperty.call(overrides, em)
          ? overrides[em]
          : serverReacted;
        const effectiveUsers =
          reacted === serverReacted
            ? users
            : reacted
              ? serverReacted
                ? users
                : [...users, myUserId]
              : users.filter(u => u !== myUserId);
        const count = effectiveUsers.length;
        return (
          <Pressable
            key={em}
            ref={el => {
              pillRefs.current[em] = el;
            }}
            collapsable={false}
            delayLongPress={240}
            style={({ pressed }) => [
              styles.reactionPill,
              reacted && styles.reactionPillActive,
              isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 10, paddingVertical: 5 }],
              pressed && { opacity: 0.78 },
            ]}
            onLongPress={() => {
              if (count <= 0) return;
              onInteracted?.();
              suppressTapRef.current = em;
              peekingRef.current = true;
              const names = resolveReactorNames(getLatestState(), effectiveUsers);
              const node = pillRefs.current[em];
              if (node && onShowPeek) {
                node.measureInWindow((x, y, w, h) => {
                  if (peekingRef.current) {
                    onShowPeek(em, names, x, y, w, h);
                  }
                });
              }
            }}
            onPressOut={() => {
              if (peekingRef.current) {
                peekingRef.current = false;
                onHidePeek?.();
              }
              if (suppressTapRef.current === em) {
                setTimeout(() => {
                  if (suppressTapRef.current === em) suppressTapRef.current = null;
                }, 0);
              }
            }}
            onPress={() => {
              if (suppressTapRef.current === em) {
                suppressTapRef.current = null;
                return;
              }
              onInteracted?.();
              OptimisticSync.enqueueReaction(getLatestState, postId, em, !reacted);
              if (!reacted && authorUserId && authorUserId !== myUserId) {
                recordInteractions(roomId, [authorUserId], 1, myUserId).catch(() => {});
              }
            }}
          >
            <ReliefBackdrop kind={reacted ? 'badgeBronze' : 'badge'} />
            <Text style={[styles.reactionText, reacted && styles.reactionTextActive]}>
              {em}
              {count > 0 ? ` ${count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/**
 * Memoized single status-board post card with isolated local reply composer state.
 * Typing a reply or toggling the reply box ONLY re-renders this single card,
 * and typing in the top status composer never touches any post card.
 */
const BulletinPostCard = React.memo(function BulletinPostCard({
  post,
  lang,
  isZh,
  myUserId,
  roomId,
  hiddenCommentIds,
  pendingReplies,
  postUnread,
  unreadCommentKey,
  unreadTotal,
  onMarkSeen,
  onShowReactionPeek,
  onHideReactionPeek,
  getLatestState,
}: {
  post: BulletinPost;
  lang: 'en' | 'zh' | 'ko';
  isZh: boolean;
  myUserId: string;
  roomId: string;
  hiddenCommentIds: Set<string>;
  pendingReplies?: Array<{ id: string; authorUserId: string; authorDisplayName: string; text: string; createdAtMs: number }>;
  postUnread: boolean;
  unreadCommentKey: string;
  unreadTotal: number;
  onMarkSeen: (post: BulletinPost) => void;
  onShowReactionPeek: (
    emoji: string,
    names: string[],
    x: number,
    y: number,
    w: number,
    h: number,
  ) => void;
  onHideReactionPeek: () => void;
  getLatestState: () => PawPartyState;
}) {
  const dialog = useDialog();
  const notify = useNotify();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const unreadCommentSet = useMemo(
    () => (unreadCommentKey ? new Set(unreadCommentKey.split(',')) : null),
    [unreadCommentKey],
  );
  const markSeenNow = useCallback(() => {
    if (unreadTotal > 0) onMarkSeen(post);
  }, [unreadTotal, onMarkSeen, post]);

  const uiTheme = getUiTheme();
  const isDarkGlass = uiTheme === 'darkglass';
  const isCelestial = uiTheme === 'celestial';
  const isRelief = uiTheme === 'relief';
  const isSelf = post.authorUserId === myUserId;
  const mentionsMe = (post.mentionedUserIds ?? []).includes(myUserId);
  const visibleComments = (post.comments ?? []).filter(c => !hiddenCommentIds.has(c.id));
  const pendingReps = (pendingReplies ?? []).filter(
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
    <SurfaceCard
      variant={mentionsMe ? 'mention' : isSelf ? 'self' : 'default'}
      style={{ marginTop: 8 }}
    >
      <Pressable onPress={markSeenNow}>
      <View style={styles.rowBetween}>
        <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
          <View
            style={
              isRelief
                ? { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }
                : undefined
            }
          >
            <ReliefBackdrop kind="pebble" />
            <PetSprite
              avatarType={post.authorAvatarType}
              avatarId={post.authorAvatarId}
              avatarBase64={post.authorAvatarBase64}
              frame1Url={post.authorFrame1Url}
              size={32}
              animate={false}
            />
          </View>
          <View style={{ marginLeft: 8, flex: 1 }}>
            <View style={styles.rowCenter}>
              {postUnread && (
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: COLORS.coral,
                    marginRight: 5,
                  }}
                />
              )}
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
        <View style={styles.rowCenter}>
          {unreadTotal > 0 && (
            <View
              style={{
                backgroundColor: COLORS.coral,
                borderRadius: 10,
                paddingHorizontal: 7,
                paddingVertical: 2,
                marginRight: isSelf ? 6 : 0,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>
                {t3(lang, `${unreadTotal} new`, `${unreadTotal} 新`, `${unreadTotal} 새`)}
              </Text>
            </View>
          )}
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
      </View>

      {!!post.text && <Text style={styles.postBody}>{post.text}</Text>}
      {post.attachedPostcard && (
        <TouchableOpacity
          onPress={() => {
            markSeenNow();
            dialog.openDialog({
              id: `postcard_view_${post.attachedPostcard!.id}`,
              render: (close, live) => (
                <PostcardViewerDialog card={post.attachedPostcard!} state={live ?? getLatestState()} onClose={close} />
              ),
            });
          }}
        >
          <PostcardView postcard={post.attachedPostcard} mode="card" isZh={isZh} />
        </TouchableOpacity>
      )}

      <View style={[styles.rowBetween, { marginTop: 8, flexWrap: 'wrap', gap: 5 }]}>
        <PostReactionBar
          roomId={roomId}
          postId={post.id}
          authorUserId={post.authorUserId}
          reactions={post.reactions}
          likedBy={post.likedBy}
          myUserId={myUserId}
          getLatestState={getLatestState}
          onInteracted={markSeenNow}
          onShowPeek={onShowReactionPeek}
          onHidePeek={onHideReactionPeek}
        />
        <TouchableOpacity
          style={[
            styles.reactionPill,
            isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 12, paddingVertical: 5 }],
          ]}
          onPress={() => {
            markSeenNow();
            setReplyOpen(prev => !prev);
            setReplyDraft('');
          }}
        >
          <ReliefBackdrop kind="badge" />
          <Text style={styles.reactionText}>
            💬 {totalReplies > 0 ? totalReplies : t3(lang, 'Reply', '回覆', '답글')}
          </Text>
        </TouchableOpacity>
      </View>

      {(visibleComments.length > 0 || pendingReps.length > 0) && (
        <>
          {isCelestial && (
            <NativeSvg
              xml={SVG_CELESTIAL_DIVIDER_WIDE}
              scaleMode="contain"
              style={{ width: '100%', height: 8, marginTop: 6 }}
            />
          )}
          <View style={styles.commentsBox}>
          {visibleComments.map(c => {
            const isCommentUnread = Boolean(unreadCommentSet?.has(c.id));
            return (
              <View
                key={c.id}
                style={[
                  styles.rowBetween,
                  { marginTop: 4 },
                  isCommentUnread && {
                    backgroundColor:
                      isDarkGlass || isCelestial
                        ? 'rgba(255, 138, 101, 0.18)'
                        : 'rgba(232, 93, 63, 0.10)',
                    borderRadius: 6,
                    paddingHorizontal: 6,
                    paddingVertical: 3,
                  },
                ]}
              >
                {isCommentUnread && (
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: COLORS.coral,
                      marginRight: 5,
                    }}
                  />
                )}
                <Text style={[styles.commentLine, { flex: 1 }]}>
                  <Text style={styles.commentAuthor}>{c.authorDisplayName}: </Text>
                  {c.text}
                </Text>
                {c.authorUserId === myUserId && (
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
            );
          })}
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
        </>
      )}

      {replyOpen && (
        <View style={[styles.rowCenter, { marginTop: 8, gap: 6 }]}>
          <TextInput
            style={[styles.input, { flex: 1, paddingVertical: 6, fontSize: 12 }]}
            value={replyDraft}
            onChangeText={setReplyDraft}
            placeholder={t3(lang, 'Write a reply...', '寫一句回覆...', '답글 입력...')}
            placeholderTextColor={isDarkGlass || isCelestial ? 'rgba(186, 212, 248, 0.56)' : COLORS.muted}
            maxLength={80}
          />
          <TouchableOpacity
            disabled={replyDraft.trim().length === 0}
            style={[
              styles.smallPrimaryBtn,
              replyDraft.trim().length === 0 && styles.disabledBtn,
            ]}
            onPress={() => {
              markSeenNow();
              const ok = OptimisticSync.enqueueReply(getLatestState, post, replyDraft);
              if (ok) {
                if (post.authorUserId && post.authorUserId !== myUserId) {
                  recordInteractions(roomId, [post.authorUserId], 2, myUserId).catch(() => {});
                }
                setReplyDraft('');
                setReplyOpen(false);
              }
            }}
          >
            <Text style={styles.primaryBtnText}>
              {t3(lang, 'Send', '送出', '전송')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      </Pressable>
    </SurfaceCard>
  );
});

export function GroupChatPane({
  state,
  allUnlockedSkins,
  combinedPostcards,
  isActive = true,
}: GroupChatPaneProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const dialog = useDialog();
  const notify = useNotify();

  const [chatDraft, setChatDraft] = useState('');
  const [attachedPostcardId, setAttachedPostcardId] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [showMentionBar, setShowMentionBar] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const chatListRef = useRef<FlatList<BulletinPost> | null>(null);
  const chatInputRef = useRef<TextInput | null>(null);
  const prevMsgCountRef = useRef(0);
  const interactionFreq = useInteractionFreq(state.profile.roomId || '');

  const roomMembers = useMemo(() => {
    const others = (state.roomCurrent?.players ?? []).filter(p => p.userId !== state.profile.userId);
    return sortByInteractionFreq(others, interactionFreq);
  }, [state.roomCurrent?.players, state.profile.userId, interactionFreq]);
  const roomMembersRef = useRef(roomMembers);
  roomMembersRef.current = roomMembers;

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

  // Status-board order: newest posts at the top right below the composer!
  const chatMessages = useMemo(() => [...state.bulletinPosts], [state.bulletinPosts]);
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

  // Progressive first-mount hydration: render only top 3 cards on frame 1, then expand smoothly in background
  const [renderLimit, setRenderLimit] = useState<number>(3);
  useEffect(() => {
    let cancelled = false;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      t1 = setTimeout(() => {
        if (cancelled) return;
        setRenderLimit(10);
        t2 = setTimeout(() => {
          if (!cancelled) setRenderLimit(Number.MAX_SAFE_INTEGER);
        }, 140);
      }, 90);
    });
    return () => {
      cancelled = true;
      task.cancel();
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, []);

  const displayedChatMessages = useMemo(
    () =>
      renderLimit >= visibleChatMessages.length
        ? visibleChatMessages
        : visibleChatMessages.slice(0, renderLimit),
    [visibleChatMessages, renderLimit],
  );

  useEffect(() => {
    if (isActive) {
      PawPartyBridge.markChatRead();
    }
  }, [isActive]);

  useEffect(() => {
    if (isActive && (state.unreadChatCount ?? 0) > 0) {
      PawPartyBridge.markChatRead();
    }
  }, [isActive, state.unreadChatCount, chatMessages.length]);

  useEffect(() => {
    if (chatMessages.length === 0) return;
    const isNewMessage = prevMsgCountRef.current > 0 && chatMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = chatMessages.length;
    if (isNewMessage) {
      const t = setTimeout(() => {
        chatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      }, 40);
      return () => clearTimeout(t);
    }
  }, [chatMessages.length]);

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

  const handleChatTextChange = (next: string) => {
    setChatDraft(next);
    const m = next.match(/(?:^|[^a-zA-Z0-9._+-])[@＠]([^\s@＠]{0,20})$/);
    if (m && roomMembersRef.current.length > 0) {
      setMentionQuery(m[1]);
      setShowMentionBar(true);
    } else if (mentionQuery !== null) {
      setMentionQuery(null);
      setShowMentionBar(false);
    }
  };

  const insertMention = (uid: string, displayName: string) => {
    const cleanName = displayName.trim() || 'Friend';
    const token = `@${cleanName}`;
    const completingQuery = mentionQuery !== null;

    // Inline @query autocomplete: complete the typed query and close the query filter
    if (completingQuery) {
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

    // Persistent multi-tag mode (opened via @ button):
    // Immediately toggle @Name in draft and KEEP the mention bar open until the user taps @ again.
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

    setChatDraft(prev => appendMentionTokens(prev, [uid]));
  };

  const handleTagAll = () => {
    const unmentionedUids = roomMembers
      .filter(m => !activeMentionIds.includes(m.userId))
      .map(m => m.userId);
    if (unmentionedUids.length === 0) return;
    setChatDraft(prev => appendMentionTokens(prev, unmentionedUids));
  };

  const busy = isSending;
  const canSendChat = (chatDraft.trim().length > 0 || !!attachedPostcardId) && !busy;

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
      setTimeout(() => chatListRef.current?.scrollToOffset({ offset: 0, animated: true }), 120);
    }
  };

  const handleSendChat = async () => {
    const effectiveMentionIds = [...activeMentionIds];
    const text = chatDraft.trim();
    if ((!text && !attachedPostcardId) || busy) return;

    if (effectiveMentionIds.length > 0) {
      recordInteractions(state.profile.roomId || '', effectiveMentionIds, 2, state.profile.userId).catch(() => {});
    }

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
        setTimeout(() => chatListRef.current?.scrollToOffset({ offset: 0, animated: true }), 120);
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

  const uiTheme = getUiTheme();
  const isDarkGlass = uiTheme === 'darkglass';
  const isRelief = uiTheme === 'relief';
  const isSketch = uiTheme === 'sketch';
  const isClassic = uiTheme === 'classic';
  const isCelestial = uiTheme === 'celestial';
  const isUkiyoe = uiTheme === 'ukiyoe';

  const handleDirectPhotoPostcard = async () => {
    setMentionQuery(null);
    setShowMentionBar(false);
    if (state.nativeVersionCode < 70) {
      notify.toast(
        t3(lang, 'Requires App Shell v4.4+', '需要新版主體 v4.4+ 才能選圖', '앱 셸 v4.4+ 필요'),
        'warning',
      );
      return;
    }
    const b64 = await PawPartyBridge.pickPostcardPhoto();
    if (!b64) return;
    dialog.openDialog({
      id: 'chat_create_postcard',
      render: (close, live) => (
        <PostcardComposerDialog
          state={live ?? state}
          allUnlockedSkins={allUnlockedSkins}
          mode="moment"
          initialPhotoBase64={b64}
          onMomentPostcardCreated={cardId => {
            setAttachedPostcardId(cardId);
            PawPartyBridge.loadPostcards();
          }}
          onClose={close}
        />
      ),
    });
  };

  const myUserId = state.profile.userId;
  const myRoomId = state.profile.roomId || '';
  const chatSeenVer = useChatSeenVersion(myRoomId);
  const [appActive, setAppActive] = useState(
    Platform.OS === 'web' || AppState.currentState === 'active',
  );
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', next => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, []);
  const effectiveActive = isActive && appActive;

  // Per-card 2s visibility dwell tracking (works for both scroll-in AND live incoming replies on already-visible cards)
  const visiblePostIdsRef = useRef<Set<string>>(new Set());
  const dwellTimersRef = useRef<Map<string, { sig: string; timer: ReturnType<typeof setTimeout> }>>(
    new Map(),
  );
  const postsByIdRef = useRef<Map<string, BulletinPost>>(new Map());
  postsByIdRef.current = useMemo(() => {
    const map = new Map<string, BulletinPost>();
    for (const p of visibleChatMessages) map.set(p.id, p);
    return map;
  }, [visibleChatMessages]);
  const dwellCtxRef = useRef({
    effectiveActive,
    roomId: myRoomId,
    myUserId,
    hiddenCommentIds: optimistic.hiddenCommentIds,
  });
  dwellCtxRef.current = {
    effectiveActive,
    roomId: myRoomId,
    myUserId,
    hiddenCommentIds: optimistic.hiddenCommentIds,
  };

  const clearAllDwellTimers = useCallback(() => {
    dwellTimersRef.current.forEach(entry => clearTimeout(entry.timer));
    dwellTimersRef.current.clear();
  }, []);

  const syncDwellTimers = useCallback(() => {
    const { effectiveActive: active, roomId: rId, myUserId: uId, hiddenCommentIds: hidden } = dwellCtxRef.current;
    if (!active || !rId) {
      clearAllDwellTimers();
      return;
    }
    const vis = visiblePostIdsRef.current;
    for (const [postId, entry] of Array.from(dwellTimersRef.current.entries())) {
      const post = postsByIdRef.current.get(postId);
      if (!vis.has(postId) || !post) {
        clearTimeout(entry.timer);
        dwellTimersRef.current.delete(postId);
        continue;
      }
      const info = getPostUnreadInfo(rId, post, uId, hidden);
      if (info.total === 0) {
        clearTimeout(entry.timer);
        dwellTimersRef.current.delete(postId);
      }
    }
    for (const postId of vis) {
      const post = postsByIdRef.current.get(postId);
      if (!post) continue;
      const info = getPostUnreadInfo(rId, post, uId, hidden);
      if (info.total === 0) continue;
      const sig = `${info.postUnread ? 1 : 0}|${info.unreadCommentKey}`;
      const existing = dwellTimersRef.current.get(postId);
      if (existing && existing.sig === sig) continue;
      if (existing) clearTimeout(existing.timer);
      const timer = setTimeout(() => {
        dwellTimersRef.current.delete(postId);
        const ctx = dwellCtxRef.current;
        if (!ctx.effectiveActive || !visiblePostIdsRef.current.has(postId)) return;
        const latest = postsByIdRef.current.get(postId);
        if (latest) {
          markPostCardSeen(ctx.roomId, latest, ctx.myUserId);
        }
      }, 2000);
      dwellTimersRef.current.set(postId, { sig, timer });
    }
  }, [clearAllDwellTimers]);

  useEffect(() => {
    syncDwellTimers();
  }, [effectiveActive, myRoomId, visibleChatMessages, optimistic.hiddenCommentIds, chatSeenVer, syncDwellTimers]);

  useEffect(() => () => clearAllDwellTimers(), [clearAllDwellTimers]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 40 }).current;
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const next = new Set<string>();
      for (const vt of viewableItems) {
        if (vt.isViewable && vt.item && typeof (vt.item as BulletinPost).id === 'string') {
          next.add((vt.item as BulletinPost).id);
        }
      }
      visiblePostIdsRef.current = next;
      syncDwellTimers();
    },
  ).current;

  const handleMarkCardSeen = useCallback(
    (post: BulletinPost) => {
      const existing = dwellTimersRef.current.get(post.id);
      if (existing) {
        clearTimeout(existing.timer);
        dwellTimersRef.current.delete(post.id);
      }
      markPostCardSeen(myRoomId, post, myUserId);
    },
    [myRoomId, myUserId],
  );

  const containerRef = useRef<View | null>(null);
  const peekTokenRef = useRef(0);
  const [reactionPeek, setReactionPeek] = useState<ReactionPeekState | null>(null);

  const handleShowReactionPeek = useCallback(
    (emoji: string, names: string[], x: number, y: number, w: number, h: number) => {
      const token = ++peekTokenRef.current;
      const container = containerRef.current;
      if (!container) return;
      container.measureInWindow((cx, cy, cw, ch) => {
        if (peekTokenRef.current !== token) return;
        setReactionPeek({
          emoji,
          names,
          anchorX: x - cx + w / 2,
          anchorY: y - cy,
          anchorHeight: h,
          containerWidth: cw || 360,
          containerHeight: ch || 640,
        });
      });
    },
    [],
  );

  const handleHideReactionPeek = useCallback(() => {
    peekTokenRef.current += 1;
    setReactionPeek(null);
  }, []);

  useEffect(() => {
    if (!isActive) {
      peekTokenRef.current += 1;
      setReactionPeek(null);
    }
  }, [isActive]);

  const renderBulletinItem = useCallback(
    ({ item: post }: { item: BulletinPost }) => {
      const unread = getPostUnreadInfo(myRoomId, post, myUserId, optimistic.hiddenCommentIds);
      return (
        <BulletinPostCard
          post={post}
          lang={lang}
          isZh={isZh}
          myUserId={myUserId}
          roomId={myRoomId}
          hiddenCommentIds={optimistic.hiddenCommentIds}
          pendingReplies={optimistic.pendingRepliesByPost.get(post.id)}
          postUnread={unread.postUnread}
          unreadCommentKey={unread.unreadCommentKey}
          unreadTotal={unread.total}
          onMarkSeen={handleMarkCardSeen}
          onShowReactionPeek={handleShowReactionPeek}
          onHideReactionPeek={handleHideReactionPeek}
          getLatestState={getLatestState}
        />
      );
    },
    [
      lang,
      isZh,
      myUserId,
      myRoomId,
      optimistic.hiddenCommentIds,
      optimistic.pendingRepliesByPost,
      chatSeenVer,
      handleMarkCardSeen,
      handleShowReactionPeek,
      handleHideReactionPeek,
      getLatestState,
    ],
  );

  const keyExtractor = useCallback((item: BulletinPost) => item.id, []);

  const listHeader = useMemo(
    () => (
      <View>
        <Text style={[styles.rawStepsText, { textAlign: 'center', marginBottom: 4 }]}>
          📌{' '}
          {t3(
            lang,
            `Party Status Board · Latest first (${chatMessages.length}/500)`,
            `派對動態牆 · 最新優先（${chatMessages.length}/500 則）`,
            `파티 상태 보드 · 최신순 (${chatMessages.length}/500)`,
          )}
        </Text>

        {/* Pending offline queued statuses appear immediately at the top */}
        {[...pendingMessages].reverse().map(pm => {
          const pmCard = pm.attachedPostcardId
            ? combinedPostcards.find(x => x.card.id === pm.attachedPostcardId)?.card ??
              state.receivedPostcards.find(p => p.id === pm.attachedPostcardId) ??
              null
            : null;
          return (
            <SurfaceCard
              key={pm.localId}
              variant="self"
              style={{
                marginTop: 8,
                opacity: pm.status === 'sending' ? 0.85 : 0.92,
              }}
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
            </SurfaceCard>
          );
        })}
      </View>
    ),
    [lang, isZh, chatMessages.length, pendingMessages, combinedPostcards, state.receivedPostcards, state.profile, notify],
  );

  const listEmpty = useMemo(
    () =>
      pendingMessages.length === 0 ? (
        <SurfaceCard style={{ marginTop: 10, alignItems: 'center', paddingVertical: 24 }}>
          <Text style={{ fontSize: 28 }}>📌</Text>
          <Text style={[styles.mutedText, { marginTop: 6 }]}>
            {t3(
              lang,
              'No updates yet — share a walk status or postcard above!',
              '還沒有動態，在上方發佈今天的散步心情或明信片吧！',
              '아직 게시물이 없어요 — 위에서 산책 상태나 엽서를 공유해 보세요!',
            )}
          </Text>
        </SurfaceCard>
      ) : null,
    [lang, pendingMessages.length],
  );

  return (
    <View ref={containerRef} collapsable={false} style={{ flex: 1 }}>
      {/* Top Status Composer — Theme-Aware Bulletin Board Input */}
      <View
        style={{
          backgroundColor: isDarkGlass
            ? 'rgba(16, 24, 44, 0.84)'
            : isRelief
              ? '#ECE8E1'
              : isCelestial
              ? 'rgba(10, 8, 20, 0.58)'
              : isUkiyoe
                ? 'rgba(250, 242, 225, 0.94)'
                : isSketch
                  ? '#FFFDF8'
                  : isClassic
                    ? '#FFFDF8'
                    : 'rgba(255, 251, 247, 0.62)',
          borderBottomWidth: isSketch || isUkiyoe ? 2 : isCelestial ? 0.75 : 1.25,
          borderBottomColor: isDarkGlass
            ? 'rgba(186, 214, 255, 0.24)'
            : isRelief
              ? '#C4BCB0'
              : isCelestial
              ? 'rgba(245, 233, 206, 0.24)'
              : isUkiyoe
                ? '#1A2636'
                : isSketch
                  ? '#23203A'
                  : isClassic
                    ? '#E9D6C0'
                    : 'rgba(255, 255, 255, 0.84)',
          paddingHorizontal: 12,
          paddingTop: 8,
          paddingBottom: 9,
        }}
      >
        <View style={[styles.rowCenter, { gap: 6 }]}>
          <TouchableOpacity
            style={[
              styles.actionPill,
              !!attachedPostcardId && { backgroundColor: '#FFE1CE' },
              getUiTheme() === 'relief' && [RELIEF_TRANSPARENT_BOX, { width: 40, height: 40, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center', justifyContent: 'center' }],
            ]}
            onPress={handleDirectPhotoPostcard}
          >
            <ReliefBackdrop kind="pebble" />
            <Text style={styles.actionPillText}>📷</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.actionPill,
              (showMentionBar || activeMentionIds.length > 0) && { backgroundColor: '#FFE1CE' },
              getUiTheme() === 'relief' && [RELIEF_TRANSPARENT_BOX, { width: 40, height: 40, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center', justifyContent: 'center' }],
            ]}
            onPress={() => {
              if (showMentionBar) {
                setMentionQuery(null);
                setShowMentionBar(false);
              } else {
                setMentionQuery(null);
                setShowMentionBar(true);
              }
            }}
          >
            <ReliefBackdrop kind="pebble" />
            <Text style={styles.actionPillText}>@</Text>
          </TouchableOpacity>
          <TextInput
            ref={chatInputRef}
            style={[styles.input, { flex: 1, paddingVertical: 7, fontSize: 13 }]}
            value={chatDraft}
            onChangeText={handleChatTextChange}
            placeholder={t3(lang, 'Share a status... (@ tag)', '發佈動態...（@ 標記）', '상태 공유... (@ 태그)')}
            placeholderTextColor={isDarkGlass || isCelestial ? 'rgba(186, 212, 248, 0.56)' : COLORS.muted}
            maxLength={240}
            returnKeyType="send"
            onSubmitEditing={handleSendChat}
          />
          <TouchableOpacity
            disabled={!canSendChat}
            style={[
              styles.smallPrimaryBtn,
              { paddingHorizontal: 14, paddingVertical: 8 },
              getUiTheme() === 'relief' && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 16, paddingVertical: 10 }],
              !canSendChat && styles.disabledBtn,
            ]}
            onPress={handleSendChat}
          >
            <ReliefBackdrop kind="pillDark" />
            <Text style={styles.primaryBtnText}>{busy ? '...' : t3(lang, 'Post', '發佈', '게시')}</Text>
          </TouchableOpacity>
        </View>

        {!!attachedPostcardId && (
          <View
            style={[
              styles.rowBetween,
              { marginTop: 7, backgroundColor: '#FFF2E6', borderRadius: 12, borderWidth: 1, borderColor: '#F4C9AD', paddingHorizontal: 10, paddingVertical: 6 },
            ]}
          >
            <Text style={[styles.mutedText, { marginTop: 0, color: COLORS.coral, fontWeight: '800' }]} numberOfLines={1}>
              🖼️ {t3(lang, 'Attached Postcard', '已附加明信片', '엽서 첨부됨')}
              {attachedCard?.message ? `: ${attachedCard.message.slice(0, 22)}` : ''}
            </Text>
            <TouchableOpacity onPress={() => setAttachedPostcardId(null)}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.muted }}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {showMentionBar && (
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ marginTop: 7 }}>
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
                      <Text style={[styles.actionPillText, isTagged && { color: '#FFFFFF' }]}>
                        {isTagged ? '✓ ' : ''}@{m.displayName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </>
            )}
          </ScrollView>
        )}

      </View>

      <FlatList
        ref={chatListRef}
        data={displayedChatMessages}
        keyExtractor={keyExtractor}
        renderItem={renderBulletinItem}
        extraData={chatSeenVer}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        onScrollBeginDrag={handleHideReactionPeek}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.pad, { paddingTop: 10, paddingBottom: 68 }]}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        updateCellsBatchingPeriod={50}
        windowSize={4}
        removeClippedSubviews
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
      />

      {reactionPeek && (() => {
        const showAbove = reactionPeek.anchorY >= 64;
        const posVertical = showAbove
          ? { bottom: Math.max(8, reactionPeek.containerHeight - reactionPeek.anchorY + 8) }
          : { top: reactionPeek.anchorY + reactionPeek.anchorHeight + 8 };
        const cw = reactionPeek.containerWidth;
        const ratio = reactionPeek.anchorX / Math.max(1, cw);
        const posHorizontal =
          ratio < 0.35
            ? {
                left: Math.max(12, reactionPeek.anchorX - 24),
                maxWidth: Math.min(260, cw - Math.max(12, reactionPeek.anchorX - 24) - 12),
              }
            : ratio > 0.65
              ? {
                  right: Math.max(12, cw - reactionPeek.anchorX - 24),
                  maxWidth: Math.min(260, reactionPeek.anchorX + 24 - 12),
                }
              : {
                  left: 12,
                  right: 12,
                  alignItems: 'center' as const,
                };
        const isCentered = ratio >= 0.35 && ratio <= 0.65;
        const tooltipBg =
          isDarkGlass || isCelestial ? 'rgba(14, 22, 44, 0.95)' : 'rgba(34, 26, 22, 0.93)';
        const tooltipBorder =
          isDarkGlass || isCelestial ? 'rgba(186, 214, 255, 0.38)' : 'rgba(255, 240, 224, 0.22)';
        const tooltipText =
          isDarkGlass || isCelestial ? '#F4F8FF' : '#FFFDF8';
        return (
          <View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                zIndex: 999,
                elevation: 16,
              },
              posVertical,
              posHorizontal,
            ]}
          >
            <View
              style={{
                backgroundColor: tooltipBg,
                borderWidth: 1,
                borderColor: tooltipBorder,
                borderRadius: 12,
                paddingHorizontal: 11,
                paddingVertical: 6,
                maxWidth: isCentered ? Math.min(260, cw - 24) : undefined,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.28,
                shadowRadius: 8,
                elevation: 14,
              }}
            >
              <Text
                style={{
                  color: tooltipText,
                  fontSize: 12,
                  fontWeight: '700',
                  lineHeight: 17,
                }}
              >
                {reactionPeek.emoji}  {reactionPeek.names.join(isZh ? '、' : ', ')}
              </Text>
            </View>
          </View>
        );
      })()}
    </View>
  );
}
