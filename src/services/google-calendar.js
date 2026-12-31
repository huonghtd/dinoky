// Đồng bộ trực tiếp Google Calendar API v3 & Google Tasks API v1 từ trình duyệt
// Lưu phiên bền vững trong localStorage + tự động gia hạn ngầm qua Google Identity Services (GIS) khi token 1 giờ hết hạn.
import { getSavedFirebaseConfig } from './firebase-app.js'

const G_TOKEN_KEY = 'dino.google.token.v1'
const G_SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks'

let googleToken = null
let googleTokenExp = 0
let googleEmail = ''
let googleLinked = false
let gisLoadPromise = null
let silentRefreshPromise = null

function loadSavedToken() {
  try {
    const raw = localStorage.getItem(G_TOKEN_KEY) || sessionStorage.getItem(G_TOKEN_KEY)
    const saved = JSON.parse(raw || 'null')
    if (saved) {
      googleLinked = !!(saved.linked || saved.token)
      googleEmail = saved.email || ''
      if (saved.token && saved.exp > Date.now() + 30000) {
        googleToken = saved.token
        googleTokenExp = saved.exp
      }
      // Di trú từ sessionStorage cũ sang localStorage
      if (!localStorage.getItem(G_TOKEN_KEY) && googleLinked) {
        localStorage.setItem(G_TOKEN_KEY, JSON.stringify({ token: googleToken, exp: googleTokenExp, email: googleEmail, linked: true }))
      }
    }
  } catch {}
}
loadSavedToken()

export function setGoogleAccessToken(token, email = '', expiresInSec = 3500, { disconnect = false } = {}) {
  if (disconnect) {
    googleToken = null
    googleTokenExp = 0
    googleEmail = ''
    googleLinked = false
    try { localStorage.removeItem(G_TOKEN_KEY); sessionStorage.removeItem(G_TOKEN_KEY) } catch {}
    return
  }
  googleToken = token || null
  googleTokenExp = token ? Date.now() + expiresInSec * 1000 : 0
  if (email) googleEmail = email
  if (token) googleLinked = true
  try {
    if (googleLinked) {
      localStorage.setItem(G_TOKEN_KEY, JSON.stringify({
        token: googleToken,
        exp: googleTokenExp,
        email: googleEmail,
        linked: true
      }))
    } else {
      localStorage.removeItem(G_TOKEN_KEY)
    }
    sessionStorage.removeItem(G_TOKEN_KEY)
  } catch {}
}

export function getGoogleTokenState() {
  const valid = !!googleToken && Date.now() < googleTokenExp
  return {
    connected: valid,
    linked: googleLinked,
    needsRefresh: googleLinked && !valid,
    email: googleEmail || ''
  }
}

function loadGisScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve(true)
  if (!gisLoadPromise) {
    gisLoadPromise = new Promise(resolve => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.defer = true
      s.onload = () => resolve(!!window.google?.accounts?.oauth2)
      s.onerror = () => { gisLoadPromise = null; resolve(false) }
      document.head.appendChild(s)
    })
  }
  return gisLoadPromise
}

export async function trySilentRefreshGoogleToken(fallbackEmail = '') {
  if (!googleLinked) return false
  if (googleToken && Date.now() < googleTokenExp - 60000) return true
  const clientId = getSavedFirebaseConfig()?.googleOAuthClientId
  if (!clientId) return false
  if (silentRefreshPromise) return silentRefreshPromise

  silentRefreshPromise = (async () => {
    try {
      const ready = await loadGisScript()
      if (!ready) return false
      const hint = googleEmail || fallbackEmail || ''
      return await new Promise(resolve => {
        let settled = false
        const done = ok => { if (!settled) { settled = true; clearTimeout(timer); resolve(ok) } }
        const timer = setTimeout(() => done(false), 6000)
        try {
          const client = window.google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: G_SCOPES,
            hint,
            prompt: '',
            callback: resp => {
              if (resp?.access_token) {
                setGoogleAccessToken(resp.access_token, hint, Number(resp.expires_in) || 3500)
                done(true)
              } else {
                done(false)
              }
            },
            error_callback: () => done(false)
          })
          client.requestAccessToken({ prompt: '' })
        } catch {
          done(false)
        }
      })
    } catch {
      return false
    } finally {
      silentRefreshPromise = null
    }
  })()
  return silentRefreshPromise
}

async function ensureValidGoogleToken() {
  if (googleToken && Date.now() < googleTokenExp - 30000) return true
  if (googleLinked) return await trySilentRefreshGoogleToken()
  return false
}

function isYearlyTask(t) {
  return /(?:^|[^\p{L}])sinh\s+nhật(?!\p{L})/iu.test(t.title || '') && !/(?:chỉ lần này|không lặp|một lần duy nhất)/iu.test(t.title || '')
}

function buildMemoText(t) {
  const m = t.meta || {}
  const parts = []
  if (m.note) parts.push('GHI CHÚ\n' + m.note)
  const hist = [...(m.history || [])].reverse().slice(0, 20)
  if (hist.length) parts.push('NHẬT KÝ TIẾN ĐỘ\n' + hist.map(x => `${x.at} · ${x.text}`).join('\n'))
  return parts.join('\n\n')
}

async function gFetch(url, opts = {}, retried = false) {
  if (!googleToken || Date.now() >= googleTokenExp) {
    const ok = await ensureValidGoogleToken()
    if (!ok) {
      throw Error('Phiên Google Calendar/Tasks cần gia hạn. Bấm "Làm mới kết nối" để nối lại 1 chạm.')
    }
  }
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + googleToken,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {})
    }
  })
  if (res.status === 401 && !retried) {
    setGoogleAccessToken(null)
    if (await trySilentRefreshGoogleToken()) {
      return gFetch(url, opts, true)
    }
    throw Error('Phiên Google đã hết hạn. Hãy bấm "Làm mới kết nối" để tiếp tục.')
  }
  return res
}

export async function checkGoogleConnection() {
  if (!(await ensureValidGoogleToken())) return { ready: false, configured: googleLinked }
  try {
    const [calRes, taskRes] = await Promise.all([
      gFetch('https://www.googleapis.com/calendar/v3/calendars/primary?fields=id,summary'),
      gFetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=1')
    ])
    if (calRes.ok && taskRes.ok) {
      const cal = await calRes.json()
      return { ready: true, configured: true, account: cal.id || googleEmail }
    }
    const errText = await (!calRes.ok ? calRes : taskRes).text()
    return {
      ready: false,
      configured: true,
      error: /has not been used|disabled|accessNotConfigured/i.test(errText)
        ? 'Cần bật Google Calendar API và Google Tasks API trong Google Cloud Console.'
        : 'Google chưa xác nhận quyền truy cập.'
    }
  } catch (e) {
    return { ready: false, configured: true, error: e.message }
  }
}

export async function syncTaskToGoogle(task) {
  if (!(await ensureValidGoogleToken())) return null
  const meta = { ...(task.meta || {}) }
  const yearly = isYearlyTask(task)
  const isCalendar = !!(task.time || yearly)

  try {
    if (isCalendar) {
      const day = task.day || new Date(Date.now() + 25200000).toISOString().slice(0, 10)
      const time = task.time || '07:00'
      const minutes = Number(meta.minutes) || 15
      const startMs = Date.parse(`${day}T${time}:00+07:00`)
      const endIso = new Date(startMs + minutes * 60000).toISOString()

      if (task.removed || (task.done && !yearly && `${day}T${time}` > new Date(Date.now() + 25200000).toISOString().slice(0, 16))) {
        if (meta.gcalId) {
          const del = await gFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(meta.gcalId)}`, { method: 'DELETE' })
          if (del.ok || del.status === 404 || del.status === 410) {
            delete meta.gcalId
            meta.cloud = 'verified'
            return meta
          }
        }
        meta.cloud = 'verified'
        return meta
      }

      const body = {
        summary: (task.done ? '✓ ' : '') + task.title,
        description: buildMemoText(task),
        start: { dateTime: `${day}T${time}:00+07:00`, timeZone: 'Asia/Ho_Chi_Minh' },
        end: { dateTime: endIso, timeZone: 'Asia/Ho_Chi_Minh' },
        ...(yearly ? { recurrence: ['RRULE:FREQ=YEARLY'] } : {})
      }

      let res
      if (meta.gcalId) {
        res = await gFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(meta.gcalId)}`, {
          method: 'PATCH',
          body: JSON.stringify(body)
        })
        if (res.status === 404 || res.status === 410) delete meta.gcalId
      }
      if (!meta.gcalId) {
        res = await gFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          body: JSON.stringify(body)
        })
      }
      if (res.ok) {
        const created = await res.json()
        meta.gcalId = created.id
        meta.cloud = 'verified'
        return meta
      }
      meta.cloud = 'pending'
      return meta
    } else {
      // Google Tasks
      const listId = encodeURIComponent(meta.gtaskListId || '@default')
      if (task.removed) {
        if (meta.gtaskId) {
          const del = await gFetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks/${encodeURIComponent(meta.gtaskId)}`, { method: 'DELETE' })
          if (del.ok || del.status === 404) {
            delete meta.gtaskId
            meta.cloud = 'verified'
            return meta
          }
        }
        meta.cloud = 'verified'
        return meta
      }

      const body = {
        title: task.title,
        notes: buildMemoText(task),
        status: task.done ? 'completed' : 'needsAction',
        ...(task.day ? { due: `${task.day}T00:00:00.000Z` } : {})
      }

      let res
      if (meta.gtaskId) {
        res = await gFetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks/${encodeURIComponent(meta.gtaskId)}`, {
          method: 'PATCH',
          body: JSON.stringify(body)
        })
        if (res.status === 404) delete meta.gtaskId
      }
      if (!meta.gtaskId) {
        res = await gFetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks`, {
          method: 'POST',
          body: JSON.stringify(body)
        })
      }
      if (res.ok) {
        const created = await res.json()
        meta.gtaskId = created.id
        meta.cloud = 'verified'
        return meta
      }
      meta.cloud = 'pending'
      return meta
    }
  } catch {
    meta.cloud = 'pending'
    return meta
  }
}

function toVNDateTime(isoStr) {
  const ms = Date.parse(isoStr)
  if (!Number.isFinite(ms)) return { day: '', time: '' }
  const vnIso = new Date(ms + 25200000).toISOString()
  return { day: vnIso.slice(0, 10), time: vnIso.slice(11, 16) }
}

const DINO_GROUPS = ['Hộp thư', 'ChillDino', 'HTD Class', 'AI & Công nghệ', 'Học tập', 'Nội dung', 'Gia đình', 'Tài chính', 'Ngày đặc biệt', 'Cá nhân']

function parseGoogleNoteMetadata(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim()
  if (!text) return { p: null, group: null, note: '', history: [] }

  let p = null
  let group = null
  const lines = text.split('\n')
  const cleanedLines = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    // Dòng header metadata do Dino/Codex ghi sang Google: "Hộp thư · P1", "ChillDino · P2", "Lịch của mình · uuid..."
    if (i < 4) {
      const pm = line.match(/(?:^|[·|,\s])P([123])(?=$|[·|,\s])/i)
      if (pm) {
        p = Number(pm[1])
        for (const g of DINO_GROUPS) {
          if (line.toLowerCase().includes(g.toLowerCase())) { group = g; break }
        }
        continue
      }
      if (/^Lịch của mình\s*·\s*[a-f0-9-]{8,}/i.test(line)) {
        continue
      }
    }
    cleanedLines.push(lines[i])
  }

  let body = cleanedLines.join('\n').trim()
  let note = ''
  const history = []

  const histIdx = body.search(/(?:^|\n)NHẬT KÝ TIẾN ĐỘ\s*(?:\n|$)/i)
  if (histIdx >= 0) {
    const before = body.slice(0, histIdx).trim()
    const after = body.slice(histIdx).replace(/^(?:\n)?NHẬT KÝ TIẾN ĐỘ\s*(?:\n|$)/i, '').trim()
    note = before.replace(/^GHI CHÚ\s*(?:\n|$)/i, '').trim()
    for (const hLine of after.split('\n')) {
      const m = hLine.trim().match(/^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s*·\s*(.+)$/)
      if (m) history.push({ at: m[1], text: m[2].trim() })
    }
    history.reverse() // Google lưu mới nhất lên đầu, Dino lưu theo thứ tự thời gian tăng dần
  } else {
    note = body.replace(/^GHI CHÚ\s*(?:\n|$)/i, '').trim()
  }

  return { p, group, note: note.slice(0, 4000), history }
}

export async function pullFromGoogle(existingTasks = []) {
  if (!(await ensureValidGoogleToken())) {
    throw Error('Chưa kết nối Google Calendar & Tasks.')
  }

  const all = structuredClone(existingTasks)
  const findByGTask = id => all.find(t => !t.removed && t.meta?.gtaskId === id)
  const findByGCal = id => all.find(t => !t.removed && t.meta?.gcalId === id)
  const findByKey = (title, day, time) => all.find(t =>
    !t.removed &&
    (t.title || '').trim().toLowerCase() === title.trim().toLowerCase() &&
    (t.day || '') === (day || '') &&
    (t.time || '') === (time || '')
  )

  let addedTasks = 0
  let updatedTasks = 0
  let addedEvents = 0
  let updatedEvents = 0

  // 1. Kéo toàn bộ việc từ TẤT CẢ Google Task Lists (có phân trang đầy đủ)
  let listToken = ''
  const taskLists = []
  do {
    const q = listToken ? `&pageToken=${encodeURIComponent(listToken)}` : ''
    const listsRes = await gFetch(`https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100${q}`)
    if (!listsRes.ok) break
    const listsData = await listsRes.json()
    taskLists.push(...(listsData.items || []))
    listToken = listsData.nextPageToken || ''
  } while (listToken)

  for (const list of taskLists) {
    let pageToken = ''
    do {
      const q = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
      const tRes = await gFetch(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks?showCompleted=true&showHidden=true&maxResults=100${q}`)
      if (!tRes.ok) break
      const tData = await tRes.json()
      for (const gt of tData.items || []) {
        const title = String(gt.title || '').trim().slice(0, 180)
        if (!title || gt.deleted) continue
        const day = gt.due ? String(gt.due).slice(0, 10) : ''
        const done = gt.status === 'completed' ? 1 : 0
        const parsed = parseGoogleNoteMetadata(gt.notes)

        let existing = findByGTask(gt.id) || findByKey(title, day, '')
        if (existing) {
          existing.title = title
          existing.day = day
          existing.done = done
          const nextMeta = {
            ...(existing.meta || {}),
            gtaskId: gt.id,
            gtaskListId: list.id,
            cloud: 'verified'
          }
          if (parsed.p != null) {
            nextMeta.p = parsed.p
            nextMeta.star = parsed.p === 1
          }
          if (parsed.group) nextMeta.group = parsed.group
          if (parsed.note) nextMeta.note = parsed.note
          else if (/^(?:Hộp thư|ChillDino|HTD Class|AI & Công nghệ|Học tập|Nội dung|Gia đình|Tài chính|Ngày đặc biệt|Cá nhân)\s*·\s*P[123]/i.test(nextMeta.note || '')) {
            delete nextMeta.note
          }
          if (parsed.history.length && !(nextMeta.history?.length)) nextMeta.history = parsed.history
          existing.meta = nextMeta
          existing.modified = Math.max(Date.now(), (existing.modified || 0) + 1)
          updatedTasks++
        } else {
          const meta = {
            gtaskId: gt.id,
            gtaskListId: list.id,
            cloud: 'verified'
          }
          if (parsed.p != null) {
            meta.p = parsed.p
            meta.star = parsed.p === 1
          }
          if (parsed.group) meta.group = parsed.group
          if (parsed.note) meta.note = parsed.note
          if (parsed.history.length) meta.history = parsed.history
          all.push({
            id: crypto.randomUUID(),
            title,
            day,
            time: '',
            done,
            removed: 0,
            modified: Date.now(),
            meta
          })
          addedTasks++
        }
      }
      pageToken = tData.nextPageToken || ''
    } while (pageToken)
  }

  // 2. Kéo sự kiện từ Google Calendar (60 ngày trước → 180 ngày tới, có phân trang đầy đủ)
  const timeMin = new Date(Date.now() - 60 * 86400000).toISOString()
  const timeMax = new Date(Date.now() + 180 * 86400000).toISOString()
  let calToken = ''
  do {
    const q = calToken ? `&pageToken=${encodeURIComponent(calToken)}` : ''
    const calUrl = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=250${q}`
    const calRes = await gFetch(calUrl)
    if (!calRes.ok) break
    const calData = await calRes.json()
    for (const ev of calData.items || []) {
      if (ev.status === 'cancelled') continue
      const rawTitle = String(ev.summary || '').trim()
      if (!rawTitle) continue
      const done = rawTitle.startsWith('✓ ') ? 1 : 0
      const title = rawTitle.replace(/^✓\s+/, '').slice(0, 180)

      let day = '', time = '', minutes = 30
      if (ev.start?.dateTime) {
        const st = toVNDateTime(ev.start.dateTime)
        day = st.day
        time = st.time
        if (ev.end?.dateTime) {
          const diff = Math.round((Date.parse(ev.end.dateTime) - Date.parse(ev.start.dateTime)) / 60000)
          if (diff >= 1 && diff <= 1440) minutes = diff
        }
      } else if (ev.start?.date) {
        day = String(ev.start.date).slice(0, 10)
        time = ''
      }
      if (!day) continue
      const parsed = parseGoogleNoteMetadata(ev.description)
      const gcalId = ev.id

      let existing = findByGCal(gcalId) || findByKey(title, day, time)
      if (existing) {
        existing.title = title
        existing.day = day
        existing.time = time
        existing.done = done || existing.done
        const nextMeta = {
          ...(existing.meta || {}),
          gcalId,
          minutes,
          cloud: 'verified'
        }
        if (parsed.p != null) {
          nextMeta.p = parsed.p
          nextMeta.star = parsed.p === 1
        }
        if (parsed.group) nextMeta.group = parsed.group
        if (parsed.note) nextMeta.note = parsed.note
        else if (/^Lịch của mình\s*·/i.test(nextMeta.note || '')) {
          delete nextMeta.note
        }
        if (parsed.history.length && !(nextMeta.history?.length)) nextMeta.history = parsed.history
        existing.meta = nextMeta
        existing.modified = Math.max(Date.now(), (existing.modified || 0) + 1)
        updatedEvents++
      } else {
        const meta = {
          gcalId,
          minutes,
          cloud: 'verified'
        }
        if (parsed.p != null) {
          meta.p = parsed.p
          meta.star = parsed.p === 1
        }
        if (parsed.group) meta.group = parsed.group
        if (parsed.note) meta.note = parsed.note
        if (parsed.history.length) meta.history = parsed.history
        all.push({
          id: crypto.randomUUID(),
          title,
          day,
          time,
          done,
          removed: 0,
          modified: Date.now(),
          meta
        })
        addedEvents++
      }
    }
    calToken = calData.nextPageToken || ''
  } while (calToken)

  return {
    rows: all,
    stats: { addedTasks, updatedTasks, addedEvents, updatedEvents }
  }
}
