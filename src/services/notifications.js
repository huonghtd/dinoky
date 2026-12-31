// Dịch vụ Thông báo nhắc việc, khung giờ cố định & cảnh báo sổ thu chi gia đình (0% CPU nền khi tắt)
import { todayVN } from '../shared/date-vn.js'

const PREF_KEY = 'dino.notify.prefs.v1'
const SENT_KEY = 'dino.notify.sent.v1'

const DEFAULT_PREFS = {
  enabled: false,
  before15m: true,
  atTime: true,
  morningTime: '07:30',
  eveningTime: '21:00',
  familyExpense: true,
  sound: true
}

export function getNotifyPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) || '{}')
    return { ...DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function saveNotifyPrefs(patch) {
  const next = { ...getNotifyPrefs(), ...patch }
  localStorage.setItem(PREF_KEY, JSON.stringify(next))
  return next
}

function loadSentMap() {
  try {
    const data = JSON.parse(localStorage.getItem(SENT_KEY) || '{}')
    const today = todayVN()
    return data.date === today ? { date: today, keys: data.keys || {} } : { date: today, keys: {} }
  } catch {
    return { date: todayVN(), keys: {} }
  }
}

function markSent(key) {
  const map = loadSentMap()
  map.keys[key] = Date.now()
  localStorage.setItem(SENT_KEY, JSON.stringify(map))
}

function wasSent(key) {
  return !!loadSentMap().keys[key]
}

export function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const now = ctx.currentTime
    ;[587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.12)
      gain.gain.setValueAtTime(0.001, now + i * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.12 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.35)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.12)
      osc.stop(now + i * 0.12 + 0.38)
    })
    setTimeout(() => ctx.close().catch(() => {}), 900)
  } catch {}
}

export async function requestNotifyPermission() {
  if (!('Notification' in window)) throw new Error('Trình duyệt này chưa hỗ trợ thông báo hệ thống.')
  if (Notification.permission === 'granted') return 'granted'
  return Notification.requestPermission()
}

export function sendDinoNotification(title, body, { tag, onClick } = {}) {
  const prefs = getNotifyPrefs()
  if (prefs.sound) playChime()
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  try {
    const n = new Notification(title, { body, icon: './icon-192.png', badge: './icon-192.png', tag: tag || undefined, silent: false })
    n.onclick = () => {
      try { window.focus() } catch {}
      onClick?.()
      n.close()
    }
    return true
  } catch {
    return false
  }
}

function hmToMinutes(hm) {
  const m = typeof hm === 'string' ? hm.match(/^(\d{1,2}):(\d{2})/) : null
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export function startNotificationWatcher({ getSnapshot, toast } = {}) {
  let knownTxIds = new Set()
  let initializedTx = false

  function seedKnownTransactions() {
    try {
      const txs = getSnapshot?.()?.finance?.items || []
      knownTxIds = new Set(txs.map(t => t.id).filter(Boolean))
      initializedTx = true
    } catch {}
  }

  function checkSchedule() {
    const prefs = getNotifyPrefs()
    if (!prefs.enabled) return
    if ('Notification' in window && Notification.permission !== 'granted') return
    const snap = getSnapshot?.()
    if (!snap) return

    const now = new Date()
    const today = todayVN()
    const nowMin = now.getHours() * 60 + now.getMinutes()
    const tasks = Array.isArray(snap.tasks) ? snap.tasks : []

    for (const t of tasks) {
      if (!t || t.done || t.day !== today || !t.time) continue
      const taskMin = hmToMinutes(t.time)
      if (taskMin == null) continue
      const diff = taskMin - nowMin
      if (prefs.before15m && diff <= 15 && diff > 1) {
        const key = `task15:${t.id}:${t.time}`
        if (!wasSent(key)) {
          markSent(key)
          sendDinoNotification(`⏰ Sắp đến giờ (${t.time})`, t.title || 'Công việc đã lên lịch', { tag: key })
        }
      } else if (prefs.atTime && diff <= 1 && diff >= -3) {
        const key = `task0:${t.id}:${t.time}`
        if (!wasSent(key)) {
          markSent(key)
          sendDinoNotification(`🔔 Đến giờ: ${t.time}`, t.title || 'Công việc đã lên lịch', { tag: key })
        }
      }
    }

    const mMin = hmToMinutes(prefs.morningTime)
    if (mMin != null && nowMin >= mMin && nowMin <= mMin + 2) {
      const key = `morning:${prefs.morningTime}`
      if (!wasSent(key)) {
        markSent(key)
        const pendingToday = tasks.filter(t => !t.done && (!t.day || t.day <= today)).length
        sendDinoNotification('🌤 Chào buổi sáng — Điểm ngày cùng Dino!', pendingToday ? `Hôm nay có ${pendingToday} việc cần lưu ý.` : 'Chúc bạn một ngày mới năng lượng!', { tag: key })
      }
    }

    const eMin = hmToMinutes(prefs.eveningTime)
    if (eMin != null && nowMin >= eMin && nowMin <= eMin + 2) {
      const key = `evening:${prefs.eveningTime}`
      if (!wasSent(key)) {
        markSent(key)
        sendDinoNotification('🌙 Nhắc cuối ngày từ Dino', 'Đừng quên tick Thói quen và ghi lại Thu chi trong ngày nhé!', { tag: key })
      }
    }
  }

  function notifyRemoteFinanceUpdates(remoteData, currentPayer) {
    const prefs = getNotifyPrefs()
    const txs = remoteData?.finance?.items || []
    if (!initializedTx) {
      knownTxIds = new Set(txs.map(t => t.id).filter(Boolean))
      initializedTx = true
      return
    }
    const added = txs.filter(t => t?.id && !knownTxIds.has(t.id))
    for (const t of txs) if (t?.id) knownTxIds.add(t.id)
    if (!prefs.enabled || !prefs.familyExpense || !added.length) return
    const fromOther = added.filter(t => !currentPayer || t.payer !== currentPayer)
    if (!fromOther.length) return
    const latest = fromOther[0]
    const amt = Number(latest.amount || 0).toLocaleString('vi-VN') + 'đ'
    const label = `${latest.payer || 'Thành viên'} vừa ghi: ${latest.note || latest.category || 'Khoản mới'} (${amt})`
    sendDinoNotification('💳 Sổ thu chi gia đình vừa cập nhật', label, {
      tag: `tx:${latest.id}`,
      onClick: () => document.getElementById('finance')?.click()
    })
    toast?.(label)
  }

  seedKnownTransactions()
  const timer = setInterval(() => {
    const p = getNotifyPrefs()
    if (p.enabled && 'Notification' in window && Notification.permission === 'granted') checkSchedule()
  }, 60000)
  setTimeout(checkSchedule, 4000)

  return { checkNow: checkSchedule, notifyRemoteFinanceUpdates, stop: () => clearInterval(timer) }
}
