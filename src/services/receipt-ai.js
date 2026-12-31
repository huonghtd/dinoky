// Dịch vụ Quét ảnh hóa đơn / biên lai / chuyển khoản bằng Firebase AI Logic (Spark $0)
// SRS-04 BR-FIN-06: ưu tiên gemini-3.5-flash-lite (không truyền thinkingConfig), dự phòng gemini-3.8-flash
import { ensureFirebaseRuntime } from './firebase-app.js'

const AI_SDK_URL = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-ai.js'
let aiSdkPromise = null

function loadAiSdk() {
  if (!aiSdkPromise) {
    aiSdkPromise = import(/* @vite-ignore */ AI_SDK_URL)
  }
  return aiSdkPromise
}

export async function scanReceiptWithFirebaseAI({ base64, mimeType = 'image/jpeg', categories = [], wallets = [], today = '' }) {
  const rt = await ensureFirebaseRuntime()
  if (!rt) throw Error('Chưa cấu hình Firebase cho dự án này.')
  const aiSdk = await loadAiSdk()
  const backend = aiSdk.GoogleAIBackend ? new aiSdk.GoogleAIBackend() : undefined
  const ai = backend ? aiSdk.getAI(rt.fbApp, { backend }) : aiSdk.getAI(rt.fbApp)

  const catLines = categories.map(c => `- ${c.code}: ${c.name} (${c.fundName})`).join('\n')
  const promptText = `Bạn là trợ lý kế toán gia đình Việt Nam. Hãy đọc ảnh hóa đơn / biên lai / ảnh chụp màn hình chuyển khoản hoặc DANH SÁCH nhiều giao dịch ngân hàng / MoMo này và trả về DUY NHẤT 1 object JSON hợp lệ (không giải thích thêm, không markdown):
{
  "items": [
    {
      "type": "out" hoặc "in" ("out" là chi tiền/mua hàng/chuyển đi/dấu trừ; "in" là nhận tiền/tiền lời/dấu cộng),
      "amount": số tiền nguyên bằng VNĐ (ví dụ 150000, không có dấu chấm/phẩy/đ),
      "day": "YYYY-MM-DD" (nếu ảnh không ghi ngày rõ thì dùng "${today}"),
      "wallet": chọn 1 trong [${wallets.map(w => `"${w}"`).join(', ')}] phù hợp nhất (MoMo -> "MoMo", ngân hàng -> "Ngân hàng", hóa đơn giấy -> "Tiền mặt"),
      "code": chọn 1 mã phù hợp nhất từ danh sách sau nếu là khoản chi:\n${catLines}\n      "note": "Tên cửa hàng/người nhận - mô tả ngắn gọn 3-8 từ bằng tiếng Việt"
    }
  ]
}
Lưu ý:
- Nếu ảnh là 1 hóa đơn siêu thị có nhiều món lẻ nhưng có TỔNG CỘNG, chỉ trả về 1 mục cho TỔNG CỘNG (liệt kê ngắn 2-3 món chính vào note).
- Nếu ảnh là DANH SÁCH lịch sử giao dịch (MoMo / App ngân hàng có nhiều dòng giao dịch khác nhau), hãy trích xuất TẤT CẢ các dòng giao dịch nhìn rõ số tiền vào mảng "items".`

  const parts = [
    { text: promptText },
    { inlineData: { data: base64, mimeType } }
  ]

  let lastErr = null
  const models = [
    { name: 'gemini-3.5-flash-lite', cfg: { responseMimeType: 'application/json', temperature: 0.1 } },
    { name: 'gemini-3.8-flash', cfg: { responseMimeType: 'application/json', temperature: 0.1 } }
  ]

  for (const m of models) {
    try {
      const model = aiSdk.getGenerativeModel(ai, { model: m.name, generationConfig: m.cfg })
      const res = await Promise.race([
        model.generateContent(parts),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 18000))
      ])
      const rawText = res?.response?.text?.() || ''
      const match = rawText.match(/\{[\s\S]*\}/)
      if (!match) throw Error('AI chưa đọc rõ thông tin hóa đơn. Chị thử chụp rõ nét hơn nhé.')
      const parsed = JSON.parse(match[0])
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [parsed]
      const cleanItems = rawItems
        .map(it => ({
          type: it?.type === 'in' ? 'in' : 'out',
          amount: Math.round(Number(String(it?.amount || 0).replace(/[^\d.]/g, '')) || 0),
          day: /^\d{4}-\d{2}-\d{2}$/.test(it?.day || '') ? it.day : today,
          wallet: wallets.includes(it?.wallet) ? it.wallet : (wallets[0] || 'MoMo'),
          code: String(it?.code || '').trim(),
          note: String(it?.note || '').trim().slice(0, 160)
        }))
        .filter(it => it.amount > 0)
      if (!cleanItems.length) throw Error('Chưa đọc được số tiền nào từ ảnh này. Chị thử ảnh rõ nét hơn nhé.')
      return { items: cleanItems, model: m.name }
    } catch (e) {
      lastErr = e
      const msg = String(e?.message || '')
      if (/404|not found|unsupported|429|503|overloaded|quota|resource_exhausted|timeout/i.test(msg)) continue
      break
    }
  }

  const msg = String(lastErr?.message || '')
  if (/App Check|401/i.test(msg)) {
    throw Error('Lỗi App Check [401]: Vào Firebase Console → App Check → APIs → Firebase AI Logic → bấm Unenforce rồi chờ 1–15 phút.')
  }
  if (/API_KEY|not enabled|403|PERMISSION_DENIED|firebaseai/i.test(msg)) {
    throw Error('Cần bật "Firebase AI Logic (Gemini Developer API)" miễn phí trong Firebase Console trước khi quét hóa đơn.')
  }
  if (/429|503|overloaded|timeout/i.test(msg)) {
    throw Error('Máy chủ Gemini đang đông tạm thời. Chị đợi vài giây rồi thử lại nhé!')
  }
  throw Error(msg || 'Không đọc được ảnh hóa đơn. Chị thử lại nhé.')
}
