// Giao diện Công việc, Ma trận ưu tiên, Kế hoạch tuần, Lịch dương/âm & Điều phối tab
// ZERO cross-feature imports: Habit, Social, Finance, Report được nạp/tiêm qua shell callbacks
import { DAYS_VN, pad2, vnIso, todayVN, shiftDay, dowVN, fmtDM } from '../../shared/date-vn.js'
import { normSearch } from '../../shared/text-vn.js'
import { $, el, btn } from '../../shared/dom.js'
import { iconBtn } from '../../shared/ui-icons.js'
import { checkGoogleConnection } from '../../services/google-calendar.js'
import {
  TASK_GROUPS, QUADRANT_NAMES, isAlert, isYearly, periodOf, flexOrder,
  upcoming, onDate, quadrant, isLate, taskTarget, sortWork, whenLabel, weekDays,
  categoryOf, checkLines, checkSummary, classifyTasks, moveIntent, findConflicts, briefMode
} from './task-domain.js'
import { getActiveTasks, saveTaskRows, moveTask, arrangeTask, retryPendingGoogle } from './task-store.js'
import { createNotesController, saveOnBackdrop } from './task-notes.js'
import { initTaskVoice } from './task-voice.js'
import { createFrogPicker } from './frog-picker.js'

export function initTaskBoard({ lunarStarts, toast, onMountHabit, onRenderTab, onRenderReportDashboard }) {
  let selected = todayVN()
  let month = selected.slice(0, 7)
  let mode = 'home'
  let filter = 'Tất cả'
  let group = ''
  let tasks = getActiveTasks()
  let edit = null
  let busy = false
  let weekOffset = 0
  let showBrief = false
  let briefing = ''
  let matrixQuery = ''
  let lastBoardDate = todayVN()
  const unfolded = new Set()

  const setNotice = msg => { const n = $('notice'); if (n) n.textContent = msg }

  function lunar(d) {
    if (d < '1900-01-01' || d > '2199-12-31') return ''
    const n = Date.parse(d) / 86400000
    let l = 0, h = lunarStarts.length
    while (l + 1 < h) {
      const mid = (l + h) >> 1
      if (lunarStarts[mid][0] <= n) l = mid
      else h = mid
    }
    const [first, m] = lunarStarts[l]
    return (n - first + 1) + '/' + Math.abs(m) + (m < 0 ? 'N' : '')
  }

  function view(m, f = 'Tất cả') {
    mode = m
    filter = f
    group = ''
    if (m === 'home') { selected = todayVN(); month = selected.slice(0, 7); weekOffset = 0 }
    render()
  }

  function select(d) {
    selected = d
    month = d.slice(0, 7)
    view('calendar')
    $('panel').scrollIntoView({ block: 'nearest' })
  }

  const notesCtrl = createNotesController({
    getTasks: () => tasks,
    setTasks: rows => { tasks = rows },
    getEdit: () => edit,
    isBusy: () => busy,
    setBusy: v => { busy = v },
    render,
    toast,
    setNotice
  })

  const voiceCtrl = initTaskVoice({
    isBusy: () => busy,
    draftNoteBox: notesCtrl.draftNoteBox
  })

  function candidates(items, date) {
    return items.filter(t => !t.done && !isAlert(t) && !isYearly(t)).sort((a, b) => {
      const score = t => (t.day > date ? 40 : 0) + quadrant(t, date) * 6 + (t.meta.star ? 0 : 1)
      return score(a) - score(b) || sortWork(a, b)
    })
  }

  // --- Drag & Drop ---
  let drag = null, mark = null, ghost = null, scrollFrame = 0, snackTimer
  function hintMove(msg, hold = false) {
    clearTimeout(snackTimer)
    $('moveStatus').textContent = msg
    if (!hold) snackTimer = setTimeout(() => { $('moveStatus').textContent = '' }, 6500)
  }
  const dest = (node, info) => { node.classList.add('landing'); node.dropInfo = info }

  function finishDrag() {
    cancelAnimationFrame(scrollFrame)
    mark?.classList.remove('dropHere')
    document.querySelector('.insertHere')?.classList.remove('insertHere')
    document.body.classList.remove('dragMode')
    ghost?.remove(); ghost = null; mark = null; drag = null
  }

  function pointDrag() {
    if (!drag || !ghost) return
    const { x, y, t } = drag
    ghost.style.left = Math.max(6, Math.min(innerWidth - ghost.offsetWidth - 8, x - 42)) + 'px'
    ghost.style.top = Math.max(0, y - ghost.offsetHeight - 16) + 'px'
    const target = document.elementFromPoint(x, y)?.closest('.landing')
    mark?.classList.remove('dropHere')
    document.querySelector('.insertHere')?.classList.remove('insertHere')
    mark = target; drag.before = null
    if (!mark) return
    mark.classList.add('dropHere')
    if (mark.dropInfo.kind === 'slot' && !t.time) {
      for (const n of mark.querySelectorAll('[data-flex]')) {
        if (n.dataset.flex === t.id) continue
        const rect = n.getBoundingClientRect()
        if (y < rect.top + rect.height / 2) { drag.before = n.dataset.flex; n.classList.add('insertHere'); break }
      }
    }
  }

  function glide() {
    if (!drag || !ghost) return
    const y = drag.y, edge = Math.min(innerHeight * 0.12, 62)
    const delta = y < edge ? -Math.ceil((edge - y) / 5) : y > innerHeight - edge ? Math.ceil((y - innerHeight + edge) / 5) : 0
    if (!delta) drag.edgeAt = 0
    else if (!drag.edgeAt) drag.edgeAt = performance.now()
    else if (performance.now() - drag.edgeAt > 240) { window.scrollBy(0, Math.sign(delta) * Math.min(9, Math.abs(delta))); pointDrag() }
    const strip = document.querySelector('.planWeek')
    if (strip && strip.scrollWidth > strip.clientWidth) {
      const r = strip.getBoundingClientRect(), x = drag.x - r.left
      const side = y < r.top || y > r.bottom ? 0 : x < 75 ? -1 : x > r.width - 37 ? 1 : 0
      if (!side) drag.sideAt = 0
      else if (!drag.sideAt) drag.sideAt = performance.now()
      else if (performance.now() - drag.sideAt > 180) { strip.scrollLeft += side * 6; pointDrag() }
    }
    scrollFrame = requestAnimationFrame(glide)
  }

  function grip(t) {
    const b = btn('⠿', () => {}, 'grip')
    b.setAttribute('aria-label', 'Di chuyển ' + t.title)
    b.title = 'Kéo để di chuyển hoặc bấm để chọn đích'
    b.oncontextmenu = e => e.preventDefault()
    b.onpointerdown = e => {
      if (busy || drag || e.button !== 0 || !e.isPrimary) return
      drag = { t, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId }
      b.setPointerCapture(e.pointerId)
    }
    b.onpointermove = e => {
      if (!drag || drag.id !== e.pointerId) return
      drag.x = e.clientX; drag.y = e.clientY
      if (!ghost) {
        if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return
        ghost = el('div', t.title, 'flyCard'); document.body.append(ghost)
        document.body.classList.add('dragMode'); glide()
      }
      pointDrag()
    }
    b.onpointerup = e => {
      if (!drag || drag.id !== e.pointerId) return
      const was = !!ghost, info = mark?.dropInfo, before = drag.before
      finishDrag()
      if (!was) return moveOptions(t)
      if (info) dropTask(t, { ...info, before })
      else hintMove('Đã hủy di chuyển. Thả vào vùng có viền xanh để lưu.')
    }
    b.onlostpointercapture = b.onpointercancel = () => { if (drag?.t === t) finishDrag() }
    b.onclick = e => { if (!e.detail && !drag && !$('moves').open) moveOptions(t) }
    return b
  }
  window.addEventListener('blur', finishDrag)
  window.addEventListener('keydown', e => { if (e.key === 'Escape') finishDrag() })

  function acceptSchedule(changes) {
    const overlap = findConflicts(changes, tasks)
    if (!overlap.length) return true
    const lines = overlap.slice(0, 4).map(([a, b]) => a.title + ' (' + whenLabel(a) + ') trùng ' + b.title + ' (' + b.time + ')')
    return confirm('Trùng giờ trong Dino\n' + lines.join('\n') + '\nVẫn lưu cả hai?')
  }

  async function saveBatchClones(rows, label) {
    if (!rows.length) return false
    if (busy) { toast('Dino đang lưu thao tác trước, chị thử lại sau 1 giây nhé.'); return false }
    busy = true
    try {
      for (let i = 0; i < rows.length; i += 45) {
        tasks = await saveTaskRows(rows.slice(i, i + 45))
      }
      render()
      toast(label || `✅ Đã tạo ${rows.length} bản sao!`)
      return true
    } catch (e) {
      toast('⚠️ ' + (e.message || 'Chưa tạo được bản sao.'))
      return false
    } finally {
      busy = false
    }
  }

  // Lazy-load Duplicate / Copy-Week dialogs ONLY when clicked
  async function launchDuplicate(src) {
    const mod = await import('./task-duplicate.js')
    mod.openDuplicateDialog(src, { saveBatch: saveBatchClones })
  }
  async function launchCopyWeek(weekDates) {
    const mod = await import('./task-duplicate.js')
    mod.openCopyWeekDialog(weekDates, { tasks, saveBatch: saveBatchClones, toast })
  }

  function setupDone(t, dialog, slot) {
    const box = $(slot)
    box.replaceChildren()
    box.hidden = !t.id || isYearly(t)
    if (box.hidden) return
    const check = document.createElement('input'), label = el('label', '', 'doneLabel')
    check.type = 'checkbox'; check.checked = !!t.done
    const caption = el('span', t.done ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành')
    label.append(check, caption); box.append(label)
    const future = t.time && t.day + 'T' + t.time > vnIso().slice(0, 16)
    if (future && !t.done) box.append(el('small', 'Tích xong sẽ đánh dấu hoàn thành cuộc hẹn sắp tới này.'))
    const error = el('small', ''); error.setAttribute('role', 'status'); box.append(error)
    check.onchange = async () => {
      const orig = tasks.find(x => x.id === t.id)
      const done = check.checked
      const fail = msg => { check.checked = !!t.done; error.textContent = msg }
      if (!orig || orig.modified !== t.modified) return fail('Việc đã thay đổi. Chị mở lại để xem bản mới nhất nhé.')
      if (busy || dialog.orderPending) return fail('Dino đang lưu. Chị thử lại sau vài giây nhé.')
      if (dialog.id === 'editor' && dialog.hasEdits) {
        $('save').click()
        if (dialog.open && !busy) fail($('err').textContent || 'Chị kiểm tra lại nội dung vừa sửa nhé.')
        return
      }
      const frog = done && document.querySelector('.frog')?.dataset.first === t.id
      dialog.inert = true; caption.textContent = 'Đang lưu…'
      const cancel = e => e.preventDefault()
      dialog.addEventListener('cancel', cancel)
      try {
        const saved = await save({ ...orig, done, meta: frog ? { ...orig.meta, frogDay: todayVN(), frogAt: Date.now() } : orig.meta })
        if (!saved || !!saved.done !== done) return fail((dialog.id === 'editor' ? $('err') : $('notice')).textContent || 'Chưa lưu. Chị thử lại nhé.')
        if (dialog.open) dialog.close()
        toast((done ? 'Đã hoàn thành' : 'Đã mở lại') + ' · ' + (saved.meta.cloud === 'verified' ? 'Đã đồng bộ ' + taskTarget(saved) : saved.meta.cloud ? 'Chờ Google xác nhận' : 'Đã lưu trong Dino'))
      } finally {
        dialog.inert = false; dialog.removeEventListener('cancel', cancel)
        caption.textContent = t.done ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'
      }
    }
  }

  function moveOptions(t, slot) {
    setupDone(t, $('moves'), 'moveDone')
    $('moveName').textContent = t.title
    $('moveDate').value = slot?.day || (t.day >= todayVN() ? t.day : todayVN())
    $('moveDate').min = todayVN()
    $('moveHalf').value = slot?.period || periodOf(t)
    $('moveClock').value = t.time || ''
    $('withTime').hidden = !t.time
    $('moveError').textContent = ''
    $('moveTargets').replaceChildren()
    const apply = info => { $('moves').close(); dropTask(t, info) }
    if ($('moveDup')) $('moveDup').onclick = () => { $('moves').close(); launchDuplicate(t) }
    for (const [quad, name] of QUADRANT_NAMES.entries()) $('moveTargets').append(btn(name, () => apply({ kind: 'quad', quad })))
    $('moveTargets').append(btn('Làm trước hôm nay', () => apply({ kind: 'frog' }), 'orange'))
    $('moveHalf').onchange = () => { if (t.time) $('moveClock').value = $('moveHalf').value === periodOf(t) ? t.time : '' }
    $('moveClock').oninput = () => { if ($('moveClock').value) $('moveHalf').value = $('moveClock').value < '12:00' ? 'am' : 'pm' }
    $('moveHalf').onchange()
    if (slot) $('moveError').textContent = 'Giờ cũ ' + t.time + ' thuộc buổi khác. Chị chọn giờ mới nhé.'
    $('moveApply').onclick = () => {
      const day = $('moveDate').value, time = t.time ? $('moveClock').value : ''
      if (!day || day < todayVN() || (t.time && !time)) return ($('moveError').textContent = 'Chị kiểm tra ngày và giờ mới nhé.')
      apply({ kind: 'slot', day, period: $('moveHalf').value, time })
    }
    $('moves').showModal(); $('moves').scrollTop = 0
  }
  $('moveCancel').onclick = () => $('moves').close()

  function dropTask(t, info) {
    if (busy) return hintMove('Đang lưu thao tác trước. Chị thử lại sau nhé.')
    const data = { ...info, id: t.id, version: t.modified }
    if (info.kind === 'slot') {
      if (t.time && !info.time && periodOf(t) !== info.period) return moveOptions(t, info)
      data.time = info.time || t.time
      if (data.time && data.time === t.time && t.day === info.day) return hintMove('Lịch có giờ tự xếp theo giờ bắt đầu.')
      if (data.time && !acceptSchedule([{ ...t, day: data.day, time: data.time }])) return
    }
    const out = arrangeTask(data)
    if (!out.ok) return hintMove(out.error || 'Chưa lưu được. Hãy làm mới bảng.')
    tasks = out.rows
    if (info.kind === 'quad') unfolded.add(info.quad)
    if (info.kind === 'slot') weekOffset = Math.round((Date.parse(data.day) - Date.parse(shiftDay(todayVN(), -dowVN(todayVN()))) - dowVN(data.day) * 86400000) / 604800000)
    const destName = info.kind === 'frog' ? 'Làm trước hôm nay' : info.kind === 'quad' ? QUADRANT_NAMES[info.quad] : fmtDM(info.day) + ' · ' + (data.time || (info.period === 'am' ? 'Sáng' : 'Chiều'))
    render()
    hintMove(destName + (out.paired ? ' · Đã dời cả lời nhắc' : '') + ' · Đã lưu trong Dino')
  }

  function row(t, short = false) {
    const orig = tasks.find(x => x.id === t.id) || t
    const div = el('div', '', 'entry' + (t.done ? ' done' : ''))
    let cb = document.createElement('input')
    cb.type = 'checkbox'; cb.checked = !!t.done; cb.setAttribute('aria-label', 'Hoàn thành ' + t.title)
    cb.onchange = () => save({ ...orig, done: cb.checked, meta: (div.closest('.frog') || (mode === 'home' && document.querySelector('.frog')?.dataset.first === t.id)) && cb.checked ? { ...orig.meta, frogDay: todayVN(), frogAt: Date.now() } : orig.meta })
    if (isYearly(t)) cb = el('span', '🎂')
    const b = btn(t.title, () => openTask(isYearly(orig) ? upcoming(orig) : orig), 'grow')
    const meta = el('small', '', isLate(t) ? 'late' : '')
    if (!short && t.meta.lead) meta.append('Nhắc trước ' + t.meta.lead + ' phút · ')
    if (!short) meta.append(el('span', 'P' + t.meta.p, t.meta.p === 1 ? 'tag high' : 'tag'), ' ' + t.meta.group + ' · ')
    meta.append((short ? t.time + ' · ' + t.meta.minutes + ' phút' : whenLabel(t) + ' · ' + taskTarget(t) + (t.meta.cloud === 'verified' ? ' ✓' : t.meta.cloud === 'pending' ? ' · Chờ đồng bộ' : '')) + (isYearly(t) ? ' · Hằng năm' : ''))
    const tally = checkSummary(t.meta.note)
    if (tally) meta.prepend(el('span', '☑ ' + tally + ' ', 'ctBadge'))
    b.append(meta)
    if (!short && (t.meta.note || t.meta.history?.length)) {
      b.append(el('small', (t.meta.history?.at(-1)?.text || checkLines(t.meta.note)[0]?.title || t.meta.note).split('\n')[0].slice(0, 54), 'noteSnippet'))
    }
    div.append(cb, b, notesCtrl.noteIcon(orig, short))
    if (!short) {
      const star = btn(t.meta.star ? '★' : '☆', () => save({ ...orig, meta: { ...orig.meta, star: !orig.meta.star } }), 'star' + (t.meta.star ? ' pinned' : ''))
      star.setAttribute('aria-label', (t.meta.star ? 'Bỏ sao ' : 'Gắn sao ') + t.title)
      div.append(star)
    }
    return div
  }

  function cell(d, week) {
    const b = btn('', () => select(d), [d === todayVN() ? 'today' : '', d === selected ? 'sel' : '', tasks.some(x => onDate(x, d) && !x.done) ? 'dot' : ''].join(' '))
    b.innerHTML = week ? '<span>' + DAYS_VN[dowVN(d)] + '</span><b>' + d.slice(8) + '</b>' : String(Number(d.slice(8)))
    if (!week && lunar(d)) b.append(el('small', lunar(d)))
    b.setAttribute('aria-label', d + (!week && lunar(d) ? ' · Âm lịch ' + lunar(d).replace('N', ' nhuận') : ''))
    return b
  }

  function empty(l, text) {
    const e = el('div', '', 'empty')
    e.innerHTML = '<svg width="110" height="76" viewBox="0 0 110 76"><ellipse cx="54" cy="67" rx="48" ry="6" fill="#f0fdfa"/><g transform="rotate(-7 54 38)"><rect x="26" y="11" width="57" height="52" rx="10" fill="#e6f0ef" stroke="#0a6962" stroke-width="2"/><path d="M26 26h57M40 6v11M68 6v11" stroke="#0a6962" stroke-width="4" stroke-linecap="round"/><circle cx="56" cy="44" r="13" fill="#ffb574"/><path d="M49 44l5 5 9-11" stroke="#a84f00" stroke-width="3" fill="none"/></g></svg>'
    e.append(el('h3', text), el('p', 'Gõ hoặc nói “Mai mua sữa, 8h họp nhóm” để thêm nhanh.', 'muted'), btn('Nhập việc', voiceCtrl.focusEntry, 'primary'))
    l.append(e)
  }

  function board(date, active) {
    const root = $('board')
    if (drag) finishDrag()
    document.body.classList.toggle('isHome', mode === 'home')
    root.hidden = mode !== 'home'
    if (root.hidden) return
    const oldWeek = root.querySelector('.planWeek')
    const oldLeft = oldWeek?.scrollLeft || 0
    root.replaceChildren()
    const items = active.filter(t => !isAlert(t) && !isYearly(t)), choices = candidates(items, date)
    const pick = tasks.filter(t => t.meta.frogDay === date && !isAlert(t) && !isYearly(t)).sort((a, b) => b.meta.frogAt - a.meta.frogAt)[0]
    const frog = pick || choices.find(t => !t.day || t.day <= date)
    const box = el('section', '', 'frog'), info = el('div', '', 'grow')
    const art = el('img', '', 'frogArt')
    art.src = pick?.done ? './frog-done.svg' : './frog-eat.svg'
    art.alt = pick?.done ? 'Chúc mừng' : 'Eat me'
    art.draggable = false
    box.setAttribute('aria-label', pick?.done ? 'Đã hoàn thành việc làm trước hôm nay' : 'Việc làm trước hôm nay')
    box.append(art)
    if (frog) {
      box.dataset.first = frog.id
      const first = row(frog)
      if (!frog.done) first.prepend(grip(frog))
      info.append(first)
    } else info.append(el('p', choices.length ? 'Chọn một việc sắp tới nếu chị muốn làm sớm.' : 'Thêm một việc quan trọng để bắt đầu ngày mới.'))
    const picker = createFrogPicker({
      date,
      currentId: frog?.id || '',
      hasPick: !!pick,
      choices,
      onSelect: t => dropTask(t, { kind: 'frog' }),
      onCreatePriority: async title => {
        const clean = title.trim().slice(0, 180)
        if (!clean) return
        const rowNew = {
          id: crypto.randomUUID(),
          title: clean,
          day: date,
          time: '',
          done: false,
          meta: { p: 1, star: true, quad: 0, group: categoryOf(clean), minutes: 15, period: 'am', frogDay: date, frogAt: Date.now() }
        }
        await save(rowNew)
        toast(`✅ Đã thêm “${clean}” làm việc ưu tiên hôm nay!`)
      }
    })
    dest(box, { kind: 'frog' })
    box.append(info, picker)
    root.append(box)
    onMountHabit?.(root, 'quick')

    const head = el('div', '', 'boardHead')
    const headTools = el('div', '', 'matrixHeadTools')
    const searchWrap = el('div', '', 'matrixSearchWrap')
    const searchInp = document.createElement('input')
    searchInp.id = 'matrixSearch'; searchInp.type = 'text'; searchInp.autocomplete = 'off'
    searchInp.placeholder = '🔍 Tìm việc...'; searchInp.value = matrixQuery
    searchInp.setAttribute('aria-label', 'Tìm nhanh công việc trong Ma trận ưu tiên')
    const clearBtn = btn('✕', () => { matrixQuery = ''; searchInp.value = ''; clearBtn.hidden = true; paintMatrix(); searchInp.focus() }, 'matrixSearchClear')
    clearBtn.type = 'button'; clearBtn.title = 'Xóa từ khóa tìm kiếm'; clearBtn.hidden = !matrixQuery
    searchWrap.append(searchInp, clearBtn)
    headTools.append(searchWrap, btn('Tất cả', () => view('all'), 'primary'))
    head.append(el('h2', 'Ma trận ưu tiên'), headTools)
    const grid = el('div', '', 'notes')
    root.append(head, grid)

    function paintMatrix() {
      grid.replaceChildren()
      const qNorm = normSearch(matrixQuery.trim())
      const filtered = qNorm ? items.filter(t => normSearch(t.title + ' ' + (t.meta?.group || '') + ' ' + (t.meta?.note || '')).includes(qNorm)) : items
      QUADRANT_NAMES.forEach((name, i) => {
        const q = el('section', '', 'memo memo' + i), set = filtered.filter(t => quadrant(t, date) === i)
        const h = el('div', '', 'boardHead')
        const add = btn('＋', () => openTask({ day: i % 2 ? '' : date, meta: { quad: i, p: [1, 2, 3, 3][i] } }))
        add.setAttribute('aria-label', 'Thêm vào ' + name)
        h.append(el('h3', name + ' · ' + set.length), add)
        q.append(h, el('small', (i < 2 ? 'Quan trọng' : 'Ít quan trọng') + ' · ' + (i % 2 ? 'Chưa gấp' : 'Gấp')))
        if (!set.length) q.append(el('p', qNorm ? 'Không có việc khớp từ khóa' : 'Chưa có việc', 'muted'))
        const limit = qNorm || unfolded.has(i) ? undefined : 3
        for (const t of set.slice(0, limit)) {
          const line = row(t); line.prepend(grip(t))
          if (frog?.id === t.id) line.querySelector('small').prepend(el('b', 'Làm trước · '))
          q.append(line)
        }
        if (!qNorm && set.length > 3) q.append(btn(unfolded.has(i) ? 'Thu gọn' : 'Xem thêm ' + (set.length - 3), () => { unfolded.has(i) ? unfolded.delete(i) : unfolded.add(i); render() }))
        dest(q, { kind: 'quad', quad: i }); grid.append(q)
      })
    }
    searchInp.oninput = () => { matrixQuery = searchInp.value; clearBtn.hidden = !matrixQuery; paintMatrix() }
    searchInp.onkeydown = e => { if (e.key === 'Escape' && matrixQuery) { matrixQuery = ''; searchInp.value = ''; clearBtn.hidden = true; paintMatrix() } }
    paintMatrix()

    const week = weekDays(date, weekOffset), top = el('div', '', 'boardHead'), nav = el('div', '', 'weekNav')
    const turn = delta => { weekOffset = delta === 0 ? 0 : weekOffset + delta; render() }
    nav.append(iconBtn('copy', 'Chép tuần', () => launchCopyWeek(week), 'pill'), btn('‹', () => turn(-1)), btn('Tuần này', () => turn(0)), btn('›', () => turn(1)))
    nav.children[1].setAttribute('aria-label', 'Tuần trước'); nav.lastChild.setAttribute('aria-label', 'Tuần sau')
    top.append(el('h2', 'Kế hoạch tuần'), nav)
    const strip = el('div', '', 'planWeek')
    strip.tabIndex = 0; strip.dataset.start = week[0]; strip.setAttribute('role', 'region')
    strip.append(el('b', 'Buổi', 'axis corner'), el('b', 'Sáng', 'axis am'), el('b', 'Chiều', 'axis pm'))
    root.append(top, el('p', fmtDM(week[0]) + ' – ' + fmtDM(week[6]) + '/' + week[6].slice(0, 4), 'muted'), strip)
    week.forEach((d, i) => {
      const list = tasks.filter(t => !isAlert(t) && onDate(t, d))
      const col = el('section', '', d === date ? 'currentDay' : '')
      col.style.setProperty('--column', i + 2)
      col.append(btn(DAYS_VN[i] + ' · ' + fmtDM(d), () => select(d), 'dateBtn'))
      for (const period of ['am', 'pm']) {
        const slot = el('div', '', 'slot ' + period)
        dest(slot, { kind: 'slot', day: d, period })
        const tag = el('div', '', 'slotHead'), name = period === 'am' ? 'Sáng' : 'Chiều'
        const add = btn('＋', () => openTask({ day: d, meta: { period } }), 'addPlan')
        add.setAttribute('aria-label', 'Thêm việc ' + name + ' ' + fmtDM(d))
        tag.append(add); slot.append(tag)
        const part = list.filter(t => periodOf(t) === period).sort((a, b) => Number(a.done) - Number(b.done) || Number(!!b.time) - Number(!!a.time) || (a.time ? a.time.localeCompare(b.time) : flexOrder(a, b)))
        for (const t of part) {
          const line = el('div', '', 'slotRow' + (t.done ? ' finished' : ''))
          if (!t.done && !isYearly(t)) { line.append(grip(t)); if (!t.time) line.dataset.flex = t.id }
          const link = btn(t.title, () => openTask(isYearly(t) ? upcoming(t) : t), 'planItem')
          if (t.time) link.prepend(el('b', t.time))
          if (t.meta.cloud === 'pending') link.append(el('small', 'Chờ Google'))
          if (checkSummary(t.meta.note)) link.append(el('small', '☑ ' + checkSummary(t.meta.note), 'ctBadge'))
          line.append(link, notesCtrl.noteIcon(t, true)); slot.append(line)
        }
        if (!part.length) slot.append(el('small', 'Trống', 'vacant'))
        col.append(slot)
      }
      strip.append(col)
    })
    if (oldWeek?.dataset.start === week[0]) strip.scrollLeft = oldLeft
    onMountHabit?.(root, 'week')
    const calendar = el('div', '', 'boardHead')
    calendar.append(el('h2', 'Lịch dương & âm'), btn('＋ Thêm việc', () => openTask({ day: date }), 'orange'))
    root.append(calendar)
  }

  function dailyBrief(date, now, all, due, done, over) {
    const box = $('brief')
    box.hidden = mode !== 'home' || !showBrief
    box.replaceChildren()
    if (box.hidden) return
    const pm = (briefing || (now.slice(11, 13) >= '17' ? 'pm' : 'am')) === 'pm'
    const head = el('div', '', 'briefHead')
    head.append(el('strong', 'Dino · ' + fmtDM(date)))
    for (const [id, title] of [['am', 'Đầu ngày'], ['pm', 'Chốt ngày']]) {
      const b = btn(title, () => { briefing = id; render() })
      b.setAttribute('aria-pressed', String(pm === (id === 'pm')))
      head.append(b)
    }
    box.append(head)
    const tomorrow = shiftDay(date, 1)
    const tomorrowItems = tasks.filter(t => !t.done && onDate(t, tomorrow)).map(t => ({ ...t, day: tomorrow })).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
    const next = due.filter(t => t.time && t.time >= now.slice(11)).sort((a, b) => a.time.localeCompare(b.time))[0]
    const overdue = over.length ? ' · ' + over.length + ' quá hạn' : ''
    const line = pm ? done + ' việc trong ngày đã xong · ' + due.length + ' còn mở' : next ? 'Tiếp theo lúc ' + next.time + ' · ' + next.title : due.length ? 'Còn ' + due.length + ' việc hôm nay' : 'Chưa có việc nào còn mở hôm nay'
    box.append(el('div', line + overdue, 'briefLine'))
    const overlaps = findConflicts(due, tasks.filter(t => t.day === shiftDay(date, -1) && !isYearly(t)))
    if (overlaps.length) box.append(el('div', 'Trùng giờ · ' + overlaps.map(([a, b]) => a.title + ' và ' + b.title).join(' / '), 'briefAlert'))
    if (pm) {
      const carry = [...over, ...due].filter(t => !t.time && !isYearly(t)).sort(sortWork)
      if (carry.length) box.append(el('div', 'Cân nhắc dời · ' + carry.slice(0, 3).map(t => t.title).join(' · ')))
      box.append(btn('Ngày mai · ' + tomorrowItems.length + ' việc' + (tomorrowItems.length ? ' · ' + (tomorrowItems[0].time || '') + ' ' + tomorrowItems[0].title : ''), () => select(tomorrow), 'briefLink'))
    } else {
      const focus = all.filter(t => !t.done && (!t.day || t.day <= date)).slice(0, 3)
      if (focus.length) box.append(el('div', 'Ưu tiên · ' + focus.map(t => t.title).join(' · ')))
    }
  }

  function render() {
    const date = todayVN(), now = vnIso().slice(0, 16)
    const all = tasks.map(t => (isYearly(t) && !onDate(t, date) ? upcoming(t) : t)).sort(sortWork)
    const active = all.filter(t => !t.done), tod = all.filter(t => t.day === date)
    const due = tod.filter(t => !t.done), over = active.filter(isLate), inbox = active.filter(t => !t.day), done = tod.length - due.length
    const day = mode === 'calendar' ? selected : date
    const isExtra = mode === 'social' || mode === 'finance'
    const modHost = $('moduleView'), gridBox = document.querySelector('.grid'), heroBox = document.querySelector('.hero')
    if (modHost) modHost.hidden = !isExtra
    if (gridBox) gridBox.hidden = isExtra
    if (heroBox) heroBox.hidden = isExtra || mode === 'report'
    for (const k of ['home', 'all', 'social', 'finance', 'calendar', 'report']) { const n = $(k); if (n) n.className = mode === k ? 'chosen' : '' }
    if (isExtra) {
      document.body.classList.remove('isHome')
      $('board').hidden = true
      $('brief').hidden = true
      onRenderTab?.(mode, modHost)
      return
    }
    board(date, active)
    $('openBrief').hidden = mode !== 'home'
    $('openBrief').textContent = showBrief ? 'Đóng điểm ngày' : 'Điểm ngày'
    dailyBrief(date, now, all.filter(t => !isAlert(t)), due.filter(t => !isAlert(t)), done, over.filter(t => !isAlert(t)))
    $('intro').textContent = due.length ? 'Hôm nay có ' + due.filter(t => !isAlert(t)).length + ' việc' + (due.some(isAlert) ? ' · ' + due.filter(isAlert).length + ' lời nhắc' : '') + (over.length ? ' · ' + over.length + ' quá hạn' : '') + '.' : 'Bấm micro để nói hoặc gõ việc rồi bấm Gửi.'
    $('summary').replaceChildren()
    for (const [label, n, fn] of [['Hôm nay', due.length, () => select(date)], ['Đã xong', done, () => view('all', 'Xong hôm nay')], ['Quá hạn', over.length, () => view('all', 'Quá hạn')], ['Chưa có lịch', inbox.length, () => view('all', 'Chưa có lịch')]]) {
      const b = btn('', fn); b.append(el('b', n), el('span', label)); $('summary').append(b)
    }
    $('heading').textContent = ({ home: 'Hôm nay, ' + fmtDM(date), all: 'Công việc', calendar: 'Lịch ngày ' + fmtDM(selected) + '/' + selected.slice(0, 4), report: 'Tổng kết tuần' })[mode]
    $('week').hidden = mode !== 'calendar'
    $('week').replaceChildren(...DAYS_VN.map((_, i) => cell(shiftDay(selected, i - dowVN(selected)), true)))
    $('monthName').textContent = 'Tháng ' + Number(month.slice(5)) + ' · ' + month.slice(0, 4)
    $('month').innerHTML = DAYS_VN.map(x => '<span>' + x + '</span>').join('') + '<i></i>'.repeat(dowVN(month + '-01'))
    for (let d = month + '-01'; d.startsWith(month); d = shiftDay(d, 1)) $('month').append(cell(d, false))
    $('stats').textContent = 'Âm lịch · Chấm cam = có việc'
    const l = $('list'), f = $('filters'), side = $('timeline')
    l.replaceChildren(); f.replaceChildren(); side.replaceChildren()

    const scheduled = tasks.filter(t => onDate(t, day) && t.time && !t.done).sort((a, b) => a.time.localeCompare(b.time))
    side.append(el('h3', 'Lịch trình · ' + fmtDM(day)))
    if (!scheduled.length) side.append(el('p', 'Chưa có việc đặt giờ.', 'muted foot'))
    scheduled.forEach(t => side.append(row(t, true)))
    let free = day === date ? Math.max(480, Math.ceil((+now.slice(11, 13) * 60 + (+now.slice(14)) + 30) / 15) * 15) : 480
    for (const t of scheduled) { const start = +t.time.slice(0, 2) * 60 + (+t.time.slice(3)); if (free + 30 <= start) break; free = Math.max(free, start + t.meta.minutes) }
    const idea = active.find(x => !x.time && (!x.day || x.day <= day))
    if (idea && free <= 1050 && day >= date) {
      const clock = pad2(Math.floor(free / 60)) + ':' + pad2(free % 60)
      const s = el('div', 'Gợi ý theo việc trong app · ' + clock + ' dành 30 phút cho ' + idea.title)
      s.id = 'suggest'
      s.append(btn('Xếp vào lịch', () => save({ ...idea, day, time: clock, meta: { ...idea.meta, minutes: 30 } }), 'primary foot'))
      side.append(s)
    }

    const show = (rows, label = '', box = l) => { if (label) box.append(el('div', label, 'blockTitle')); for (const t of rows) box.append(row(t)) }
    if (mode === 'home') return
    if (mode === 'calendar') {
      const items = tasks.filter(t => onDate(t, day)).map(t => ({ ...t, day })).sort((a, b) => a.time.localeCompare(b.time))
      if (items.length) show(items); else empty(l, 'Ngày này chưa có việc')
    } else if (mode === 'all') {
      const buckets = { 'Tất cả': active, 'Gắn sao': active.filter(t => t.meta.star), 'Quá hạn': over, 'Sắp tới': active.filter(t => t.day > date), 'Chưa có lịch': inbox, 'Đã xong': all.filter(t => t.done), 'Ma trận': active }
      if (filter === 'Xong hôm nay') buckets[filter] = tod.filter(t => t.done)
      for (const name of Object.keys(buckets)) f.append(btn(name, () => { filter = name; render() }, name === filter ? 'chosen' : ''))
      const picker = document.createElement('select'); picker.id = 'groupFilter'; picker.setAttribute('aria-label', 'Lọc nhóm')
      picker.add(new Option('Tất cả nhóm', ''))
      for (const g of TASK_GROUPS) picker.add(new Option(g + ' (' + buckets[filter].filter(t => t.meta.group === g).length + ')', g))
      picker.value = group; picker.onchange = () => { group = picker.value; render() }; l.append(picker)
      const items = buckets[filter].filter(t => !group || t.meta.group === group)
      if (filter === 'Ma trận') {
        const matrix = el('div', '', 'matrix'); l.append(matrix)
        QUADRANT_NAMES.forEach((name, i) => {
          const q = el('section', '', 'quad'), set = items.filter(t => !isAlert(t) && !isYearly(t) && quadrant(t, date) === i)
          q.append(el('h3', name + ' · ' + set.length), el('small', (i < 2 ? 'Quan trọng' : 'Ít quan trọng') + ' · ' + (i % 2 ? 'chưa gấp' : 'gấp')))
          dest(q, { kind: 'quad', quad: i })
          for (const t of set) { const line = row(t); line.prepend(grip(t)); q.append(line) }
          matrix.append(q)
        })
      } else if (items.length) show(items); else empty(l, 'Chưa có việc trong mục này')
    } else {
      const start = shiftDay(date, -dowVN(date)), week = tasks.filter(t => t.day >= start && t.day <= shiftDay(start, 6)), chart = el('div', '', 'chart')
      const wkDone = week.filter(t => t.done).length
      const dashSlot = el('div', '', 'repDashSlot')
      l.append(dashSlot)
      onRenderReportDashboard?.(dashSlot, { date, weekTasks: week, onNavigate: tab => { view(tab); window.scrollTo(0, 0) } })
      l.append(el('p', fmtDM(start) + ' – ' + fmtDM(shiftDay(start, 6)) + ' · Đã xong ' + wkDone + ' / ' + week.length + ' việc theo ngày đã lên kế hoạch.', 'muted'), chart)
      DAYS_VN.forEach((n, i) => {
        const count = week.filter(t => t.day === shiftDay(start, i) && t.done).length, b = el('div', count), bar = el('i', '')
        bar.style.height = 4 + (count * 100) / Math.max(1, week.length) + 'px'; b.append(bar, n); chart.append(b)
      })
      l.append(el('h3', 'Việc đang mở theo nhóm', 'foot'))
      for (const g of TASK_GROUPS) { const n = active.filter(t => t.meta.group === g).length; if (n) l.append(btn(g + ' · ' + n, () => { view('all'); group = g; render() }, 'primary foot')) }
      onMountHabit?.(l, 'month')
      if (!active.length) l.append(el('p', 'Chưa có công việc đang mở.', 'muted'))
    }
  }

  let editNotes = () => ({})
  function openTask(t) {
    edit = t
    $('editPeriod').value = periodOf(t)
    $('quadChoice').value = t.meta?.quad ?? ''
    $('caption').textContent = t.id ? (isYearly(t) ? 'Sửa lịch hằng năm' : 'Sửa việc') : 'Thêm việc'
    $('group').value = t.meta?.group || TASK_GROUPS[0]
    $('priority').value = t.meta?.p || 3
    $('minutes').value = t.meta?.minutes || 15
    for (const k of ['title', 'day', 'time']) $(k).value = t[k] || ''
    $('del').hidden = !t.id
    if ($('dupTask')) $('dupTask').hidden = !t.id
    $('err').textContent = ''
    const box = $('editorNotes')
    box.replaceChildren(el('summary', 'Ghi chú & tiến độ' + (t.meta?.history?.length ? ' · ' + t.meta.history.length : '')))
    box.open = !!(t.meta?.note || t.meta?.history?.length)
    editNotes = notesCtrl.noteForm(box, t.meta, null, t)
    setupDone(t, $('editor'), 'editDone')
    $('editor').hasEdits = false
    $('editor').oninput = e => { if (!e.target.closest('#editDone')) $('editor').hasEdits = true }
    saveOnBackdrop($('editor'), $('save'), () => busy)
    $('editor').showModal(); $('editor').scrollTop = 0
  }

  async function save(t) {
    if (!t) { tasks = getActiveTasks(); render(); return }
    if (t.time && !t.removed && !t.done) {
      const prev = tasks.find(x => x.id === t.id)
      if ((!prev || prev.done || t.day !== prev.day || t.time !== prev.time || t.meta?.minutes !== prev.meta?.minutes) && !acceptSchedule([t])) { render(); return }
    }
    if (busy) { render(); return }
    busy = true; $('save').disabled = true
    const editing = $('editor').open
    if (editing) { $('err').textContent = ''; $('editor').inert = true; const sl = $('saveLbl'); if (sl) sl.textContent = 'Đang lưu…' }
    try {
      tasks = await saveTaskRows(t)
      const savedItem = tasks.find(x => x.id === t.id)
      setNotice(t.removed ? 'Đã gỡ việc khỏi danh sách.' : 'Đã lưu · ' + whenLabel(t) + (savedItem?.meta.cloud === 'verified' ? ' · Đã đồng bộ Google ' + taskTarget(t) : savedItem?.meta.cloud === 'pending' ? ' · Chờ Google ' + taskTarget(t) : ' · Đã lưu trong Dino'))
      if (editing) { $('editor').close(); toast($('notice').textContent); if (mode !== 'home') t.day ? select(t.day) : view('all') }
      return savedItem
    } catch (e) {
      const targetEl = $('editor').open ? 'err' : 'notice'
      $(targetEl).textContent = e.message || 'Chưa lưu được. Kiểm tra lại thông tin.'
      if (editing) $('err').scrollIntoView({ block: 'nearest' })
    } finally {
      if (editing) { $('editor').inert = false; const sl = $('saveLbl'); if (sl) sl.textContent = 'Lưu việc' }
      busy = false; $('save').disabled = false; render()
    }
  }

  $('save').onclick = () => {
    if (!$('editorNotes').querySelector('.noteBlock').commitCheck()) return
    const title = $('title').value.trim(), time = $('time').value, day = $('day').value
    if (!title || (time && !day) || (isYearly({ title }) && !day) || (time && day + 'T' + time < vnIso().slice(0, 16) && !(edit.id && edit.day === day && edit.time === time)) || !$('minutes').checkValidity()) {
      return ($('err').textContent = 'Kiểm tra tên việc, ngày và giờ. Nếu không cần đặt giờ, hãy để trống.')
    }
    edit.id ??= crypto.randomUUID()
    save({
      ...edit,
      done: $('editDone').querySelector('input')?.checked ?? edit.done,
      annotation: editNotes(),
      title,
      time: time || (isYearly({ title }) ? '07:00' : ''),
      day,
      meta: {
        ...edit.meta,
        period: time ? (time < '12:00' ? 'am' : 'pm') : $('editPeriod').value,
        pos: day === edit.day && $('editPeriod').value === periodOf(edit) ? edit.meta?.pos : undefined,
        quad: $('quadChoice').value === '' ? null : +$('quadChoice').value,
        p: +$('priority').value,
        group: $('group').value === TASK_GROUPS[0] ? categoryOf(title) : $('group').value,
        minutes: +$('minutes').value || 15
      }
    })
  }
  $('del').onclick = () => { if (confirm(isYearly(edit) ? 'Gỡ toàn bộ chuỗi hằng năm này?' : 'Gỡ việc này khỏi danh sách?')) save({ ...edit, removed: true }) }
  if ($('dupTask')) $('dupTask').onclick = () => { if (!edit?.id) return; $('editor').close(); launchDuplicate(edit) }
  $('back').onclick = () => $('editor').close()

  async function batch(rows) {
    if (busy) return false
    busy = true; setNotice('Đang lưu…')
    try {
      tasks = await saveTaskRows(rows)
      return true
    } catch (e) {
      setNotice(e.message || 'Chưa lưu được. Kiểm tra lại.')
      return false
    } finally { busy = false }
  }

  async function submitEntry() {
    const raw = $('cmd').value.trim(), notice = $('notice')
    if (!raw) return $('cmd').focus()
    if (busy) { notice.textContent = 'Đang lưu. Bạn gửi lại sau vài giây nhé.'; return }
    const action = briefMode(raw.replace(/[.!?]+$/u, ''))
    if (action) { showBrief = true; briefing = action; $('cmd').value = ''; view('home'); $('brief').scrollIntoView({ block: 'nearest' }); return }
    let move
    try { move = moveIntent(raw.replace(/^Dino(?: ơi)?[,! ]+\s*/iu, '').replace(/[.!?]+$/u, ''), tasks) } catch (e) { notice.textContent = e.message; return }
    if (move) {
      if (!acceptSchedule([{ ...tasks.find(t => t.id === move.id), ...move }])) return
      const result = moveTask(move)
      if (result.error) { notice.textContent = result.error; return }
      if ($('cmd').value.trim() === raw) $('cmd').value = ''
      tasks = result.rows
      view('all')
      notice.textContent = 'Đã dời ' + result.items[0].title + ' · ' + whenLabel(result.items[0]) + ' · Đã lưu trong Dino.'
      return
    }
    if (/^(?:Dino(?: ơi)?[,! ]+)?(dời|đổi lịch|chuyển lịch|lùi lịch)\s/iu.test(raw)) { notice.textContent = 'Dùng mẫu “Dời họp nhóm sang mai lúc 9h”.'; return }
    let planned
    const rd = voiceCtrl.getReviewDraft()
    try { planned = rd?.raw === raw ? rd.jobs : classifyTasks(raw); if (!planned.length) return (notice.textContent = 'Chị hãy phục hồi ít nhất một dòng để lưu.') } catch (e) { notice.textContent = e.message; return }
    if (planned.some(j => j.time && (!j.day || (!isYearly(j) && j.day + 'T' + j.time < vnIso().slice(0, 16))))) return (notice.textContent = 'Chị kiểm tra lại ngày và giờ trước khi lưu nhé.')
    const same = (x, y) => (x.day === y.day || (isYearly(y) && onDate(y, x.day))) && x.time === y.time && x.title.toLowerCase() === y.title.toLowerCase()
    if (planned.some(t => !t.title.trim() || t.title.length > 180)) return (notice.textContent = 'Mỗi việc cần một tên ngắn, tối đa 180 ký tự.')
    if (planned.some((x, i) => (x.annotation?.note || x.annotation?.progress) && (planned.some((y, k) => k !== i && same(x, y)) || tasks.some(y => !y.done && same(x, y))))) return (notice.textContent = 'Việc có ghi chú bị trùng.')
    if ([...$('draftPlan').querySelectorAll('.noteBlock')].some(b => !b.commitCheck())) return
    const jobs = planned.filter((x, i) => planned.findIndex(y => same(x, y)) === i && !tasks.some(y => !y.done && same(x, y))).map(x => ({ ...x, id: crypto.randomUUID() }))
    if (!jobs.length) { notice.textContent = 'Việc này đã có trong danh sách.'; view('all'); return }
    if (!acceptSchedule(jobs)) return
    const panel = $('draftPlan'); panel.inert = true
    try { if (!await batch(jobs)) return } finally { panel.inert = false }
    if ($('cmd').value.trim() === raw) { voiceCtrl.clearReviewDraft(); $('cmd').value = '' }
    if (mode === 'home') render(); else view('all')
    notice.replaceChildren()
    const detail = el('details', ''), amount = jobs.filter(t => t.time).length
    if (jobs.length > 1) { detail.open = true; detail.append(el('summary', 'Đã lưu ' + jobs.length + ' việc · ' + (jobs.length - amount) + ' Tasks · ' + amount + ' Calendar')); notice.append(detail) }
    for (const j of jobs) {
      const cloud = tasks.find(t => t.id === j.id)?.meta.cloud
      ;(jobs.length > 1 ? detail : notice).append(el('div', j.title + ' · ' + j.meta.group + ' · P' + j.meta.p + ' · ' + whenLabel(j) + ' · ' + taskTarget(j) + (cloud === 'verified' ? ' · Đã đồng bộ ✓' : cloud === 'pending' ? ' · Chờ xác nhận' : '')))
    }
    notice.append('Đã lưu trong Dino. ', btn('Hoàn tác', async () => { if (await batch(jobs.map(j => ({ ...j, removed: true })))) { notice.textContent = 'Đã hoàn tác.'; $('cmd').value = raw; voiceCtrl.resizeDraft(); render() } }))
  }

  $('chat').onsubmit = e => { e.preventDefault(); if (voiceCtrl.isActive() || busy) return; submitEntry().finally(voiceCtrl.resizeDraft) }
  $('add').onclick = () => openTask({ day: mode === 'calendar' ? selected : '' })
  document.querySelectorAll('.examples button').forEach(b => { b.onclick = () => { voiceCtrl.focusEntry(); $('cmd').value = b.textContent; voiceCtrl.resizeDraft(); voiceCtrl.showVoicePlan() } })
  for (const k of ['home', 'all', 'social', 'finance', 'calendar', 'report']) {
    const n = $(k)
    if (n) n.onclick = () => { if (k === 'calendar') { selected = todayVN(); month = selected.slice(0, 7) } view(k); window.scrollTo(0, 0) }
  }
  for (const g of TASK_GROUPS) $('group').add(new Option(g, g))
  $('quickEntry').onclick = voiceCtrl.focusEntry
  $('now').onclick = () => select(todayVN())
  $('refresh').onclick = () => { tasks = getActiveTasks(); render() }
  for (const k of ['prev', 'next']) $(k).onclick = () => { month = shiftDay(month + '-01', k === 'prev' ? -1 : 32).slice(0, 7); render() }
  $('expandEntry').onclick = () => {
    const expanded = document.querySelector('.hero').classList.toggle('expanded')
    $('expandEntry').textContent = expanded ? '↙ Thu gọn' : '↗ Mở rộng'
    $('expandEntry').setAttribute('aria-expanded', String(expanded))
    voiceCtrl.resizeDraft(); $('cmd').focus()
  }
  $('openBrief').onclick = () => { showBrief = !showBrief; render() }

  $('checkGoogle').onclick = async () => {
    const note = $('googleResult'); note.textContent = 'Đang kiểm tra kết nối…'
    try {
      const state = await checkGoogleConnection()
      note.textContent = state.ready ? 'Đã đọc được Google Tasks và Calendar.' : state.configured ? 'Google chưa xác nhận kết nối.' : 'Đang chạy chế độ độc lập (lưu trên trình duyệt).'
    } catch { note.textContent = 'Chưa kiểm tra được kết nối Google.' }
  }
  $('retryGoogle').onclick = async () => {
    if (busy) return
    busy = true
    try {
      tasks = await retryPendingGoogle()
      render()
      setNotice(tasks.some(t => t.meta.cloud === 'pending') ? 'Còn việc chưa được Google xác nhận.' : 'Không còn việc đang mở chờ gửi trực tiếp.')
    } finally { busy = false }
  }

  // Chỉ kiểm tra chuyển ngày mới (ZERO 15s polling)
  setInterval(() => {
    if (!document.hidden && lastBoardDate !== todayVN() && !busy && !voiceCtrl.isActive() && !drag && !document.querySelector('dialog[open]')) {
      lastBoardDate = todayVN()
      render()
    }
  }, 60000)

  render()

  return {
    reload: () => { tasks = getActiveTasks(); render() },
    render,
    view
  }
}
