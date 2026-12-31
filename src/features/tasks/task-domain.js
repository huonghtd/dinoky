// Nghiệp vụ thuần Công việc & Bộ phân tích ngôn ngữ tự nhiên tiếng Việt (Zero DOM)
import { DAYS_VN, pad2, vnIso, todayVN, shiftDay, dowVN, fmtDM } from '../../shared/date-vn.js'

export const TASK_GROUPS = [
  'Hộp thư', 'ChillDino', 'HTD Class', 'AI & Công nghệ', 'Học tập',
  'Nội dung', 'Gia đình', 'Tài chính', 'Ngày đặc biệt', 'Cá nhân'
]

export const QUADRANT_NAMES = ['Làm ngay', 'Lên kế hoạch', 'Giao bớt', 'Để sau']

export const isAlert = t => /^Nhắc trước · /iu.test(t.title || '')

export function isYearly(t) {
  return /(?:^|[^\p{L}])sinh\s+nhật(?!\p{L})/iu.test(t.title || '') &&
    !/(?:chỉ lần này|không lặp|một lần duy nhất)/iu.test(t.title || '')
}

export function periodOf(t) {
  return t.time
    ? (t.time < '12:00' ? 'am' : 'pm')
    : t.meta?.period || (/\((chiều|trưa|tối)\)$/iu.test(t.title || '') ? 'pm' : 'am')
}

export function flexOrder(a, b) {
  return (a.meta?.pos ?? 1e9) - (b.meta?.pos ?? 1e9) || a.id.localeCompare(b.id)
}

export function occurrence(t, year) {
  if (!isYearly(t)) return t
  let day = year + t.day.slice(4)
  const prior = t.title.match(/^Nhắc trước · .+ \((\d\d)\/(\d\d) (\d\d:\d\d)\)$/u)
  if (prior) {
    const mmdd = '-' + prior[2] + '-' + prior[1]
    const original = Number(t.day.slice(0, 4)) + (mmdd < t.day.slice(4) ? 1 : 0)
    const eventDay = y => (mmdd === '-02-29' ? shiftDay(y + '-03-01', -1) : y + mmdd)
    const gap = (Date.parse(eventDay(original)) - Date.parse(t.day)) / 86400000
    day = shiftDay(eventDay(year + original - Number(t.day.slice(0, 4))), -gap)
  } else if (t.day.endsWith('-02-29') || t.title.includes('(29/02)')) {
    day = shiftDay(year + '-03-01', -1)
  }
  return { ...t, day }
}

export function upcoming(t, now = vnIso().slice(0, 16)) {
  if (!isYearly(t)) return t
  const y = Math.max(+now.slice(0, 4), +t.day.slice(0, 4))
  const x = occurrence(t, y)
  return x.day + 'T' + t.time < now ? occurrence(t, y + 1) : x
}

export function onDate(t, date) {
  return date >= t.day && occurrence(t, +date.slice(0, 4)).day === date
}

export function quadrant(t, date) {
  return Number.isInteger(t.meta?.quad) && t.meta.quad >= 0 && t.meta.quad < 4
    ? t.meta.quad
    : (t.meta?.star || (t.meta?.p || 3) <= 2 ? 0 : 2) + (t.meta?.p === 1 || (t.day && t.day <= date) ? 0 : 1)
}

export const isLate = t => !!t.day && !t.done && !isYearly(t) && t.day < todayVN()
export const taskTarget = t => (t.time ? 'Calendar' : 'Tasks')
export const taskRank = t => (t.meta?.p || 3) * 10 - (t.meta?.star ? 50 : 0) - (isLate(t) ? 6 : 0)
export const sortWork = (a, b) => taskRank(a) - taskRank(b) || ((a.day || '9999') + a.time).localeCompare((b.day || '9999') + b.time)
export const whenLabel = t => (t.day ? fmtDM(t.day) + (t.day.slice(0, 4) !== todayVN().slice(0, 4) ? '/' + t.day.slice(0, 4) : '') + (t.time ? ' · ' + t.time : '') : 'Chưa có lịch')
export const weekDays = (date, offset = 0) => DAYS_VN.map((_, i) => shiftDay(date, i - dowVN(date) + offset * 7))

export function relativeDay(base, count, unit) {
  if (!Number.isInteger(count) || count < 1 || count > 999) throw Error('Hãy ghi rõ số ngày, tuần hoặc tháng.')
  if (unit !== 'tháng') return shiftDay(base, count * (unit === 'tuần' ? 7 : 1))
  const [y, m, d] = base.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + count + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + count, Math.min(last, d))).toISOString().slice(0, 10)
}

export function categoryOf(title) {
  const tests = [
    /chill\s*dino|\bioe\b|học liệu|đề thi/iu,
    /htd|lớp ai|dạy|giáo trình|bài giảng|học viên|soạn bài/iu,
    /công nghệ|nét studio|svg|\bai\b|lập trình|ứng dụng|phần mềm/iu,
    /ielts|học tiếng|tự học|ôn tập|speaking|đọc sách|luyện thi/iu,
    /facebook|tiktok|viết bài|video|quay phim|bài đăng/iu,
    /gia đình|đón con|cho con|đi chợ|thực đơn|mua sữa|nấu ăn|bố mẹ|siêu thị/iu,
    /tiền|thanh toán|học phí|ngân hàng|hóa đơn|hoá đơn|trả nợ/iu,
    /sinh nhật|kỷ niệm|ngày giỗ/iu,
    /tập thể|khám|chạy bộ|cá nhân|yoga|uống nước/iu
  ]
  for (const i of [7, 6, 0, 1, 3, 4, 5, 8, 2]) {
    if (tests[i].test(title)) return TASK_GROUPS[i + 1]
  }
  return TASK_GROUPS[0]
}

export function enrichTask(t) {
  const m = t.meta || {}
  const group = m.group || categoryOf(t.title)
  const p = m.p || (/ưu tiên|ngay hôm nay/iu.test(t.title) ? 1 : /quan trọng|hạn|đóng tiền|học phí|bài giảng|sinh nhật/iu.test(t.title) ? 2 : 3)
  return { ...t, meta: { ...m, group, p, star: m.star ?? p === 1, minutes: m.minutes || 15 } }
}

export function checkLines(note = '') {
  const items = []
  note.split('\n').forEach((raw, line) => {
    const m = raw.match(/^(\s*(?:\d+[.)]\s+|[-*]\s+)?)(?:\[([xX ])\]\s+|([☐☑])\s+)?(.+?)\s*$/u)
    if (!m || (!/^\s*\d+[.)]/.test(m[1]) && !m[2] && !m[3]) || !m[4].trim()) return
    items.push({ line, prefix: m[1], title: m[4].trim(), done: /x/i.test(m[2] || '') || m[3] === '☑' })
  })
  return items
}

export function checkSummary(note) {
  const rows = checkLines(note)
  return rows.length ? rows.filter(r => r.done).length + '/' + rows.length : ''
}

function checkNote(value, limit) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > limit) throw Error('Nội dung quá dài. Tối đa ' + limit + ' ký tự.')
  return value.trim()
}

export function applyNotes(meta, prev, change) {
  const old = prev?.meta || {}
  const memo = { note: old.note || '', history: [...(old.history || [])] }
  delete meta.memoOnly
  if (change) {
    if (change.note !== undefined) memo.note = checkNote(change.note, 4000)
    const prior = checkLines(old.note)
    const next = checkLines(memo.note)
    const refs = Array.isArray(change.origins) && change.origins.length === next.length ? change.origins : null
    for (const [i, c] of next.entries()) {
      const idx = refs ? prior.findIndex(x => x.line === refs[i]) : prior.findIndex(x => x.title === c.title)
      const was = idx < 0 ? false : prior.splice(idx, 1)[0].done
      if (c.done !== was) memo.history.push({ at: vnIso().slice(0, 16).replace('T', ' '), text: (c.done ? 'Đã hoàn thành · ' : 'Mở lại · ') + c.title })
    }
    const text = checkNote(change.progress, 1500)
    if (text) memo.history.push({ at: vnIso().slice(0, 16).replace('T', ' '), text })
  }
  if (memo.note) meta.note = memo.note
  else delete meta.note
  if (memo.history.length) meta.history = memo.history
  else delete meta.history
  if (old.memoTracked || memo.note || memo.history.length) meta.memoTracked = true
  else delete meta.memoTracked
  if (JSON.stringify(meta).length > 80000) throw Error('Nhật ký đã đầy. Hãy lưu bớt nội dung trước khi thêm.')
}

export function makeCloneRow(src, targetDay, { seriesId = '', suffix = '' } = {}) {
  const rawNote = src.meta?.note ? src.meta.note.replace(/\[[xX]\]/g, '[ ]').replace(/☑/g, '☐') : ''
  const nextMeta = {
    p: src.meta?.p || 3,
    group: src.meta?.group || TASK_GROUPS[0],
    minutes: src.meta?.minutes || 15,
    period: src.time ? (src.time < '12:00' ? 'am' : 'pm') : (src.meta?.period || 'am'),
    ...(src.meta?.quad != null ? { quad: src.meta.quad } : {}),
    ...(src.meta?.star ? { star: true } : {}),
    ...(rawNote ? { note: rawNote, memoTracked: true } : {}),
    ...(seriesId ? { seriesId } : {})
  }
  return {
    id: crypto.randomUUID(),
    title: (src.title + suffix).slice(0, 180),
    day: targetDay,
    time: src.time || '',
    done: false,
    meta: nextMeta
  }
}

export function parseTaskLine(raw, base) {
  let day = base
  let time = ''
  let s = raw.trim().replace(/^(?:hãy\s+)?(?:nhắc (?:tôi|mình|em)|thêm việc|lên lịch|đặt lịch)\s+/iu, '')
  const nextWeek = /tuần sau|tuần tới/i.test(s)
  const pm = /(?<!_)(?:chiều|tối|trưa)/i.test(s)
  s = s
    .replace(/(?:ngày\s+)?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}))?(?!\d)/, (_, d, m, y) => {
      day = (y || todayVN().slice(0, 4)) + '-' + pad2(m) + '-' + pad2(d)
      if (!y && day < todayVN()) day = (+day.slice(0, 4) + 1) + day.slice(4)
      return ' '
    })
    .replace(/(?:ngày\s+)?(hôm nay|ngày kia|ngày mốt|mai|mốt)(?=\s|$|[,!.])/iu, (_, v) => {
      day = shiftDay(todayVN(), /mai/i.test(v) ? 1 : /nay/i.test(v) ? 0 : 2)
      return ' '
    })
    .replace(/thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật/iu, (_, w) => {
      const i = w ? (isNaN(+w) ? ['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'].indexOf(w.toLowerCase()) : +w - 2) : 6
      day = shiftDay(todayVN(), nextWeek ? 7 + i - dowVN(todayVN()) : (7 + i - dowVN(todayVN())) % 7)
      return ' '
    })
    .replace(/(?:^|\s)(?:lúc\s*)?(\d{1,2})\s*(?:giờ|h|:)\s*(rưỡi|\d{1,2})?(?:\s*phút)?|(?:^|\s)lúc\s+(\d{1,2})(?=\s|$)/iu, (_, a, b, c) => {
      let h = +(a || c)
      const m = b?.toLowerCase() === 'rưỡi' ? 30 : +(b || 0)
      if (pm && h < 12) h += 12
      if (h < 24 && m < 60) time = pad2(h) + ':' + pad2(m)
      return ' '
    })
    .replace(/(?:^|\s)(?:vào|buổi|sáng|chiều|tối|trưa|tuần sau|tuần tới|lúc)(?=\s|$|,)/giu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[, ]+|[, .]+$/g, '')
  return { title: s, day, time }
}

export function relativeText(raw, base = todayVN()) {
  const names = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười']
  const date = d => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4)
  const next = (n, u) => date(relativeDay(base, Number(n) || names.indexOf(n.toLowerCase()), u.toLowerCase()))
  return raw
    .replace(/(sáng|chiều|trưa|tối) nay(?!\p{L})/giu, '$1 hôm nay')
    .replace(/(?<![\p{L}\d])(?<!thứ )(?<!ngày )(?<!trước )(?:sau\s+)?(\d{1,3}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(ngày|tuần|tháng)\s+(?:nữa|sau|tới)(?!\p{L})/giu, (_, n, u) => next(n, u))
    .replace(/(?<![\p{L}\d])sau\s+(\d{1,3}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(ngày|tuần|tháng)(?!\p{L})/giu, (_, n, u) => next(n, u))
    .replace(/(?<![\p{L}\d])ngày\s+(\d{1,2})\s+tháng\s+(?:sau|tới)(?!\p{L})/giu, (_, d) => d + date(relativeDay(base, 1, 'tháng')).slice(2))
    .replace(/(?<![\p{L}\d])tháng (?:sau|tới)(?!\p{L})/giu, () => next(1, 'tháng'))
    .replace(/(?<![\p{L}\d])tuần (?:sau|tới)(?!\p{L})/giu, (v, i, full) => (/(?:thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật)/iu.test(full) ? v : next(1, 'tuần')))
    .replace(/^(?:một|1) tuần\s+(?!(?:liên tiếp|một lần|mấy|bao|có|làm việc|học tập))/iu, () => next(1, 'tuần') + ' ')
}

export function normalizeSpeech(raw) {
  const digits = 'không một hai ba bốn năm sáu bảy tám chín'.split(' ')
  const num = '(?:\\d{1,4}|(?:(?:hai|ba|bốn|năm) mươi|mười)(?: (?:mốt|một|hai|ba|tư|bốn|lăm|sáu|bảy|tám|chín))?|tư|' + digits.join('|') + ')'
  function n(w) {
    if (!isNaN(+w)) return +w
    const parts = w.toLowerCase().replace('mốt', 'một').replace('tư', 'bốn').replace('lăm', 'năm').split(' ')
    if (parts[0] === 'mười') return 10 + Math.max(0, digits.indexOf(parts[1]))
    return parts[1] === 'mươi' ? 10 * digits.indexOf(parts[0]) + Math.max(0, digits.indexOf(parts[2])) : digits.indexOf(parts[0])
  }
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/(\d)\s*\/\s*(?=\d)/g, '$1/')
    .replace(new RegExp('(?:ngày |mùng |mồng )?(' + num + ') tháng (' + num + ')(?: năm (\\d{4}))?(?![\\p{L}\\d])', 'giu'), (_, d, m, y) => n(d) + '/' + n(m) + (y ? '/' + y : ''))
    .replace(new RegExp('trước (?:đó )?(' + num + ') (ngày|tuần|giờ|phút)', 'iu'), (_, a, u) => 'trước ' + n(a) + ' ' + u)
    .replace(new RegExp('(?<![\\p{L}\\d])(' + num + ') giờ(?: (' + num + ')(?: phút)?)?(?![\\p{L}\\d])', 'giu'), (_, h, m) => n(h) + 'h' + (m ? n(m) : ''))
    .replace(/(\d+)h\s*rưỡi/giu, '$1h30').replace(/(\d+) giờ rưỡi/giu, '$1h30')
    .replace(/(\d+)\s*(?:giờ|h)\s*(\d+)\s*phút/giu, '$1h$2').replace(/(\d+)\s*tiếng/giu, '$1 giờ')
}

function planTasks(raw, base = todayVN()) {
  let s = normalizeSpeech(raw)
    .replace(/(?:lặp lại|lặp|nhắc lại)?\s*(?:hằng năm|hàng năm|mỗi năm)/giu, ' ')
    .replace(/(ăn|bữa|ca|lớp|học|chạy|tập|đi bộ) (sáng|trưa|chiều|tối)(?!\p{L})/giu, (_, a, b) => a + '_' + b)
  let lead = 0
  s = s
    .replace(/(?:hãy\s+)?(?:nhắc(?:\s+(?:tôi|mình|em))?(?:\s+(?:nhé|vào))?\s+)?trước\s+(\d+)\s*(ngày|tuần|giờ|h|phút)(?:\s+nhé)?/iu, (_, a, u) => {
      lead = +a * ({ ngày: 1440, tuần: 10080, giờ: 60, h: 60, phút: 1 })[u.toLowerCase()]
      return ' '
    })
    .replace(/^(?:hãy )?(?:nhắc (?:tôi|mình|em)|thêm việc|lên lịch|đặt lịch|ghi nhớ|lưu lịch|tạo lịch)\s+/iu, '')
    .replace(/(?:[, .!]*nhé)?[, .!]*$/iu, '').trim()

  const matches = [...s.matchAll(/(?<![\d/])(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2}))?(?![\d/])/g)]
  let pieces = [s]
  if (matches.length > 1) {
    let last = 0, stem = ''
    const kind = s.match(/sinh nhật|ngày giỗ|kỷ niệm|sinh thần/iu)?.[0] || ''
    pieces = matches.map((m, i) => {
      let part = s.slice(last, m.index).replace(/^[,;\s]*(?:(?:và|còn|rồi|với)\s+)?/iu, '').replace(/(?:vào\s+)?ngày\s*$/iu, '').trim()
      last = m.index + m[0].length
      if (i === 0) stem = part
      if (i && part && kind && !part.toLowerCase().includes(kind.toLowerCase())) part = kind + ' ' + part
      return (part || stem) + ' ' + m[0]
    })
    const tail = s.slice(last).trim()
    if (tail) pieces = pieces.map(p => p + ' ' + tail)
  }

  const out = []
  for (let piece of pieces) {
    const explicit = piece.match(/(?<!\d)(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2}))?(?!\d)/)
    if (explicit) {
      let [, d, m, y] = explicit
      const annual = /sinh nhật|kỷ niệm|ngày giỗ/iu.test(piece)
      if (y?.length === 2) y = '20' + y
      if (annual && y && Number(y) < Number(todayVN().slice(0, 4))) y = ''
      piece = piece.replace(explicit[0], d + '/' + m + (y ? '/' + y : ''))
    }
    const dated = !!explicit || /(?:^|\s)(?:mai|mốt|hôm nay|ngày kia|thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật)(?:\s|$|,)/iu.test(piece)
    if (!dated && isYearly({ title: piece })) throw Error('Bạn nhập lại kèm ngày sinh nhé, ví dụ “Sinh nhật mẹ 14 tháng 7”.')
    let { title, day, time } = parseTaskLine(piece, dated ? todayVN() : base)
    title = title.replace(/_(sáng|trưa|chiều|tối)/giu, ' $1').replace(/^[,;:\s]+|[,;:\s]+$/gu, '').replace(/\s+(?:vào|ngày|lúc|là|vào ngày)$/iu, '').replace(/\s+/g, ' ').trim()
    if (isYearly({ title }) && day.endsWith('-02-29')) {
      day = shiftDay(day.slice(0, 4) + '-03-01', -1)
      if (!title.includes('(29/02)')) title += ' (29/02)'
    }
    if (!title || !Number.isFinite(Date.parse(day)) || shiftDay(day, 0) !== day) throw Error('Mình chưa hiểu tên việc hoặc ngày. Bạn nhập lại cả câu nhé.')
    if (!time && /\d+\s*(?:h|giờ|:)/iu.test(piece)) throw Error('Giờ chưa hợp lệ. Bạn nhập lại giúp mình nhé.')
    if (/(?:^|\s)(?:ngày\s+\d+|tháng\s+\d+|tuần (?:sau|tới)|hàng (?:ngày|tuần)|mỗi (?:ngày|tuần))(?=\s|$)/iu.test(title)) throw Error('Bạn nhập lại với ngày cụ thể giúp mình nhé.')
    const specific = !!time
    if (!time) time = /chiều/iu.test(piece) ? '15:00' : /tối/iu.test(piece) ? '19:00' : /trưa/iu.test(piece) ? '12:00' : '07:00'
    const now = vnIso().slice(0, 16)
    if (day + 'T' + time <= now) {
      if (isYearly({ title }) && dated) day = upcoming({ title, day, time }, now + 'Z').day
      else if (!dated && specific) day = shiftDay(todayVN(), 1)
      else if (day === todayVN() && !specific) {
        const soon = new Date(Date.now() + (420 + 60) * 60000).toISOString()
        day = soon.slice(0, 10)
        time = soon.slice(11, 16)
      } else throw Error('Mốc này đã qua. Bạn nhập lại ngày giờ sắp tới nhé.')
    }
    out.push({ title, day, time })
    if (lead) {
      let stamp = new Date(Date.parse(day + 'T' + time + ':00Z') - lead * 60000).toISOString()
      if (stamp.slice(0, 16) <= now && isYearly({ title })) {
        const next = occurrence({ title, day, time }, +day.slice(0, 4) + 1)
        stamp = new Date(Date.parse(next.day + 'T' + time + ':00Z') - lead * 60000).toISOString()
      }
      if (stamp.slice(0, 16) <= now) throw Error('Thời điểm nhắc trước đã qua. Bạn nhập lại thời điểm muốn nhắc nhé.')
      out.push({ title: 'Nhắc trước · ' + title + ' (' + (title.includes('(29/02)') ? '29/02' : fmtDM(day)) + ' ' + time + ')', day: stamp.slice(0, 10), time: stamp.slice(11, 16) })
    }
  }
  return out
}

const matrixCue = /(?<![\p{L}\d])(?:(không|chưa|chẳng|ít|kém|ko|khong|chua|k)(?:\s+(?:phải là|phải|cần phải|cần|quá|thật sự|thực sự|đến mức|hề|có gì|rất|đặc biệt))*\s+|(?:(?:rất|cực kỳ|khá|vẫn|đặc biệt)\s+)?)(quan tr[oọ]ng(?: nhất)?|khẩn(?: cấp)?|khan cap|cấp bách|gấp(?!\s+(?:đôi|ba|bốn|giấy|quần|áo|chăn|gọn|lại|đồ|hạc|\d))|gap)(?![\p{L}\d])(?:\s+(?:lắm|đâu|nhé|nha)(?!\p{L}))?/giu

function matrixWords(s) {
  let important, urgent
  const out = s.replace(matrixCue, (all, no, kind) => {
    if (/^quan /i.test(kind)) important = !no
    else urgent = !no
    return '\uE000'
  })
  if (important == null && urgent == null) return { text: s }
  const text = out.replace(/(?:[,:(–—-]?\s*(?:(?:nhưng|tuy nhiên|và|mà|vừa|là|cũng|vẫn|thì|còn|rất|nhưng mà)\s+)?\uE000\s*[):,–—-]?)+/giu, ' ').replace(/\s+/g, ' ').trim()
  return { text, important, urgent }
}

function classifyBase(raw) {
  let s = raw.trim()
    .replace(/(?:[,;.!]\s*)?(?:nhớ\s+)?nhắc (?:chị|mình|tôi|em) trước\s+/giu, ' nhắc trước ')
    .replace(/^Dino(?: ơi)?[,! ]+\s*/iu, '')
    .replace(/([.!?])\s+(?=(?:rồi |và )?(?:mua|họp|đi |dạy|đón|làm|soạn|học |nộp|đóng|gọi|gửi|chuẩn bị|in |kiểm tra))/giu, '; ')
    .replace(/;\s*(?:và|rồi)\s+/giu, '; ')
    .replace(/[.!?]+$/u, '')
    .replace(/^(?:tôi|mình|chị)\s+(?:cần|muốn)\s+/iu, '')
  s = s.replace(/^(?:(?:Dino ơi|Dino)[, ]+)?((?:(?:sáng|trưa|chiều|tối) (?:nay|mai)|ngày mai|hôm nay|tháng sau|tuần sau|(?:\d+|một|hai|ba|bốn|năm|sáu|bảy) (?:ngày|tuần|tháng) nữa)(?: lúc (?:\d+|[^\s,]+) giờ(?: sáng| chiều| tối)?)?),\s*/iu, '$1 ')
  s = s.replace(/(^|[,;\n]\s*)(?:hãy\s+)?nhắc\s+(?:(?:cho\s+)?(?:chị|tôi|mình|em)\s+)?việc[\s,:]+(?=\S)/giu, '$1')
    .replace(/\blanding[ -]*page\b/giu, 'Landing Page')
  let focus = ''
  s = s.replace(/[,;]\s*ưu tiên\s+([^,;]+?)\s+trước(?: nhé)?[.!]?$/iu, (_, t) => { focus = t.toLowerCase().trim(); return '' })
  s = s.normalize('NFC').replace(/[ \t]+/g, ' ').replace(/,\s*(?=(?:(?:và|nhưng|mà|còn|rất|cũng|vẫn|không|khong|chua|chưa|ít|kém|ko|k|cần|quá|thật sự|phải)\s+)*(?:quan tr[oọ]ng|gấp|gap|khẩn|khan cap|cấp bách)(?!\p{L}))/giu, ' ')
  const birthday = isYearly({ title: s })
  const parts = birthday && !/[,;]\s*(?:mua|họp|đi |dạy|đón|làm|soạn|học |nộp|đóng|gọi|gửi)/iu.test(s)
    ? [s]
    : s.split(/[\n;]+|,\s*(?!(?:nhắc (?:tôi )?trước|trước \d+ (?:phút|giờ|ngày)|ưu tiên|quan trọng|gấp|lúc |vào |sáng |chiều |tối ))|\s+(?:và|rồi|sau đó)\s+(?=(?:mua|đi|đón|in|chuẩn bị|làm|họp|soạn|viết|đóng|nhớ|gọi|kiểm tra|dạy|học|gửi|nộp|đọc|thanh toán|tập)\s)/iu).map(p => p.trim()).filter(Boolean)
  for (let n = parts.length - 2; n >= 0; n--) {
    const label = matrixWords(parts[n])
    if (!label.text && (label.important != null || label.urgent != null)) parts.splice(n, 2, parts[n] + ' ' + parts[n + 1])
  }
  let common = parts[0]?.replace(/^(sáng|chiều|tối|trưa) nay(?!\p{L})/iu, 'hôm nay').match(/^(?:(?:sáng|chiều|tối|trưa) )?(ngày mai|mai|hôm nay|ngày kia|ngày mốt|thứ (?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật)(?=\s|$)/iu)?.[1]
  if (!common) common = parts[0]?.match(/^(?:tháng sau|tuần sau|sau (?:\d+|một|hai|ba|bốn|năm|sáu|bảy) (?:ngày|tuần|tháng)|(?:\d+|một|hai|ba|bốn|năm|sáu|bảy) (?:ngày|tuần|tháng) nữa)(?=\s|$)/iu)?.[0]
  if (parts.length > 1 && parts[0] === common) parts.shift()
  return parts.flatMap(part => {
    const { text, important, urgent } = matrixWords(part)
    if (!text) throw Error('Chị thêm tên việc bên cạnh mức ưu tiên nhé.')
    part = text
    let p = /ưu tiên|p1/iu.test(part) || (focus && part.toLowerCase().includes(focus)) ? 1 : /quan trọng|p2/iu.test(part) ? 2 : /p3/iu.test(part) ? 3 : null
    let quad
    if (important != null || urgent != null) {
      const high = important ?? (p != null ? p < 3 : urgent)
      const rush = urgent ?? (p === 1)
      quad = (high ? 0 : 2) + (rush ? 0 : 1)
      p = [1, 2, 3, 3][quad]
    }
    let minutes = 15, period = '', half
    part = part.replace(/(?:dành\s+|trong\s+)?(\d+)\s*(tiếng|phút)(?:\s+để)?/iu, (all, n, u, pos) => {
      if (/trước\s*$/iu.test(part.slice(0, pos)) || /(?:giờ|h)\s*$/iu.test(part.slice(0, pos))) return all
      minutes = Math.min(1440, +n * (u.toLowerCase() === 'tiếng' ? 60 : 1))
      period = 'block'
      return ' '
    }).replace(/(?:^|\s)(?:ưu tiên(?: nhất)?|quan trọng(?: nhất)?|p[123])(?:\s+|$)/giu, ' ')
      .replace(/^(?:việc |của tôi |là |nhớ |tôi cần |mình cần )+/iu, '')
      .replace(/\s+(?:tôi|mình) cần /iu, ' ').trim()
    part = normalizeSpeech(relativeText(part)).replace(/(?:trước|hạn(?: chót)?(?: là)?|đến)\s+(?:ngày\s+)?(\d{1,2})(?![\d/])(?=\s*$)/iu, (_, n) => {
      let d = todayVN().slice(0, 8) + pad2(n)
      if (d < todayVN()) d = shiftDay(todayVN().slice(0, 8) + '01', 32).slice(0, 8) + pad2(n)
      return 'ngày ' + d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4)
    })
    let hasDate = /\d[./-]\d|(?:^|\s)(?:hôm nay|mai|mốt|ngày kia|thứ (?:[2-7]|hai|ba|tư|năm|sáu|bảy)|chủ nhật)(?=\s|$)/iu.test(part)
    if (common && !hasDate) { part = relativeText(common) + ' ' + part; hasDate = true }
    let hasTime = /\d\s*(?:h(?![\p{L}])|giờ|:)|lúc\s*\d|trước\s+\d+\s*(?:ngày|tuần|phút)/iu.test(part)
    if (period && !hasTime) { part += ' lúc ' + (/chiều/iu.test(part) ? 14 : /tối/iu.test(part) ? 19 : 8) + 'h'; hasTime = true }
    let jobs
    if (!hasTime && !isYearly({ title: part })) {
      const result = parseTaskLine(part, todayVN())
      const buoi = part.match(/(?:^|\s)(sáng|trưa|chiều|tối)\s+(?:mai|hôm nay|ngày mai|\d+\/\d+)/iu)
      if (buoi) half = buoi[1].toLowerCase() === 'sáng' ? 'am' : 'pm'
      if (buoi && result.title) result.title += ' (' + buoi[1].toLowerCase() + ')'
      if (/(?:^|\s)(?:trong\s+)?(?:một|1)\s+tuần$/iu.test(part) && !hasDate) throw Error('Chị muốn đặt hạn sau một tuần? Hãy nói “một tuần nữa” kèm tên việc.')
      if (/(?:ngày|tháng)\s+\d+|tuần sau|tuần tới/iu.test(result.title)) throw Error('Bạn nhập lại ngày cụ thể giúp mình nhé, ví dụ 21 tháng 12.')
      if (!result.title || (hasDate && (!Number.isFinite(Date.parse(result.day)) || shiftDay(result.day, 0) !== result.day))) throw Error('Bạn nhập lại tên việc và ngày nhé.')
      jobs = [{ title: hasDate ? result.title : part.replace(/^nhắc (?:tôi|mình) /iu, ''), day: hasDate ? result.day : '', time: '' }]
    } else {
      jobs = planTasks(part)
    }
    return jobs.map(j => enrichTask({ ...j, meta: { p, minutes, period: half, quad } }))
  })
}

export function classifyTasks(raw) {
  const mark = /(?:[,\.]\s*|\s+)(ghi chú|nhật ký tiến độ|tiến độ)(?:\s*[:：]\s*|\s+là\s+|(?<=ghi chú)\s+)/iu
  if (!mark.test(raw)) return classifyBase(raw)
  return raw.split(/[;\n]+/).filter(x => x.trim()).flatMap(s => {
    const [title, ...bits] = s.split(mark)
    const jobs = classifyBase(title)
    if (bits.length) {
      if (jobs.length !== 1) throw Error('Chị tách từng việc bằng dấu chấm phẩy để gắn đúng ghi chú nhé.')
      const a = (jobs[0].annotation = {})
      for (let i = 0; i < bits.length; i += 2) {
        const key = /ghi chú/iu.test(bits[i]) ? 'note' : 'progress'
        a[key] = [a[key], bits[i + 1].trim()].filter(Boolean).join('\n')
      }
    }
    return jobs
  })
}

export function moveIntent(raw, rows) {
  const match = raw.match(/^(?:dời|đổi lịch|chuyển lịch|lùi lịch)\s+(.+?)\s+(?:sang|đến|tới|thành)\s+(.+)$/iu)
  if (!match) return null
  const title = match[1].replace(/^[“"]|[”"]$/g, '').trim().toLowerCase()
  const found = rows.filter(t => !t.done && !t.removed && t.title.toLowerCase() === title)
  if (found.length !== 1) throw Error(found.length ? 'Có nhiều việc trùng tên. Mở đúng việc trong Công việc để sửa.' : 'Chưa thấy tên việc này. Hãy dùng đúng tên trong Công việc.')
  const t = found[0]
  const phrase = 'Mốc ' + normalizeSpeech(relativeText(match[2]))
  const stamp = parseTaskLine(phrase, '')
  if (!stamp.time && /(?:lúc\s*\d|\d\s*(?:h|giờ|:))/iu.test(phrase)) throw Error('Giờ chưa hợp lệ. Hãy thử lại, ví dụ 15h30.')
  if (stamp.time && !stamp.day) stamp.day = t.day
  if (stamp.title !== 'Mốc' || !stamp.day || (!t.time && stamp.time)) throw Error('Hãy ghi rõ ngày mới, ví dụ “Dời mua sữa sang ngày mai”. Việc Tasks chỉ có ngày.')
  return { id: t.id, version: t.modified, day: stamp.day, time: stamp.time || t.time }
}

export function busyPair(a, b) {
  if (!a.day || !a.time || !b.day || !b.time || a.done || b.done || a.removed || b.removed || (a.id && a.id === b.id)) return false
  const start = x => Date.parse(x.day + 'T' + x.time + ':00+07:00')
  const end = x => start(x) + (x.meta?.minutes || 15) * 60000
  const expand = (t, y) => (isYearly(t) ? [y - 1, y, y + 1].map(i => occurrence(t, i)).filter(x => x.day >= t.day) : [t])
  const y = +(isYearly(a) && !isYearly(b) ? b.day : a.day).slice(0, 4)
  return expand(a, y).some(x => expand(b, y).some(z => start(x) < end(z) && start(z) < end(x)))
}

export function findConflicts(incoming, existing) {
  const seen = [...existing]
  const out = []
  for (const t of incoming) {
    for (const other of seen) if (busyPair(t, other)) out.push([t, other])
    seen.push(t)
  }
  return out
}

export function briefMode(raw) {
  const s = raw.trim().toLowerCase().replace(/^dino(?: ơi)?[, ]+/u, '').replace(/[.?!]+$/, '').trim()
  if (['điểm lịch', 'điểm lịch sáng nay', 'lịch hôm nay', 'đầu ngày', 'sáng nay có gì', 'hôm nay có gì'].includes(s)) return 'am'
  if (['chốt ngày', 'cuối ngày', 'tổng kết hôm nay', 'tổng kết cuối ngày'].includes(s)) return 'pm'
  return ''
}
