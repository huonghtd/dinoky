// Phân tích câu nói / văn bản tiếng Việt tự nhiên thành bài đăng mạng xã hội (pure function, zero DOM)
import { todayVN, shiftDay, dowVN, pad2 } from '../../shared/date-vn.js'
import { normSearch } from '../../shared/text-vn.js'

export const SOCIAL_STATUS_LIST = [
  { id: 'idea', label: 'Ý tưởng' },
  { id: 'draft', label: 'Đang viết' },
  { id: 'scheduled', label: 'Chờ đăng' },
  { id: 'published', label: 'Đã đăng' }
]

export const CHANNEL_ICONS = ['👤', '📣', '▶️', '🎵', '💬', '🧵', '📸', '🌐', '✍️', '🎙️']

export function parseSocialEntry(raw, channels, fallbackChannelId = '') {
  const base = todayVN()
  let s = String(raw || '').trim()
  if (!s) return null

  let link = ''
  s = s.replace(/https?:\/\/[^\s]+/i, m => { link = m.replace(/[.,;!?]+$/, ''); return ' ' })

  let content = ''
  const splitLabel = s.match(/(?:^|\s)(?:nội dung|ghi chú|caption|dàn ý)\s*[:：]\s*([\s\S]+)$/i)
  if (splitLabel) {
    content = splitLabel[1].trim()
    s = s.slice(0, splitLabel.index).trim()
  } else if (s.includes('\n')) {
    const idx = s.indexOf('\n')
    content = s.slice(idx + 1).trim()
    s = s.slice(0, idx).trim()
  } else if (s.includes('|')) {
    const idx = s.indexOf('|')
    content = s.slice(idx + 1).trim()
    s = s.slice(0, idx).trim()
  }

  let channelId = fallbackChannelId || channels[0]?.id || ''
  let matchedChannel = false
  const sortedCh = [...channels].sort((a, b) => b.name.length - a.name.length)
  for (const ch of sortedCh) {
    const escaped = ch.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(?:^|[\\s,;:])(?:trên\\s+|lên\\s+|kênh\\s+|đăng\\s+)?(${escaped})(?=$|[\\s,.;:!?])`, 'iu')
    if (re.test(s)) {
      channelId = ch.id
      matchedChannel = true
      s = s.replace(re, ' ')
      break
    }
  }
  if (!matchedChannel) {
    const aliasRules = [
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:fanpage|page|trang\s+fanpage)(?=$|[\s,.;:!?])/iu, key: 'fanpage' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:facebook\s+cá\s+nhân|fb\s+cá\s+nhân|trang\s+cá\s+nhân|facebook|fb)(?=$|[\s,.;:!?])/iu, key: 'facebook' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:youtube|ytb|yt)(?=$|[\s,.;:!?])/iu, key: 'youtube' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:tiktok|tik\s+tok)(?=$|[\s,.;:!?])/iu, key: 'tiktok' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:zalo\s+oa|zalo)(?=$|[\s,.;:!?])/iu, key: 'zalo' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:instagram|insta|ig)(?=$|[\s,.;:!?])/iu, key: 'instagram' },
      { re: /(?:^|[\s,;:])(?:trên\s+|lên\s+|kênh\s+|đăng\s+)?(?:threads)(?=$|[\s,.;:!?])/iu, key: 'threads' }
    ]
    for (const rule of aliasRules) {
      if (rule.re.test(s)) {
        const hit = channels.find(c => normSearch(c.name).includes(rule.key))
        if (hit) {
          channelId = hit.id
          s = s.replace(rule.re, ' ')
          break
        }
      }
    }
  }

  let status = ''
  const statusRules = [
    { id: 'published', re: /(?:^|[\s,;])(?:trạng\s+thái\s+)?(?:đã\s+đăng|đăng\s+xong|vừa\s+đăng|xuất\s+bản\s+rồi)(?=$|[\s,.;:!?])/iu },
    { id: 'scheduled', re: /(?:^|[\s,;])(?:trạng\s+thái\s+)?(?:chờ\s+đăng|lên\s+lịch\s+đăng|lên\s+lịch|hẹn\s+đăng|chuẩn\s+bị\s+đăng)(?=$|[\s,.;:!?])/iu },
    { id: 'draft', re: /(?:^|[\s,;])(?:trạng\s+thái\s+)?(?:đang\s+viết|viết\s+nháp|bản\s+nháp|nháp|đang\s+soạn|đang\s+quay|đang\s+dựng)(?=$|[\s,.;:!?])/iu },
    { id: 'idea', re: /(?:^|[\s,;])(?:trạng\s+thái\s+)?(?:lên\s+ý\s+tưởng|ý\s+tưởng|nghĩ\s+ra)(?=$|[\s,.;:!?])/iu }
  ]
  for (const r of statusRules) {
    if (r.re.test(s)) {
      status = r.id
      s = s.replace(r.re, ' ')
      break
    }
  }

  let day = base
  let hasExplicitDate = false
  let time = ''
  const nextWeek = /tuần\s+(?:sau|tới)/i.test(s)
  const pm = /(?:chiều|tối|trưa)/i.test(s)

  s = s.replace(/(?:ngày\s+)?(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?/iu, (_, d, m, y) => {
    hasExplicitDate = true
    day = (y || base.slice(0, 4)) + '-' + pad2(m) + '-' + pad2(d)
    if (!y && day < base) day = (+day.slice(0, 4) + 1) + day.slice(4)
    return ' '
  })
  s = s.replace(/(?:ngày\s+)?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}))?(?!\d)/, (_, d, m, y) => {
    hasExplicitDate = true
    day = (y || base.slice(0, 4)) + '-' + pad2(m) + '-' + pad2(d)
    if (!y && day < base) day = (+day.slice(0, 4) + 1) + day.slice(4)
    return ' '
  })
  s = s.replace(/(?:ngày\s+)?(hôm\s+nay|ngày\s+mai|ngày\s+kia|ngày\s+mốt|mai|mốt)(?=$|[\s,.;:!?])/iu, (_, v) => {
    hasExplicitDate = true
    day = shiftDay(base, /mai/i.test(v) ? 1 : /nay/i.test(v) ? 0 : 2)
    return ' '
  })
  s = s.replace(/thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s+nhật/iu, (_, w) => {
    hasExplicitDate = true
    const idx = w ? (isNaN(+w) ? ['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'].indexOf(w.toLowerCase()) : +w - 2) : 6
    const delta = nextWeek ? 7 + idx - dowVN(base) : (7 + idx - dowVN(base)) % 7
    day = shiftDay(base, delta)
    return ' '
  })
  s = s.replace(/(?:^|\s)(?:lúc\s*)?(\d{1,2})\s*(?:giờ|h|:)\s*(rưỡi|\d{1,2})?(?:\s*phút)?|(?:^|\s)lúc\s+(\d{1,2})(?=$|[\s,.;:!?])/iu, (_, a, b, c) => {
    let h = +(a || c)
    const m = b?.toLowerCase() === 'rưỡi' ? 30 : +(b || 0)
    if (pm && h < 12) h += 12
    if (h < 24 && m < 60) time = pad2(h) + ':' + pad2(m)
    return ' '
  })

  if (!status) status = (hasExplicitDate && day > base) || time ? 'scheduled' : 'idea'

  let title = s
    .replace(/^(?:hãy\s+)?(?:thêm\s+bài(?:\s+đăng)?|tạo\s+bài(?:\s+đăng)?|đăng\s+bài|đăng|viết\s+bài|viết|làm\s+video|quay\s+video)\s+/iu, '')
    .replace(/(?:^|\s)(?:vào|buổi|sáng|chiều|tối|trưa|tuần\s+sau|tuần\s+tới|lúc|trên|kênh|bài\s+đăng)(?=$|[\s,.;:!?])/giu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[,;:\-–\s]+|[,;:\-–.\s]+$/g, '')
    .trim()

  if (!title) title = String(raw || '').trim().slice(0, 140)
  if (title) title = title[0].toUpperCase() + title.slice(1)

  return { title, channelId, status, day, time, link, content }
}
