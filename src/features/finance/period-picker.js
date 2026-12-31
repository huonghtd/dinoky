// Popover chọn kỳ Tháng (4x3) · Quý (2x2) · Năm (4x2) kiểu Windows 11 / Stripe
import { todayVN, pad2, shiftMonth } from '../../shared/date-vn.js'
import { el, btn } from '../../shared/dom.js'
import { iconBtn } from '../../shared/ui-icons.js'

export function createPeriodPicker({ activeMonth, periodMode, pInfo, monthsWithData, onChange }) {
  const pickerWrap = el('div', '', 'periodPickerWrap')
  const triggerGroup = el('div', '', 'periodTriggerGroup')

  const prevBtn = btn('‹', () => onChange({ activeMonth: shiftMonth(activeMonth, -pInfo.step), periodMode }), 'periodArrow')
  prevBtn.title = 'Kỳ trước'
  const nextBtn = btn('›', () => onChange({ activeMonth: shiftMonth(activeMonth, pInfo.step), periodMode }), 'periodArrow')
  nextBtn.title = 'Kỳ sau'

  const triggerBtn = iconBtn('calendar', `${pInfo.label} ▾`, e => {
    e.stopPropagation()
    const existing = pickerWrap.querySelector('.periodPopover')
    if (existing) { existing.remove(); return }
    openPopover()
  }, 'periodTrigger')

  triggerGroup.append(prevBtn, triggerBtn, nextBtn)
  pickerWrap.append(triggerGroup)

  function openPopover() {
    const pop = el('div', '', 'periodPopover')
    let viewMode = periodMode
    let viewYear = Number(activeMonth.slice(0, 4))
    const nowYm = todayVN().slice(0, 7)
    const nowY = Number(nowYm.slice(0, 4))
    const nowM = Number(nowYm.slice(5, 7))
    const nowQ = Math.floor((nowM - 1) / 3) + 1
    const activeY = Number(activeMonth.slice(0, 4))
    const activeM = Number(activeMonth.slice(5, 7))
    const activeQ = Math.floor((activeM - 1) / 3) + 1

    const closePop = () => {
      pop.remove()
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onEsc)
    }
    const onDocClick = ev => { if (!pickerWrap.contains(ev.target)) closePop() }
    const onEsc = ev => { if (ev.key === 'Escape') closePop() }
    setTimeout(() => {
      document.addEventListener('click', onDocClick)
      document.addEventListener('keydown', onEsc)
    }, 0)

    function drawPop() {
      pop.replaceChildren()
      const seg = el('div', '', 'ppSeg')
      for (const [id, lbl] of [['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm']]) {
        seg.append(btn(lbl, () => { viewMode = id; drawPop() }, viewMode === id ? 'on' : ''))
      }
      pop.append(seg)

      const yBar = el('div', '', 'ppYearBar')
      const stepY = viewMode === 'year' ? 8 : 1
      const yearLabel = viewMode === 'year'
        ? `${Math.floor(viewYear / 8) * 8} – ${Math.floor(viewYear / 8) * 8 + 7}`
        : String(viewYear)
      const yTitle = btn(yearLabel, () => { if (viewMode !== 'year') { viewMode = 'year'; drawPop() } }, 'ppYearTitle')
      const yArrows = el('div', '', 'ppArrows')
      yArrows.append(
        btn('▲', () => { viewYear -= stepY; drawPop() }, 'ppArrowBtn'),
        btn('▼', () => { viewYear += stepY; drawPop() }, 'ppArrowBtn')
      )
      yBar.append(yTitle, yArrows)
      pop.append(yBar)

      if (viewMode === 'month') {
        const grid = el('div', '', 'ppGrid ppMonths')
        for (let m = 1; m <= 12; m++) {
          const ym = `${viewYear}-${pad2(m)}`
          const isSel = periodMode === 'month' && viewYear === activeY && m === activeM
          const isNow = viewYear === nowY && m === nowM
          const hasTx = monthsWithData.has(ym)
          grid.append(btn(`Th${m}`, () => { closePop(); onChange({ periodMode: 'month', activeMonth: ym }) }, 'ppCell' + (isSel ? ' sel' : '') + (isNow ? ' now' : '') + (hasTx ? ' hasData' : '')))
        }
        pop.append(grid)
      } else if (viewMode === 'quarter') {
        const grid = el('div', '', 'ppGrid ppQuarters')
        const qRanges = ['T1 – T3', 'T4 – T6', 'T7 – T9', 'T10 – T12']
        for (let q = 1; q <= 4; q++) {
          const startM = (q - 1) * 3 + 1
          const isSel = periodMode === 'quarter' && viewYear === activeY && q === activeQ
          const isNow = viewYear === nowY && q === nowQ
          const hasTx = [0, 1, 2].some(i => monthsWithData.has(`${viewYear}-${pad2(startM + i)}`))
          const cell = document.createElement('button')
          cell.type = 'button'
          cell.className = 'ppCell ppQuarterCell' + (isSel ? ' sel' : '') + (isNow ? ' now' : '') + (hasTx ? ' hasData' : '')
          cell.innerHTML = `<strong>Quý ${q}</strong><small>${qRanges[q - 1]}</small>`
          cell.onclick = () => { closePop(); onChange({ periodMode: 'quarter', activeMonth: `${viewYear}-${pad2(startM)}` }) }
          grid.append(cell)
        }
        pop.append(grid)
      } else {
        const grid = el('div', '', 'ppGrid ppYears')
        const baseY = Math.floor(viewYear / 8) * 8
        for (let y = baseY; y < baseY + 8; y++) {
          const isSel = periodMode === 'year' && y === activeY
          const isNow = y === nowY
          const hasTx = [...monthsWithData].some(ym => ym.startsWith(y + '-'))
          grid.append(btn(String(y), () => { closePop(); onChange({ periodMode: 'year', activeMonth: `${y}-01` }) }, 'ppCell' + (isSel ? ' sel' : '') + (isNow ? ' now' : '') + (hasTx ? ' hasData' : '')))
        }
        pop.append(grid)
      }

      const ft = el('div', '', 'ppFoot')
      ft.append(btn('Về hiện tại', () => { closePop(); onChange({ periodMode: viewMode, activeMonth: nowYm }) }, 'ppNowBtn'))
      pop.append(ft)
    }

    drawPop()
    pickerWrap.append(pop)
  }

  return pickerWrap
}
