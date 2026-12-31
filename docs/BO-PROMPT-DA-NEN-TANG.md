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

## PHẦN B — PROMPT GIAO VIỆC TRỌN GÓI CHO AI AGENT (NHANH NHẤT — AI TỰ KẾT NỐI FIREBASE, DEPLOY & GITHUB)
*Triết lý AI Agent: Việc gì chạy được qua Terminal/CLI/API hoặc trình duyệt tự động thì AI tự làm hết. Học viên CHỈ cần bấm đăng nhập Google/GitHub hoặc xác nhận 1–2 nút bảo mật mà AI không thể tự bấm thay.*

### 1. Prompt giao AI Agent tự tạo Firebase, tự gắn cấu hình, deploy web & cài App Windows *(Antigravity · Claude Code · Codex)*
*Mở Antigravity / Claude Code / Codex tại thư mục trống (hoặc thư mục vừa tải từ `https://github.com/huonghtd/dinoky`) rồi dán:*

```text
Hãy đóng vai Senior AI Engineer và tự động thực hiện trọn gói việc xây dựng, kết nối Firebase và đưa ứng dụng trợ lý cá nhân "Dinoky" (v2.4) lên mạng cho tôi.
Nguyên tắc làm việc: Việc gì bạn chạy được qua Terminal, CLI, API hoặc trình duyệt tự động thì bạn TỰ LÀM HẾT; chỉ tạm dừng khi cần tôi tự bấm đăng nhập tài khoản Google hoặc xác nhận thao tác bảo mật trên Console (và khi dừng, hãy đưa đúng 1 đường link trực tiếp + hướng dẫn đúng 1–2 cú click rồi làm tiếp ngay khi tôi báo xong).

Thông tin cá nhân hóa của tôi:
- Tên ứng dụng: "Dinoky - [TÊN CỦA BẠN]" (hoặc giữ "Dinoky")
- Lời chào: "Chào [TÊN CỦA BẠN]!"
- Tên dự án Firebase mong muốn (không dấu): "[VD: dinoky-ten-cua-ban]"

Các bước bạn tự động thực hiện lần lượt:
1. Nếu thư mục hiện tại chưa có mã nguồn, tự tải kho mẫu sạch từ `https://github.com/huonghtd/dinoky`. Đọc kỹ `skills/dino-engineering-standards/SKILL.md` và tuân thủ 100% quy tắc kiến trúc 3 tầng SRP, toàn bộ icon giao diện bắt buộc vẽ bằng hình vẽ SVG có màu (Duotone SVG tại `src/shared/ui-icons.js` và `src/shared/member-icons.js`), tuyệt đối KHÔNG dùng emoji Unicode hay ảnh PNG/bitmap làm icon.
2. Cập nhật tên ứng dụng, lời chào trong `index.html` và `public/manifest.webmanifest`.
3. Tự kiểm tra và cài `firebase-tools` nếu máy tôi chưa có, chạy `firebase login` (dừng 1 nhịp để tôi đăng nhập Google trên trình duyệt).
4. Tự động dùng Firebase CLI / API để:
   - Tạo mới dự án Firebase (hoặc chọn đúng dự án có sẵn của tôi) và gắn vào `.firebaserc`.
   - Tạo Web App (`firebase apps:create WEB`), tự lấy `firebaseConfig` (`firebase apps:sdkconfig WEB`) và TỰ ĐIỀN thẳng vào `DEFAULT_FIREBASE_CONFIG` trong `src/services/firebase-app.js` (giữ nguyên `authDomain` dạng `*.firebaseapp.com`).
   - Tự đẩy quy tắc bảo mật Firestore (`users/{uid}` riêng tư và `shared_finance/{familyId}` cho sổ chung gia đình) bằng `firebase deploy --only firestore:rules`.
   - Tự kiểm tra & thêm tên miền `.web.app` (và `.firebaseapp.com`) vào Firebase Authentication -> Authorized Domains để không bị lỗi `auth/unauthorized-domain`.
   - Chỉ khi nào Firebase bắt buộc thao tác bằng tay trên Console (như bật Google Sign-in lần đầu hoặc tạo Firestore Database chọn khu vực `asia-southeast1`), hãy mở đúng trang Console đó cho tôi bấm 1 nút rồi tiếp tục.
5. Tự chạy `npm install`, `npm run build` (xác nhận tách chunk lazy-load sạch lỗi) và `firebase deploy --only hosting` để đưa lên mạng miễn phí ($0).
6. Nếu tôi dùng Windows, tự cập nhật link `.web.app` thật vào `desktop-float/dino-bubble.ps1` và tạo shortcut `Dino Bubble` (gắn icon `dino.ico`) vào `shell:startup` giúp tôi.
7. Cuối cùng, mở kiểm tra thực tế link `.web.app` đã chạy mượt và báo lại cho tôi đường link sử dụng trên máy tính & điện thoại.
```

---

### 2. Prompt giao AI Agent tự bật Google Calendar, Google Tasks & AI Quét hóa đơn miễn phí (\$0)
*Dán ngay sau khi Prompt 1 chạy xong để AI tự cấu hình đồng bộ lịch và máy quét hóa đơn AI:*

```text
Hãy tiếp tục tự động kích hoạt 2 tính năng nâng cao cho dự án Dinoky của tôi (Project ID: `[PROJECT_ID_CUA_BAN]`):

1. Đồng bộ 2 chiều Google Calendar & Google Tasks:
   - Dùng `gcloud` CLI (nếu máy tôi đã cài) hoặc tự mở đúng trang Google Cloud Console của dự án để bật `Google Calendar API` và `Google Tasks API`.
   - Kiểm tra cấu hình OAuth Consent Screen (Audience: External, thêm email của tôi vào Test users hoặc Publish chế độ dưới 100 người dùng).
2. AI Quét nhiều ảnh hóa đơn miễn phí ($0) qua Firebase AI Logic:
   - Mở đúng trang Firebase Console -> Build -> AI Logic của dự án, hướng dẫn tôi bấm đúng 1 bước bật **Gemini Developer API** (gói Spark $0, tuyệt đối KHÔNG chọn Vertex AI).
   - Kiểm tra mục **App Check -> APIs -> Firebase AI Logic**: đảm bảo đang ở chế độ **Monitoring (Unenforced)** để không gặp lỗi `[401] Firebase App Check token is invalid`.
   - Tự kiểm tra `src/services/receipt-ai.js` dùng đúng `firebase-ai.js` v11.10.0, `GoogleAIBackend`, model `gemini-3.5-flash-lite` (KHÔNG truyền `thinkingConfig`), chống trùng 2 lớp và tự học quy tắc phân loại.
3. Sau khi kích hoạt xong, tự kiểm tra lại bằng 1 ảnh hóa đơn (nếu tôi gửi kèm) và deploy lại bản mới nhất nếu có sửa code. Việc nào làm tự động được thì bạn tự làm; việc nào Google bắt buộc người dùng bấm xác nhận thì dừng đúng chỗ đó và đưa link trực tiếp cho tôi.
```

---

### 3. Prompt giao AI Agent tự làm sạch mã nguồn & đẩy lên GitHub để chia sẻ
*Dùng khi bạn muốn chia sẻ sản phẩm của mình lên GitHub mà không lộ khóa cá nhân:*

```text
Hãy giúp tôi đóng gói sạch và đưa dự án Dinoky của tôi lên GitHub công khai (Public) để chia sẻ cho bạn bè/học viên tải về hoặc Fork:
1. Tạo bản sao sạch (tuyệt đối KHÔNG sửa đè bản đang chạy của tôi): đặt `DEFAULT_FIREBASE_CONFIG = null`, xóa sạch email cá nhân, Project ID riêng, link riêng; đảm bảo có `.gitignore` loại trừ `node_modules/`, `dist/`, `dist-web/`, `.firebase/`, `.env`.
2. Tự viết file `README.md` gọn đẹp mô tả tính năng, ảnh minh họa và 3 bước cài đặt nhanh; giữ nguyên `docs/` và `skills/dino-engineering-standards/SKILL.md`.
3. Tự kiểm tra bảo mật bằng lệnh tìm kiếm xác nhận 0 dòng lộ email cá nhân hay `apiKey` thật.
4. Dùng `gh` CLI (nếu chưa đăng nhập đúng tài khoản GitHub của tôi thì chạy `gh auth login --web` và dừng 1 nhịp để tôi nhập mã xác nhận trên trình duyệt), tự tạo kho Public tên `[TEN-KHO-GITHUB]`, commit và push toàn bộ bản sạch lên nhánh `main`, rồi gửi tôi đường link GitHub hoàn chỉnh.
```

---

### 4. Dùng trên **OpenAI Codex / ChatGPT Site** (`*.chatgpt.site`)
*Mở thư mục mã nguồn Dinoky trong Codex rồi dán:*

```text
Hãy đọc `skills/dino-engineering-standards/SKILL.md` và giữ nguyên kiến trúc 3 tầng SRP, toàn bộ icon hình vẽ SVG có màu (Duotone SVG — không đổi sang emoji hay ảnh bitmap), lịch âm Việt Nam, thói quen, bài đăng, thu chi đa sổ, quét hóa đơn AI và đồng bộ Firebase/Google Calendar trong bộ mã nguồn Dinoky v2.4 này.

Thực hiện trọn gói các bước sau cho tôi (việc nào chạy được qua CLI/Terminal thì bạn tự làm, chỉ dừng khi cần tôi đăng nhập):
1. Đổi tên ứng dụng và tiêu đề trang thành: "Dinoky - [TÊN CỦA BẠN]".
2. Tự dùng `firebase-tools` lấy `firebaseConfig` từ dự án Firebase của tôi (hoặc dùng cấu hình tôi dán bên dưới) để gắn vào `DEFAULT_FIREBASE_CONFIG` trong `src/services/firebase-app.js` và đẩy `firestore.rules`.
3. Kiểm tra `npm run build` sạch lỗi, đảm bảo các đường dẫn tài nguyên tương đối để chạy mượt trên Codex Site (`*.chatgpt.site`).
4. Sau khi publish lên `*.chatgpt.site`, tự thêm (hoặc mở đúng link để tôi thêm) tên miền đó vào Firebase Console -> Authentication -> Settings -> Authorized domains.
```

---

### 5. Dùng trên **Claude Code** hoặc **Claude Artifact** (`claude.ai`)
*Lưu ý: Dùng **Claude Code** trên thư mục mã nguồn Dinoky để Claude tự chạy CLI kết nối Firebase & deploy Hosting. Nếu dùng **Claude Artifact** để xem nhanh, nhớ rằng sandbox chặn popup OAuth nên chỉ dùng thử giao diện & lưu cục bộ.*

**Prompt cho Claude Code:**
```text
Hãy đọc `skills/dino-engineering-standards/SKILL.md` và `docs/srs/` trước khi chỉnh sửa.
Tùy biến và triển khai trọn gói giúp tôi bộ Dinoky v2.4 này (giữ nguyên toàn bộ icon vẽ bằng SVG có màu, không dùng emoji/ảnh PNG cho icon):
- Tên ứng dụng: "Dinoky - [TÊN CỦA BẠN]"
- Danh sách kênh bài đăng mặc định (trong `src/shared/storage.js`): [VD: Facebook cá nhân, TikTok, YouTube]
- Danh sách quỹ chi tiêu mặc định (trong `src/features/finance/finance-domain.js`): [VD: Tiết kiệm, Thiết yếu, Nâng cao]
- Tự chạy `firebase-tools` (chỉ dừng để tôi đăng nhập Google) để tạo/chọn dự án Firebase, tự lấy `firebaseConfig` điền vào `src/services/firebase-app.js`, đẩy `firestore.rules`, chạy `npm run build` kiểm tra sạch lỗi và deploy lên Firebase Hosting.
Sau khi sửa, cập nhật mục tương ứng trong `docs/srs/`.
```

---

### 6. Dùng trên **Google AI Studio Build** (`https://aistudio.google.com/apps`)
*Import kho `https://github.com/huonghtd/dinoky` rồi dán:*

```text
Keep the existing modular 3-layer SRP architecture (`src/shared/`, `src/services/`, `src/features/`), CSS, colored Duotone SVG icon library (`ui-icons.js`, `member-icons.js` — never replace with emojis or raster PNG icons), Vietnamese lunar calendar, Eisenhower matrix, Habit tracker, Social posts, Multi-ledger finance tracker, Multi-receipt AI scanner (`gemini-3.5-flash-lite`), WCAG Dark mode, Notifications, Floating PiP, and Google Calendar/Tasks sync 100% intact.
Only update:
- App title & header in `index.html` & `public/manifest.webmanifest`: "Dinoky - [TÊN CỦA BẠN]"
- Greeting in `index.html`: "Chào [TÊN CỦA BẠN]!"
- Set `DEFAULT_FIREBASE_CONFIG` in `src/services/firebase-app.js` to my config below (if provided), and guide me with exact 1-click links only for steps that require my manual Google sign-in in Firebase Console.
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
