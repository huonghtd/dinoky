// Thư viện icon SVG tối giản cho thành viên gia đình / nhóm (không khung nền, dùng chung cho toàn app)
// Tự mở rộng khi thêm thành viên mới: mom, dad, child, elder, group, member

export const MEMBER_ICONS = {
  mom: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.5"/><path d="M8.5 7.5c-.8 1.5-1 3.2-.5 4.8M15.5 7.5c.8 1.5 1 3.2.5 4.8"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>',
  dad: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
  child: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M6.5 20a5.5 5.5 0 0 1 11 0"/><path d="M10.5 9.5h.01M13.5 9.5h.01"/></svg>',
  elder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.5"/><path d="M9.5 7.5h5"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>',
  group: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="9" r="2.3"/><path d="M17 14.5a4.5 4.5 0 0 1 3.5 5"/></svg>',
  member: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M6 20a6 6 0 0 1 12 0"/></svg>'
}

export function resolveMemberIconKey(label = '') {
  const s = String(label || '').toLowerCase()
  if (/mẹ|me\b|vợ|vo\b|nữ|chi\b|chị|cô\b/i.test(s)) return 'mom'
  if (/ba\b|bố|bo\b|chồng|chong|nam\b|anh\b/i.test(s)) return 'dad'
  if (/con|bé|be\b|sr|sn|nhỏ/i.test(s)) return 'child'
  if (/ông|ong\b|bà\b|ngoại|nội/i.test(s)) return 'elder'
  if (/chung|nhóm|gia đình|cả|team/i.test(s)) return 'group'
  return 'member'
}

export function renderMemberIcon(label = 'Mẹ chi') {
  const key = resolveMemberIconKey(label)
  const span = document.createElement('span')
  span.className = `payerIcon payer-${key}`
  span.title = label
  span.setAttribute('aria-label', label)
  span.innerHTML = MEMBER_ICONS[key] || MEMBER_ICONS.member
  return span
}
