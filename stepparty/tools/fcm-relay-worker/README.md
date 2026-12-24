# PawParty $0/month FCM Push Relay (Cloudflare Workers Free Tier)

Delivers true ~1-second Android heads-up push notifications via **FCM HTTP v1** even when Android 12–15's Cached Apps Freezer has frozen PawParty or the app is force-closed — with **$0/month** on Cloudflare Workers Free Tier (100,000 requests/day) + Firebase Spark Free Tier.

## One-Time Deploy (~2 minutes, ZERO APK rebuild needed!)
```bash
cd stepparty/tools/fcm-relay-worker
npx wrangler login
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON < ../../firebase/service-account.json
npx wrangler deploy
# Copy the deployed URL, e.g. https://pawparty-fcm-relay.<your-subdomain>.workers.dev
```

## Activate Live in Firestore (Server-Driven — Zero APK Update!)
```bash
cd stepparty && python3 -c "
import firebase_admin
from firebase_admin import credentials, firestore
firebase_admin.initialize_app(credentials.Certificate('firebase/service-account.json'))
firestore.client().collection('appConfig').document('push').set({
    'relayUrl': 'https://pawparty-fcm-relay.<your-subdomain>.workers.dev'
})
print('Activated live FCM push relay!')
"
```
