// Bộ máy đồng bộ Cloud Firestore CRDT Đa sổ (Sổ cá nhân riêng tuyệt đối + nhiều Sổ chung độc lập)
// SRS-05 BR-SYNC-01 & BR-SYNC-02 & SRS-04 BR-FIN-06
import { ensureFirebaseRuntime, getSavedFirebaseConfig } from './firebase-app.js'
import { signOutFirebaseAuth } from './firebase-auth.js'
import {
  PERSONAL_BOOK_ID, getFamilyId, setFamilyId, getDefaultPayer,
  getSavedFamilyBooks, saveFamilyBooksList, getDefaultBookId,
  readFinanceBook, writeFinanceBook
} from '../shared/storage.js'
import { fastSig, cleanForFirestore } from '../shared/hash.js'

let fbDb = null
let fsMod = null
let fbUnsubUser = null
let fbUnsubFamily = null
let hasPushedFamilyOnConnect = false
let hasSyncedFamilyIdOnConnect = false
let currentUser = null
let syncTimer = null
let isPushing = false
let pendingPushArgs = null
let lastUserSig = ''
const lastBookSigs = new Map()
const dirtySharedBooks = new Set()
let isApplyingRemote = false
let authListenerBound = false

let onStateChangeCb = () => {}
let onRemoteDataCb = () => {}
let onGoogleTokenCb = null
let getLocalSnapshotCb = null

export function mergeFinanceData(localFin = {}, remoteFin = {}) {
  const deleted = new Set([...(localFin.deletedIds || []), ...(remoteFin.deletedIds || [])])
  const byId = new Map()
  for (const item of [...(localFin.items || []), ...(remoteFin.items || [])]) {
    if (!item?.id || deleted.has(item.id)) continue
    const prev = byId.get(item.id)
    if (!prev || (item.updatedAt || item.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) {
      byId.set(item.id, item)
    }
  }
  const wallets = [...new Set([...(localFin.wallets || ['MoMo', 'Ngân hàng', 'Tiền mặt']), ...(remoteFin.wallets || [])])]
  return {
    wallets,
    items: [...byId.values()].sort((a, b) => (b.day || '').localeCompare(a.day || '') || (b.createdAt || 0) - (a.createdAt || 0)),
    plans: { ...(localFin.plans || {}), ...(remoteFin.plans || {}) },
    openings: { ...(localFin.openings || {}), ...(remoteFin.openings || {}) },
    rules: { ...(localFin.rules || {}), ...(remoteFin.rules || {}) },
    deletedIds: [...deleted].slice(-500),
    funds: Array.isArray(remoteFin.funds) && remoteFin.funds.length ? remoteFin.funds : (localFin.funds || null)
  }
}

export function mergeTasksData(localTasks = [], remoteTasks = []) {
  const byId = new Map()
  for (const t of [...(Array.isArray(localTasks) ? localTasks : []), ...(Array.isArray(remoteTasks) ? remoteTasks : [])]) {
    if (!t?.id) continue
    const prev = byId.get(t.id)
    if (!prev || String(t.modified || '') >= String(prev.modified || '')) byId.set(t.id, t)
  }
  return [...byId.values()]
}

export function mergeSocialData(localSoc = null, remoteSoc = null) {
  if (!localSoc && !remoteSoc) return null
  const chMap = new Map()
  for (const c of [...(localSoc?.channels || []), ...(remoteSoc?.channels || [])]) {
    if (c?.id) chMap.set(c.id, c)
  }
  const postMap = new Map()
  for (const p of [...(localSoc?.posts || []), ...(remoteSoc?.posts || [])]) {
    if (!p?.id) continue
    const prev = postMap.get(p.id)
    if (!prev || (p.updatedAt || 0) >= (prev.updatedAt || 0)) postMap.set(p.id, p)
  }
  return {
    channels: [...chMap.values()],
    posts: [...postMap.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  }
}

export function getFirebaseState() {
  return {
    configured: !!getSavedFirebaseConfig(),
    connected: !!currentUser,
    familyId: getFamilyId(),
    defaultPayer: getDefaultPayer(),
    user: currentUser ? {
      uid: currentUser.uid,
      email: currentUser.email,
      displayName: currentUser.displayName,
      photoURL: currentUser.photoURL
    } : null
  }
}

function attachFamilyListener() {
  if (fbUnsubFamily) { fbUnsubFamily(); fbUnsubFamily = null }
  hasPushedFamilyOnConnect = false
  const famId = getFamilyId()
  if (!currentUser || !fbDb || !fsMod || !famId) return
  const ref = fsMod.doc(fbDb, 'shared_finance', famId)
  fbUnsubFamily = fsMod.onSnapshot(ref, async snap => {
    if (snap.metadata?.hasPendingWrites) return
    if (snap.exists()) {
      const remoteFin = snap.data()
      const localFin = readFinanceBook(famId)
      const merged = mergeFinanceData(localFin, remoteFin)
      const sig = fastSig(merged)
      const remoteIds = new Set((remoteFin.items || []).map(x => x?.id).filter(Boolean))
      const hasLocalOnlyItems = (localFin.items || []).some(x => x?.id && !remoteIds.has(x.id))
      if (sig !== lastBookSigs.get(famId)) {
        lastBookSigs.set(famId, sig)
        isApplyingRemote = true
        try {
          writeFinanceBook(famId, merged, true)
          await onRemoteDataCb({ finance: merged, sharedBooks: { [famId]: merged } })
        } finally { isApplyingRemote = false }
      }
      if (!hasPushedFamilyOnConnect && hasLocalOnlyItems) {
        hasPushedFamilyOnConnect = true
        const fClean = cleanForFirestore(merged)
        lastBookSigs.set(famId, fastSig(fClean))
        await fsMod.setDoc(ref, { ...fClean, updatedAt: Date.now(), updatedBy: currentUser?.email || '' }, { merge: true })
      } else {
        hasPushedFamilyOnConnect = true
      }
    } else if (getLocalSnapshotCb && !hasPushedFamilyOnConnect) {
      hasPushedFamilyOnConnect = true
      dirtySharedBooks.add(famId)
      await pushSnapshotToCloud(getLocalSnapshotCb())
    }
  }, err => console.warn('Family Firestore snapshot error:', err))
}

export function reconnectFamilySync() {
  const famId = getFamilyId()
  if (famId) lastBookSigs.delete(famId)
  lastUserSig = ''
  attachFamilyListener()
  if (getLocalSnapshotCb && currentUser) {
    if (famId) dirtySharedBooks.add(famId)
    pushSnapshotToCloud(getLocalSnapshotCb()).catch(() => {})
  }
  onStateChangeCb(getFirebaseState())
}

export async function initFirebaseSync({ onStateChange, onRemoteData, getLocalSnapshot, onGoogleToken } = {}) {
  if (onStateChange) onStateChangeCb = onStateChange
  if (onRemoteData) onRemoteDataCb = onRemoteData
  if (onGoogleToken) onGoogleTokenCb = onGoogleToken
  if (getLocalSnapshot) getLocalSnapshotCb = getLocalSnapshot

  const rt = await ensureFirebaseRuntime()
  if (!rt) {
    onStateChangeCb(getFirebaseState())
    return false
  }
  fbDb = rt.fbDb
  fsMod = rt.fs

  if (!authListenerBound) {
    authListenerBound = true
    rt.auth.getRedirectResult(rt.fbAuth).then(res => {
      if (!res) return
      const cred = rt.auth.GoogleAuthProvider.credentialFromResult(res)
      if (cred?.accessToken && onGoogleTokenCb) {
        onGoogleTokenCb({ accessToken: cred.accessToken, email: res.user?.email || '' })
      }
    }).catch(err => console.warn('Firebase redirect result error:', err))

    rt.auth.onAuthStateChanged(rt.fbAuth, async user => {
      currentUser = user
      if (fbUnsubUser) { fbUnsubUser(); fbUnsubUser = null }
      if (fbUnsubFamily) { fbUnsubFamily(); fbUnsubFamily = null }
      hasSyncedFamilyIdOnConnect = false
      onStateChangeCb(getFirebaseState())
      if (!user) return

      const ref = fsMod.doc(fbDb, 'users', user.uid, 'dino', 'state')
      fbUnsubUser = fsMod.onSnapshot(ref, async snap => {
        if (snap.metadata?.hasPendingWrites) return
        if (snap.exists()) {
          const data = snap.data()
          // Hợp nhất danh sách sổ chung đã lưu
          if (Array.isArray(data.familyBooks)) {
            const curBooks = getSavedFamilyBooks()
            const byId = new Map(curBooks.map(b => [b.id, b]))
            for (const b of data.familyBooks) {
              if (b?.id && b.id !== PERSONAL_BOOK_ID && !byId.has(b.id)) byId.set(b.id, b)
            }
            saveFamilyBooksList([...byId.values()])
          }
          let famId = getFamilyId()
          const remoteFamId = typeof data.familyId === 'string' ? data.familyId.trim() : ''
          if (!famId && remoteFamId) {
            famId = setFamilyId(remoteFamId)
            lastBookSigs.delete(famId)
            attachFamilyListener()
            onStateChangeCb(getFirebaseState())
          } else if (famId && famId !== remoteFamId && !hasSyncedFamilyIdOnConnect) {
            hasSyncedFamilyIdOnConnect = true
            fsMod.setDoc(ref, { familyId: famId, familyBooks: getSavedFamilyBooks(), updatedAt: Date.now() }, { merge: true }).catch(() => {})
          }
          const localSnap = getLocalSnapshotCb ? getLocalSnapshotCb() : {}
          const mergedPersonal = data.finance ? mergeFinanceData(readFinanceBook(PERSONAL_BOOK_ID), data.finance) : readFinanceBook(PERSONAL_BOOK_ID)
          const incoming = {
            tasks: mergeTasksData(localSnap.tasks, data.tasks),
            habits: (data.habits?.version || 0) >= (localSnap.habits?.version || 0) ? (data.habits || { version: 0, items: [] }) : localSnap.habits,
            social: mergeSocialData(localSnap.social, data.social),
            personalFinance: mergedPersonal
          }
          const sig = fastSig(incoming)
          if (sig === lastUserSig) return
          lastUserSig = sig
          isApplyingRemote = true
          try { await onRemoteDataCb(incoming) } finally { isApplyingRemote = false }
        } else if (getLocalSnapshotCb) {
          await pushSnapshotToCloud(getLocalSnapshotCb())
        }
      }, err => console.warn('Firestore snapshot error:', err))
      attachFamilyListener()
    })
  }
  return true
}

export async function signOutFirebase() {
  if (fbUnsubUser) { fbUnsubUser(); fbUnsubUser = null }
  if (fbUnsubFamily) { fbUnsubFamily(); fbUnsubFamily = null }
  await signOutFirebaseAuth()
  currentUser = null
  lastUserSig = ''
  lastBookSigs.clear()
  dirtySharedBooks.clear()
  onStateChangeCb(getFirebaseState())
}

export function markBookDirty(bookId) {
  if (bookId && bookId !== PERSONAL_BOOK_ID) dirtySharedBooks.add(bookId)
}

export async function pushSnapshotToCloud(snapshot, { force = false, bookIds = [] } = {}) {
  if (!currentUser || !fbDb || !fsMod || isApplyingRemote) return
  for (const id of bookIds) if (id && id !== PERSONAL_BOOK_ID) dirtySharedBooks.add(id)
  if (isPushing) {
    pendingPushArgs = { snapshot, force }
    return
  }
  isPushing = true
  try {
    const famId = getFamilyId()
    const personalFin = snapshot.personalFinance || readFinanceBook(PERSONAL_BOOK_ID)
    const userPayload = cleanForFirestore({
      tasks: snapshot.tasks || [],
      habits: snapshot.habits || { version: 0, items: [] },
      social: snapshot.social || { channels: [], posts: [] },
      finance: personalFin,
      familyId: famId,
      familyBooks: getSavedFamilyBooks(),
      defaultBookId: getDefaultBookId(),
      updatedAt: Date.now()
    })
    const uSig = fastSig({
      tasks: userPayload.tasks,
      habits: userPayload.habits,
      social: userPayload.social,
      personalFinance: userPayload.finance,
      familyId: famId,
      familyBooks: userPayload.familyBooks
    })
    const writes = []
    if (force || uSig !== lastUserSig) {
      writes.push(
        fsMod.setDoc(fsMod.doc(fbDb, 'users', currentUser.uid, 'dino', 'state'), userPayload, { merge: true })
          .then(() => { lastUserSig = uSig })
      )
    }

    const booksToPush = new Set([...dirtySharedBooks])
    if (famId) booksToPush.add(famId)
    dirtySharedBooks.clear()

    for (const bid of booksToPush) {
      const fClean = cleanForFirestore(readFinanceBook(bid))
      const fSig = fastSig(fClean)
      if (force || fSig !== lastBookSigs.get(bid)) {
        writes.push(
          fsMod.setDoc(fsMod.doc(fbDb, 'shared_finance', bid), { ...fClean, updatedAt: Date.now(), updatedBy: currentUser.email || '' }, { merge: true })
            .then(() => { lastBookSigs.set(bid, fSig) })
        )
      }
    }
    if (writes.length) await Promise.all(writes)
  } finally {
    isPushing = false
    if (pendingPushArgs) {
      const next = pendingPushArgs
      pendingPushArgs = null
      pushSnapshotToCloud(next.snapshot, { force: next.force }).catch(err => console.warn('Cloud sync retry failed:', err))
    }
  }
}

export async function syncAllWithCloud(snapshot) {
  if (!currentUser || !fbDb || !fsMod) throw Error('Chị cần Đăng nhập Google trước để đồng bộ đám mây.')
  let famId = getFamilyId()
  const userRef = fsMod.doc(fbDb, 'users', currentUser.uid, 'dino', 'state')
  const famRefInitial = famId ? fsMod.doc(fbDb, 'shared_finance', famId) : null
  const [userSnap, initialFamSnap] = await Promise.all([
    fsMod.getDoc(userRef),
    famRefInitial ? fsMod.getDoc(famRefInitial) : Promise.resolve(null)
  ])
  const remoteUser = userSnap.exists() ? userSnap.data() : null
  const remoteFamId = typeof remoteUser?.familyId === 'string' ? remoteUser.familyId.trim() : ''
  let famSnap = initialFamSnap
  if (remoteFamId && !famId) {
    famId = setFamilyId(remoteFamId)
    attachFamilyListener()
    onStateChangeCb(getFirebaseState())
    famSnap = await fsMod.getDoc(fsMod.doc(fbDb, 'shared_finance', famId))
  }

  const mergedPersonal = remoteUser?.finance
    ? mergeFinanceData(readFinanceBook(PERSONAL_BOOK_ID), remoteUser.finance)
    : readFinanceBook(PERSONAL_BOOK_ID)

  const sharedBooks = {}
  if (famId) {
    const famRef = fsMod.doc(fbDb, 'shared_finance', famId)
    let mergedShared = readFinanceBook(famId)
    let needPushFamily = false
    if (famSnap && famSnap.exists()) {
      const remoteFin = famSnap.data()
      mergedShared = mergeFinanceData(mergedShared, remoteFin)
      const remoteIds = new Set((remoteFin.items || []).map(x => x?.id).filter(Boolean))
      needPushFamily = (mergedShared.items || []).some(x => x?.id && !remoteIds.has(x.id))
    } else {
      needPushFamily = true
    }
    const fClean = cleanForFirestore(mergedShared)
    lastBookSigs.set(famId, fastSig(fClean))
    sharedBooks[famId] = mergedShared
    if (needPushFamily) {
      await fsMod.setDoc(famRef, { ...fClean, updatedAt: Date.now(), updatedBy: currentUser.email || '' }, { merge: true })
    }
  }

  const mergedTasks = mergeTasksData(snapshot.tasks, remoteUser?.tasks)
  const mergedHabits = (remoteUser?.habits?.version || 0) > (snapshot.habits?.version || 0)
    ? remoteUser.habits
    : (snapshot.habits || { version: 0, items: [] })
  const mergedSocial = mergeSocialData(snapshot.social, remoteUser?.social) || { channels: [], posts: [] }

  isApplyingRemote = true
  try {
    await onRemoteDataCb({
      tasks: mergedTasks,
      habits: mergedHabits,
      social: mergedSocial,
      personalFinance: mergedPersonal,
      sharedBooks
    })
  } finally {
    isApplyingRemote = false
  }

  await pushSnapshotToCloud({
    tasks: mergedTasks,
    habits: mergedHabits,
    social: mergedSocial,
    personalFinance: mergedPersonal
  }, { force: false })

  const activeCount = famId ? (sharedBooks[famId]?.items?.length || 0) : (mergedPersonal.items?.length || 0)
  return { tasksCount: mergedTasks.length, financeCount: activeCount, familyId: famId }
}

export function scheduleCloudPush(getSnapshot, meta = null) {
  if (!currentUser || isApplyingRemote) return
  if (meta?.bookId) markBookDirty(meta.bookId)
  if (Array.isArray(meta?.bookIds)) meta.bookIds.forEach(markBookDirty)
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncTimer = null
    pushSnapshotToCloud(getSnapshot()).catch(err => console.warn('Cloud sync failed:', err))
  }, 500)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && syncTimer && currentUser && getLocalSnapshotCb) {
      clearTimeout(syncTimer)
      syncTimer = null
      pushSnapshotToCloud(getLocalSnapshotCb()).catch(() => {})
    }
  })
}
