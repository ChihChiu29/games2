import React from 'react';
import { createRoot } from 'react-dom/client';
import { NativeModules, Image } from 'react-native';
import { createMockState } from './mockBridge';

// Patch Android drawable URIs (`ic_char_*`) to `/drawables/ic_char_*.png` for Linux browser preview
const OrigImage = Image as any;
const origRender = OrigImage.render;
if (origRender) {
  OrigImage.render = function patchedRender(props: any, ref: any) {
    const src = props?.source;
    if (src && typeof src === 'object' && typeof src.uri === 'string' && src.uri.startsWith('ic_char_')) {
      return origRender.call(this, { ...props, source: { ...src, uri: `/drawables/${src.uri}.png` } }, ref);
    }
    return origRender.call(this, props, ref);
  };
}

let mockState = createMockState();
const listeners = new Set<(raw: string) => void>();
const emit = () => {
  const s = JSON.stringify(mockState);
  listeners.forEach(fn => fn(s));
};

// Mock NativeModules.PawPartyNative for Linux browser preview
(NativeModules as any).PawPartyNative = {
  addListener: () => {},
  removeListeners: () => {},
  markBootHealthy: () => {},
  getStateJson: async () => JSON.stringify(mockState),
  checkOtaAvailable: async () => JSON.stringify({ updated: false, version: '1.18', changelogEn: '', changelogZh: '', message: 'Up to date (v1.18)' }),
  checkOtaUpdate: async () => JSON.stringify({ updated: false, version: '1.18', changelogEn: '', changelogZh: '', message: 'Up to date (v1.18)' }),
  reloadApp: () => {},
  toggleLanguage: () => {
    mockState = { ...mockState, language: mockState.language === 'zh' ? 'en' : 'zh' };
    emit();
  },
  toggleBgm: () => {
    mockState = { ...mockState, bgmEnabled: !mockState.bgmEnabled };
    emit();
  },
  clearMessages: () => {},
  syncSteps: () => {},
  requestHealthConnect: () => {},
  loadGachaData: () => {},
  drawGacha: () => {},
  dismissGachaResult: () => {},
  pokePet: (skinId: string) => {
    const cur = mockState.gachaState.petHearts[skinId] ?? { hearts: 0, boostPercent: 0, rarity: 'common' };
    mockState = {
      ...mockState,
      gachaState: {
        ...mockState.gachaState,
        petHearts: { ...mockState.gachaState.petHearts, [skinId]: { ...cur, hearts: Math.min(5, cur.hearts + 0.02) } },
      },
    };
    emit();
  },
  feedPet: () => {},
  giftSnack: () => {},
  equipAvatar: () => {},
  cheerFriend: (uid: string) => {
    mockState = { ...mockState, cheeredTodayIds: [...mockState.cheeredTodayIds, uid] };
    emit();
  },
  dismissSocialInbox: () => {},
  dismissForageDrops: () => {},
  voteToKick: () => {},
  dismissKickedNotice: () => {},
  loadPostcards: () => {},
  acceptDeliveringPostcard: () => {},
  declineDeliveringPostcard: () => {},
  toggleShowoffPostcard: () => {},
  deletePostcard: () => {},
  savePostcardToGallery: () => {},
  postBulletin: async () => true,
  toggleBulletinLike: () => {},
  toggleBulletinReaction: () => {},
  addBulletinComment: () => {},
  deleteBulletinComment: () => {},
  dismissWeeklyRecap: () => {},
  deleteBulletinPost: () => {},
  loadRoomHistory: () => {},
  loadDailyHistory: () => {},
  completeOnboarding: () => {},
  updateProfile: () => {},
  checkNativeApkUpdate: () => {},
  installNativeApkUpdate: () => {},
  pickPostcardPhoto: async () => null,
  sendPostcard: () => {},
};

// Patch NativeEventEmitter to hook into our mock emitter (react-native-web exports a minimal stub)
import * as RN from 'react-native';
if ((RN as any).NativeEventEmitter?.prototype) {
  (RN as any).NativeEventEmitter.prototype.addListener = function (_event: string, cb: any) {
    listeners.add(cb);
    return { remove: () => listeners.delete(cb) };
  };
}

// Import App AFTER NativeModules.PawPartyNative is installed so nativeBridge.ts sees it!
import('../src/App').then(({ default: App }) => {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(<App />);
  }
});
