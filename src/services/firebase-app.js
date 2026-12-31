// Khởi tạo Firebase App / Auth / Firestore (LongPolling chống nghẽn diệt virus) & quản lý cấu hình
import { STORAGE_KEYS } from '../shared/storage.js'

export const DEFAULT_FIREBASE_CONFIG = null

const SDK_BASE = 'https://www.gstatic.com/firebasejs/11.10.0'

let sdkPromise = null
let fbApp = null
let fbAuth = null
let fbDb = null

export function getSavedFirebaseConfig() {
  if (DEFAULT_FIREBASE_CONFIG?.apiKey) return DEFAULT_FIREBASE_CONFIG
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.fbConfig)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveFirebaseConfig(cfg) {
  if (!cfg) {
    localStorage.removeItem(STORAGE_KEYS.fbConfig)
    return
  }
  if (!cfg.apiKey || !cfg.projectId || !cfg.authDomain) {
    throw Error('Cấu hình Firebase thiếu apiKey, authDomain hoặc projectId.')
  }
  localStorage.setItem(STORAGE_KEYS.fbConfig, JSON.stringify({
    apiKey: String(cfg.apiKey).trim(),
    authDomain: String(cfg.authDomain).trim(),
    projectId: String(cfg.projectId).trim(),
    storageBucket: cfg.storageBucket ? String(cfg.storageBucket).trim() : undefined,
    messagingSenderId: cfg.messagingSenderId ? String(cfg.messagingSenderId).trim() : undefined,
    appId: cfg.appId ? String(cfg.appId).trim() : undefined
  }))
}

export function parseFirebaseConfigInput(raw) {
  const s = String(raw || '').trim()
  if (!s) throw Error('Hãy dán đoạn firebaseConfig từ Firebase Console.')
  try {
    return JSON.parse(s)
  } catch {
    const m = s.match(/\{[\s\S]*\}/)
    if (!m) throw Error('Không nhận diện được cấu hình Firebase. Hãy dán đúng khối { apiKey: ... }.')
    const jsonLike = m[0]
      .replace(/\/\/[^\n]*/g, '')
      .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
      .replace(/'/g, '"')
      .replace(/,\s*}/g, '}')
    return JSON.parse(jsonLike)
  }
}

export function loadFirebaseSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(/* @vite-ignore */ `${SDK_BASE}/firebase-app.js`),
      import(/* @vite-ignore */ `${SDK_BASE}/firebase-auth.js`),
      import(/* @vite-ignore */ `${SDK_BASE}/firebase-firestore.js`)
    ]).then(([app, auth, fs]) => ({ app, auth, fs }))
  }
  return sdkPromise
}

export async function ensureFirebaseRuntime() {
  const cfg = getSavedFirebaseConfig()
  if (!cfg) return null
  const sdk = await loadFirebaseSdk()
  if (!fbApp) {
    fbApp = sdk.app.getApps().length ? sdk.app.getApps()[0] : sdk.app.initializeApp(cfg)
    fbAuth = sdk.auth.getAuth(fbApp)
    try {
      fbDb = sdk.fs.initializeFirestore(fbApp, { experimentalForceLongPolling: true })
    } catch {
      fbDb = sdk.fs.getFirestore(fbApp)
    }
  }
  return { ...sdk, fbApp, fbAuth, fbDb }
}
