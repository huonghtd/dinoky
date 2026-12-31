// Kho lưu trữ & điều phối dữ liệu Công việc trực tiếp (KHÔNG monkey-patch window.fetch)
import { readTasks, writeTasks } from '../../shared/storage.js'
import { todayVN, vnIso, fmtDM } from '../../shared/date-vn.js'
import { getGoogleTokenState, syncTaskToGoogle, pullFromGoogle } from '../../services/google-calendar.js'
import { isYearly, periodOf, flexOrder, applyNotes, enrichTask } from './task-domain.js'

export function getActiveTasks() {
  return readTasks().filter(t => !t.removed).map(enrichTask)
}

export async function saveTaskRows(input) {
  const rows = Array.isArray(input) ? input : [input]
  if (!rows.length || rows.length > 50) throw Error('Dữ liệu việc không hợp lệ')
  const all = readTasks()
  const byId = new Map(all.map(t => [t.id, t]))
  const touched = []

  for (const row of rows) {
    const { id, title, day, time, done, removed, meta = {}, annotation, modified } = row
    if (
      !/^[a-f0-9-]{36}$/.test(id) ||
      typeof title !== 'string' || !title.trim() || title.length > 180 ||
      typeof day !== 'string' || typeof time !== 'string' ||
      (!day && time) ||
      (day && (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)) ||
      (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
      !meta || typeof meta !== 'object' || JSON.stringify(meta).length > 82000
    ) {
      throw Error('Dữ liệu việc không hợp lệ')
    }
    const prior = byId.get(id)
    if (prior && modified !== prior.modified && (annotation || prior.meta?.memoTracked)) {
      throw Error('Việc đã thay đổi. Hãy đọc lại trước khi lưu.')
    }
    const nextMeta = { ...meta }
    if (prior?.meta?.gcalId && !nextMeta.gcalId) nextMeta.gcalId = prior.meta.gcalId
    if (prior?.meta?.gtaskId && !nextMeta.gtaskId) nextMeta.gtaskId = prior.meta.gtaskId
    if (getGoogleTokenState().connected) nextMeta.cloud = 'pending'
    else delete nextMeta.cloud
    applyNotes(nextMeta, prior, annotation)
    const nextRow = {
      id,
      title: title.trim(),
      day,
      time,
      done: done ? 1 : 0,
      removed: removed ? 1 : 0,
      modified: Math.max(Date.now(), (prior?.modified || 0) + 1),
      meta: nextMeta
    }
    byId.set(id, nextRow)
    touched.push(nextRow)
  }
  writeTasks([...byId.values()])

  if (getGoogleTokenState().connected) {
    for (const item of touched) {
      const syncedMeta = await syncTaskToGoogle(item)
      if (syncedMeta) {
        item.meta = syncedMeta
        byId.set(item.id, item)
      }
    }
    writeTasks([...byId.values()])
  }
  return getActiveTasks()
}

export async function retryPendingGoogle() {
  if (!getGoogleTokenState().connected) return getActiveTasks()
  const all = readTasks()
  const byId = new Map(all.map(t => [t.id, t]))
  const pending = all.filter(t => !t.removed && (t.meta?.cloud === 'pending' || (!t.meta?.cloud && !t.done))).slice(0, 20)
  for (const item of pending) {
    const syncedMeta = await syncTaskToGoogle(item)
    if (syncedMeta) {
      item.meta = syncedMeta
      byId.set(item.id, item)
    }
  }
  if (pending.length) writeTasks([...byId.values()])
  const pulled = await pullFromGoogle(readTasks())
  writeTasks(pulled.rows)
  return getActiveTasks()
}

export async function pullGoogleTasksAndCalendar() {
  const pulled = await pullFromGoogle(readTasks())
  writeTasks(pulled.rows)
  return pulled.stats
}

export function moveTask(args) {
  const all = readTasks()
  const active = all.filter(t => !t.removed)
  const t = active.find(x => x.id === args.id)
  if (!t || t.done || isYearly(t) || t.title.startsWith('Nhắc trước · ')) {
    return { error: 'Chỉ sửa việc đơn chưa xong.' }
  }
  if (t.modified !== args.version) return { error: 'Việc vừa thay đổi. Hãy xem lại lịch trước khi sửa.' }
  const day = args.day ?? t.day
  const time = args.time ?? t.time
  if (typeof day !== 'string' || typeof time !== 'string' || !!time !== !!t.time) {
    return { error: 'Giữ việc không giờ ở Tasks và việc có giờ ở Calendar.' }
  }
  if (day && day < todayVN()) return { error: 'Ngày mới đã qua.' }
  if (time && day + 'T' + time < vnIso().slice(0, 16)) return { error: 'Giờ hẹn đã qua.' }
  if (active.some(x => x.id !== t.id && !x.done && x.day === day && x.time === time && x.title.toLowerCase() === t.title.toLowerCase())) {
    return { error: 'Đã có việc trùng tên tại thời điểm này.' }
  }
  if ((day !== t.day || time !== t.time) && active.some(x => !x.done && x.title === 'Nhắc trước · ' + t.title + ' (' + fmtDM(t.day) + ' ' + t.time + ')')) {
    return { error: 'Có mốc nhắc riêng. Hãy kiểm tra cả hai mốc trong Dino trước khi dời.' }
  }
  t.day = day
  t.time = time
  t.modified = Math.max(Date.now(), t.modified + 1)
  writeTasks(all)
  return {
    items: [{ id: t.id, version: t.modified, title: t.title, day: t.day, time: t.time, done: !!t.done, google: 'local' }],
    rows: getActiveTasks()
  }
}

export function arrangeTask(a) {
  const allRaw = readTasks()
  const all = allRaw.filter(t => !t.removed)
  const t = all.find(x => x.id === a.id)
  if (!t || t.modified !== a.version || t.done || isYearly(t) || /^Nhắc trước · /.test(t.title)) {
    return { ok: false, error: 'Việc đã đổi hoặc không thể di chuyển. Làm mới bảng để kiểm tra.' }
  }
  const edits = new Map()
  const change = x => {
    if (!edits.has(x.id)) {
      edits.set(x.id, { ...x, meta: { ...x.meta }, old: x.modified, modified: Math.max(Date.now(), x.modified + 1) })
    }
    return edits.get(x.id)
  }
  const next = change(t)
  let paired = false

  if (a.kind === 'quad' && Number.isInteger(a.quad) && a.quad >= 0 && a.quad < 4) {
    Object.assign(next.meta, { quad: a.quad, p: [1, 2, 3, 3][a.quad], star: a.quad === 0 })
  } else if (a.kind === 'frog') {
    Object.assign(next.meta, { frogDay: todayVN(), frogAt: Date.now() })
  } else if (a.kind === 'slot') {
    const { day, time, period } = a
    if (typeof day !== 'string' || !day || typeof time !== 'string' || Boolean(time) !== Boolean(t.time) || !['am', 'pm'].includes(period) || (time && (time < '12:00' ? 'am' : 'pm') !== period)) {
      return { ok: false, error: 'Kiểm tra ngày và buổi.' }
    }
    if (day !== t.day || time !== t.time) {
      if (day < todayVN()) return { ok: false, error: 'Ngày này đã qua. Chị chọn ngày khác nhé.' }
      if (time && day + 'T' + time < vnIso().slice(0, 16)) return { ok: false, error: 'Giờ hẹn đã qua.' }
      if (all.some(x => x.id !== t.id && !x.done && x.day === day && x.time === time && x.title.toLowerCase() === t.title.toLowerCase())) {
        return { ok: false, error: 'Đã có việc cùng tên ở mốc này.' }
      }
      next.day = day
      next.time = time
      if (time) {
        const alerts = all.filter(x => !x.done && x.title === 'Nhắc trước · ' + t.title + ' (' + fmtDM(t.day) + ' ' + t.time + ')')
        if (alerts.length > 1) return { ok: false, error: 'Có nhiều lời nhắc trùng. Chị kiểm tra trước khi dời nhé.' }
        for (const x of alerts) {
          const stamp = y => Date.parse(y.day + 'T' + y.time + ':00Z')
          const moved = new Date(stamp(x) + stamp(next) - stamp(t)).toISOString()
          if (moved.slice(0, 16) < vnIso().slice(0, 16)) {
            return { ok: false, error: 'Mốc nhắc trước sẽ rơi vào quá khứ. Hãy sửa lời nhắc trước khi dời.' }
          }
          Object.assign(change(x), { title: 'Nhắc trước · ' + t.title + ' (' + fmtDM(day) + ' ' + time + ')', day: moved.slice(0, 10), time: moved.slice(11, 16) })
          paired = true
        }
      }
    }
    if (!time) {
      if (period !== periodOf(t) && / \((sáng|trưa|chiều|tối)\)$/iu.test(t.title)) {
        next.title = t.title.replace(/ \((sáng|trưa|chiều|tối)\)$/iu, period === 'am' ? ' (sáng)' : ' (chiều)')
      }
      next.meta.period = period
      const rows = all.filter(x => x.id !== t.id && !x.done && !x.time && x.day === day && periodOf(x) === period && !isYearly(x) && !/^Nhắc trước · /.test(x.title)).sort(flexOrder)
      const index = a.before ? rows.findIndex(x => x.id === a.before) : rows.length
      if (index < 0) return { ok: false, error: 'Thứ tự đã thay đổi. Làm mới rồi thử lại.' }
      rows.splice(index, 0, t)
      rows.forEach((x, i) => { if (x.meta.pos !== i) change(x).meta.pos = i })
    }
  } else {
    return { ok: false, error: 'Đích chưa hợp lệ.' }
  }

  const byId = new Map(allRaw.map(x => [x.id, x]))
  for (const u of edits.values()) {
    if (JSON.stringify(u.meta).length > 82000) return { ok: false, error: 'Thông tin việc quá dài.' }
    const { old, ...clean } = u
    byId.set(clean.id, clean)
  }
  writeTasks([...byId.values()])
  return { ok: true, rows: getActiveTasks(), synced: null, paired }
}
