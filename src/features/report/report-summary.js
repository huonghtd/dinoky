// Dashboard Tổng kết 4 mảng — chỉ đọc qua tầng trung lập shared/storage (KHÔNG import chéo feature khác)
import { readHabits, readFinance, readSocial } from '../../shared/storage.js'
import { shiftDay } from '../../shared/date-vn.js'
import { fmtMoney } from '../../shared/text-vn.js'
import { el, btn } from '../../shared/dom.js'
import { iconLabel } from '../../shared/ui-icons.js'

export function buildReportDashboard({ date, weekTasks, onNavigate }) {
  const dash = el('div', '', 'repDash')

  // 1. Công việc tuần
  const wkDone = weekTasks.filter(t => t.done).length
  const wkPct = weekTasks.length ? Math.round((wkDone * 100) / weekTasks.length) : 0
  const d1 = el('div', '', 'repCard')
  d1.append(iconLabel('small', 'checkCircle', 'Công việc tuần'), el('strong', wkPct + '%'), el('span', `${wkDone}/${weekTasks.length} việc đã xong`, 'muted'))

  // 2. Chuỗi thói quen (Streak)
  let bestStreak = 0
  let hTodayDone = 0
  const hs = readHabits().items || []
  for (const h of hs) {
    if ((h.log?.[date] || 0) >= h.goal) hTodayDone++
    let st = 0
    let cur = date
    for (let k = 0; k < 90; k++) {
      if ((h.log?.[cur] || 0) >= h.goal) { st++; cur = shiftDay(cur, -1) }
      else if (k === 0) cur = shiftDay(cur, -1)
      else break
    }
    if (st > bestStreak) bestStreak = st
  }
  const d2 = el('div', '', 'repCard')
  d2.append(iconLabel('small', 'flame', 'Chuỗi thói quen'), el('strong', bestStreak + ' ngày'), el('span', hs.length ? `Hôm nay: ${hTodayDone}/${hs.length} thói quen` : 'Chưa có thói quen', 'muted'))

  // 3. Thu chi tháng hiện tại
  const ym = date.slice(0, 7)
  let finOut = 0
  let finIn = 0
  for (const it of readFinance().items || []) {
    if ((it.day || '').startsWith(ym)) {
      if (it.type === 'in') finIn += Number(it.amount || 0)
      else finOut += Number(it.amount || 0)
    }
  }
  const d3 = btn('', () => onNavigate?.('finance'), 'repCard repClick')
  d3.append(iconLabel('small', 'wallet', 'Thu chi T' + Number(date.slice(5, 7))), el('strong', '−' + fmtMoney(finOut)), el('span', finIn ? `Thu: +${fmtMoney(finIn)}` : 'Bấm để mở sổ thu chi', 'muted'))

  // 4. Bài đăng tháng hiện tại
  let socPub = 0
  let socSched = 0
  for (const p of readSocial().posts || []) {
    if ((p.day || '').startsWith(ym)) {
      if (p.status === 'published') socPub++
      else if (p.status === 'scheduled') socSched++
    }
  }
  const d4 = btn('', () => onNavigate?.('social'), 'repCard repClick')
  d4.append(iconLabel('small', 'megaphone', 'Bài đăng T' + Number(date.slice(5, 7))), el('strong', socPub + ' đã đăng'), el('span', `${socSched} chờ đăng`, 'muted'))

  dash.append(d1, d2, d3, d4)
  return dash
}
