// Ghi chú, Nhật ký tiến độ & Checklist kéo-thả cho Công việc
import { el, btn } from '../../shared/dom.js'
import { checkLines, whenLabel, taskTarget, enrichTask } from './task-domain.js'
import { saveTaskRows } from './task-store.js'

function noteLinks(node, text) {
  node.replaceChildren()
  for (const bit of text.split(/(https?:\/\/[^\s<>"']+)/ig)) {
    if (/^https?:\/\//i.test(bit)) {
      try {
        const url = new URL(bit)
        const a = el('a', url.hostname, 'noteURL')
        a.href = url.href; a.title = bit; a.rel = 'noopener noreferrer'; a.target = '_blank'
        node.append(a)
        continue
      } catch {}
    }
    node.append(document.createTextNode(bit))
  }
}

export function saveOnBackdrop(dialog, submit, isBusy) {
  const snapshot = () => JSON.stringify([...dialog.querySelectorAll('input,textarea,select')].map(x => [x.value, x.validity?.badInput]))
  const initial = snapshot()
  const other = () => JSON.stringify([...dialog.querySelectorAll('input,textarea,select')].filter(x => !x.closest('.noteBlock')).map(x => x.value))
  const before = other()
  let ordered = null
  dialog.orderPending = false
  dialog.orderNext = null
  dialog.acceptOrder = () => { ordered = true }

  if (!dialog.orderGuard) {
    dialog.orderGuard = true
    dialog.addEventListener('click', e => {
      if (!dialog.orderPending) return
      const b = e.target.closest('button')
      if (!b || b.closest('.noteBlock')) return
      e.preventDefault(); e.stopImmediatePropagation()
      if (b === submit || b.id === 'back' || b.closest('.noteTop')) dialog.orderNext = () => b.click()
    }, true)
  }
  const unchanged = () => {
    if (!ordered) return snapshot() === initial
    const block = dialog.querySelector('.noteBlock')
    return other() === before && block.isOrderClean?.()
  }
  const outside = e => {
    const r = dialog.getBoundingClientRect()
    return e.target === dialog && (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom)
  }
  let start = null, ended = false
  dialog.onpointerdown = e => { start = e.button === 0 && outside(e) ? e.pointerId : null; ended = false }
  dialog.onpointercancel = () => { start = null; ended = false }
  dialog.onpointerup = e => {
    ended = start !== null && start === e.pointerId && outside(e); start = null
    if (ended && e.pointerType === 'touch') {
      const click = dialog.onclick
      setTimeout(() => { if (ended && dialog.open && dialog.onclick === click) click(e) }, 160)
    }
  }
  dialog.onclick = e => {
    const valid = ended && outside(e)
    ended = false
    if (!valid || !dialog.open || isBusy() || submit.disabled) return
    e.preventDefault()
    if (dialog.orderPending) { dialog.orderNext = () => (unchanged() ? dialog.close() : submit.click()); return }
    if (unchanged()) { dialog.close(); return }
    submit.click()
    const error = dialog.querySelector('#err')
    if (error?.textContent) error.scrollIntoView({ block: 'nearest' })
  }
  dialog.oncancel = e => { if (isBusy() || dialog.orderPending) e.preventDefault() }
}

export function createNotesController({ getTasks, setTasks, getEdit, isBusy, setBusy, render, toast, setNotice }) {
  function checklistUI(note, block, task) {
    const box = el('section', '', 'ctBox'), head = el('div', '', 'ctHead'), list = el('div', '', 'ctRows')
    const count = el('strong', ''), hint = el('small', '', 'ctHint'), help = el('small', '', 'ctHelp')
    const raw = document.createElement('input')
    raw.type = 'hidden'
    hint.setAttribute('role', 'status')
    const initial = note.value, parsed = checkLines(initial), at = new Map(parsed.map(c => [c.line, c]))
    const rows = parsed.map(c => ({ ...c, origin: c.line }))
    const plain = initial.split('\n').filter((_, i) => !at.has(i)).join('\n').trim()
    note.value = plain
    let asList = true, changed = false
    const modeBtn = btn('', e => { e.preventDefault(); asList = !asList; modeSet(); sync() }, 'ctMode')
    modeBtn.type = 'button'
    const tools = el('div', '', 'ctTools'); tools.append(help, modeBtn)
    note.closest('label').after(tools, hint, box, raw)
    head.append(count, el('small', 'Kéo để xếp · Chạm chữ để sửa'))
    box.append(head, list)

    function modeSet() {
      note.placeholder = asList ? 'Gõ hoặc dán nhiều dòng, mỗi dòng một mục…' : 'Ghi nội dung hoặc đường dẫn…'
      help.textContent = asList ? 'Tự tạo mục khi lưu · Enter để thêm ngay' : 'Giữ dạng văn bản khi lưu'
      modeBtn.textContent = asList ? 'Ghi chú thường' : 'Tạo checklist'
    }
    const unpack = s => s.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => {
      const c = checkLines(x)[0]
      return { title: c?.title || x.replace(/^[-*•]\s+/, ''), done: c?.done || false, origin: -1 }
    })
    const lines = () => rows.filter(c => c.title.trim()).map(c => '- [' + (c.done ? 'x' : ' ') + '] ' + c.title.trim())
    const value = () => (!changed && note.value === plain ? initial : [note.value.trim(), ...lines()].filter(Boolean).join('\n'))
    block.noteValue = value
    block.origins = () => rows.filter(c => c.title.trim()).map(c => c.origin)

    function sync() {
      raw.value = value()
      const n = rows.filter(c => c.title.trim())
      count.textContent = 'Checklist · ' + n.filter(c => c.done).length + '/' + n.length + ' xong'
      hint.textContent = raw.value.length > 4000 ? 'Ghi chú tối đa 4.000 ký tự.' : ''
      note.dispatchEvent(new Event('input', { bubbles: true }))
    }
    function insert(index, items) { rows.splice(index, 0, ...items); changed = true; draw(); sync() }
    function convert(force = false) {
      if (!asList || !note.value.trim() || (!force && note.value === plain)) return true
      const items = unpack(note.value)
      if ([...lines(), ...items.map(x => '- [ ] ' + x.title)].join('\n').length > 4000) {
        hint.textContent = 'Danh sách vượt 4.000 ký tự. Chị rút ngắn trước khi lưu nhé.'; note.focus(); return false
      }
      note.value = ''; insert(rows.length, items); return true
    }

    let queued = false, writing = false, base = task && getTasks().find(x => x.id === task.id)
    block.isOrderClean = () => base && value() === base.meta.note && !block.querySelector('textarea[aria-label="Nhật ký tiến độ"]').value.trim()
    const state = el('small', '', 'ctState'); state.setAttribute('role', 'status'); box.append(state)

    async function persistOrder() {
      if (!base) { state.textContent = 'Thứ tự sẽ lưu cùng việc mới.'; return }
      queued = true
      if (writing) return
      writing = true
      const dlg = block.closest('dialog')
      dlg.orderPending = true
      state.textContent = 'Đang lưu thứ tự…'
      let ok = false
      try {
        while (queued) {
          queued = false
          const items = rows.filter(c => c.title.trim())
          const annotation = { note: [plain, ...lines()].filter(Boolean).join('\n'), origins: items.map(c => c.origin) }
          if (annotation.note.length > 4000) throw Error('Vượt 4.000 ký tự. Rút ngắn nội dung rồi lưu lại.')
          const data = await saveTaskRows({ ...base, annotation })
          const saved = data.find(x => x.id === base.id)
          if (!saved || saved.meta.note !== annotation.note) throw Error('Chưa xác nhận được thứ tự.')
          base = enrichTask(saved)
          const mapped = checkLines(base.meta.note)
          items.forEach((c, i) => { c.origin = mapped[i]?.line ?? -1 })
          setTasks(getTasks().map(x => (x.id === base.id && x.modified <= base.modified ? base : x)))
          if (block.isConnected && dlg.open) {
            task.modified = base.modified; task.meta = base.meta
            if (dlg.id === 'editor' && getEdit() === task) getEdit().meta = base.meta
          }
          const result = base.meta.cloud === 'verified' ? 'Đã đồng bộ ' + taskTarget(base) : base.meta.cloud ? 'Chờ Google xác nhận' : 'Đã lưu trong Dino'
          if (!queued) {
            state.textContent = 'Đã lưu thứ tự · ' + result
            if (dlg.open && block.isConnected) dlg.acceptOrder?.()
            render(); toast(state.textContent)
          }
        }
        ok = true
      } catch (err) {
        state.textContent = 'Chưa lưu thứ tự. ' + (err.message || '')
        toast(state.textContent)
      } finally {
        writing = false
        if (block.isConnected) {
          dlg.orderPending = false
          const next = dlg.orderNext; dlg.orderNext = null
          if (ok && dlg.open) next?.()
        }
      }
    }

    function moveItem(from, to, keyboard = false) {
      if (from === to || to < 0 || to >= rows.length) return
      rows.splice(to, 0, rows.splice(from, 1)[0])
      changed = true; draw(); sync()
      if (keyboard) list.children[to].querySelector('.ctGrip').focus()
      persistOrder()
    }

    function handle(i, line) {
      const gripBtn = btn('', e => e.preventDefault(), 'ctGrip')
      gripBtn.type = 'button'; gripBtn.title = 'Kéo để sắp xếp hoặc dùng phím ↑ ↓'
      gripBtn.setAttribute('aria-label', 'Di chuyển mục ' + (i + 1))
      gripBtn.innerHTML = '<svg aria-hidden="true" width="16" height="24" viewBox="0 0 16 24" fill="currentColor">' + [5, 12, 19].map(y => [5, 11].map(x => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')).join('') + '</svg>'
      gripBtn.disabled = rows.length < 2
      gripBtn.onkeydown = e => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); moveItem(i, i + (e.key === 'ArrowUp' ? -1 : 1), true) }
      }
      gripBtn.onpointerdown = e => {
        if (e.button !== 0 || !e.isPrimary || gripBtn.disabled) return
        e.preventDefault(); e.stopPropagation()
        gripBtn.setPointerCapture(e.pointerId)
        const dialog = line.closest('dialog'), scroll = dialog || document.scrollingElement
        const startY = e.clientY, scroll0 = scroll.scrollTop
        let y = startY, to = i, frame, active = false, marker
        function update() {
          const rect = dialog?.getBoundingClientRect()
          const lo = Math.max(0, rect?.top || 0) + 54, hi = Math.min(innerHeight, rect?.bottom || innerHeight) - (dialog ? 100 : 50)
          const speed = y < lo ? -Math.min(13, (lo - y) / 4) : y > hi ? Math.min(13, (y - hi) / 4) : 0
          if (speed) scroll.scrollTop += speed
          const dy = y - startY + scroll.scrollTop - scroll0
          line.style.transform = 'translateY(' + dy + 'px)'
          let n = 0
          for (const node of list.children) {
            if (node === line) continue
            const r = node.getBoundingClientRect()
            if (y > r.top + r.height * (dy > 0 ? 0.28 : 0.72)) n++
          }
          if (to !== n) {
            marker?.classList.remove('ctBefore', 'ctAfter')
            to = n; marker = list.children[to]
            if (to !== i) marker.classList.add(to < i ? 'ctBefore' : 'ctAfter')
          }
        }
        function tick() { if (!gripBtn.isConnected || !gripBtn.hasPointerCapture(e.pointerId)) return; update(); frame = requestAnimationFrame(tick) }
        gripBtn.onpointermove = ev => { if (ev.pointerId !== e.pointerId) return; y = ev.clientY; if (!active && Math.abs(y - startY) > 4) { active = true; line.classList.add('ctMoving'); tick() } }
        function end(ev) {
          if (ev.pointerId !== e.pointerId) return
          cancelAnimationFrame(frame)
          gripBtn.onpointerup = gripBtn.onpointermove = gripBtn.onpointercancel = gripBtn.onlostpointercapture = null
          if (active && ev.type === 'pointerup') { y = ev.clientY; update() }
          marker?.classList.remove('ctBefore', 'ctAfter')
          line.classList.remove('ctMoving'); line.style.transform = ''
          if (active && ev.type === 'pointerup') moveItem(i, to)
        }
        gripBtn.onpointerup = gripBtn.onpointercancel = gripBtn.onlostpointercapture = end
      }
      return gripBtn
    }

    function draw() {
      box.hidden = !rows.length
      list.replaceChildren()
      rows.forEach((c, i) => {
        const line = el('div', '', 'ctLine'), check = document.createElement('input'), field = document.createElement('textarea')
        check.type = 'checkbox'; check.checked = c.done
        field.value = c.title; field.rows = 1; field.placeholder = 'Tên mục…'
        field.setAttribute('aria-label', 'Sửa mục ' + (i + 1))
        check.setAttribute('aria-label', 'Hoàn thành ' + c.title)
        check.onchange = () => { c.done = check.checked; changed = true; sync() }
        const update = () => { c.title = field.value.replace(/[\r\n]+/g, ' '); check.setAttribute('aria-label', 'Hoàn thành ' + c.title); changed = true; sync() }
        field.oninput = () => {
          if (!field.value.includes('\n')) return update()
          const parts = unpack(field.value)
          if (!parts.length) { field.value = ''; return update() }
          c.title = parts[0].title; insert(i + 1, parts.slice(1)); list.children[i + parts.length - 1]?.querySelector('textarea')?.focus()
        }
        field.onkeydown = e => {
          if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
          e.preventDefault(); e.stopPropagation()
          if (!field.value.trim()) { note.focus(); return }
          insert(i + 1, [{ title: '', done: false, origin: -1 }]); list.children[i + 1]?.querySelector('textarea')?.focus()
        }
        const del = btn('×', e => { e.preventDefault(); rows.splice(i, 1); changed = true; draw(); sync() }, 'ctRemove')
        del.type = 'button'; del.setAttribute('aria-label', 'Bỏ mục ' + c.title)
        line.append(handle(i, line), check, field, del); list.append(line)
      })
    }

    let soft = false, pending = null
    note.addEventListener('keydown', e => { soft = e.shiftKey; if (asList && e.key === 'Enter' && !soft && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); e.stopPropagation(); convert(true) } })
    note.addEventListener('keyup', () => { soft = false })
    note.addEventListener('blur', () => { soft = false })
    note.addEventListener('beforeinput', e => { if (!asList || soft || e.isComposing || !['insertLineBreak', 'insertParagraph'].includes(e.inputType)) return; if (e.cancelable) { e.preventDefault(); convert(true) } else pending = note.value })
    note.addEventListener('input', () => { if (pending !== null) { note.value = pending; pending = null; convert(true) } raw.value = value() })
    modeSet(); draw(); sync()
    return () => {
      if (!convert()) return false
      if (value().length > 4000) { hint.textContent = 'Ghi chú tối đa 4.000 ký tự.'; hint.scrollIntoView({ block: 'nearest' }); return false }
      return true
    }
  }

  function noteForm(host, m = {}, draftObj = null, task = null) {
    const block = el('div', '', 'noteBlock')
    const area = (label, placeholder, value, limit) => {
      const l = el('label', label), x = el('textarea', '')
      x.value = value || ''; x.rows = 2; x.maxLength = limit; x.placeholder = placeholder
      x.setAttribute('aria-label', label); l.append(x); block.append(l); return x
    }
    const note = area('Ghi chú', 'Nội dung cần nhớ, tài liệu hoặc đường dẫn…', draftObj?.note ?? m.note, 4000)
    const urls = el('div', '', 'noteLinks'); block.append(urls)
    const hist = m.history || []
    const progress = area('Nhật ký tiến độ', 'Thêm một cập nhật, Dino sẽ ghi ngày giờ…', draftObj?.progress, 1500)
    const update = () => {
      const links = (block.noteValue?.() ?? note.value).match(/https?:\/\/[^\s<>"']+/gi) || []
      noteLinks(urls, links.join('  '))
      if (draftObj) { draftObj.note = block.noteValue?.() ?? note.value; draftObj.progress = progress.value }
    }
    note.oninput = progress.oninput = update; update()
    if (hist.length) {
      const timeline = el('div', '', 'noteTimeline')
      block.append(el('strong', 'Lịch sử · ' + hist.length + ' cập nhật'), timeline)
      for (const item of [...hist].reverse()) {
        const entry = el('article', ''), text = el('div', '')
        noteLinks(text, item.text)
        entry.append(el('time', item.at.slice(8, 10) + '/' + item.at.slice(5, 7) + '/' + item.at.slice(0, 4) + ' · ' + item.at.slice(11)), text)
        timeline.append(entry)
      }
    }
    block.commitCheck = checklistUI(note, block, task)
    host.append(block)
    return () => ({ note: block.noteValue().trim(), origins: block.origins(), progress: progress.value.trim() })
  }

  function notePopup(t) {
    const source = getTasks().find(x => x.id === t.id) || t
    const d = el('dialog', '', 'noteDialog'), top = el('div', '', 'noteTop'), close = btn('×', () => d.close())
    close.setAttribute('aria-label', 'Đóng')
    top.append(el('strong', 'Ghi chú & tiến độ'), close)
    d.append(top, el('h2', source.title), el('small', whenLabel(t) + ' · ' + taskTarget(t) + (t.done ? ' · Đã xong' : ''), 'muted'))
    const read = noteForm(d, source.meta, null, source), msg = el('div', '', 'noteStatus')
    msg.setAttribute('role', 'status')
    const footer = el('div', '', 'noteFoot'), saveNote = btn('Lưu cập nhật', async () => {
      if (isBusy()) return
      if (!d.querySelector('.noteBlock').commitCheck()) return
      const annotation = read()
      if (annotation.note === (source.meta.note || '') && !annotation.progress) { d.close(); return }
      setBusy(true); saveNote.disabled = close.disabled = true
      d.querySelector('.noteBlock').inert = true
      msg.textContent = 'Đang lưu…'
      try {
        const data = await saveTaskRows({ ...source, annotation })
        setTasks(data)
        const saved = data.find(x => x.id === source.id)
        if (!saved) throw Error('Không tìm thấy việc. Chị kiểm tra lại nhé.')
        const text = 'Đã lưu trong Dino' + (saved.meta.cloud === 'verified' ? ' · Đã đồng bộ ' + taskTarget(saved) : saved.meta.cloud ? ' · Chờ Google xác nhận' : '')
        d.close(); render(); toast(text); setNotice(text)
      } catch (e) {
        msg.textContent = e.message || 'Chưa lưu được. Chị kiểm tra lại nhé.'
      } finally {
        setBusy(false); saveNote.disabled = close.disabled = false; d.querySelector('.noteBlock').inert = false
      }
    }, 'primary')
    footer.append(msg, saveNote); d.append(footer)
    d.onclose = () => d.remove(); document.body.append(d); saveOnBackdrop(d, saveNote, isBusy); d.showModal()
  }

  function noteIcon(t, small = false) {
    const m = t.meta, n = m.history?.length || 0
    const b = btn('', e => { e.stopPropagation(); notePopup(t) }, 'noteIcon' + (m.note || n ? ' written' : ''))
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v10l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM15 21v-6h6M8 8h8M8 12h4"/></svg>'
    if (n && !small) b.append(el('span', String(n)))
    b.title = 'Ghi chú và tiến độ · ' + t.title; b.setAttribute('aria-label', b.title)
    return b
  }

  function draftNoteBox(j, i) {
    const box = el('details', '', 'draftNotes')
    j.annotation ??= {}
    const caption = el('summary', '＋ Ghi chú & tiến độ')
    box.append(caption); noteForm(box, {}, j.annotation)
    const refresh = () => { caption.textContent = (j.annotation.note || j.annotation.progress ? '✓ ' : '＋ ') + 'Ghi chú & tiến độ · Việc ' + (i + 1) }
    box.oninput = refresh; refresh()
    box.open = !!(j.annotation.note || j.annotation.progress)
    return box
  }

  return { noteForm, noteIcon, notePopup, draftNoteBox }
}
