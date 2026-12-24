/**
 * PawParty $0/month FCM Push Relay — Cloudflare Worker (Free Tier: 100k req/day).
 *
 * Verifies the caller's Firebase ID token (RS256 against Google's Firebase JWKS),
 * verifies the caller is a member of `roomId`, looks up each target room member's
 * FCM token in Firestore (with fallback to `users/{uid}.fcmToken`), and sends
 * high-priority FCM HTTP v1 data messages so Android 12-15 wakes immediately (~1s)
 * even when frozen by the Cached Apps Freezer or force-closed.
 *
 * Secrets required (set via `npx wrangler secret put`):
 *   - FIREBASE_SERVICE_ACCOUNT_JSON: contents of stepparty/firebase/service-account.json
 */

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cachedAccessToken = null;
let cachedAccessTokenExp = 0;
let cachedJwks = null;
let cachedJwksExp = 0;

function base64UrlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function pemToArrayBuffer(pem) {
  const clean = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getFirebaseJwks(forceRefresh = false) {
  const now = Math.floor(Date.now() / 1000);
  if (!forceRefresh && cachedJwks && cachedJwksExp > now) {
    return cachedJwks;
  }
  const resp = await fetch(FIREBASE_JWKS_URL);
  if (!resp.ok) throw new Error(`JWKS fetch error ${resp.status}`);
  const cc = resp.headers.get('Cache-Control') || '';
  const m = cc.match(/max-age=(\d+)/i);
  const maxAge = m ? Math.min(Math.max(parseInt(m[1], 10), 300), 86400) : 3600;
  const data = await resp.json();
  cachedJwks = Array.isArray(data.keys) ? data.keys : [];
  cachedJwksExp = now + maxAge;
  return cachedJwks;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) and returns the caller's UID (`sub`).
 * Returns null if invalid or expired.
 */
async function verifyFirebaseIdToken(idToken, projectId) {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlDecodeToBytes(headerB64)));
    payload = JSON.parse(new TextDecoder().decode(base64UrlDecodeToBytes(payloadB64)));
  } catch {
    return null;
  }
  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (payload?.aud !== projectId) return null;
  if (payload?.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload?.sub !== 'string' || !payload.sub) return null;
  if (typeof payload?.exp !== 'number' || payload.exp <= now) return null;
  if (typeof payload?.iat !== 'number' || payload.iat > now + 300) return null;

  let keys = await getFirebaseJwks(false);
  let jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) {
    keys = await getFirebaseJwks(true);
    jwk = keys.find(k => k.kid === header.kid);
  }
  if (!jwk) return null;

  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlDecodeToBytes(sigB64);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signingInput);
    return valid ? payload.sub : null;
  } catch {
    return null;
  }
}

async function getGoogleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessTokenExp - 60 > now) {
    return cachedAccessToken;
  }
  const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64UrlEncode(
    new TextEncoder().encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ),
  );
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput)),
  );
  const jwt = `${signingInput}.${base64UrlEncode(sig)}`;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  if (!resp.ok) throw new Error(`OAuth token error ${resp.status}`);
  const data = await resp.json();
  cachedAccessToken = data.access_token;
  cachedAccessTokenExp = now + (data.expires_in || 3500);
  return cachedAccessToken;
}

async function fetchMemberDoc(projectId, accessToken, roomId, uid) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(uid)}`;
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!resp.ok) return null;
  return await resp.json();
}

async function getMemberFcmToken(projectId, accessToken, roomId, uid) {
  const memberDoc = await fetchMemberDoc(projectId, accessToken, roomId, uid);
  // Target must be an active member of the room
  if (!memberDoc) return null;
  const memberToken = memberDoc?.fields?.fcmToken?.stringValue;
  if (memberToken) return memberToken;
  // Fallback to users/{uid}.fcmToken in case member doc hasn't synced token yet
  const userUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  const userResp = await fetch(userUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!userResp.ok) return null;
  const userDoc = await userResp.json();
  return userDoc?.fields?.fcmToken?.stringValue || null;
}

async function sendFcmData(projectId, accessToken, token, data) {
  const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        token,
        android: { priority: 'HIGH' },
        data,
      },
    }),
  });
  return resp.ok;
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ ok: true, service: 'pawparty-fcm-relay' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    try {
      const authHeader = request.headers.get('Authorization') || '';
      if (!authHeader.startsWith('Bearer ')) {
        return new Response('Unauthorized', { status: 401 });
      }
      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        return new Response('Unauthorized', { status: 401 });
      }

      const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
      const callerUid = await verifyFirebaseIdToken(idToken, sa.project_id);
      if (!callerUid) {
        return new Response('Unauthorized', { status: 401 });
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON body' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (!body || typeof body !== 'object') {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON body' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const roomId = String(body.roomId || '').trim().toUpperCase().slice(0, 32);
      const type = String(body.type || 'mention').slice(0, 24);
      const fromName = String(body.fromName || 'Friend').slice(0, 32);
      const preview = String(body.preview || '').slice(0, 80);
      const customTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
      const customBody = typeof body.body === 'string' ? body.body.trim().slice(0, 160) : '';
      const fallbackEventId = String(body.eventId || Date.now()).slice(0, 64);
      const openTarget = String(body.openTarget || (type === 'postcard' ? 'postcard' : 'social')).slice(0, 24);

      // Prefer exact per-recipient `targets: [{ uid, eventId }]`, with fallback to `targetUserIds`
      let rawTargets = [];
      if (Array.isArray(body.targets)) {
        rawTargets = body.targets
          .slice(0, 20)
          .map(t => ({
            uid: String(t?.uid || '').trim(),
            eventId: String(t?.eventId || fallbackEventId).trim().slice(0, 64),
          }));
      } else if (Array.isArray(body.targetUserIds)) {
        rawTargets = body.targetUserIds
          .slice(0, 20)
          .map(uid => ({
            uid: String(uid || '').trim(),
            eventId: fallbackEventId,
          }));
      }
      // Filter out self & deduplicate by uid
      const seenUids = new Set();
      const targets = [];
      for (const t of rawTargets) {
        if (!t.uid || t.uid === callerUid || seenUids.has(t.uid)) continue;
        seenUids.add(t.uid);
        targets.push(t);
      }

      if (!roomId || targets.length === 0) {
        return new Response(JSON.stringify({ ok: true, sent: 0 }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const accessToken = await getGoogleAccessToken(sa);
      // Verify caller is actually a member of `roomId`
      const callerMember = await fetchMemberDoc(sa.project_id, accessToken, roomId, callerUid);
      if (!callerMember) {
        return new Response('Forbidden', { status: 403 });
      }

      let sent = 0;
      await Promise.allSettled(
        targets.map(async ({ uid, eventId }) => {
          const token = await getMemberFcmToken(sa.project_id, accessToken, roomId, uid);
          if (!token) return;
          const fcmPayload = {
            type,
            eventId,
            fromName,
            preview,
            open_target: openTarget,
          };
          if (customTitle) fcmPayload.title = customTitle;
          if (customBody) fcmPayload.body = customBody;
          const ok = await sendFcmData(sa.project_id, accessToken, token, fcmPayload);
          if (ok) sent++;
        }),
      );
      return new Response(JSON.stringify({ ok: true, sent }), {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },
};
