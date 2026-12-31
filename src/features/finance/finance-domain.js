// Nghiệp vụ thuần Thu chi 4 Quỹ: Kế hoạch Tháng/Quý/Năm, Tự học phân loại, Chống trùng, Parser MoMo/CSV & Xuất CSV (zero DOM)
import { todayVN, fmtDMY, getPeriodInfo } from '../../shared/date-vn.js'
import { normKey } from '../../shared/text-vn.js'
import { getDefaultPayer } from '../../shared/storage.js'

export const DEFAULT_FUNDS = [
  {
    id: 'D',
    name: 'Quỹ 1 - Tiết kiệm',
    codes: [
      { code: 'D1', name: 'Quỹ dự phòng', defaultPlan: 500000 },
      { code: 'D2', name: 'Quỹ mua sắm', defaultPlan: 2800000 },
      { code: 'D3', name: 'Quỹ bảo hiểm', defaultPlan: 2000000 },
      { code: 'D4', name: 'Quỹ đầu tư', defaultPlan: 6000000 }
    ]
  },
  {
    id: 'T',
    name: 'Quỹ 2 - Thiết yếu',
    codes: [
      { code: 'T1', name: 'Điện + Nước + Điện thoại + Internet', defaultPlan: 900000 },
      { code: 'T2', name: 'Giáo dục', defaultPlan: 7000000 },
      { code: 'T3', name: 'Thực phẩm thiết yếu', defaultPlan: 5000000 },
      { code: 'T4', name: 'Xăng xe', defaultPlan: 400000 },
      { code: 'T5', name: 'Đồ dùng tiêu hao (Bột giặt, KĐR, NRC…)', defaultPlan: 100000 },
      { code: 'T6', name: 'Phát sinh', defaultPlan: 500000 }
    ]
  },
  {
    id: 'N',
    name: 'Quỹ 3 - Nâng cao',
    codes: [
      { code: 'N1', name: 'Làm đẹp', defaultPlan: 100000 },
      { code: 'N2', name: 'Du lịch, giải trí', defaultPlan: 500000 },
      { code: 'N3', name: 'Giao lưu quan hệ', defaultPlan: 200000 },
      { code: 'N4', name: 'Others (Khác)', defaultPlan: 200000 }
    ]
  },
  {
    id: 'L',
    name: 'Lãng phí',
    codes: [{ code: 'L1', name: 'Chi phí lãng phí', defaultPlan: 0 }]
  }
]

export const IN_CATS = ['Lương & Giảng dạy', 'Học phí / Lớp học', 'Kinh doanh / Nội dung', 'Thưởng / Quà tặng', 'Hoàn tiền', 'Thu khác']
export const WHO_PRESETS = ['A', 'M', 'B', 'SR', 'SN', 'SR,SN', 'WD']
export const PAYERS = ['Mẹ chi', 'Ba chi']

export const getFunds = data => (Array.isArray(data?.funds) && data.funds.length ? data.funds : structuredClone(DEFAULT_FUNDS))
export const getAllCodes = funds => funds.flatMap(f => (f.codes || []).map(c => ({ ...c, fundId: f.id, fundName: f.name })))
export const getCodeMap = funds => new Map(getAllCodes(funds).map(c => [c.code, c]))

export function getMonthPlan(data, ym, funds) {
  const saved = data.plans?.[ym] || {}
  const out = {}
  for (const c of getAllCodes(funds)) {
    out[c.code] = saved[c.code] != null ? Number(saved[c.code]) : (Number(c.defaultPlan) || 0)
  }
  return out
}

export function getPeriodPlan(data, months, funds) {
  const out = {}
  for (const c of getAllCodes(funds)) out[c.code] = 0
  for (const ym of months) {
    const mp = getMonthPlan(data, ym, funds)
    for (const [k, v] of Object.entries(mp)) out[k] = (out[k] || 0) + v
  }
  return out
}

export function findDuplicateTx(existingItems, candidate) {
  if (!Array.isArray(existingItems) || !candidate) return null
  const amt = Math.round(Number(candidate.amount) || 0)
  const day = candidate.day || ''
  const type = candidate.type || 'out'
  if (!amt || !day) return null
  return existingItems.find(x => x && x.day === day && x.type === type && Math.round(Number(x.amount) || 0) === amt) || null
}

export function matchLearnedRule(note, learnedRules = {}, funds = DEFAULT_FUNDS) {
  const codeMap = getCodeMap(funds)
  const nk = normKey(note)
  if (!nk || !learnedRules) return ''
  if (learnedRules[nk] && codeMap.has(learnedRules[nk])) return learnedRules[nk]
  const entries = Object.entries(learnedRules).sort((a, b) => b[0].length - a[0].length)
  for (const [k, code] of entries) {
    if (k.length >= 3 && nk.includes(k) && codeMap.has(code)) return code
  }
  return ''
}

export function learnRuleForNote(rules, note, code, category) {
  if (!code || !note || note === category) return rules || {}
  const key = normKey(note)
  if (key.length < 3 || key.length > 55) return rules || {}
  return { ...(rules || {}), [key]: code }
}

export function guessCode(note, learnedRules = {}, funds = DEFAULT_FUNDS) {
  const codeMap = getCodeMap(funds)
  const fallback = getAllCodes(funds)[0]?.code || 'T6'
  const pick = c => (codeMap.has(c) ? c : fallback)
  const learned = matchLearnedRule(note, learnedRules, funds)
  if (learned) return learned
  const raw = String(note || '')
  const nk = normKey(raw)
  for (const c of getAllCodes(funds)) {
    const cname = normKey(c.name)
    if (cname.length >= 3 && nk.includes(cname)) return c.code
  }
  const explicit = raw.match(/\b(D[1-4]|T[1-6]|N[1-4]|L1)\b/i)
  if (explicit && codeMap.has(explicit[1].toUpperCase())) return explicit[1].toUpperCase()
  const s = raw.toLowerCase()
  if (/bảo hiểm|đồ bơi|quần áo|quần|áo|giày|dép|váy/i.test(s)) return pick('D3')
  if (/đầu tư|cổ phiếu|chứng khoán|vàng|chứng chỉ quỹ/i.test(s)) return pick('D4')
  if (/dự phòng|tiết kiệm|gửi tiết kiệm/i.test(s)) return pick('D1')
  if (/mua sắm|shopee|lazada|tiki|tiktok shop|đồ gia dụng|nội thất/i.test(s)) return pick('D2')
  if (/điện|nước|internet|wifi|điện thoại|cước|4g|truyền hình|rác/i.test(s)) return pick('T1')
  if (/học phí|học bơi|giáo dục|sách|khóa học|học |ioe|ielts|học liệu|vở|bút/i.test(s)) return pick('T2')
  if (/thịt|rau|cá|tôm|mực|phở|bún|cơm|đồ ăn|sữa|trái cây|bưởi|xoài|đi chợ|siêu thị|cà phê|cafe|bánh|trà sữa|ăn sáng|ăn trưa|ăn tối|quán/i.test(s)) return pick('T3')
  if (/xăng|grab|be |xanh sm|taxi|gửi xe|sửa xe|rửa xe|vé xe|bảo dưỡng/i.test(s)) return pick('T4')
  if (/dầu gội|bột giặt|kem đánh răng|nước rửa chén|selsun|giấy vệ sinh|sữa tắm|nước xả|tiêu hao/i.test(s)) return pick('T5')
  if (/làm đẹp|mỹ phẩm|spa|tóc|nail|son|kem chống nắng|skincare/i.test(s)) return pick('N1')
  if (/đi chơi|du lịch|giải trí|xem phim|dã ngoại|công viên|vé vào cổng/i.test(s)) return pick('N2')
  if (/giao lưu|quan hệ|đám cưới|sinh nhật|quà|biếu|mừng|thăm|liên hoan/i.test(s)) return pick('N3')
  if (/lãng phí|phạt|mất|hỏng do quên/i.test(s)) return pick('L1')
  return pick('T6')
}

function guessInCategory(note) {
  const s = (note || '').toLowerCase()
  if (/học phí|lớp|htd|chilldino|học viên/i.test(s)) return 'Học phí / Lớp học'
  if (/lương|dạy|thù lao/i.test(s)) return 'Lương & Giảng dạy'
  if (/bán|đơn|khách|nội dung|video|quảng cáo/i.test(s)) return 'Kinh doanh / Nội dung'
  if (/hoàn tiền|cashback|refund/i.test(s)) return 'Hoàn tiền'
  if (/thưởng|quà|lì xì/i.test(s)) return 'Thưởng / Quà tặng'
  return 'Thu khác'
}

function guessWho(text) {
  const m = String(text || '').match(/\b(SR,SN|SR|SN|WD)\b/i)
  if (m) return m[1].toUpperCase()
  if (/sunny/i.test(text)) return 'SN'
  if (/suri/i.test(text)) return 'SR'
  if (/windy/i.test(text)) return 'WD'
  return 'A'
}

function guessPayer(text) {
  if (/\bba chi\b|\bba xài\b/i.test(text || '')) return 'Ba chi'
  if (/\bmẹ chi\b|\bmẹ xài\b/i.test(text || '')) return 'Mẹ chi'
  return getDefaultPayer()
}

function guessWallet(text, wallets) {
  const s = (text || '').toLowerCase()
  if (/momo/i.test(s)) return wallets.find(w => /momo/i.test(w)) || 'MoMo'
  if (/tiền mặt|tm\b|cash/i.test(s)) return wallets.find(w => /tiền mặt/i.test(w)) || 'Tiền mặt'
  if (/ngân hàng|ck\b|chuyển khoản|vcb|vietcombank|tcb|techcombank|mb\b|mbbank|bidv|acb|tpbank|vpbank|vietin|agribank|stk|tk /i.test(s)) {
    return wallets.find(w => /ngân hàng/i.test(w)) || 'Ngân hàng'
  }
  return wallets[0] || 'MoMo'
}

function parseAmountToken(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/\s+/g, '')
  let m = s.match(/^([+-])?(\d+(?:[.,]\d+)?)(tr|triệu|trieu|m)$/i)
  if (m) return { sign: m[1] || '', amount: Math.round(parseFloat(m[2].replace(',', '.')) * 1000000) }
  m = s.match(/^([+-])?(\d+(?:[.,]\d+)?)(k|ngàn|nghìn|nghin)$/i)
  if (m) return { sign: m[1] || '', amount: Math.round(parseFloat(m[2].replace(',', '.')) * 1000) }
  m = s.match(/^([+-])?(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:đ|d|vnd|vnđ)?$/i)
  if (m) return { sign: m[1] || '', amount: parseInt(m[2].replace(/[.,]/g, ''), 10) }
  return null
}

function parseDateInText(text) {
  const iso = text.match(/\b(20\d\d)-(\d{2})-(\d{2})\b/)
  if (iso) return iso[0]
  const dm = text.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](20\d\d|\d{2}))?\b/)
  if (dm) {
    const d = dm[1].padStart(2, '0')
    const m = dm[2].padStart(2, '0')
    const y = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : todayVN().slice(0, 4)
    const candidate = `${y}-${m}-${d}`
    if (Number.isFinite(Date.parse(candidate)) && new Date(candidate).toISOString().slice(0, 10) === candidate) return candidate
  }
  return todayVN()
}

export function parseTransactionLine(rawLine, wallets, learnedRules = {}, funds = DEFAULT_FUNDS) {
  const line = String(rawLine || '').trim()
  if (!line) return null
  const amountMatches = [...line.matchAll(/([+-]?\s*(?:\d+(?:[.,]\d+)?\s*(?:triệu|trieu|tr|ngàn|nghìn|nghin|k)\b|(?:\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:vnđ|vnd|đ|d\b)?))/gi)]
  let picked = null
  for (const m of amountMatches) {
    const token = m[1].trim()
    if (/^\d{4}$/.test(token) && Number(token) >= 2020 && Number(token) <= 2035) continue
    const parsed = parseAmountToken(token)
    if (parsed && parsed.amount >= 1000 && parsed.amount < 100000000000) {
      picked = { ...parsed, raw: m[0] }
      break
    }
  }
  if (!picked) return null

  const isIn = picked.sign === '+' || /(?:^|\s)(?:thu|nhận|được chuyển|hoàn tiền|lương|cộng|\+)(?:\s|$)/i.test(line)
  const type = isIn && picked.sign !== '-' ? 'in' : 'out'
  const day = parseDateInText(line)
  const wallet = guessWallet(line, wallets)
  const who = guessWho(line)
  const payer = guessPayer(line)
  const cleanNote = line
    .replace(picked.raw, ' ')
    .replace(/\b(20\d\d-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}(?:[\/.-](?:20\d\d|\d{2}))?)\b/g, ' ')
    .replace(/\b(D[1-4]|T[1-6]|N[1-4]|L1)\b/gi, ' ')
    .replace(/\b(mẹ chi|ba chi|momo|tiền mặt|ngân hàng)\b/gi, ' ')
    .replace(/^[\s:,\-–]+|[\s:,\-–]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  const codeMap = getCodeMap(funds)
  const code = type === 'out' ? guessCode(line, learnedRules, funds) : ''
  const category = type === 'in' ? guessInCategory(cleanNote || line) : (codeMap.get(code)?.name || 'Chi khác')
  return {
    id: crypto.randomUUID(),
    type,
    amount: picked.amount,
    day,
    wallet,
    payer,
    who,
    code,
    category,
    note: cleanNote || category,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
}

export function parseCsvRows(text, wallets, learnedRules = {}, funds = DEFAULT_FUNDS) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const out = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (i === 0 && /(?:ngày|date|số tiền|amount|nội dung|description|giao dịch|danh mục)/i.test(line) && !/\d{4,}/.test(line)) continue
    const cols = []
    let cur = '', inQ = false
    for (let j = 0; j < line.length; j++) {
      const ch = line[j]
      if (ch === '"') inQ = !inQ
      else if ((ch === ',' || ch === ';' || ch === '\t') && !inQ) { cols.push(cur.trim()); cur = '' }
      else cur += ch
    }
    cols.push(cur.trim())
    const parsed = cols.length >= 2 ? parseTransactionLine(cols.join(' · '), wallets, learnedRules, funds) : null
    const fallback = parsed || parseTransactionLine(line, wallets, learnedRules, funds)
    if (fallback) out.push(fallback)
  }
  return out
}

export function exportPeriodCsv(items, activeMonth, periodMode, toast) {
  const pInfo = getPeriodInfo(activeMonth, periodMode)
  const esc = s => '"' + String(s ?? '').replace(/"/g, '""') + '"'
  const rows = [
    ['Ngày', 'Loại', 'Diễn giải', 'Chi cho', 'Danh mục', 'Nguồn tiền', 'Người chi', 'Số tiền'].map(esc).join(','),
    ...items.map(x => [
      fmtDMY(x.day),
      x.type === 'in' ? 'Thu' : 'Chi',
      x.note || x.category,
      x.who || 'A',
      x.category || '',
      x.wallet || '',
      x.payer || 'Mẹ chi',
      x.type === 'in' ? x.amount : -x.amount
    ].map(esc).join(','))
  ]
  const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `dino-thu-chi-${pInfo.fileTag}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast?.('Đã xuất bảng thu chi CSV · ' + pInfo.label)
}
