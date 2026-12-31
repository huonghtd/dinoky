// Giao diện Thói quen (Quick chips · Bảng tuần · Báo cáo tháng) — KHÔNG polling 15s
import { DAYS_VN, todayVN, vnIso, shiftDay, dowVN, fmtDM } from '../../shared/date-vn.js'
import { el, btn } from '../../shared/dom.js'
import {
  getHabitsState, mutateHabits, isHabitDue, isHabitPaused,
  habitWeekProgress, habitDayProgress, habitStreak
} from './habit-store.js'

export function createHabitView(toast) {
  let state = getHabitsState()
  let busy = false
  let hMonth = todayVN().slice(0, 7)
  let hOffset = 0
  let hUndo = null

  const hNode = (tag, text = '', cls = '') => el(tag, text, 'hbt ' + cls)
  const hBtn = (text, action, cls = '', label = text) => {
    const b = btn(text, action, 'hbt ' + cls)
    b.type = 'button'
    b.setAttribute('aria-label', label)
    b.title = label
    return b
  }

  function paintAll() {
    for (const node of document.querySelectorAll('[data-habit]')) {
      const left = node.querySelector('.hScroll')?.scrollLeft || 0
      node.replaceChildren()
      const type = node.dataset.habit
      if (type === 'quick') drawQuick(node)
      if (type === 'week') drawTable(node)
      if (type === 'month') drawReport(node)
      if (node.querySelector('.hScroll')) node.querySelector('.hScroll').scrollLeft = left
    }
  }

  function reload() {
    if (busy || document.querySelector('.hDialog[open]')) return
    state = getHabitsState()
    hUndo = null
    paintAll()
  }

  function write(item, dialog) {
    if (busy) return
    busy = true
    const old = state.items.find(h => h.id === item.id)
    const undo = item.action === 'set' && old ? { ...item, value: old.log[item.day] || 0 } : null
    const prev = state
    document.body.classList.add('hSaving')
    try {
      state = mutateHabits({ version: prev.version, items: [item] })
      hUndo = undo
      dialog?.close()
      toast(undo ? item.name + ' · ' + item.value + ' ' + old.unit : 'Đã lưu · ' + item.name, undo ? () => {
        if (hUndo === undo) write(undo)
        else toast('Dữ liệu đã thay đổi. Chị mở lại ngày cần sửa.')
      } : null)
    } catch (e) {
      state = prev
      hUndo = null
      const msg = e.message || 'Chưa lưu được thói quen.'
      if (dialog) dialog.querySelector('.hErr').textContent = msg
      else toast(msg)
    } finally {
      document.body.classList.remove('hSaving')
      busy = false
      paintAll()
    }
  }

  const setVal = (h, day, value, d) => write({ name: h.name, id: h.id, action: 'set', day, value }, d)
  const tick = (h, day) => (h.goal === 1 && h.unit === 'lần' ? setVal(h, day, h.log[day] ? 0 : 1) : openAmount(h, day))

  function hDialog(title) {
    const d = hNode('dialog', '', 'hDialog')
    const bar = hNode('div', '', 'hFlex')
    const err = hNode('p', '', 'hErr')
    bar.append(hNode('h2', title), hBtn('×', () => d.close(), '', 'Đóng'))
    err.setAttribute('role', 'alert')
    d.append(bar, err)
    d.onclose = () => d.remove()
    document.body.append(d)
    return d
  }

  function hInput(d, label, value, type = 'text') {
    const l = hNode('label', label)
    const x = hNode('input')
    x.type = type
    x.value = value
    l.append(x)
    d.append(l)
    return x
  }

  function openAmount(h, day) {
    const d = hDialog(h.icon + ' ' + h.name + ' · ' + fmtDM(day))
    const n = h.log[day] || 0
    const x = hInput(d, 'Tổng đã thực hiện (' + h.unit + ') · Mục tiêu ' + h.goal, n, 'number')
    x.min = 0
    x.step = 1
    const actions = hNode('div', '', 'hChips')
    for (const i of [-1, 1, 5, 10]) actions.append(hBtn(i > 0 ? '+' + i : '−1', () => { x.value = Math.max(0, +x.value + i) }))
    actions.append(hBtn('Đủ ' + h.goal, () => { x.value = h.goal }), hBtn('Đặt lại', () => { x.value = 0 }))
    const saveVal = () => {
      if (x.value !== '' && x.checkValidity()) setVal(h, day, +x.value, d)
      else d.querySelector('.hErr').textContent = 'Nhập số nguyên từ 0.'
    }
    x.onkeydown = e => { if (e.key === 'Enter') saveVal() }
    d.append(actions, hBtn('Lưu kết quả', saveVal, 'hMain'))
    d.showModal()
  }

  function openEditor(h = {}) {
    const d = hDialog(h.id ? 'Chỉnh thói quen' : 'Thêm thói quen')
    const name = hInput(d, 'Tên thói quen', h.name || '')
    name.maxLength = 80
    name.placeholder = 'Ví dụ: Đọc sách'
    const icons = hNode('div', '', 'hChips')
    let icon = h.icon || '🌱'
    for (const s of ['🌱', '📚', '🚶', '💧', '🌙', '🧘', '🎯', '💛', '🎧', '✍️']) {
      const b = hBtn(s, () => {
        icon = s
        for (const c of icons.children) c.classList.toggle('hGood', c === b)
      }, s === icon ? 'hGood' : '')
      icons.append(b)
    }
    d.append(icons)
    const pair = hNode('div', '', 'hPair')
    d.append(pair)
    const goal = hInput(pair, 'Mục tiêu mỗi ngày', h.goal || 1, 'number')
    goal.min = 1
    const unit = hInput(pair, 'Đơn vị', h.unit || 'lần')
    unit.maxLength = 18
    d.append(hNode('small', 'Dùng 1 lần để tích nhanh. Hoặc nhập phút, cốc, trang…'))
    const freq = hNode('select')
    freq.setAttribute('aria-label', 'Tần suất')
    for (const s of ['Hằng ngày', 'Chọn các thứ trong tuần', 'Số buổi linh hoạt mỗi tuần']) freq.add(new Option(s, s))
    freq.selectedIndex = h.weekly ? 2 : h.days?.length ? 1 : 0
    const pick = hNode('div', '', 'hChips')
    const ds = new Set(h.days || [])
    DAYS_VN.forEach((n, i) => {
      const b = hBtn(n, () => {
        ds.has(i + 1) ? ds.delete(i + 1) : ds.add(i + 1)
        b.classList.toggle('hGood', ds.has(i + 1))
      }, ds.has(i + 1) ? 'hGood' : '')
      pick.append(b)
    })
    d.append(freq, pick)
    const weekly = hInput(d, 'Số buổi mỗi tuần', h.weekly || 3, 'number')
    weekly.min = 1
    weekly.max = 7
    const start = hInput(d, 'Bắt đầu từ', h.start || todayVN(), 'date')
    start.disabled = !!h.id
    const refresh = () => {
      pick.hidden = freq.selectedIndex !== 1
      weekly.parentElement.hidden = freq.selectedIndex !== 2
    }
    freq.onchange = refresh
    refresh()
    const fail = s => { d.querySelector('.hErr').textContent = s }
    d.append(hBtn(h.id ? 'Lưu thay đổi' : 'Tạo thói quen', () => {
      if (!name.value.trim() || !unit.value.trim() || !start.value) return fail('Chị điền tên, đơn vị và ngày bắt đầu nhé.')
      if (freq.selectedIndex === 1 && !ds.size) return fail('Chọn ít nhất một thứ.')
      if (freq.selectedIndex === 2 && !+weekly.value) return fail('Chọn từ 1 đến 7 buổi.')
      write({
        action: h.id ? 'edit' : 'create',
        id: h.id,
        name: name.value.trim(),
        icon,
        goal: +goal.value,
        unit: unit.value.trim(),
        weekly: freq.selectedIndex === 2 ? +weekly.value : 0,
        days: freq.selectedIndex === 1 ? [...ds] : [],
        day: start.value
      }, d)
    }, 'hMain'))

    if (h.id) {
      d.append(hBtn(isHabitPaused(h) ? 'Tiếp tục theo dõi' : 'Tạm nghỉ', () => write({ action: isHabitPaused(h) ? 'resume' : 'pause', name: h.name, id: h.id }, d)))
      const more = hNode('details')
      more.append(hNode('summary', 'Nhắc qua Google Calendar'))
      const time = hInput(more, 'Giờ nhắc', '07:00', 'time')
      more.append(hBtn('Mở lịch để tạo nhắc', () => {
        if (!time.value) return
        let date = h.start > todayVN() ? h.start : todayVN()
        if (date === todayVN() && time.value <= vnIso().slice(11, 16)) date = shiftDay(date, 1)
        while (h.days.length && !h.days.includes(dowVN(date) + 1)) date = shiftDay(date, 1)
        const stamp = n => new Date(Date.parse(date + 'T' + time.value + ':00+07:00') + n * 60000).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
        const q = new URLSearchParams({ action: 'TEMPLATE', text: h.name, dates: stamp(0) + '/' + stamp(10), ctz: 'Asia/Ho_Chi_Minh' })
        if (!h.weekly) q.set('recur', h.days.length ? 'RRULE:FREQ=WEEKLY;BYDAY=' + h.days.map(n => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'][n - 1]).join(',') : 'RRULE:FREQ=DAILY')
        window.open('https://calendar.google.com/calendar/render?' + q, '_blank', 'noopener,noreferrer')
      }))
      d.append(more)
    }
    d.showModal()
  }

  function drawQuick(node) {
    const t = todayVN()
    const live = state.items.filter(h => !isHabitPaused(h) && habitDayProgress(h, t).due)
    const count = live.filter(h => (h.log[t] || 0) >= h.goal).length
    const top = hNode('div', '', 'hFlex')
    top.append(hNode('h3', 'Thói quen hôm nay'), hNode('b', live.length ? count + ' / ' + live.length : '', 'hScore'), hBtn('＋ Thêm', () => openEditor(), 'hNew', 'Thêm thói quen'))
    node.append(top)
    if (!live.length) {
      node.append(hNode('small', state.items.length ? 'Hôm nay không còn thói quen đến lượt.' : 'Bắt đầu với một thói quen nhỏ, như đọc 10 trang mỗi tối.'))
      return
    }
    const meter = hNode('div', '', 'hTrack')
    const fill = hNode('i')
    fill.style.width = (count * 100) / live.length + '%'
    meter.append(fill)
    const chips = hNode('div', '', 'hChips')
    for (const h of live) {
      const n = h.log[t] || 0
      const done = n >= h.goal
      const b = hBtn((done ? '✓ ' : h.icon + ' ') + h.name + (h.goal > 1 || h.unit !== 'lần' ? ' · ' + n + '/' + h.goal + ' ' + h.unit : ''), () => tick(h, t), done ? 'hGood' : n ? 'hPart' : '')
      b.setAttribute('aria-pressed', String(done))
      chips.append(b)
      if (h.goal > 1 && !done) chips.append(hBtn('+1', () => setVal(h, t, n + 1), 'hPlus', 'Thêm 1 ' + h.unit + ' · ' + h.name))
    }
    node.append(meter, chips)
    if (count === live.length) {
      const tip = hNode('div', 'Chị đã hoàn thành tất cả thói quen hôm nay!', 'hFlex')
      const avatar = el('img', '')
      avatar.src = document.querySelector('header img')?.src || './dino.svg'
      avatar.alt = 'Dino'
      avatar.width = 42
      tip.prepend(avatar)
      node.append(tip)
    }
  }

  function drawTable(node) {
    const t = todayVN()
    const dates = DAYS_VN.map((_, i) => shiftDay(t, i - dowVN(t) + hOffset * 7))
    const top = hNode('div', '', 'hFlex')
    top.append(hNode('h2', 'Thói quen'), hNode('small', fmtDM(dates[0]) + ' – ' + fmtDM(dates[6])), hBtn('‹', () => { hOffset--; paintAll() }, '', 'Tuần trước'), hBtn('Tuần này', () => { hOffset = 0; paintAll() }), hBtn('›', () => { hOffset++; paintAll() }, '', 'Tuần sau'))
    node.append(top)
    if (!state.items.length) {
      node.append(hNode('p', 'Chọn một gợi ý để chỉnh mục tiêu và ngày bắt đầu.'))
      const picks = hNode('div', '', 'hChips')
      for (const [icon, name, goal, unit, weekly] of [['📚', 'Đọc sách', 10, 'trang', 0], ['🚶', 'Đi bộ', 30, 'phút', 3], ['💧', 'Uống nước', 8, 'cốc', 0], ['🌙', 'Ngủ đúng giờ', 1, 'lần', 0]]) {
        picks.append(hBtn(icon + ' ' + name, () => openEditor({ name, icon, goal, unit, weekly })))
      }
      node.append(picks, hBtn('＋ Tạo thói quen khác', () => openEditor(), 'hNew'))
      return
    }
    const wrap = hNode('div', '', 'hScroll')
    const table = hNode('table')
    const tr = table.insertRow()
    tr.append(hNode('th', 'Thói quen'))
    for (const d of dates) tr.append(hNode('th', DAYS_VN[dowVN(d)] + ' · ' + fmtDM(d), d === t ? 'hNow' : ''))
    tr.append(hNode('th', 'Đạt'))
    for (const h of state.items) {
      const r = table.insertRow()
      const name = hNode('th')
      const w = habitWeekProgress(h, dates[0])
      name.append(hBtn(h.icon + ' ' + h.name, () => openEditor(h), 'hName', 'Sửa ' + h.name), hNode('small', isHabitPaused(h) ? 'Đang nghỉ' : h.weekly ? h.weekly + ' buổi/tuần' : h.goal + ' ' + h.unit + ' / ngày'))
      r.append(name)
      for (const d of dates) {
        const c = r.insertCell()
        const n = h.log[d] || 0
        const ok = n >= h.goal
        const active = isHabitDue(h, d)
        const b = hBtn(!active && !n ? '—' : ok ? '✓' : n ? String(n) : '○', () => tick(h, d), ok ? 'hGood' : n ? 'hPart' : '', h.name + ' · ' + fmtDM(d) + ' · ' + n + '/' + h.goal + ' ' + h.unit)
        if (d === t) c.className = 'hNow'
        b.disabled = d > t || !active
        c.append(b)
      }
      r.insertCell().append(hNode('b', w.goal ? w.n + '/' + w.goal : '—', 'hScore'))
    }
    wrap.append(table)
    node.append(wrap, hBtn('＋ Thêm thói quen', () => openEditor(), 'hNew'))
  }

  function drawReport(node) {
    const t = todayVN()
    const top = hNode('div', '', 'hFlex')
    const change = n => { hMonth = shiftDay(hMonth + '-01', n < 0 ? -1 : 32).slice(0, 7); paintAll() }
    top.append(hNode('h3', 'Thói quen · ' + hMonth.slice(5) + '/' + hMonth.slice(0, 4)), hBtn('‹', () => change(-1), '', 'Tháng trước'), hBtn('›', () => change(1), '', 'Tháng sau'))
    node.append(top)
    if (!state.items.length) { node.append(hNode('p', 'Thêm thói quen ở trang Hôm nay để xem tiến độ.')); return }
    const grid = hNode('div', '', 'hHeat')
    for (const s of DAYS_VN) grid.append(hNode('b', s))
    for (let i = 0; i < dowVN(hMonth + '-01'); i++) grid.append(el('i', ''))
    for (let d = hMonth + '-01'; d.slice(0, 7) === hMonth; d = shiftDay(d, 1)) {
      const live = state.items.filter(h => isHabitDue(h, d) && !h.weekly)
      const n = live.filter(h => (h.log[d] || 0) >= h.goal).length
      const partial = live.some(h => (h.log[d] || 0) > 0)
      const cell = hNode('span', String(+d.slice(8)), d > t || !live.length ? '' : n === live.length ? 'hGood' : partial ? 'hPart' : 'hMiss')
      cell.title = fmtDM(d) + ' · ' + n + '/' + live.length
      grid.append(cell)
    }
    node.append(grid)
    const scores = []
    for (const h of state.items) {
      let done = 0, total = 0
      for (let d = hMonth + '-01'; d.startsWith(hMonth) && d <= t; d = shiftDay(d, 1)) {
        if (h.weekly) { if (dowVN(d) !== 6) continue; const w = habitWeekProgress(h, d); done += Math.min(w.n, w.goal); total += w.goal }
        else if (isHabitDue(h, d)) { total++; if ((h.log[d] || 0) >= h.goal) done++ }
      }
      const [run, best] = habitStreak(h)
      const w = habitWeekProgress(h, t)
      const line = hNode('div', '', 'hRow')
      line.append(hNode('strong', h.icon + ' ' + h.name), hNode('div', 'Tuần này ' + (w.goal ? w.n + '/' + w.goal + ' (' + Math.round(Math.min(1, w.n / w.goal) * 100) + '%)' : '—') + ' · Tháng ' + (total ? done + '/' + total + ' (' + Math.round((done * 100) / total) + '%)' : '—')), hNode('small', 'Chuỗi hiện tại ' + run + ' · Kỷ lục ' + best + (h.weekly ? ' tuần' : ' ngày')))
      node.append(line)
      if (total) scores.push({ name: h.name, rate: done / total })
    }
    scores.sort((a, b) => b.rate - a.rate)
    if (scores.length && scores[0].rate > 0) {
      node.append(hNode('p', 'Duy trì tốt · ' + scores[0].name + (scores.at(-1).rate < scores[0].rate ? '  ·  Cần chú ý · ' + scores.at(-1).name : '')))
    }
  }

  function mount(root, type) {
    const s = hNode('section', '', 'hBlock h' + type)
    s.dataset.habit = type
    root.append(s)
    if (type === 'quick') drawQuick(s)
    if (type === 'week') drawTable(s)
    if (type === 'month') drawReport(s)
  }

  return { mount, reload, paintAll }
}
