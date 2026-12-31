// Hộp thoại Nhân bản / Lặp lại nhiệm vụ & Chép tuần — Lazy-loaded khi bấm 📋
import { DAYS_VN, todayVN, shiftDay, dowVN, fmtDM } from '../../shared/date-vn.js'
import { el, btn } from '../../shared/dom.js'
import { isYearly, isAlert, relativeDay, makeCloneRow } from './task-domain.js'

export function openDuplicateDialog(src, { saveBatch }) {
  if (!src) return
  const baseDay = src.day || todayVN()
  const d = el('dialog', '', 'modDialog')
  let tab = 'quick'
  const selDays = new Set([dowVN(baseDay)])
  let weeksCount = 4
  let startFrom = shiftDay(baseDay, 1)
  let numberSessions = false
  const customDates = new Set()
  let calYm = baseDay.slice(0, 7)

  function draw() {
    d.replaceChildren()
    const hd = el('div', '', 'row')
    hd.append(el('h2', '📋 Nhân bản / Lặp lại', 'grow'), btn('✕', () => d.close()))
    d.append(hd, el('p', src.title + (src.time ? ' · ' + src.time : ''), 'muted'))

    const seg = el('div', '', 'ppSeg')
    seg.style.marginTop = '10px'
    for (const [id, lbl] of [['quick', 'Nhanh'], ['weekly', 'Lặp tuần'], ['dates', 'Chọn ngày']]) {
      seg.append(btn(lbl, () => { tab = id; draw() }, tab === id ? 'on' : ''))
    }
    d.append(seg)

    if (tab === 'quick') {
      const box = el('div', '', 'dupQuickGrid')
      const nextMonthDay = relativeDay(baseDay, 1, 'tháng')
      const opts = [
        ['＋ Ngày mai', fmtDM(shiftDay(baseDay, 1)), shiftDay(baseDay, 1)],
        ['＋ Tuần sau', fmtDM(shiftDay(baseDay, 7)), shiftDay(baseDay, 7)],
        ['＋ Tháng sau', fmtDM(nextMonthDay), nextMonthDay]
      ]
      for (const [title, sub, target] of opts) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'dupQuickBtn'
        b.innerHTML = `<strong>${title}</strong><small>${sub}/${target.slice(0, 4)}</small>`
        b.onclick = async () => {
          const row = makeCloneRow(src, target)
          d.close()
          await saveBatch([row], `✅ Đã nhân bản sang ${fmtDM(target)}/${target.slice(0, 4)}`)
        }
        box.append(b)
      }
      d.append(box)
    } else if (tab === 'weekly') {
      d.append(el('label', 'Chọn các thứ trong tuần'))
      const dRow = el('div', '', 'pillBar')
      DAYS_VN.forEach((lbl, idx) => {
        dRow.append(btn(lbl, () => {
          if (selDays.has(idx)) { if (selDays.size > 1) selDays.delete(idx) } else selDays.add(idx)
          draw()
        }, 'pill' + (selDays.has(idx) ? ' on' : '')))
      })
      d.append(dRow)

      const g2 = el('div', '', 'row2')
      const b1 = el('div')
      b1.append(el('label', 'Bắt đầu từ ngày'))
      const sIn = document.createElement('input')
      sIn.type = 'date'; sIn.value = startFrom
      sIn.onchange = () => { startFrom = sIn.value || todayVN(); draw() }
      b1.append(sIn)

      const b2 = el('div')
      b2.append(el('label', 'Số tuần lặp'))
      const wIn = document.createElement('input')
      wIn.type = 'number'; wIn.min = '1'; wIn.max = '24'; wIn.value = String(weeksCount)
      wIn.onchange = () => { weeksCount = Math.max(1, Math.min(24, Number(wIn.value) || 1)); draw() }
      b2.append(wIn)
      g2.append(b1, b2)
      d.append(g2)

      const numLbl = document.createElement('label')
      numLbl.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:10px;font-weight:500'
      const numCb = document.createElement('input')
      numCb.type = 'checkbox'; numCb.checked = numberSessions; numCb.style.width = '18px'
      numCb.onchange = () => { numberSessions = numCb.checked; draw() }
      numLbl.append(numCb, document.createTextNode('Tự đánh số buổi (VD: · Buổi 1/8)'))
      d.append(numLbl)

      const genDates = []
      for (let i = 0; i < weeksCount * 7; i++) {
        const dt = shiftDay(startFrom, i)
        if (selDays.has(dowVN(dt))) genDates.push(dt)
      }
      const ft = el('div', '', 'row')
      ft.style.marginTop = '14px'
      ft.append(el('small', `Sẽ tạo ${genDates.length} buổi`, 'muted grow'), btn('Hủy', () => d.close()))
      ft.append(btn(`Tạo ${genDates.length} bản sao`, async () => {
        if (!genDates.length) return
        const sid = 's-' + crypto.randomUUID().slice(0, 8)
        const rows = genDates.map((dt, idx) => makeCloneRow(src, dt, {
          seriesId: sid,
          suffix: numberSessions ? ` · Buổi ${idx + 1}/${genDates.length}` : ''
        }))
        d.close()
        await saveBatch(rows, `✅ Đã tạo chuỗi ${rows.length} buổi lặp theo tuần!`)
      }, 'orange'))
      d.append(ft)
    } else {
      const yBar = el('div', '', 'ppYearBar')
      const [cy, cm] = calYm.split('-').map(Number)
      yBar.append(
        btn('‹', () => { calYm = shiftDay(calYm + '-01', -1).slice(0, 7); draw() }, 'ppArrowBtn'),
        el('strong', `Tháng ${cm} / ${cy}`),
        btn('›', () => { calYm = shiftDay(calYm + '-01', 32).slice(0, 7); draw() }, 'ppArrowBtn')
      )
      d.append(yBar)

      const grid = el('div', '', 'month dupCalGrid')
      DAYS_VN.forEach(x => grid.append(el('span', x)))
      for (let i = 0; i < dowVN(calYm + '-01'); i++) grid.append(document.createElement('i'))
      for (let dt = calYm + '-01'; dt.startsWith(calYm); dt = shiftDay(dt, 1)) {
        const dayStr = dt
        grid.append(btn(String(Number(dayStr.slice(8))), () => {
          if (customDates.has(dayStr)) customDates.delete(dayStr)
          else customDates.add(dayStr)
          draw()
        }, (customDates.has(dayStr) ? 'sel ' : '') + (dayStr === todayVN() ? 'today' : '')))
      }
      d.append(grid)

      const sortedDates = [...customDates].sort()
      const numLbl = document.createElement('label')
      numLbl.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:10px;font-weight:500'
      const numCb = document.createElement('input')
      numCb.type = 'checkbox'; numCb.checked = numberSessions; numCb.style.width = '18px'
      numCb.onchange = () => { numberSessions = numCb.checked }
      numLbl.append(numCb, document.createTextNode('Tự đánh số buổi (1/N)'))
      d.append(numLbl)

      const ft = el('div', '', 'row')
      ft.style.marginTop = '12px'
      ft.append(el('small', sortedDates.length ? `Đã chọn ${sortedDates.length} ngày` : 'Chạm các ngày cần lặp', 'muted grow'), btn('Hủy', () => d.close()))
      const goBtn = btn(`Tạo ${sortedDates.length} bản sao`, async () => {
        if (!sortedDates.length) return
        const sid = 's-' + crypto.randomUUID().slice(0, 8)
        const rows = sortedDates.map((dt, idx) => makeCloneRow(src, dt, {
          seriesId: sid,
          suffix: numberSessions ? ` · Buổi ${idx + 1}/${sortedDates.length}` : ''
        }))
        d.close()
        await saveBatch(rows, `✅ Đã nhân bản ra ${rows.length} ngày đã chọn!`)
      }, 'orange')
      goBtn.disabled = !sortedDates.length
      ft.append(goBtn)
      d.append(ft)
    }
  }

  draw()
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}

export function openCopyWeekDialog(weekDates, { tasks, saveBatch, toast }) {
  const setDays = new Set(weekDates)
  const list = tasks
    .filter(t => !t.removed && !isYearly(t) && !isAlert(t) && setDays.has(t.day))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
  if (!list.length) {
    toast('Tuần này chưa có việc nào để chép sang tuần sau.')
    return
  }
  const d = el('dialog', '', 'modDialog')
  const chosen = new Set(list.map(t => t.id))
  let repeatWeeks = 1

  function draw() {
    d.replaceChildren()
    const hd = el('div', '', 'row')
    hd.append(el('h2', `📋 Chép tuần (${fmtDM(weekDates[0])} – ${fmtDM(weekDates[6])})`, 'grow'), btn('✕', () => d.close()))
    d.append(hd)

    const wSelRow = el('div', '', 'row')
    wSelRow.style.margin = '10px 0'
    const wSel = document.createElement('select')
    for (const n of [1, 2, 3, 4]) wSel.add(new Option(n === 1 ? 'Chép sang tuần sau (+1 tuần)' : `Nhân bản sang ${n} tuần tới`, String(n)))
    wSel.value = String(repeatWeeks)
    wSel.onchange = () => { repeatWeeks = Number(wSel.value) || 1; draw() }
    wSelRow.append(wSel)
    d.append(wSelRow)

    const box = el('div', '', 'dupWeekList')
    for (const t of list) {
      const rowLbl = document.createElement('label')
      rowLbl.className = 'dupWeekItem'
      const cb = document.createElement('input')
      cb.type = 'checkbox'; cb.checked = chosen.has(t.id)
      cb.onchange = () => { cb.checked ? chosen.add(t.id) : chosen.delete(t.id); draw() }
      rowLbl.append(cb, el('span', `${DAYS_VN[dowVN(t.day)]} ${fmtDM(t.day)}${t.time ? ' · ' + t.time : ''} — ${t.title}`))
      box.append(rowLbl)
    }
    d.append(box)

    const totalOut = chosen.size * repeatWeeks
    const ft = el('div', '', 'row')
    ft.style.marginTop = '12px'
    ft.append(el('small', `Sẽ tạo ${totalOut} việc`, 'muted grow'), btn('Hủy', () => d.close()))
    const goBtn = btn(`Chép ${totalOut} việc`, async () => {
      const picked = list.filter(t => chosen.has(t.id))
      if (!picked.length) return
      const rows = []
      for (let w = 1; w <= repeatWeeks; w++) {
        for (const t of picked) rows.push(makeCloneRow(t, shiftDay(t.day, w * 7)))
      }
      d.close()
      await saveBatch(rows, `✅ Đã chép ${rows.length} việc sang ${repeatWeeks === 1 ? 'tuần sau' : repeatWeeks + ' tuần tới'}!`)
    }, 'orange')
    goBtn.disabled = !totalOut
    ft.append(goBtn)
    d.append(ft)
  }

  draw()
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}
