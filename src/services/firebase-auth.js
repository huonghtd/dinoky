// Dịch vụ Xác thực Google & cấp quyền OAuth Google Calendar/Tasks qua Firebase Auth
import { ensureFirebaseRuntime } from './firebase-app.js'

export async function signInWithGoogle() {
  const rt = await ensureFirebaseRuntime()
  if (!rt) throw Error('Chưa nhập cấu hình Firebase.')
  const provider = new rt.auth.GoogleAuthProvider()
  try {
    const result = await rt.auth.signInWithPopup(rt.fbAuth, provider)
    return result.user
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await rt.auth.signInWithRedirect(rt.fbAuth, provider)
      return null
    }
    throw err
  }
}

export async function connectGoogleCalendarAndTasks({ loginHint = '', forceConsent = false } = {}) {
  const rt = await ensureFirebaseRuntime()
  if (!rt) throw Error('Chưa có cấu hình Firebase.')
  const provider = new rt.auth.GoogleAuthProvider()
  provider.addScope('https://www.googleapis.com/auth/calendar.events')
  provider.addScope('https://www.googleapis.com/auth/tasks')
  const params = {}
  if (forceConsent) params.prompt = 'consent'
  else if (loginHint) { params.login_hint = loginHint; params.prompt = 'select_account' }
  else params.prompt = 'consent'
  provider.setCustomParameters(params)
  try {
    const result = await rt.auth.signInWithPopup(rt.fbAuth, provider)
    const cred = rt.auth.GoogleAuthProvider.credentialFromResult(result)
    if (!cred?.accessToken) throw Error('Google chưa cấp mã truy cập Calendar/Tasks.')
    return { accessToken: cred.accessToken, email: result.user?.email || '' }
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      sessionStorage.setItem('dino.pending.gcal', '1')
      await rt.auth.signInWithRedirect(rt.fbAuth, provider)
      return { redirected: true }
    }
    throw err
  }
}

export async function signOutFirebaseAuth() {
  const rt = await ensureFirebaseRuntime()
  if (rt?.fbAuth) await rt.auth.signOut(rt.fbAuth)
}
