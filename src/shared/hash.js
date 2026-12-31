// Hàm băm FNV-1a nhẹ bộ nhớ & làm sạch dữ liệu trước khi ghi Firestore (loại bỏ undefined)

export function fastSig(obj) {
  const str = JSON.stringify(obj) || ''
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36) + ':' + str.length
}

export function cleanForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj))
}
