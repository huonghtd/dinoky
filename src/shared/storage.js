// Single Source of Truth cho toàn bộ dữ liệu cục bộ (localStorage) — Hỗ trợ Đa sổ thu chi (Cá nhân + nhiều Sổ chung)
// Tương thích ngược 100% khóa cũ (tự di trú an toàn từ dino.finance.v1 sang kho tách theo từng sổ)

export const PERSONAL_BOOK_ID = 'personal'

export const STORAGE_KEYS = {
  tasks: 'dino.tasks.v1',
  habits: 'dino.habits.v1',
  social: 'dino.social.v1',
  financeLegacy: 'dino.finance.v1',
  financePersonal: 'dino.finance.personal.v1',
  financeBookPrefix: 'dino.finance.book.',
  financeMigrated: 'dino.finance.multiledger.v1',
  familyId: 'dino.family.id.v1',
  familyList: 'dino.family.list.v1',
  defaultBook: 'dino.finance.defaultBook.v1',
  payer: 'dino.finance.payer.v1',
  fbConfig: 'dino.firebase.config.v1',
  theme: 'dino.theme.v1'
}

const DEFAULT_CHANNELS = [
  { id: 'fb-personal', name: 'Facebook cá nhân', icon: '👤', color: '#1877f2' },
  { id: 'fb-page', name: 'Fanpage', icon: '📣', color: '#0a6962' },
  { id: 'youtube', name: 'YouTube', icon: '▶️', color: '#dc2626' }
]
const DEFAULT_WALLETS = ['MoMo', 'Ngân hàng', 'Tiền mặt']

const listeners = new Set()
export function onLocalMutation(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function emitLocalMutation(domain = 'all', meta = null) {
  for (const fn of listeners) {
    try { fn(domain, meta) } catch {}
  }
}

function normalizeFinance(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { wallets: [...DEFAULT_WALLETS], items: [], plans: {}, openings: {}, rules: {}, deletedIds: [], funds: null }
  }
  return {
    wallets: Array.isArray(parsed.wallets) && parsed.wallets.length ? parsed.wallets : [...DEFAULT_WALLETS],
    items: Array.isArray(parsed.items) ? parsed.items : [],
    plans: parsed.plans && typeof parsed.plans === 'object' ? parsed.plans : {},
    openings: parsed.openings && typeof parsed.openings === 'object' ? parsed.openings : {},
    rules: parsed.rules && typeof parsed.rules === 'object' ? parsed.rules : {},
    deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    funds: Array.isArray(parsed.funds) && parsed.funds.length ? parsed.funds : null
  }
}

function bookStorageKey(bookId) {
  if (!bookId || bookId === PERSONAL_BOOK_ID) return STORAGE_KEYS.financePersonal
  return `${STORAGE_KEYS.financeBookPrefix}${bookId}.v1`
}

function ensureFinanceMigrated() {
  try {
    if (localStorage.getItem(STORAGE_KEYS.financeMigrated) === '1') return
    const legacyRaw = localStorage.getItem(STORAGE_KEYS.financeLegacy)
    if (legacyRaw) {
      const curFam = getFamilyId()
      const targetKey = bookStorageKey(curFam || PERSONAL_BOOK_ID)
      if (!localStorage.getItem(targetKey)) {
        localStorage.setItem(targetKey, legacyRaw)
      }
    }
    localStorage.setItem(STORAGE_KEYS.financeMigrated, '1')
  } catch {}
}

export function readTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.tasks)
    const rows = raw ? JSON.parse(raw) : []
    return Array.isArray(rows)
      ? rows.sort((a, b) => (a.day || '').localeCompare(b.day || '') || (a.time || '').localeCompare(b.time || ''))
      : []
  } catch {
    return []
  }
}

export function writeTasks(rows, silent = false) {
  localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(rows))
  if (!silent) emitLocalMutation('tasks')
}

export function readHabits() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.habits)
    if (!raw) return { version: 0, items: [] }
    const parsed = JSON.parse(raw)
    return { version: Number(parsed.version) || 0, items: Array.isArray(parsed.items) ? parsed.items : [] }
  } catch {
    return { version: 0, items: [] }
  }
}

export function writeHabits(state, silent = false) {
  localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(state))
  if (!silent) emitLocalMutation('habits')
}

export function readSocial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.social)
    if (!raw) return { channels: structuredClone(DEFAULT_CHANNELS), posts: [] }
    const parsed = JSON.parse(raw)
    return {
      channels: Array.isArray(parsed.channels) && parsed.channels.length ? parsed.channels : structuredClone(DEFAULT_CHANNELS),
      posts: Array.isArray(parsed.posts) ? parsed.posts : []
    }
  } catch {
    return { channels: structuredClone(DEFAULT_CHANNELS), posts: [] }
  }
}

export function writeSocial(data, silent = false) {
  localStorage.setItem(STORAGE_KEYS.social, JSON.stringify(data))
  if (!silent) emitLocalMutation('social')
}

// --- Multi-Ledger Finance Books ---
export function getFamilyId() {
  try { return (localStorage.getItem(STORAGE_KEYS.familyId) || '').trim() } catch { return '' }
}

export function getActiveBookId() {
  return getFamilyId() || PERSONAL_BOOK_ID
}

export function setFamilyId(id, label = '') {
  ensureFinanceMigrated()
  let raw = String(id || '').trim()
  const urlMatch = raw.match(/[?&]family=([^&#\s]+)/i)
  if (urlMatch) {
    try { raw = decodeURIComponent(urlMatch[1]).trim() } catch { raw = urlMatch[1].trim() }
  }
  const clean = raw === PERSONAL_BOOK_ID ? '' : raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
  if (clean) {
    localStorage.setItem(STORAGE_KEYS.familyId, clean)
    rememberFamilyBook(clean, label)
  } else {
    localStorage.removeItem(STORAGE_KEYS.familyId)
  }
  return clean
}

export function setActiveBookId(bookId) {
  return setFamilyId(bookId === PERSONAL_BOOK_ID ? '' : bookId)
}

export function getSavedFamilyBooks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.familyList)
    const list = raw ? JSON.parse(raw) : []
    const cur = getFamilyId()
    const clean = Array.isArray(list) ? list.filter(x => x?.id && x.id !== PERSONAL_BOOK_ID) : []
    if (cur && !clean.some(x => x.id === cur)) clean.unshift({ id: cur, name: 'Sổ chung' })
    return clean
  } catch {
    const cur = getFamilyId()
    return cur ? [{ id: cur, name: 'Sổ chung' }] : []
  }
}

export function saveFamilyBooksList(list) {
  if (!Array.isArray(list)) return
  const clean = list.filter(x => x?.id && x.id !== PERSONAL_BOOK_ID).map(x => ({
    id: String(x.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
    name: String(x.name || 'Sổ chung').trim().slice(0, 40)
  })).filter(x => x.id)
  try { localStorage.setItem(STORAGE_KEYS.familyList, JSON.stringify(clean.slice(0, 12))) } catch {}
}

export function rememberFamilyBook(id, name = '') {
  if (!id || id === PERSONAL_BOOK_ID) return
  const list = getSavedFamilyBooks()
  const idx = list.findIndex(x => x.id === id)
  const cleanName = String(name || '').trim().slice(0, 40)
  if (idx >= 0) {
    if (cleanName) list[idx].name = cleanName
  } else {
    list.unshift({ id, name: cleanName || 'Sổ chung' })
  }
  saveFamilyBooksList(list)
}

export function getAllFinanceBooks() {
  return [
    { id: PERSONAL_BOOK_ID, name: 'Sổ cá nhân', isPersonal: true },
    ...getSavedFamilyBooks().map(b => ({ id: b.id, name: b.name || 'Sổ chung', isPersonal: false }))
  ]
}

export function getBookLabel(bookId) {
  const b = getAllFinanceBooks().find(x => x.id === (bookId || PERSONAL_BOOK_ID))
  return b ? b.name : (bookId === PERSONAL_BOOK_ID ? 'Sổ cá nhân' : bookId)
}

export function getDefaultBookId() {
  const books = getAllFinanceBooks()
  try {
    const saved = (localStorage.getItem(STORAGE_KEYS.defaultBook) || '').trim()
    if (saved && books.some(b => b.id === saved)) return saved
  } catch {}
  return getActiveBookId()
}

export function setDefaultBookId(bookId) {
  const clean = bookId && bookId !== PERSONAL_BOOK_ID ? String(bookId).trim() : PERSONAL_BOOK_ID
  try { localStorage.setItem(STORAGE_KEYS.defaultBook, clean) } catch {}
  emitLocalMutation('prefs')
  return clean
}

export function readFinanceBook(bookId = getActiveBookId()) {
  ensureFinanceMigrated()
  try {
    const raw = localStorage.getItem(bookStorageKey(bookId))
    if (!raw) return normalizeFinance(null)
    return normalizeFinance(JSON.parse(raw))
  } catch {
    return normalizeFinance(null)
  }
}

export function writeFinanceBook(bookId, data, silent = false) {
  ensureFinanceMigrated()
  const target = bookId || PERSONAL_BOOK_ID
  const clean = normalizeFinance(data)
  localStorage.setItem(bookStorageKey(target), JSON.stringify(clean))
  // Cập nhật bản tương thích ngược nếu là sổ đang xem
  if (target === getActiveBookId()) {
    try { localStorage.setItem(STORAGE_KEYS.financeLegacy, JSON.stringify(clean)) } catch {}
  }
  if (!silent) emitLocalMutation('finance', { bookId: target })
}

export function readFinance() {
  return readFinanceBook(getActiveBookId())
}

export function writeFinance(data, silent = false) {
  return writeFinanceBook(getActiveBookId(), data, silent)
}

// Di chuyển nguyên tử 1 giao dịch từ sổ này sang sổ khác (ghi đích + gắn tombstone xóa ở sổ cũ)
export function moveFinanceItem(itemId, fromBookId, toBookId, updatedItem) {
  const srcId = fromBookId || PERSONAL_BOOK_ID
  const dstId = toBookId || PERSONAL_BOOK_ID
  if (srcId === dstId) {
    const cur = readFinanceBook(dstId)
    const idx = cur.items.findIndex(x => x.id === itemId)
    if (idx >= 0) cur.items[idx] = updatedItem
    else cur.items.unshift(updatedItem)
    writeFinanceBook(dstId, cur)
    return
  }
  const src = readFinanceBook(srcId)
  src.items = src.items.filter(x => x.id !== itemId)
  src.deletedIds = [...new Set([...(src.deletedIds || []), itemId])].slice(-500)
  writeFinanceBook(srcId, src, true)

  const dst = readFinanceBook(dstId)
  dst.items = dst.items.filter(x => x.id !== itemId)
  dst.items.unshift({ ...updatedItem, updatedAt: Date.now() })
  dst.deletedIds = (dst.deletedIds || []).filter(id => id !== itemId)
  writeFinanceBook(dstId, dst, true)

  emitLocalMutation('finance', { bookIds: [srcId, dstId] })
}

export function getDefaultPayer() {
  try { return localStorage.getItem(STORAGE_KEYS.payer) === 'Ba chi' ? 'Ba chi' : 'Mẹ chi' } catch { return 'Mẹ chi' }
}

export function setDefaultPayer(payer) {
  localStorage.setItem(STORAGE_KEYS.payer, payer === 'Ba chi' ? 'Ba chi' : 'Mẹ chi')
}

export function exportDinoBackup() {
  ensureFinanceMigrated()
  const sharedBooks = {}
  for (const b of getSavedFamilyBooks()) {
    sharedBooks[b.id] = readFinanceBook(b.id)
  }
  return {
    exportedAt: new Date().toISOString(),
    tasks: readTasks(),
    habits: readHabits(),
    social: readSocial(),
    finance: readFinance(),
    personalFinance: readFinanceBook(PERSONAL_BOOK_ID),
    sharedBooks,
    familyBooks: getSavedFamilyBooks(),
    defaultBookId: getDefaultBookId()
  }
}

export function importDinoBackup(data, silent = false) {
  if (!data || typeof data !== 'object') throw Error('Tệp sao lưu không hợp lệ.')
  ensureFinanceMigrated()
  if (Array.isArray(data.tasks)) writeTasks(data.tasks, true)
  if (data.habits && Array.isArray(data.habits.items)) {
    writeHabits({ version: Number(data.habits.version) || 0, items: data.habits.items }, true)
  }
  if (data.social && Array.isArray(data.social.channels)) {
    writeSocial({ channels: data.social.channels, posts: Array.isArray(data.social.posts) ? data.social.posts : [] }, true)
  }
  if (Array.isArray(data.familyBooks)) {
    const existing = getSavedFamilyBooks()
    const byId = new Map(existing.map(b => [b.id, b]))
    for (const b of data.familyBooks) {
      if (b?.id && b.id !== PERSONAL_BOOK_ID && !byId.has(b.id)) byId.set(b.id, b)
    }
    saveFamilyBooksList([...byId.values()])
  }
  if (data.personalFinance && typeof data.personalFinance === 'object') {
    writeFinanceBook(PERSONAL_BOOK_ID, data.personalFinance, true)
  }
  if (data.sharedBooks && typeof data.sharedBooks === 'object') {
    for (const [bid, fData] of Object.entries(data.sharedBooks)) {
      if (bid && bid !== PERSONAL_BOOK_ID && fData && typeof fData === 'object') {
        writeFinanceBook(bid, fData, true)
      }
    }
  }
  if (data.finance && typeof data.finance === 'object' && !data.personalFinance && !data.sharedBooks) {
    writeFinance(data.finance, true)
  }
  if (!silent) emitLocalMutation('import')
}
