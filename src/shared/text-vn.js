// Chuẩn hóa tiếng Việt, định dạng tiền VNĐ & escape HTML

export const normSearch = s =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')

export const normKey = s =>
  String(s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\d\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export const fmtNum = n => Math.round(Number(n) || 0).toLocaleString('vi-VN')
export const fmtMoney = n => fmtNum(n) + 'đ'
export const parseMoneyStr = s => Math.max(0, Number(String(s || '').replace(/[^\d]/g, '')) || 0)

export function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
