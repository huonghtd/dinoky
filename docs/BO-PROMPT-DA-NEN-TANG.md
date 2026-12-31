# BỘ PROMPT XÂY DỰNG & TÙY BIẾN TRỢ LÝ DINOKY (v2.4)
*(Dùng kèm mã nguồn mở tại https://github.com/huonghtd/dinoky · Antigravity · Codex · Claude · Google AI Studio)*

---

## PHẦN A — PROMPT XÂY MỚI TỪ ĐẦU (KHÔNG CẦN FILE MẪU)
*Dùng khi bạn muốn AI (Antigravity, Codex, Claude) tự xây mới hoàn toàn một ứng dụng thư ký chuẩn kiến trúc 3 tầng SRP giống Dinoky v2.4.*

```text
Hãy xây dựng cho tôi một ứng dụng web "Thư ký cá nhân" bằng HTML/CSS/JavaScript thuần (Vite, không cần backend riêng), giao diện tối giản, sáng sạch, hỗ trợ Chế độ Tối chuẩn tương phản WCAG (chuyển bằng nút icon SVG Mặt trăng / Mặt trời), tông màu xanh ngọc (#0a6962), nền xanh mint (#f0fdfa) và điểm nhấn cam (#ff7c00).

Kiến trúc kỹ thuật & Hệ thống Icon bắt buộc (chuẩn Senior SRP):
- Chia rõ 3 tầng: `src/shared/` (tiện ích trung lập + `storage.js` làm Single Source of Truth cho localStorage), `src/services/` (Firebase, Google API, AI Logic, Notifications — cấm đặt code DOM), và `src/features/` (`tasks/`, `habits/`, `social/`, `finance/`, `report/`, `shell/`).
- Cấm import chéo giữa các thư mục trong `src/features/*`. Cấm tạo file bridge/wrapper/re-export trung gian.
- Toàn bộ icon trong ứng dụng BẮT BUỘC vẽ bằng hình vẽ SVG có màu (Duotone SVG) đặt tập trung tại `src/shared/ui-icons.js` và `src/shared/member-icons.js`; tuyệt đối KHÔNG dùng emoji Unicode hay ảnh PNG/bitmap cho các nút bấm, tab và nhãn.
- Dùng Vite dynamic `import()` để lazy-load các tab phụ (Thu chi, Bài đăng, Tổng kết, Ghim nổi, Nhân bản) — không nhồi hết vào gói tải ban đầu.
- Không dùng `setInterval` polling 15 giây gây tốn RAM/CPU.

Ứng dụng gồm 4 tab chính:
1. Hôm nay:
   - Ô nhập nhanh công việc bằng gõ chữ hoặc giọng nói tiếng Việt (Web Speech API), tự phân tích ngày/giờ/mức ưu tiên P1-P3.
   - Việc làm trước (Eat the Frog) có bộ chọn tìm kiếm lọc việc hôm nay/trong tuần và nút thêm nhanh làm việc ưu tiên P1 khi chưa có; Thói quen hằng ngày (Habit Tracker); Ma trận ưu tiên Eisenhower 4 ô có ô tìm kiếm nhanh không dấu.
   - Kế hoạch tuần kéo-thả tối giản (nút dấu cộng không khung nền), có nút Nhân bản (icon SVG, 1 chạm sang ngày mai/tuần sau/tháng sau, lặp cố định theo thứ & số tuần có tự đánh số Buổi 1/N, hoặc chọn nhiều ngày linh hoạt) và nút Chép tuần (icon SVG) sang 1–4 tuần tới.
   - Lịch tháng có Âm lịch Việt Nam + Điểm ngày.
2. Bài đăng:
   - Khung nhập nhanh bằng giọng nói tiếng Việt / gõ tự nhiên tự nhận Kênh, Ngày giờ, Trạng thái, Link & Ghi chú.
   - Quản lý lịch đăng bài đa kênh (mặc định Facebook cá nhân, Fanpage, YouTube; cho phép tự thêm/sửa/xóa kênh).
3. Thu chi Đa sổ (Sổ cá nhân + nhiều Sổ chung):
   - Tách kho dữ liệu độc lập theo từng sổ (`dino.finance.personal.v1` <-> `users/{uid}/dino/state.finance` và `dino.finance.book.<ID>.v1` <-> `shared_finance/<ID>`), có bộ chọn sổ + gắn Mặc định (icon SVG Ngôi sao) ngay đầu tab Thu chi.
   - Bộ chọn kỳ kiểu Windows 11 (Tháng / Quý / Năm), ô tìm kiếm có nút xóa nhanh (icon SVG), thanh trạng thái màu mỏng dưới 3 cột số, ô tiền phân tách nhóm 3 chữ số.
   - Quét nhiều ảnh hóa đơn cùng lúc bằng Firebase AI Logic (`firebase-ai.js` v11.10.0, `GoogleAIBackend`, model `gemini-3.5-flash-lite`, gói Spark $0, không truyền `thinkingConfig`), chống trùng 2 lớp, tự học quy tắc phân loại, cho chọn sổ đích cho cả lô hoặc từng hóa đơn và chuyển sổ nguyên tử khi Sửa (tombstone `deletedIds`).
   - Hỗ trợ dán tin nhắn ngân hàng/MoMo/CSV, nhập/xuất CSV, icon SVG thành viên không khung nền (tự ẩn khi lọc riêng 1 người).
4. Tổng kết: Bảng điều khiển 4 mảng (% Công việc tuần · Chuỗi ngày Thói quen với icon SVG Ngọn lửa · Thu/Chi tháng · Bài đăng tháng).

Đồng bộ & Tiện ích:
- Firebase Auth (Google) + Cloud Firestore (`experimentalForceLongPolling: true`, CRDT LWW theo id + tombstone `deletedIds`, `cleanForFirestore`, bỏ qua `snap.metadata.hasPendingWrites`, cấm `setDoc` vô điều kiện trong `onSnapshot`, flush khi `visibilitychange`):
  + Cá nhân: `users/{uid}/dino/state`.
  + Sổ thu chi chung gia đình: `shared_finance/{familyId}` qua mã bí mật + link mời (`?family=MÃ`).
- Nút Đồng bộ tất cả (icon SVG Đồng bộ) 1 chạm, đồng bộ 2 chiều Google Calendar & Google Tasks, Thông báo (icon SVG Chuông), Ghim nổi mini (icon SVG Ghim, Document PiP), PWA iPhone/Android/Windows.

Tên ứng dụng: "Dinoky - [TÊN CỦA BẠN]".
Lời chào: "Chào [TÊN CỦA BẠN]!".
```

---

## PHẦN B — PROMPT DÙNG KÈM MÃ NGUỒN DINOKY v2.4 (NHANH NHẤT — TẢI TỪ `github.com/huonghtd/dinoky`)

### 1. Dùng trên **Antigravity** *(Khuyên dùng để host miễn phí Firebase Hosting + cài App Windows/iPhone)*
*Tải/clone kho `https://github.com/huonghtd/dinoky` và mở trong Antigravity rồi dán:*

```text
Đây là bộ mã nguồn mẫu "Dinoky" (v2.4, kiến trúc 3 tầng SRP, Đa sổ thu chi, icon SVG màu, Chế độ Sáng/Tối chuẩn WCAG). Hãy đọc `skills/dino-engineering-standards/SKILL.md` và tuân thủ mọi quy tắc trong đó, sau đó giúp tôi cá nhân hóa và đưa lên mạng chạy thật:
1. Đổi tên ứng dụng thành "Dinoky - [TÊN CỦA BẠN]" (hoặc giữ "Dinoky") và lời chào thành "Chào [TÊN CỦA BẠN]!".
2. Gắn cấu hình firebaseConfig của tôi (bên dưới) vào `DEFAULT_FIREBASE_CONFIG` trong `src/services/firebase-app.js` (giữ nguyên `authDomain` dạng `*.firebaseapp.com`).
3. Cập nhật `.firebaserc` sang Project ID Firebase của tôi: `[PROJECT_ID_CUA_BAN]`.
4. Kiểm tra build (`npm run build`) xác nhận các chunk lazy-load tách sạch lỗi, rồi deploy lên Firebase Hosting (`firebase deploy --only hosting`).
5. Cập nhật đường link trong `desktop-float/dino-bubble.ps1` sang đúng link `.web.app` của tôi để chạy biểu tượng Dinoky nổi trên Windows.

firebaseConfig của tôi:
[DÁN KHỐI firebaseConfig TỪ FIREBASE CONSOLE VÀO ĐÂY]
```

---

### 2. Dùng trên **OpenAI Codex / ChatGPT Site** (`*.chatgpt.site`)
*Mở thư mục mã nguồn Dinoky trong Codex rồi dán:*

```text
Hãy đọc `skills/dino-engineering-standards/SKILL.md` và giữ nguyên kiến trúc 3 tầng SRP, toàn bộ icon hình vẽ SVG có màu (Duotone SVG — không đổi sang emoji hay ảnh bitmap), lịch âm Việt Nam, thói quen, bài đăng, thu chi đa sổ, quét hóa đơn AI và đồng bộ Firebase/Google Calendar trong bộ mã nguồn Dinoky v2.4 này.

Thực hiện các chỉnh sửa sau cho tôi:
1. Đổi tên ứng dụng và tiêu đề trang thành: "Dinoky - [TÊN CỦA BẠN]".
2. Nếu tôi dán `firebaseConfig` bên dưới, gắn vào `DEFAULT_FIREBASE_CONFIG` trong `src/services/firebase-app.js`.
3. Kiểm tra `npm run build` sạch lỗi, đảm bảo các đường dẫn tài nguyên tương đối để chạy mượt trên Codex Site (`*.chatgpt.site`).
4. Sau khi publish lên `*.chatgpt.site`, nhắc tôi thêm đúng tên miền đó vào Firebase Console -> Authentication -> Settings -> Authorized domains.
```

---

### 3. Dùng trên **Claude Code** hoặc **Claude Artifact** (`claude.ai`)
*Lưu ý: Dùng **Claude Code** trên thư mục mã nguồn Dinoky để giữ nguyên kiến trúc Vite đa file + deploy Firebase Hosting. Nếu dùng **Claude Artifact** để xem nhanh, nhớ rằng sandbox chặn popup OAuth nên chỉ dùng thử giao diện & lưu cục bộ.*

**Prompt cho Claude Code:**
```text
Hãy đọc `skills/dino-engineering-standards/SKILL.md` và `docs/srs/` trước khi chỉnh sửa.
Tùy biến giúp tôi bộ Dinoky v2.4 này (giữ nguyên toàn bộ icon vẽ bằng SVG có màu, không dùng emoji/ảnh PNG cho icon):
- Tên ứng dụng: "Dinoky - [TÊN CỦA BẠN]"
- Danh sách kênh bài đăng mặc định (trong `src/shared/storage.js`): [VD: Facebook cá nhân, TikTok, YouTube]
- Danh sách quỹ chi tiêu mặc định (trong `src/features/finance/finance-domain.js`): [VD: Tiết kiệm, Thiết yếu, Nâng cao]
- Gắn `firebaseConfig` của tôi vào `DEFAULT_FIREBASE_CONFIG` trong `src/services/firebase-app.js`.
Sau khi sửa, chạy `npm run build` kiểm tra sạch lỗi và cập nhật mục tương ứng trong `docs/srs/`.
```

---

### 4. Dùng trên **Google AI Studio Build** (`https://aistudio.google.com/apps`)
*Import kho `https://github.com/huonghtd/dinoky` rồi dán:*

```text
Keep the existing modular 3-layer SRP architecture (`src/shared/`, `src/services/`, `src/features/`), CSS, colored Duotone SVG icon library (`ui-icons.js`, `member-icons.js` — never replace with emojis or raster PNG icons), Vietnamese lunar calendar, Eisenhower matrix, Habit tracker, Social posts, Multi-ledger finance tracker, Multi-receipt AI scanner (`gemini-3.5-flash-lite`), WCAG Dark mode, Notifications, Floating PiP, and Google Calendar/Tasks sync 100% intact.
Only update:
- App title & header in `index.html` & `public/manifest.webmanifest`: "Dinoky - [TÊN CỦA BẠN]"
- Greeting in `index.html`: "Chào [TÊN CỦA BẠN]!"
- Set `DEFAULT_FIREBASE_CONFIG` in `src/services/firebase-app.js` to my config below (if provided).
```

---

## PHẦN C — PROMPT NÂNG CẤP & TÙY BIẾN THEO NHU CẦU RIÊNG

### 1. Tùy biến vai trò, nhóm việc & giờ nhắc (có cập nhật SRS)
```text
Tuân thủ `skills/dino-engineering-standards/SKILL.md`, hãy tùy biến trên bản Dinoky v2.4 hiện tại (mọi icon thêm mới bắt buộc dùng hình vẽ SVG có màu trong `src/shared/ui-icons.js` hoặc `src/shared/member-icons.js`, không dùng emoji hay ảnh PNG):
- Đổi vai trò trong sổ thu chi từ "Mẹ chi / Ba chi" thành "[VD: Vợ / Chồng hoặc Cá nhân / Công ty]".
- Thêm giờ nhắc mặc định lúc [VD: 08:00 sáng và 21:30 tối].
- Đổi danh sách nhóm công việc trong `src/features/tasks/task-domain.js` thành: [VD: Công việc chính, Gia đình, Học tập, Sức khỏe].
- Giữ nguyên toàn bộ khóa `localStorage` và đường dẫn Firestore để không mất dữ liệu cũ; cập nhật đúng mục thay đổi vào `docs/srs/`.
```

### 2. Prompt nâng cấp tính năng Quét nhiều ảnh hóa đơn + Tự học thông minh
*Dùng nếu bạn tự xây app từ đầu hoặc muốn nâng cấp bản Dino cũ:*
```text
Hãy xây dựng/nâng cấp dịch vụ quét hóa đơn tại `src/services/receipt-ai.js` dùng Firebase AI Logic (`firebase-ai.js` v11.10.0 từ gstatic.com, `GoogleAIBackend`, model `gemini-3.5-flash-lite`, `responseMimeType: 'application/json'`, `temperature: 0.1`, KHÔNG truyền `thinkingConfig`, miễn phí Spark $0):
1. Hỗ trợ chọn hoặc chụp NHIỀU ảnh hóa đơn cùng lúc (hoặc Ctrl+V dán ảnh chụp màn hình), tự nén cạnh dài tối đa 1280px (JPEG 0.82).
2. Nhận diện cả hóa đơn giấy lẫn ảnh chuyển khoản ngân hàng/MoMo nhiều dòng; trả về mảng JSON các giao dịch.
3. Chống trùng 2 lớp (trùng ngày ±2 ngày + số tiền + từ khóa diễn giải) và tự ưu tiên quy tắc phân loại đã học trong `finance.rules` khi người dùng từng sửa tên cửa hàng/người bán đó.
4. Nếu gặp lỗi `[401] Firebase App Check token is invalid`, hiển thị hướng dẫn vào Firebase Console -> Build -> App Check -> APIs -> Firebase AI Logic -> Unenforce (Monitoring).
```

### 3. Prompt kiểm toán & tối ưu định kỳ (khi học viên tự mở rộng thêm nhiều tính năng)
```text
Hãy áp dụng `skills/dino-engineering-standards/SKILL.md` với góc nhìn Senior/Principal Engineer để kiểm toán toàn bộ mã nguồn Dino hiện tại:
1. Rà toàn bộ `src/features/*` đảm bảo 0 import chéo, 0 file bridge/wrapper/re-export, 0 polling thừa 15s.
2. Kiểm tra `src/services/firebase-sync.js` đảm bảo tuân thủ đủ 6 `[CRITICAL RULE]` về CRDT LWW, tombstone `deletedIds`, `cleanForFirestore`, `hasPendingWrites`, và không gọi `setDoc` vô điều kiện trong `onSnapshot`.
3. Chạy `npm run build` xác nhận các tab phụ vẫn được tách chunk lazy-load sạch lỗi.
4. Đối chiếu lại với `docs/srs/` và cập nhật các quy tắc mới nếu có thay đổi nghiệp vụ.
```
