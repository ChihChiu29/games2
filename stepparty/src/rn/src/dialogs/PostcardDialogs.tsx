import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { PostcardPhotoCropper } from '../components/PostcardPhotoCropper';
import { PostcardView } from '../components/PostcardView';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { styles } from '../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { useDialog } from './DialogHost';

/* ── 1. Standalone Postcard Viewer Dialog ────────────────────────────────── */
export function PostcardViewerDialog({
  card,
  state,
  onClose,
}: {
  card: PostcardData;
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const dialog = useDialog();
  const isPinned = state.gachaState.showoffPostcardIds.includes(card.id);
  const isOwned = state.receivedPostcards.some(p => p.id === card.id);

  return (
    <AppDialog
      icon={card.isSouvenir ? '⭐' : '✉️'}
      title={card.isSouvenir ? (isZh ? '5♥ 專屬紀念明信片' : '5♥ Souvenir') : card.fromDisplayName}
      onClose={onClose}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <View style={[styles.rowBetween, { gap: 8 }]}>
            {isOwned && (
              <TouchableOpacity
                style={[styles.outlineBtn, { flex: 1 }]}
                onPress={() => {
                  PawPartyBridge.toggleShowoffPostcard(card.id);
                  notify.toast(
                    isPinned
                      ? (isZh ? '📌 已取消展示' : '📌 Removed from Showoff')
                      : (isZh ? '📌 已設為派對展示！' : '📌 Pinned to Party Showoff!'),
                  );
                }}
              >
                <Text style={styles.outlineBtnText}>
                  {isPinned ? (isZh ? '📌 取消展示' : '📌 Unpin') : (isZh ? '📌 設為展示' : '📌 Showoff')}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.primaryBtn, { flex: 1 }]}
              onPress={() => PawPartyBridge.savePostcardToGallery(card.id)}
            >
              <Text style={styles.primaryBtnText}>💾 {isZh ? '存到相簿' : 'Save'}</Text>
            </TouchableOpacity>
          </View>
          {isOwned && !card.isSouvenir && (
            <TouchableOpacity
              style={[styles.outlineBtn, { borderColor: '#F3C5C5' }]}
              onPress={() =>
                dialog.openDialog({
                  id: `delete_postcard_${card.id}`,
                  render: closeConfirm => (
                    <ConfirmDialog
                      icon="🗑️"
                      title={isZh ? '刪除這張明信片？' : 'Delete this postcard?'}
                      message={isZh ? '刪除後將無法復原喔！' : 'This action cannot be undone.'}
                      cancelLabel={isZh ? '取消' : 'Cancel'}
                      confirmLabel={isZh ? '確認刪除' : 'Delete'}
                      destructive
                      onConfirm={() => {
                        PawPartyBridge.deletePostcard(card.id);
                        onClose();
                      }}
                      onClose={closeConfirm}
                    />
                  ),
                })
              }
            >
              <Text style={[styles.outlineBtnText, { color: '#C0392B' }]}>
                🗑️ {isZh ? '刪除明信片' : 'Delete Postcard'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      }
    >
      <PostcardView postcard={card} mode="modal" isZh={isZh} />
    </AppDialog>
  );
}

/* ── 2. Standalone Incoming Postcard Delivery Dialog (Stacks on ANY tab!) ── */
export function PostcardDeliveryDialog({
  card,
  state,
  onClose,
}: {
  card: PostcardData;
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();

  return (
    <AppDialog
      icon="📬"
      title={
        card.isSouvenir
          ? (isZh ? '5♥ 專屬紀念明信片送達！' : '5♥ Souvenir Postcard Arrived!')
          : (isZh ? `收到來自 ${card.fromDisplayName} 的明信片！` : `Postcard from ${card.fromDisplayName}!`)
      }
      dismissible={false}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              PawPartyBridge.acceptDeliveringPostcard();
              notify.toast(isZh ? '💖 已收下明信片！' : '💖 Postcard saved to your album!');
              onClose();
            }}
          >
            <Text style={styles.primaryBtnText}>💖 {isZh ? '收下明信片' : 'Accept Postcard'}</Text>
          </TouchableOpacity>
          {!card.isSouvenir && (
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => {
                PawPartyBridge.declineDeliveringPostcard();
                notify.toast(isZh ? '已婉拒並退回明信片' : 'Postcard declined', 'info');
                onClose();
              }}
            >
              <Text style={styles.outlineBtnText}>{isZh ? '婉拒退回' : 'Decline'}</Text>
            </TouchableOpacity>
          )}
        </View>
      }
    >
      <View style={[styles.rowCenter, { marginBottom: 8 }]}>
        <PetSprite
          avatarType="preset"
          avatarId={card.messengerSkinId}
          frame1Url={card.messengerFrame1Url}
          frame2Url={card.messengerFrame2Url}
          size={48}
          animate
        />
        <Text style={{ fontSize: 22, marginLeft: 8 }}>💨 ✉️</Text>
      </View>
      <PostcardView postcard={card} mode="modal" isZh={isZh} />
    </AppDialog>
  );
}

/* ── 3. Standalone Send Photo Postcard Composer Dialog ───────────────────── */
export function PostcardComposerDialog({
  state,
  allUnlockedSkins,
  onClose,
}: {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const players = state.roomCurrent?.players ?? [];
  const roomFriends = players.filter(p => p.userId !== state.profile.userId);
  const candidates = roomFriends.length > 0 ? roomFriends : players;

  const messengerCandidates = [
    ...allUnlockedSkins
      .filter(s => s.id !== state.profile.avatarId)
      .map(s => ({ id: s.id, label: isZh ? s.nameZh : s.nameEn, frame1Url: s.frame1Url, frame2Url: s.frame2Url })),
    ...state.starterPresets
      .filter(s => s.id !== state.profile.avatarId)
      .map(s => ({ id: s.id, label: s.label, frame1Url: null, frame2Url: null })),
  ];

  const [targetUid, setTargetUid] = useState(candidates[0]?.userId ?? '');
  const [messengerId, setMessengerId] = useState(messengerCandidates[0]?.id ?? 'shiba');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [cropTransform, setCropTransform] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const [message, setMessage] = useState('');
  const [waitingPhase, setWaitingPhase] = useState<'idle' | 'pending' | 'sending'>('idle');

  const selectedMessenger = messengerCandidates.find(m => m.id === messengerId) ?? messengerCandidates[0];
  const selectedTarget = players.find(p => p.userId === targetUid);

  // 2-phase close: wait until native enters isSendingPostcard=true, then close on clean finish
  useEffect(() => {
    if (waitingPhase === 'idle') return;
    if (waitingPhase === 'pending') {
      if (state.isSendingPostcard) {
        setWaitingPhase('sending');
      } else if (state.errorMessage) {
        setWaitingPhase('idle');
      }
      return;
    }
    if (waitingPhase === 'sending' && !state.isSendingPostcard) {
      setWaitingPhase('idle');
      if (!state.errorMessage) {
        notify.toast(isZh ? '✈️ 明信片已寄出！' : '✈️ Postcard sent!');
        onClose();
      }
    }
  }, [waitingPhase, state.isSendingPostcard, state.errorMessage]);

  const frameThemeId = state.gachaSeason.titleEn.toLowerCase().includes('corner')
    ? 'corner'
    : state.gachaSeason.titleEn.toLowerCase().includes('santa')
      ? 'santa'
      : 'pusheen';

  const canSend = !!photoBase64 && !!selectedTarget && !state.isSendingPostcard && waitingPhase === 'idle';

  return (
    <AppDialog
      icon="✉️"
      title={isZh ? '製作並寄送明信片' : 'Create & Send Postcard'}
      subtitle={isZh ? '自由縮放移動照片，合成當期邊框與信差寵物' : 'Pan & zoom photo, baked with banner frame & messenger pet'}
      scrollEnabled={!isDraggingCrop}
      onClose={onClose}
      footer={
        <TouchableOpacity
          disabled={!canSend}
          style={[styles.primaryBtn, !canSend && styles.disabledBtn]}
          onPress={() => {
            if (!photoBase64 || !selectedTarget) return;
            PawPartyBridge.clearMessages();
            setWaitingPhase('pending');
            PawPartyBridge.sendPostcard({
              toUserId: selectedTarget.userId,
              toDisplayName: selectedTarget.displayName,
              messengerSkinId: selectedMessenger?.id ?? 'shiba',
              photoBase64,
              message,
              cropScale: cropTransform.zoom,
              cropPanX: cropTransform.panX,
              cropPanY: cropTransform.panY,
            });
          }}
        >
          <Text style={styles.primaryBtnText}>
            {state.isSendingPostcard || waitingPhase !== 'idle'
              ? (isZh ? '合成寄出中...' : 'Baking & Sending...')
              : (isZh ? '✉️ 合成並寄出' : '✉️ Bake & Send')}
          </Text>
        </TouchableOpacity>
      }
    >
      <Text style={[styles.fieldLabel, { marginTop: 0 }]}>{isZh ? '收件人' : 'Recipient'}</Text>
      {candidates.length === 0 ? (
        <Text style={styles.errorText}>{isZh ? '目前房間無可寄送成員' : 'No room players available'}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
          {candidates.map(pl => (
            <TouchableOpacity
              key={pl.userId}
              style={[styles.actionPill, { marginRight: 6 }, targetUid === pl.userId && styles.actionPillDone]}
              onPress={() => setTargetUid(pl.userId)}
            >
              <Text style={[styles.actionPillText, targetUid === pl.userId && styles.actionPillTextDone]}>
                {pl.displayName}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Text style={styles.fieldLabel}>{isZh ? '選擇信差寵物' : 'Messenger Pet'}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
        {messengerCandidates.map(m => {
          const sel = (selectedMessenger?.id ?? '') === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              style={[styles.messengerChip, sel && styles.petTileActive]}
              onPress={() => setMessengerId(m.id)}
            >
              <PetSprite avatarType="preset" avatarId={m.id} frame1Url={m.frame1Url} frame2Url={m.frame2Url} size={34} animate={sel} />
              <Text style={styles.tileLabel} numberOfLines={1}>{m.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity
        style={[styles.outlineBtn, { width: '100%', marginTop: 10 }]}
        onPress={async () => {
          if (state.nativeVersionCode < 70) {
            notify.toast(isZh ? '需要新版主體 v4.4+ 才能選圖' : 'Requires App Shell v4.4+', 'warning');
            return;
          }
          const b64 = await PawPartyBridge.pickPostcardPhoto();
          if (b64) {
            setPhotoBase64(b64);
            setCropTransform({ zoom: 1, panX: 0, panY: 0 });
          }
        }}
      >
        <Text style={styles.outlineBtnText}>
          {photoBase64 ? (isZh ? '🖼️ 已選照片（點擊更換）' : '🖼️ Photo Selected (Tap to Change)') : (isZh ? '📷 從相簿選擇照片' : '📷 Pick Photo from Album')}
        </Text>
      </TouchableOpacity>

      {photoBase64 && (
        <PostcardPhotoCropper
          photoBase64={photoBase64}
          frameThemeId={frameThemeId}
          messengerSkinId={selectedMessenger?.id ?? 'shiba'}
          messengerFrame1Url={selectedMessenger?.frame1Url ?? null}
          messengerFrame2Url={selectedMessenger?.frame2Url ?? null}
          senderName={state.profile.displayName || 'Me'}
          message={message}
          zoom={cropTransform.zoom}
          panX={cropTransform.panX}
          panY={cropTransform.panY}
          isZh={isZh}
          onChangeTransform={setCropTransform}
          onGestureActiveChange={setIsDraggingCrop}
        />
      )}

      <TextInput
        style={[styles.input, { width: '100%', marginTop: 8 }]}
        value={message}
        onChangeText={setMessage}
        placeholder={isZh ? '寫一句悄悄話（選填）...' : 'Write a short note (optional)...'}
        maxLength={100}
      />

      {!!state.errorMessage && <Text style={styles.errorText}>⚠️ {state.errorMessage}</Text>}
    </AppDialog>
  );
}

/* ── 4. Standalone Moments Composer Dialog ───────────────────────────────── */
export function MomentComposerDialog({
  state,
  combinedPostcards,
  onClose,
}: {
  state: PawPartyState;
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const [text, setText] = useState('');
  const [attachCardId, setAttachCardId] = useState<string | null>(null);

  const canPost = !state.isPostingBulletin && (text.trim().length > 0 || !!attachCardId);

  return (
    <AppDialog
      icon="✏️"
      title={isZh ? '發佈朋友圈' : 'New Moment'}
      onClose={onClose}
      footer={
        <TouchableOpacity
          disabled={!canPost}
          style={[styles.primaryBtn, !canPost && styles.disabledBtn]}
          onPress={async () => {
            const ok = await PawPartyBridge.postBulletin(text, attachCardId);
            if (ok) {
              notify.toast(isZh ? '📢 動態已發佈！' : '📢 Moment posted!');
              onClose();
            }
          }}
        >
          <Text style={styles.primaryBtnText}>
            {state.isPostingBulletin ? '...' : (isZh ? '發佈 📢' : 'Post 📢')}
          </Text>
        </TouchableOpacity>
      }
    >
      <TextInput
        style={[styles.input, { width: '100%', height: 84, textAlignVertical: 'top' }]}
        multiline
        value={text}
        onChangeText={setText}
        placeholder={isZh ? '分享今天散步的心情吧...' : "What's on your walk today?"}
        maxLength={280}
      />
      {combinedPostcards.length > 0 && (
        <View style={{ width: '100%', marginTop: 10 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
            🖼️ {isZh ? '附加明信片（選填）' : 'Attach Postcard (Optional)'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
            {combinedPostcards.slice(0, 12).map(({ card: pc }) => {
              const sel = attachCardId === pc.id;
              return (
                <TouchableOpacity
                  key={pc.id}
                  style={[styles.attachThumb, sel && styles.petTileActive]}
                  onPress={() => setAttachCardId(sel ? null : pc.id)}
                >
                  <PostcardView postcard={pc} mode="mini" isZh={isZh} />
                  <Text style={[styles.rawStepsText, { marginTop: 2 }]} numberOfLines={1}>
                    {pc.isSouvenir ? '5♥' : pc.fromDisplayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}
      {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
    </AppDialog>
  );
}
