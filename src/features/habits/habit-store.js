// Nghiệp vụ & Kho lưu trữ Thói quen (Habit Tracker) — Zero DOM, Zero Cross-Feature
import { readHabits, writeHabits } from '../../shared/storage.js'
import { DAYS_VN, todayVN, shiftDay, dowVN } from '../../shared/date-vn.js'

function hNum(v, min, max) {
  if (!Number.isInteger(v) || v < min || v > max) throw Error('Số lượng không hợp lệ.')
  return v
}

function hDate(d) {
  if (!/^20\d\d-\d\d-\d\d$/.test(d) || !Number.isFinite(Date.parse(d)) || shiftDay(d, 0) !== d || d > todayVN()) {
    throw Error('Chọn ngày hợp lệ, tối đa là hôm nay.')
  }
  return d
}

export function isHabitPaused(h) {
  return (h.breaks || []).some(b => !b[1])
}

export function isHabitDue(h, d) {
  return d >= h.start && !(h.breaks || []).some(([a, b]) => d >= a && (!b || d < b)) && (!h.days?.length || h.days.includes(dowVN(d) + 1))
}

export function habitWeekProgress(h, d) {
  const mon = shiftDay(d, -dowVN(d))
  const dates = DAYS_VN.map((_, i) => shiftDay(mon, i)).filter(x => isHabitDue(h, x))
  const n = dates.filter(x => (h.log?.[x] || 0) >= h.goal).length
  const goal = h.weekly ? Math.min(h.weekly, dates.length) : dates.length
  return { n, goal }
}

export function habitDayProgress(h, d) {
  const week = habitWeekProgress(h, d)
  return { due: isHabitDue(h, d) && (!h.weekly || week.n < week.goal || !!h.log?.[d]), value: h.log?.[d] || 0, week }
}

export function habitStreak(h) {
  const t = todayVN()
  const step = h.weekly ? 7 : 1
  let run = 0
  let best = 0
  for (let d = h.weekly ? shiftDay(h.start, -dowVN(h.start)) : h.start; d <= t; d = shiftDay(d, step)) {
    const w = h.weekly ? habitWeekProgress(h, d) : null
    if (w ? !w.goal : !isHabitDue(h, d)) continue
    if (w ? w.n >= w.goal : (h.log?.[d] || 0) >= h.goal) run++
    else if (shiftDay(d, step) <= t) run = 0
    best = Math.max(best, run)
  }
  return [run, best]
}

function hRules(x) {
  const days = [...new Set(x.days || [])].map(n => hNum(n, 1, 7)).sort()
  const weekly = hNum(x.weekly ?? 0, 0, 7)
  if (days.length && weekly) throw Error('Chọn thứ cố định hoặc số buổi linh hoạt.')
  const unit = String(x.unit || 'lần').trim()
  if (!unit || unit.length > 18) throw Error('Kiểm tra đơn vị.')
  return { goal: hNum(x.goal ?? 1, 1, 100000), unit, days, weekly, icon: String(x.icon || '🌱').slice(0, 12) }
}

export function getHabitsState() {
  const prev = readHabits()
  return { version: prev.version, day: todayVN(), items: prev.items }
}

export function mutateHabits(args) {
  const prev = readHabits()
  const list = structuredClone(prev.items)
  const now = todayVN()
  let version = prev.version
  const day = hDate(args.day || now)

  if (args.version !== version) throw Error('Dữ liệu vừa thay đổi. Tải lại thói quen rồi kiểm tra trước khi ghi.')
  if (!Array.isArray(args.items) || !args.items.length || args.items.length > 30) throw Error('Cần từ 1 đến 30 thao tác.')

  for (const x of args.items) {
    const name = String(x.name || '').trim().normalize('NFC').replace(/\s+/g, ' ')
    if (!name || name.length > 80) throw Error('Tên thói quen cần từ 1 đến 80 ký tự.')
    const same = list.find(h => h.name.toLowerCase() === name.toLowerCase())
    const h = x.id ? list.find(j => j.id === x.id) : same
    if (x.action === 'create') {
      if (same) throw Error('Đã có thói quen “' + name + '”.')
      if (list.length >= 100) throw Error('Tối đa 100 thói quen.')
      const start = x.day || now
      if (!/^20\d\d-\d\d-\d\d$/.test(start) || !Number.isFinite(Date.parse(start)) || shiftDay(start, 0) !== start) throw Error('Kiểm tra ngày bắt đầu.')
      list.push({ id: crypto.randomUUID(), name, ...hRules(x), start, breaks: [], log: {} })
      continue
    }
    if (!h) throw Error('Không tìm thấy thói quen “' + name + '”.')
    if (x.action === 'edit') {
      if (same && same !== h) throw Error('Tên này đã có.')
      Object.assign(h, hRules({ ...h, ...x }), { name })
    } else if (x.action === 'set') {
      const d = hDate(x.day || now)
      if (!isHabitDue(h, d)) throw Error('Ngày này nằm ngoài lịch hoặc đang tạm nghỉ.')
      const n = hNum(x.value ?? h.goal, 0, 1000000)
      if (n) h.log[d] = n
      else delete h.log[d]
    } else if (x.action === 'pause') {
      if (!h.breaks.some(b => !b[1])) h.breaks.push([h.log[now] ? shiftDay(now, 1) : now, null])
    } else if (x.action === 'resume') {
      const last = h.breaks.at(-1)
      if (last && !last[1]) {
        if (last[0] >= now) h.breaks.pop()
        else last[1] = now
      }
    } else {
      throw Error('Thao tác chưa hỗ trợ.')
    }
  }
  version++
  writeHabits({ version, items: list })
  return { version, day, items: list }
}
