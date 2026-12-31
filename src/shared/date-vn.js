// Tiện ích ngày giờ theo múi giờ Việt Nam (UTC+7) & tính kỳ Tháng / Quý / Năm

export const DAYS_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export const pad2 = n => String(n).padStart(2, '0')
export const vnIso = () => new Date(Date.now() + 25200000).toISOString()
export const todayVN = () => vnIso().slice(0, 10)
export const shiftDay = (s, n) => new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10)
export const dowVN = s => (new Date(s).getUTCDay() + 6) % 7
export const fmtDM = s => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '')
export const fmtDMY = s => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '')

export function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

export function getPeriodInfo(ym, mode = 'month') {
  const [y, m] = ym.split('-').map(Number)
  if (mode === 'year') {
    const months = Array.from({ length: 12 }, (_, i) => `${y}-${pad2(i + 1)}`)
    return {
      months,
      step: 12,
      label: `Năm ${y}`,
      shortLabel: `Năm ${y}`,
      nowLabel: 'Năm nay',
      endLabel: 'Tồn quỹ cuối năm',
      fileTag: `${y}`,
      firstMonth: `${y}-01`
    }
  }
  if (mode === 'quarter') {
    const q = Math.floor((m - 1) / 3) + 1
    const startM = (q - 1) * 3 + 1
    const months = [0, 1, 2].map(i => `${y}-${pad2(startM + i)}`)
    return {
      months,
      step: 3,
      label: `Quý ${q}/${y}`,
      shortLabel: `Q${q}/${y}`,
      nowLabel: 'Quý này',
      endLabel: 'Tồn quỹ cuối quý',
      fileTag: `Q${q}-${y}`,
      firstMonth: months[0]
    }
  }
  return {
    months: [ym],
    step: 1,
    label: `T${m}/${y}`,
    shortLabel: `T${m}`,
    nowLabel: 'Tháng này',
    endLabel: 'Tồn quỹ cuối tháng',
    fileTag: ym,
    firstMonth: ym
  }
}
