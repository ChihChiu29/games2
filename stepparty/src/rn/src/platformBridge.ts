import { NativeEventEmitter, NativeModules } from 'react-native';

const Native = NativeModules.PawPartyNative;
const Emitter = Native ? new NativeEventEmitter(Native) : null;

function requireNativeMethod(method: string): (...args: any[]) => any {
  const fn = Native?.[method];
  if (typeof fn !== 'function') {
    throw new Error(`PawPartyNative.${method} is unavailable on this APK shell`);
  }
  return fn.bind(Native);
}

export interface FsWhereClause {
  field: string;
  op: '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
  value: unknown;
}

export interface FsOrderByClause {
  field: string;
  dir?: 'asc' | 'desc';
}

export interface FsQueryOptions {
  where?: FsWhereClause[];
  orderBy?: FsOrderByClause[];
  limit?: number;
}

export interface FsDocResult<T = Record<string, unknown>> {
  exists: boolean;
  id: string;
  data: T | null;
}

export interface FsQueryDoc<T = Record<string, unknown>> {
  id: string;
  data: T;
}

export type FsAtomicOp =
  | { op: 'arrayAppendCapped'; field: string; item: unknown; max?: number }
  | { op: 'arrayFilterOut'; field: string; match: Record<string, unknown> }
  | {
      op: 'mapArrayToggle';
      field: string;
      key: string;
      value: string;
      pruneEmpty?: boolean;
      mirrorArrayField?: string;
    }
  | { op: 'setField'; field: string; value: unknown };

export interface FsAtomicResult<T = Record<string, unknown>> {
  applied: boolean;
  data: T | null;
}

export interface PushTarget {
  uid: string;
  eventId: string;
}

export interface PushSendPayload {
  roomId: string;
  targets: PushTarget[];
  type: string;
  fromName: string;
  preview: string;
  openTarget?: string;
  title?: string;
  body?: string;
}

export interface NotifyChannelOptions {
  id: string;
  name: string;
  description?: string;
  importance?: 'high' | 'default' | 'low' | 'min';
  vibrate?: boolean;
  showBadge?: boolean;
}

export interface NotifyPostOptions {
  channel?: string;
  id?: number;
  dedupKey?: string;
  title: string;
  body: string;
  openTarget?: string;
}

/**
 * Typed OTA client for the stable generic native platform shell (v4.31+ / #95+).
 * Allows OTA JS bundles to read/write/transact Firestore, subscribe to real-time queries,
 * dispatch FCM pushes, post OS notifications, persist local KV prefs, read local
 * steps, and refresh the Home Screen Widget with ZERO APK rebuilds.
 */
export const PlatformBridge = {
  isAvailable(): boolean {
    return (
      typeof Native?.fsGetDoc === 'function' &&
      typeof Native?.fsSetDoc === 'function' &&
      typeof Native?.fsUpdateDoc === 'function' &&
      typeof Native?.fsDeleteDoc === 'function' &&
      typeof Native?.fsAtomicUpdate === 'function' &&
      typeof Native?.pushSend === 'function'
    );
  },

  auth: {
    async getUser(): Promise<{ configured: boolean; uid: string }> {
      const raw: string = await requireNativeMethod('authGetUser')();
      return JSON.parse(raw);
    },
    async getIdToken(forceRefresh = false): Promise<string | null> {
      return (await requireNativeMethod('authGetIdToken')(forceRefresh)) ?? null;
    },
  },

  fs: {
    // Firestore FieldValue / Timestamp JSON sentinels understood by GenericPlatformBridge.kt
    serverTimestamp: () => ({ __ts: 'server' }),
    timestampMs: (epochMs: number) => ({ __ts_ms: Math.floor(epochMs) }),
    deleteField: () => ({ __del: true }),
    increment: (delta: number) => ({ __inc: delta }),
    arrayUnion: (...items: unknown[]) => ({ __union: items }),
    arrayRemove: (...items: unknown[]) => ({ __remove: items }),

    async getDoc<T = Record<string, unknown>>(path: string): Promise<FsDocResult<T>> {
      const raw: string = await requireNativeMethod('fsGetDoc')(path);
      return JSON.parse(raw);
    },
    async setDoc(path: string, data: Record<string, unknown>, merge = false): Promise<boolean> {
      return Boolean(await requireNativeMethod('fsSetDoc')(path, JSON.stringify(data), merge));
    },
    async updateDoc(path: string, data: Record<string, unknown>): Promise<boolean> {
      return Boolean(await requireNativeMethod('fsUpdateDoc')(path, JSON.stringify(data)));
    },
    async deleteDoc(path: string): Promise<boolean> {
      return Boolean(await requireNativeMethod('fsDeleteDoc')(path));
    },
    async atomicUpdate<T = Record<string, unknown>>(
      path: string,
      ops: FsAtomicOp[],
    ): Promise<FsAtomicResult<T>> {
      const raw: string = await requireNativeMethod('fsAtomicUpdate')(path, JSON.stringify(ops));
      return JSON.parse(raw);
    },
    async query<T = Record<string, unknown>>(
      collectionPath: string,
      options?: FsQueryOptions,
    ): Promise<FsQueryDoc<T>[]> {
      const raw: string = await requireNativeMethod('fsQuery')(
        collectionPath,
        options ? JSON.stringify(options) : null,
      );
      return JSON.parse(raw);
    },
    listen(
      subId: string,
      path: string,
      isCollection: boolean,
      onEvent: (event: Record<string, unknown>) => void,
      options?: FsQueryOptions,
    ): () => void {
      if (!Emitter || typeof Native?.fsListen !== 'function') {
        return () => {};
      }
      const sub = Emitter.addListener('PawPartyFsEvent', (raw: string) => {
        try {
          const parsed = JSON.parse(raw);
          if (parsed?.subId === subId) onEvent(parsed);
        } catch {
          // ignore malformed event
        }
      });
      Native.fsListen(subId, path, isCollection, options ? JSON.stringify(options) : null).catch(
        (err: unknown) => {
          onEvent({ subId, ok: false, error: String((err as Error)?.message || err) });
        },
      );
      return () => {
        sub.remove();
        Native?.fsUnlisten?.(subId);
      };
    },
  },

  push: {
    async send(payload: PushSendPayload): Promise<boolean> {
      if (!payload.roomId || payload.targets.length === 0) return false;
      return Boolean(await requireNativeMethod('pushSend')(JSON.stringify(payload)));
    },
  },

  notify: {
    async createChannel(options: NotifyChannelOptions): Promise<boolean> {
      if (typeof Native?.notifyCreateChannel !== 'function') return false;
      return Boolean(await Native.notifyCreateChannel(JSON.stringify(options)));
    },
    async post(options: NotifyPostOptions): Promise<boolean> {
      return Boolean(await requireNativeMethod('notifyPost')(JSON.stringify(options)));
    },
    cancel(id: number): void {
      Native?.notifyCancel?.(id);
    },
    markSeen(dedupKey: string): void {
      Native?.notifyMarkSeen?.(dedupKey);
    },
    setUnreadBadge(count: number, languageCode?: string, title?: string, body?: string): void {
      if (typeof Native?.notifySetBadge === 'function') {
        Native.notifySetBadge(
          JSON.stringify({ count, languageCode: languageCode ?? 'auto', title, body }),
        ).catch(() => {});
        return;
      }
      Native?.notifySetUnreadBadge?.(count, languageCode ?? 'auto');
    },
    async canPost(channelId?: string): Promise<boolean> {
      if (typeof Native?.notifyCanPostForChannel === 'function') {
        return Boolean(await Native.notifyCanPostForChannel(channelId ?? null));
      }
      if (typeof Native?.notifyCanPost !== 'function') return false;
      return Boolean(await Native.notifyCanPost());
    },
  },

  kv: {
    async get(key: string): Promise<string | null> {
      if (typeof Native?.kvGet !== 'function') return null;
      return (await Native.kvGet(key)) ?? null;
    },
    async set(key: string, value: string): Promise<boolean> {
      if (typeof Native?.kvSet !== 'function') return false;
      return Boolean(await Native.kvSet(key, value));
    },
    async remove(key: string): Promise<boolean> {
      if (typeof Native?.kvRemove !== 'function') return false;
      return Boolean(await Native.kvRemove(key));
    },
    async getAll(prefix?: string): Promise<Record<string, string>> {
      if (typeof Native?.kvGetAll !== 'function') return {};
      const raw: string = await Native.kvGetAll(prefix ?? null);
      return JSON.parse(raw);
    },
  },

  steps: {
    async readRecent(days = 7): Promise<{
      source: string;
      todaySteps: number;
      dailySteps: Record<string, number>;
    }> {
      const raw: string = await requireNativeMethod('stepsReadRecent')(days);
      return JSON.parse(raw);
    },
  },

  widget: {
    async update(payload: {
      displayName?: string;
      roomId?: string;
      todaySteps?: number;
      weeklySteps?: number;
      weeklyScore?: number;
      rank?: number;
      totalPlayers?: number;
      unreadChatCount?: number;
    }): Promise<boolean> {
      if (typeof Native?.widgetUpdate !== 'function') return false;
      return Boolean(await Native.widgetUpdate(JSON.stringify(payload)));
    },
  },

  work: {
    isAvailable(): boolean {
      return typeof Native?.workGetConfig === 'function' && typeof Native?.workConfigure === 'function';
    },
    async getConfig(): Promise<{ enabled: boolean; intervalMinutes: number }> {
      if (typeof Native?.workGetConfig !== 'function') {
        return { enabled: true, intervalMinutes: 15 };
      }
      const raw: string = await Native.workGetConfig();
      return JSON.parse(raw);
    },
    async configure(options: {
      enabled?: boolean;
      intervalMinutes?: number;
    }): Promise<{ enabled: boolean; intervalMinutes: number }> {
      const raw: string = await requireNativeMethod('workConfigure')(JSON.stringify(options));
      return JSON.parse(raw);
    },
  },

  perm: {
    async getStatus(): Promise<{
      notifications: boolean;
      healthConnect: boolean;
      healthBackground: boolean;
      healthBackgroundSupported?: boolean;
      activityRecognition: boolean;
      ignoringBatteryOptimizations: boolean;
    } | null> {
      if (typeof Native?.permGetStatus !== 'function') return null;
      const raw: string = await Native.permGetStatus();
      return JSON.parse(raw);
    },
    async requestHealthBackground(): Promise<boolean> {
      if (typeof Native?.permRequestHealthBackground !== 'function') return false;
      return Boolean(await Native.permRequestHealthBackground());
    },
  },

  system: {
    async openSettings(
      target: 'app' | 'notifications' | 'battery' | 'health_connect',
    ): Promise<boolean> {
      if (typeof Native?.systemOpenSettings !== 'function') return false;
      return Boolean(await Native.systemOpenSettings(target));
    },
    async share(title: string, text: string): Promise<boolean> {
      if (typeof Native?.systemShare !== 'function') return false;
      return Boolean(await Native.systemShare(title, text));
    },
  },

  clipboard: {
    async set(text: string): Promise<boolean> {
      if (typeof Native?.clipboardSet !== 'function') return false;
      return Boolean(await Native.clipboardSet(text));
    },
  },

  haptics: {
    async trigger(style: 'light' | 'medium' | 'heavy' = 'light'): Promise<boolean> {
      if (typeof Native?.hapticFeedback !== 'function') return false;
      return Boolean(await Native.hapticFeedback(style));
    },
  },

  device: {
    async getInfo(): Promise<{
      sdkInt: number;
      manufacturer: string;
      model: string;
      appVersionName: string;
      appVersionCode: number;
      contentVersion: string;
      timezone: string;
      locale: string;
    } | null> {
      if (typeof Native?.deviceGetInfo !== 'function') return null;
      const raw: string = await Native.deviceGetInfo();
      return JSON.parse(raw);
    },
  },

  audio: {
    async setVolume(volume: number): Promise<boolean> {
      if (typeof Native?.audioSetVolume !== 'function' || !Number.isFinite(volume)) return false;
      return Boolean(await Native.audioSetVolume(Math.max(0, Math.min(1, volume))));
    },
  },

  /** Returns true if the native APK shell exposes the v4.35+ generic `platformCall(op, argsJson)` RPC. */
  hasRpc(): boolean {
    return typeof Native?.platformCall === 'function';
  },

  /** Generic RPC dispatcher to thin native SDK/OS primitives (fs.*, auth.config, net.status, diag.logTail, system.setBars, sfx.play, media.saveImage, share.image, clipboard.get). */
  async call<T = Record<string, unknown>>(
    op: string,
    args?: Record<string, unknown>,
  ): Promise<T> {
    const fn = requireNativeMethod('platformCall');
    const raw: string = await fn(op, args ? JSON.stringify(args) : null);
    return JSON.parse(raw) as T;
  },

  /** v4.36+ UI & media helpers (graceful no-op on older APKs). */
  async setSystemBars(opts: {
    statusBarColor?: string;
    navBarColor?: string;
    lightStatusIcons?: boolean;
    lightNavIcons?: boolean;
  }): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('system.setBars', opts as Record<string, unknown>);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  /**
   * v4.37+ whole-window AGSL RuntimeShader post-process effect (Android 13+ / API 33+).
   * Accepts arbitrary AGSL source + float/vec uniforms from OTA JS; graceful no-op on older APKs/OS.
   */
  async setScreenShader(opts: {
    enabled: boolean;
    agsl?: string;
    inputName?: string;
    target?: 'content' | 'decor';
    uniforms?: Record<string, number | number[]>;
  }): Promise<{ ok: boolean; applied: boolean; supported: boolean }> {
    if (!this.hasRpc()) return { ok: false, applied: false, supported: false };
    try {
      const res = await this.call<{ ok?: boolean; applied?: boolean; supported?: boolean }>(
        'screen.setShader',
        opts as unknown as Record<string, unknown>,
      );
      return {
        ok: Boolean(res?.ok),
        applied: Boolean(res?.applied),
        supported: Boolean(res?.supported),
      };
    } catch {
      return { ok: false, applied: false, supported: false };
    }
  },

  async playSfx(
    tone: 'pop' | 'chime' | 'sparkle' | 'fanfare' | 'tap' | 'page' | 'heart' = 'pop',
    volume = 0.35,
  ): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('sfx.play', { tone, volume });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async saveImageToGallery(opts: {
    base64?: string;
    url?: string;
    filename?: string;
    mimeType?: string;
  }): Promise<{ ok: boolean; uri?: string }> {
    if (!this.hasRpc()) return { ok: false };
    try {
      const res = await this.call<{ ok?: boolean; uri?: string }>('media.saveImage', opts as Record<string, unknown>);
      return { ok: Boolean(res?.ok), uri: res?.uri };
    } catch {
      return { ok: false };
    }
  },

  async shareImage(opts: {
    base64?: string;
    url?: string;
    text?: string;
    title?: string;
    mimeType?: string;
  }): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('share.image', opts as Record<string, unknown>);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async getClipboard(): Promise<string> {
    if (!this.hasRpc()) return '';
    try {
      const res = await this.call<{ text?: string }>('clipboard.get');
      return typeof res?.text === 'string' ? res.text : '';
    } catch {
      return '';
    }
  },

  async getNetworkPolicy(): Promise<Record<string, unknown> | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call<Record<string, unknown>>('net.getPolicy');
    } catch {
      return null;
    }
  },

  async setNetworkPolicy(policy: {
    mode?: 'happy_eyeballs' | 'ipv4_first' | 'ipv6_first' | 'ipv4_only' | 'ipv6_only' | 'system';
    hostOverrides?: Record<string, 'happy_eyeballs' | 'ipv4_first' | 'ipv6_first' | 'ipv4_only' | 'ipv6_only' | 'system'>;
    probeTimeoutMs?: number;
    cacheTtlMs?: number;
    fallbackOnProbeFailure?: 'ipv4_first' | 'ipv6_first' | 'system';
    strictFilter?: boolean;
    okHttpConnectTimeoutMs?: number;
    reset?: boolean;
  }): Promise<{ ok: boolean; policy?: Record<string, unknown> }> {
    if (!this.hasRpc()) return { ok: false };
    try {
      const res = await this.call<{ ok?: boolean; policy?: Record<string, unknown> }>(
        'net.setPolicy',
        policy as Record<string, unknown>,
      );
      return { ok: Boolean(res?.ok), policy: res?.policy };
    } catch {
      return { ok: false };
    }
  },

  async clearDnsCache(): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('net.clearDnsCache');
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async getNetworkDiagnostics(): Promise<Record<string, unknown> | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call<Record<string, unknown>>('net.diagnostics');
    } catch {
      return null;
    }
  },

  async clearImageCache(opts?: { scope?: 'all' | 'memory' | 'disk'; url?: string }): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('img.clearCache', (opts ?? {}) as Record<string, unknown>);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async prefetchImages(urls: string[]): Promise<number> {
    if (!this.hasRpc()) return 0;
    try {
      const res = await this.call<{ requested?: number }>('img.prefetch', { urls });
      return typeof res?.requested === 'number' ? res.requested : 0;
    } catch {
      return 0;
    }
  },

  async getImageCacheStats(): Promise<{ fileCount: number; totalBytes: number } | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call<{ fileCount: number; totalBytes: number }>('img.stats');
    } catch {
      return null;
    }
  },

  async getSyncConfig(): Promise<{
    enabled: boolean;
    intervalMinutes: number;
    quietStartHour: number | null;
    quietEndHour: number | null;
  } | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call('sync.getConfig');
    } catch {
      return null;
    }
  },

  async configureSync(opts: {
    enabled?: boolean;
    intervalMinutes?: number;
    quietStartHour?: number | null;
    quietEndHour?: number | null;
  }): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('sync.configure', opts as Record<string, unknown>);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async triggerBackgroundSyncNow(): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('sync.triggerNow');
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async getOtaConfig(): Promise<{
    manifestUrl: string;
    defaultManifestUrl: string;
    activeVersion: string;
    isUsingOta: boolean;
    nativeVersionCode: number;
  } | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call('ota.getConfig');
    } catch {
      return null;
    }
  },

  async configureOta(opts: { manifestUrl?: string | null; reset?: boolean }): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('ota.configure', opts as Record<string, unknown>);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async rollbackOta(): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>('ota.rollback');
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async getNotificationTemplates(): Promise<Record<string, unknown> | null> {
    if (!this.hasRpc()) return null;
    try {
      return await this.call<Record<string, unknown>>('notify.getTemplates');
    } catch {
      return null;
    }
  },

  async setNotificationTemplates(
    templates: Record<string, Record<string, { title: string; body?: string }>> | null,
  ): Promise<boolean> {
    if (!this.hasRpc()) return false;
    try {
      const res = await this.call<{ ok?: boolean }>(
        'notify.setTemplates',
        templates == null ? { reset: true } : { templates },
      );
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },
};
