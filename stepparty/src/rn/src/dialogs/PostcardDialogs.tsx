import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { PostcardPhotoCropper } from '../components/PostcardPhotoCropper';
import { PostcardView } from '../components/PostcardView';
import { petDisplayName, t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { PostcardService } from '../services/postcardService';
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
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const dialog = useDialog();
  const isPinned = state.gachaState.showoffPostcardIds.includes(card.id);
  const isOwned = state.receivedPostcards.some(p => p.id === card.id);
  const friendCandidates = (state.roomCurrent?.players ?? []).filter(
    p => p.userId !== state.profile.userId,
  );
  const [showSendPicker, setShowSendPicker] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(
    friendCandidates[0]?.userId ?? null,
  );
  const [sending, setSending] = useState(false);

  const selectedFriend = friendCandidates.find(c => c.userId === selectedUid) ?? null;

  const handleDirectSend = async () => {
    if (sending || !selectedFriend) return;
    setSending(true);
    try {
      const res = await PostcardService.sendPhysicalCard(state, card, {
        userId: selectedFriend.userId,
        displayName: selectedFriend.displayName,
      });
      if (res.ok) {
        const label = res.recipientName || selectedFriend.displayName;
        notify.toast(
          t3(
            lang,
            `✉️ Postcard mailed to ${label}!`,
            `✉️ 明信片已寄給 ${label}！`,
            `✉️ ${label}님께 엽서를 보냈어요!`,
          ),
          'success',
        );
        onClose();
      } else if (res.error === 'offline') {
        notify.toast(
          t3(lang, '📡 Offline — connect to send postcards', '📡 離線中，恢復連線後即可寄出', '📡 오프라인 — 온라인 시 전송할 수 있어요'),
          'info',
        );
      } else {
        notify.toast(
          t3(lang, '⚠️ Could not send this postcard', '⚠️ 無法寄出這張明信片，請稍後再試', '⚠️ 엽서를 보낼 수 없었어요'),
          'error',
        );
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AppDialog
      icon={card.isSouvenir ? '⭐' : '✉️'}
      title={card.isSouvenir ? t3(lang, '5♥ Souvenir', '5♥ 專屬紀念明信片', '5♥ 기념 엽서') : card.fromDisplayName}
      onClose={onClose}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          {showSendPicker ? (
            <View style={[styles.rowBetween, { gap: 8 }]}>
              <TouchableOpacity
                disabled={sending}
                style={[styles.outlineBtn, { flex: 1 }]}
                onPress={() => setShowSendPicker(false)}
              >
                <Text style={styles.outlineBtnText}>{t3(lang, 'Back', '返回', '뒤로')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={sending || !selectedFriend}
                style={[
                  styles.primaryBtn,
                  { flex: 2 },
                  (sending || !selectedFriend) && styles.disabledBtn,
                ]}
                onPress={handleDirectSend}
              >
                <Text style={styles.primaryBtnText}>
                  {sending
                    ? t3(lang, 'Sending...', '寄送中...', '전송 중...')
                    : selectedFriend
                      ? t3(
                          lang,
                          `✉️ Mail to ${selectedFriend.displayName}`,
                          `✉️ 寄給 ${selectedFriend.displayName}`,
                          `✉️ ${selectedFriend.displayName}에게 보내기`,
                        )
                      : t3(lang, '✉️ Mail Postcard', '✉️ 寄出明信片', '✉️ 엽서 보내기')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {isOwned && (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    if (friendCandidates.length === 0) {
                      notify.toast(
                        t3(lang, 'No other members in your room yet', '房間裡還沒有其他好友喔', '방에 다른 친구가 아직 없어요'),
                        'info',
                      );
                      return;
                    }
                    if (!selectedUid && friendCandidates[0]) {
                      setSelectedUid(friendCandidates[0].userId);
                    }
                    setShowSendPicker(true);
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    ✉️ {t3(lang, 'Send to Friend', '寄給好友', '친구에게 보내기')}
                  </Text>
                </TouchableOpacity>
              )}
              <View style={[styles.rowBetween, { gap: 8 }]}>
                {isOwned && (
                  <TouchableOpacity
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => {
                      PawPartyBridge.toggleShowoffPostcard(card.id);
                      notify.toast(
                        isPinned
                          ? t3(lang, '📌 Removed from Showoff', '📌 已取消展示', '📌 전시 해제됨')
                          : t3(lang, '📌 Pinned to Party Showoff (up to 5)!', '📌 已設為派對展示（最多 5 張）！', '📌 파티 전시에 고정 (최대 5장)!'),
                      );
                    }}
                  >
                    <Text style={styles.outlineBtnText}>
                      {isPinned
                        ? t3(lang, '📌 Unpin', '📌 取消展示', '📌 고정 해제')
                        : t3(lang, '📌 Pin (5 max)', '📌 設為展示', '📌 전시 고정')}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.outlineBtn, { flex: 1 }]}
                  onPress={() => PawPartyBridge.savePostcardToGallery(card.id)}
                >
                  <Text style={styles.outlineBtnText}>💾 {t3(lang, 'Save', '存到相簿', '저장')}</Text>
                </TouchableOpacity>
              </View>
              {isOwned && (
                <TouchableOpacity
                  style={[styles.outlineBtn, { borderColor: '#F3C5C5' }]}
                  onPress={() =>
                    dialog.openDialog({
                      id: `delete_postcard_${card.id}`,
                      render: closeConfirm => (
                        <ConfirmDialog
                          icon="🗑️"
                          title={t3(lang, 'Delete this postcard?', '刪除這張明信片？', '이 엽서를 삭제할까요?')}
                          message={t3(lang, 'This action cannot be undone.', '刪除後將無法復原喔！', '삭제 후에는 복구할 수 없습니다.')}
                          cancelLabel={t3(lang, 'Cancel', '取消', '취소')}
                          confirmLabel={t3(lang, 'Delete', '確認刪除', '삭제')}
                          destructive
                          onConfirm={() => {
                            PostcardService.consumeOwnedPostcard(state, card)
                              .then(ok => {
                                if (ok) {
                                  onClose();
                                } else {
                                  notify.toast(
                                    t3(
                                      lang,
                                      '⚠️ Could not delete 5♥ postcard while offline. Try again when online.',
                                      '⚠️ 離線時無法刪除 5♥ 紀念明信片，請連線後再試。',
                                      '⚠️ 오프라인에서는 5♥ 기념 엽서를 삭제할 수 없어요. 온라인에서 다시 시도해 주세요.',
                                    ),
                                    'error',
                                  );
                                }
                              })
                              .catch(() => {});
                          }}
                          onClose={closeConfirm}
                        />
                      ),
                    })
                  }
                >
                  <Text style={[styles.outlineBtnText, { color: '#C0392B' }]}>
                    🗑️ {t3(lang, 'Delete Postcard', '刪除明信片', '엽서 삭제')}
                  </Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      }
    >
      <PostcardView postcard={card} mode="modal" isZh={isZh} />
      {showSendPicker && (
        <View style={{ width: '100%', marginTop: 12 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
            {t3(lang, 'Choose 1 Recipient', '選擇 1 位收件好友', '받는 친구 1명 선택')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
            {friendCandidates.map(pl => {
              const checked = selectedUid === pl.userId;
              return (
                <TouchableOpacity
                  key={pl.userId}
                  style={[styles.actionPill, { marginRight: 6 }, checked && styles.actionPillDone]}
                  onPress={() => setSelectedUid(pl.userId)}
                >
                  <Text style={[styles.actionPillText, checked && styles.actionPillTextDone]}>
                    {checked ? '✓ ' : ''}
                    {pl.displayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <Text style={[styles.mutedText, { marginTop: 8 }]}>
            {card.isSouvenir
              ? t3(
                  lang,
                  '⭐ Physical 5♥ souvenir: once mailed, your friend owns this card and it leaves your inventory.',
                  '⭐ 實體 5♥ 紀念卡：寄出後將轉交給好友收藏，並從你的明信片庫移除。',
                  '⭐ 실물 5♥ 기념 엽서: 보내면 친구가 소유하게 되며 내 보관함에서 사라져요.',
                )
              : t3(
                  lang,
                  '📮 Like a physical card: once mailed, your friend owns it and it leaves your inventory.',
                  '📮 如同實體明信片：寄出後將交給好友收藏，並從你的明信片庫移除。',
                  '📮 실물 엽서처럼 보내면 친구에게 전달되고 내 보관함에서 사라져요.',
                )}
          </Text>
        </View>
      )}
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
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();

  return (
    <AppDialog
      icon="📬"
      title={
        card.isSouvenir
          ? t3(lang, '5♥ Souvenir Postcard Arrived!', '5♥ 專屬紀念明信片送達！', '5♥ 기념 엽서가 도착했어요!')
          : t3(lang, `Postcard from ${card.fromDisplayName}!`, `收到來自 ${card.fromDisplayName} 的明信片！`, `${card.fromDisplayName}님의 엽서가 도착했어요!`)
      }
      dismissible={false}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              PawPartyBridge.acceptDeliveringPostcard();
              notify.toast(t3(lang, '💖 Postcard saved to your album!', '💖 已收下明信片！', '💖 엽서를 앨범에 저장했어요!'));
              onClose();
            }}
          >
            <Text style={styles.primaryBtnText}>💖 {t3(lang, 'Accept Postcard', '收下明信片', '엽서 받기')}</Text>
          </TouchableOpacity>
          {!card.isSouvenir && (
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => {
                PawPartyBridge.declineDeliveringPostcard();
                notify.toast(t3(lang, 'Postcard declined', '已婉拒並退回明信片', '엽서를 거절했어요'), 'info');
                onClose();
              }}
            >
              <Text style={styles.outlineBtnText}>{t3(lang, 'Decline', '婉拒退回', '거절')}</Text>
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

/* ── 3. Shared Physical Postcard Creator Dialog (Reused in Postcards & Chat!) */
export function PostcardComposerDialog({
  state,
  allUnlockedSkins,
  mode = 'inventory',
  onMomentPostcardCreated,
  onClose,
}: {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  mode?: 'inventory' | 'moment';
  onMomentPostcardCreated?: (postcardId: string) => void;
  onClose: () => void;
}) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();

  const walkingIds = state.profile.equippedPetIds ?? (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
  const rawMessengers = [
    ...allUnlockedSkins
      .filter(s => !walkingIds.includes(s.id))
      .map(s => ({ id: s.id, label: petDisplayName(lang, s), frame1Url: s.frame1Url, frame2Url: s.frame2Url })),
    ...state.starterPresets
      .filter(s => !walkingIds.includes(s.id))
      .map(s => ({
        id: s.id,
        label: lang === 'ko' ? (s.labelKo || petDisplayName('ko', { id: s.id, nameEn: s.labelEn || s.label, nameZh: s.label })) : lang === 'en' ? (s.labelEn || s.label) : s.label,
        frame1Url: null,
        frame2Url: null,
      })),
  ];
  const messengerCandidates =
    rawMessengers.length > 0
      ? rawMessengers
      : state.starterPresets.map(s => ({
          id: s.id,
          label: lang === 'ko' ? (s.labelKo || petDisplayName('ko', { id: s.id, nameEn: s.labelEn || s.label, nameZh: s.label })) : lang === 'en' ? (s.labelEn || s.label) : s.label,
          frame1Url: null,
          frame2Url: null,
        }));

  const [messengerId, setMessengerId] = useState(messengerCandidates[0]?.id ?? 'shiba');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [cropTransform, setCropTransform] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const selectedMessenger = messengerCandidates.find(m => m.id === messengerId) ?? messengerCandidates[0];

  const frameThemeId = state.gachaSeason.titleEn.toLowerCase().includes('corner')
    ? 'corner'
    : state.gachaSeason.titleEn.toLowerCase().includes('santa')
      ? 'santa'
      : 'pusheen';

  const canSubmit = !!photoBase64 && !creating;

  return (
    <AppDialog
      icon="🖼️"
      title={t3(lang, 'Create Postcard', '製作明信片', '엽서 만들기')}
      subtitle={t3(
        lang,
        'Pan & zoom photo, write your message, and bake with banner frame & pet',
        '自由縮放照片、寫上文字，合成專屬實體明信片',
        '사진을 조절하고 메시지를 적어 나만의 엽서를 만들어 보세요',
      )}
      scrollEnabled={!isDraggingCrop}
      onClose={onClose}
      footer={
        <TouchableOpacity
          disabled={!canSubmit}
          style={[styles.primaryBtn, !canSubmit && styles.disabledBtn]}
          onPress={async () => {
            if (!photoBase64 || creating) return;
            setCreating(true);
            try {
              const newId = await PawPartyBridge.createMomentPostcard({
                messengerSkinId: selectedMessenger?.id ?? 'shiba',
                photoBase64,
                message,
                cropScale: cropTransform.zoom,
                cropPanX: cropTransform.panX,
                cropPanY: cropTransform.panY,
              });
              if (newId) {
                PawPartyBridge.loadPostcards();
                onMomentPostcardCreated?.(newId);
                notify.toast(
                  mode === 'moment'
                    ? t3(lang, '🖼️ Postcard created & attached!', '🖼️ 明信片已製作並附加！', '🖼️ 엽서가 만들어져 첨부되었어요!')
                    : t3(lang, '🖼️ Postcard created! Tap it anytime to mail to a friend.', '🖼️ 明信片已製作完成！點擊即可寄給好友。', '🖼️ 엽서 완성! 탭해서 친구에게 보낼 수 있어요.'),
                );
                onClose();
              } else {
                notify.toast(t3(lang, 'Failed to create postcard', '製作明信片失敗', '엽서 생성 실패'), 'error');
              }
            } finally {
              setCreating(false);
            }
          }}
        >
          <Text style={styles.primaryBtnText}>
            {creating
              ? t3(lang, 'Baking Postcard...', '合成明信片中...', '엽서 만드는 중...')
              : mode === 'moment'
                ? t3(lang, '🖼️ Create & Attach', '🖼️ 製作並附加', '🖼️ 만들고 첨부하기')
                : t3(lang, '✨ Create Postcard', '✨ 製作明信片', '✨ 엽서 만들기')}
          </Text>
        </TouchableOpacity>
      }
    >

      <Text style={styles.fieldLabel}>{t3(lang, 'Messenger Pet', '選擇信差寵物', '메신저 펫')}</Text>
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
            notify.toast(t3(lang, 'Requires App Shell v4.4+', '需要新版主體 v4.4+ 才能選圖', '앱 셸 v4.4+ 필요'), 'warning');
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
          {photoBase64
            ? t3(lang, '🖼️ Photo Selected (Tap to Change)', '🖼️ 已選照片（點擊更換）', '🖼️ 사진 선택됨 (변경하려면 탭)')
            : t3(lang, '📷 Pick Photo from Album', '📷 從相簿選擇照片', '📷 앨범에서 사진 선택')}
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
        placeholder={t3(lang, 'Write a short note (optional)...', '寫一句悄悄話（選填）...', '짧은 메모를 남겨보세요 (선택)...')}
        maxLength={100}
      />

      {!!state.errorMessage && <Text style={styles.errorText}>⚠️ {state.errorMessage}</Text>}
    </AppDialog>
  );
}

/* ── 4. Standalone Moments Composer Dialog (with On-the-Fly Postcard Creation!) */
export function MomentComposerDialog({
  state,
  allUnlockedSkins,
  combinedPostcards,
  onClose,
}: {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
  onClose: () => void;
}) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const dialog = useDialog();
  const [text, setText] = useState('');
  const [attachCardId, setAttachCardId] = useState<string | null>(null);

  const canPost = !state.isPostingBulletin && (text.trim().length > 0 || !!attachCardId);

  return (
    <AppDialog
      icon="✏️"
      title={t3(lang, 'New Moment', '發佈朋友圈', '새 모먼트 작성')}
      onClose={onClose}
      footer={
        <TouchableOpacity
          disabled={!canPost}
          style={[styles.primaryBtn, !canPost && styles.disabledBtn]}
          onPress={async () => {
            const ok = await PawPartyBridge.postBulletin(text, attachCardId);
            if (ok) {
              notify.toast(t3(lang, '📢 Moment posted!', '📢 動態已發佈！', '📢 모먼트가 게시되었어요!'));
              onClose();
            }
          }}
        >
          <Text style={styles.primaryBtnText}>
            {state.isPostingBulletin ? '...' : t3(lang, 'Post 📢', '發佈 📢', '게시 📢')}
          </Text>
        </TouchableOpacity>
      }
    >
      <TextInput
        style={[styles.input, { width: '100%', height: 84, textAlignVertical: 'top' }]}
        multiline
        value={text}
        onChangeText={setText}
        placeholder={t3(lang, "What's on your walk today?", '分享今天散步的心情吧...', '오늘 산책 이야기를 나눠보세요...')}
        maxLength={280}
      />

      <View style={[styles.rowBetween, { width: '100%', marginTop: 10 }]}>
        <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
          🖼️ {t3(lang, 'Attach Postcard (Optional)', '附加明信片（選填）', '엽서 첨부 (선택)')}
        </Text>
        <TouchableOpacity
          style={styles.actionPill}
          onPress={() =>
            dialog.openDialog({
              id: 'moment_new_postcard',
              render: (closeCreator, live) => (
                <PostcardComposerDialog
                  state={live ?? state}
                  allUnlockedSkins={allUnlockedSkins}
                  mode="moment"
                  onMomentPostcardCreated={newId => setAttachCardId(newId)}
                  onClose={closeCreator}
                />
              ),
            })
          }
        >
          <Text style={styles.actionPillText}>
            ➕ {t3(lang, 'Create New', '現做一張', '새로 만들기')}
          </Text>
        </TouchableOpacity>
      </View>

      {combinedPostcards.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%', marginTop: 6 }}>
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
      )}
      {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
    </AppDialog>
  );
}
