# SRS-04: Thu Chi 4 Quỹ, Sổ Gia Đình & Quét Ảnh Hóa Đơn AI

- **Chủ sở hữu module:** `src/features/finance/*`, `src/services/receipt-ai.js`
- **Nguồn dữ liệu:** `dino.finance.v1` ↔ `users/{uid}/dino/state.finance` (cá nhân) HOẶC `shared_finance/{familyId}` (sổ chung vợ chồng).

## 1. Quy tắc nghiệp vụ
- **`BR-FIN-01 [CRITICAL RULE]` — Tách biệt tuyệt đối Sổ thu chi gia đình & Dữ liệu cá nhân:**
  - Khi có `familyId`, chỉ phần `finance` đồng bộ vào `shared_finance/{familyId}`. Công việc, Thói quen và Bài đăng luôn giữ riêng tư tuyệt đối tại `users/{uid}`.
  - `familyId` được lưu trong `users/{uid}/dino/state.familyId` để tự động đồng bộ mã sổ chung giữa máy tính và điện thoại của cùng 1 tài khoản Google.
- **`BR-FIN-02 [CRITICAL RULE]` — Hợp nhất không mất giao dịch & Tombstone xóa:**
  - `mergeFinanceData` hợp nhất giao dịch theo `id` (LWW theo `updatedAt`/`createdAt`) và tôn trọng tập `deletedIds` (tối đa 500 ID gần nhất) để khoản đã xóa không bị sống lại.
- **`BR-FIN-03` — Mô hình Quỹ & Kỳ xem Tháng / Quý / Năm:**
  - Mặc định 4 Quỹ (Tiết kiệm, Thiết yếu, Nâng cao, Lãng phí) và 15 hạng mục; cho phép tự thêm/sửa/xóa Quỹ và khoản mục.
  - Bộ chọn kỳ kiểu Popover (Tháng 4×3 · Quý 2×2 · Năm 4×2) tự cộng dồn Kế hoạch, Thực tế, Cân đối, Tồn đầu kỳ và xuất CSV theo đúng kỳ.
  - Ô nhập tiền hiển thị phân cách dấu chấm theo nhóm 3 số (`500.000`, `2.800.000`).
  - Thanh tiến độ `%` cảnh báo cho từng Quỹ: xanh `< 80%`, vàng `80–99%`, đỏ `≥ 100%`.
  - Ẩn nhãn `A` (Cả nhà) mặc định trên danh sách giao dịch; chỉ hiện nhãn khi chi cho đối tượng cụ thể (`M`, `B`, `SR`, `SN`, `WD`…).
- **`BR-FIN-04 [CRITICAL RULE]` — Tự học phân loại cho mọi loại hóa đơn:**
  - Khi người dùng sửa nhóm chi tiêu của 1 giao dịch (từ hộp thoại Sửa hoặc bảng Quét hóa đơn), lưu quy tắc `normKey(note) -> code` vào `rules`.
  - Khi quét hóa đơn (siêu thị, tạp hóa, quán ăn, điện nước, học phí, chuyển khoản ngân hàng, MoMo…), **ưu tiên áp dụng quy tắc đã học trước** rồi mới đến dự đoán của AI.
- **`BR-FIN-05 [CRITICAL RULE]` — Chống trùng thông minh 2 lớp:**
  - Khóa kiểm tra trùng: `cùng ngày (day) + cùng loại (in/out) + cùng số tiền làm tròn (amount)`.
  - Lớp 1: So với các khoản đã có trong sổ. Lớp 2: So giữa các ảnh chụp liên tiếp trong cùng 1 lô quét (chống trùng mép ảnh).
  - Tự động bỏ chọn khoản nghi trùng + gắn cảnh báo vàng; vẫn cho phép người dùng tích chọn lại nếu thực sự là 2 khoản giống nhau.
- **`BR-FIN-06 [CRITICAL RULE]` — Quét 1 hoặc nhiều ảnh hóa đơn bằng Firebase AI Logic (Spark \$0):**
  - Dùng `firebase-ai.js` v11.10.0 (`GoogleAIBackend`), ưu tiên model **`gemini-3.5-flash-lite`** với `{ responseMimeType: 'application/json', temperature: 0.1 }` (không truyền `thinkingConfig` cho model lite để tránh lỗi `400 INVALID_ARGUMENT`), dự phòng `gemini-3.8-flash`.
  - Nén ảnh trước khi gửi (`maxSide = 1024px`, JPEG `0.75`), quét song song từng cụm 2 ảnh, timeout 18 giây/model.
  - **Yêu cầu cấu hình bắt buộc trên Firebase Console:** Bật *Firebase AI Logic → Gemini Developer API* (gói Spark \$0) và chuyển *App Check → APIs → Firebase AI Logic* sang **Monitoring (Unenforced)** để tránh lỗi `[401] Firebase App Check token is invalid`.
- **`BR-FIN-07 [CRITICAL RULE]` — Đa sổ thu chi độc lập (Sổ cá nhân + nhiều Sổ chung) & Chuyển sổ nguyên tử:**
  - Sổ cá nhân (`personal`) lưu tách biệt tuyệt đối tại `dino.finance.personal.v1` ↔ `users/{uid}/dino/state.finance`; mỗi sổ chung `GD-...` lưu riêng tại `dino.finance.book.<ID>.v1` ↔ `shared_finance/<ID>`. Tự di trú an toàn 1 lần từ `dino.finance.v1` sang sổ đang hoạt động hiện tại.
  - Bộ chọn sổ ngay đầu tab Thu chi cho phép chuyển sổ đang xem và gắn **`★ Mặc định`** cho 1 sổ dùng khi Quét ảnh / Thêm mới.
  - Khi Quét nhiều ảnh hóa đơn (`openReceiptDialog`): có ô chọn sổ chung cho cả lô và ô chọn sổ riêng cho từng dòng hóa đơn; khi Lưu tự phân phối đúng sổ và đồng bộ từng sổ bị thay đổi.
  - Khi Sửa khoản thu/chi (`openTxDialog`) và đổi sang sổ khác: thực hiện `moveFinanceItem` nguyên tử (ghi vào sổ đích + ghi tombstone vào `deletedIds` của sổ cũ để không bị trùng hay sống lại khi đồng bộ).

## 2. Tiêu chí nghiệm thu
- Quét 1 ảnh hoặc nhiều ảnh đồng thời trả kết quả trong ~3–5 giây/cặp, tự lọc trùng 2 lớp và áp dụng đúng quy tắc đã học.
- Thanh lọc 1 hàng (`Thu & Chi · Ba & Mẹ · Mọi ví · Mọi nhóm · 🔍 Tìm…`) lọc tức thì không mất con trỏ.
