// Bộ chọn tìm kiếm cho "Việc làm trước hôm nay" (Eat the Frog)
// Lọc việc hôm nay & việc chưa xong trong tuần; không khớp thì cho thêm nhanh làm việc ưu tiên (P1)
import { shiftDay, dowVN } from '../../shared/date-vn.js'
import { normSearch } from '../../shared/text-vn.js'
import { el, btn } from '../../shared/dom.js'
import { whenLabel } from './task-domain.js'

export function createFrogPicker({ date, currentId, hasPick, choices, onSelect, onCreatePriority }) {
  const wrap = el('div', '', 'frogPickWrap')
  const trig = btn((hasPick ? 'Đổi việc làm trước' : 'Chọn việc làm trước') + ' ▾', () => toggle(), 'pick frogPickBtn')
  trig.setAttribute('aria-haspopup', 'listbox')
  trig.setAttribute('aria-expanded', 'false')

  const pop = el('div', '', 'frogPickPop')
  pop.hidden = true

  const head = el('div', '', 'frogPickHead')
  const inp = document.createElement('input')
  inp.type = 'text'
  inp.autocomplete = 'off'
  inp.className = 'frogPickInput'
  inp.placeholder = '🔍 Tìm việc hôm nay / trong tuần…'
  inp.setAttribute('aria-label', 'Tìm việc làm trước hôm nay hoặc trong tuần')
  const clr = btn('✕', () => { inp.value = ''; clr.hidden = true; paint(); inp.focus() }, 'finSearchClear')
  clr.title = 'Xóa từ khóa'
  clr.hidden = true
  head.append(inp, clr)

  const list = el('div', '', 'frogPickList')
  list.setAttribute('role', 'listbox')
  pop.append(head, list)
  wrap.append(trig, pop)

  const weekEnd = shiftDay(date, 6 - dowVN(date))
  const todayList = choices.filter(t => !t.day || t.day <= date)
  const weekList = choices.filter(t => t.day && t.day > date && t.day <= weekEnd)

  let closeListener = null
  function close() {
    pop.hidden = true
    trig.setAttribute('aria-expanded', 'false')
    if (closeListener) {
      document.removeEventListener('pointerdown', closeListener)
      closeListener = null
    }
  }

  function open() {
    pop.hidden = false
    trig.setAttribute('aria-expanded', 'true')
    inp.value = ''
    clr.hidden = true
    paint()
    setTimeout(() => inp.focus(), 0)
    closeListener = e => {
      if (!wrap.contains(e.target)) close()
    }
    document.addEventListener('pointerdown', closeListener)
  }

  function toggle() {
    if (pop.hidden) open()
    else close()
  }

  function renderGroup(label, rows) {
    if (!rows.length) return
    list.append(el('div', label, 'frogPickGroup'))
    for (const t of rows) {
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'frogPickItem' + (t.id === currentId ? ' active' : '')
      item.setAttribute('role', 'option')
      item.setAttribute('aria-selected', String(t.id === currentId))
      const top = el('span', (t.id === currentId ? '✓ ' : '') + t.title, 'frogPickTitle')
      const meta = el('small', `P${t.meta?.p || 3} · ${t.meta?.group || 'Hộp thư'}${t.day ? ' · ' + whenLabel(t) : ''}`, 'muted')
      item.append(top, meta)
      item.onclick = () => { close(); onSelect(t) }
      list.append(item)
    }
  }

  function getFiltered() {
    const q = inp.value.trim()
    const qNorm = normSearch(q)
    const match = t => !qNorm || normSearch(t.title + ' ' + (t.meta?.group || '')).includes(qNorm)
    return {
      q,
      tod: todayList.filter(match),
      wk: weekList.filter(match)
    }
  }

  function paint() {
    list.replaceChildren()
    const { q, tod, wk } = getFiltered()
    renderGroup('Hôm nay & sẵn sàng làm', tod)
    renderGroup('Chưa xong trong tuần này', wk)

    if (!tod.length && !wk.length) {
      if (q) {
        const addBtn = btn(`＋ Thêm “${q}” làm việc ưu tiên`, () => {
          close()
          onCreatePriority(q)
        }, 'frogPickAdd')
        list.append(addBtn)
      } else {
        list.append(el('p', 'Chưa có việc nào trong tuần này. Gõ tên việc để thêm nhanh làm việc ưu tiên.', 'muted frogPickEmpty'))
      }
    }
  }

  inp.oninput = () => {
    clr.hidden = !inp.value
    paint()
  }

  inp.onkeydown = e => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (inp.value) { inp.value = ''; clr.hidden = true; paint() }
      else close()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const { q, tod, wk } = getFiltered()
      const first = tod[0] || wk[0]
      if (first) { close(); onSelect(first) }
      else if (q) { close(); onCreatePriority(q) }
    }
  }

  return wrap
}
