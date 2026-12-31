# SRS-05: Đồng Bộ Đám Mây, Thông Báo, Giao Diện Tối Giản & PWA

- **Chủ sở hữu module:** `src/services/firebase-*.js`, `src/services/notifications.js`, `src/features/shell/*`, `src/features/report/*`, `src/features/tasks/task-pip.js`

## 1. Quy tắc nghiệp vụ
- **`BR-SYNC-01 [CRITICAL RULE]` — Chống vòng lặp vô tận & Tràn RAM (`Out of Memory`):**
  - **CẤM** gọi `setDoc` lặp lại vô điều kiện bên trong callback `onSnapshot`.
  - Bỏ qua các snapshot phản hồi cục bộ (`if (snap.metadata?.hasPendingWrites) return`).
  - Dùng hàm băm FNV-1a (`fastSig`) thay vì giữ nhiều chuỗi JSON lớn trong RAM; chỉ cập nhật `lastUserSig` / `lastFamilySig` **sau khi** `setDoc` thành công.
  - Mọi payload trước khi gọi `setDoc` bắt buộc đi qua `cleanForFirestore` để loại bỏ hoàn toàn trường `undefined`.
- **`BR-SYNC-02 [CRITICAL RULE]` — Tương thích phần mềm diệt virus (Bitdefender HTTPS Scan):**
  - Khởi tạo Firestore với `initializeFirestore(app, { experimentalForceLongPolling: true })` để không bị treo kết nối WebChannel trên máy cài Bitdefender/firewall.
  - Nút `🔄` đồng bộ thủ công chạy `getDoc` song song (`Promise.all`) với giới hạn timeout 12 giây, không bao giờ treo nút.
  - Gắn `visibilitychange` flush: tự đẩy thay đổi còn chờ ngay khi người dùng chuyển app hoặc khóa màn hình điện thoại.
- **`BR-SYNC-03 [CRITICAL RULE]` — Xác thực OAuth ổn định & Tự gia hạn Google Calendar/Tasks:**
  - Giữ `authDomain` chuẩn `*.firebaseapp.com` trong `DEFAULT_FIREBASE_CONFIG` để tránh lỗi `400 redirect_uri_mismatch`.
  - Dùng `signInWithPopup` trước, tự fallback sang `signInWithRedirect` khi popup bị chặn (`auth/popup-blocked`) và xử lý `getRedirectResult` lúc khởi động.
  - Phiên Google Calendar & Tasks (`dino.google.token.v1`) bắt buộc lưu trong `localStorage` (kèm cờ `linked: true` + `email`), **không** dùng `sessionStorage` để tránh mất kết nối mỗi khi đóng/mở lại cửa sổ Chrome App hoặc Dino Bubble.
  - Khi Access Token 1 giờ hết hạn hoặc gặp `401`, giữ nguyên trạng thái `linked: true` + `email` và dùng Firebase Auth `signInWithPopup` với `login_hint` (không ép `prompt: 'consent'`, không dùng GIS client trực tiếp để tránh lỗi `400 origin_mismatch` trên tên miền tùy chỉnh); bấm "Làm mới kết nối (1 chạm)" hoặc "Kéo lịch & việc về ngay" sẽ tự gia hạn và kéo dữ liệu trong 1 chạm.
- **`BR-UI-01` — Giao diện tối giản, không giựt màn hình & Dark Mode:**
  - `html { overflow-y: scroll; scrollbar-gutter: stable }` để chuyển tab không bị dịch ngang.
  - Mọi tab khi bấm đều giữ thanh tiêu đề cố định trên cùng (`window.scrollTo(0, 0)`), không tự cuộn mất header.
  - Hỗ trợ Dark Mode (`html[data-theme="dark"]`, lưu ở `dino.theme.v1`) áp dụng ngay trước khi paint để không chớp trắng.
- **`BR-UI-02` — PWA & Thông báo:**
  - Icon `icon-192.png` / `icon-512.png` nền trong suốt 100% cho Windows Taskbar & Android; `apple-touch-icon.png` nền xanh mint riêng cho iPhone.
  - Bộ nhắc thông báo `🔔` chỉ chạy kiểm tra 60s/lần khi người dùng bật và đã cấp quyền (**0% CPU nền** khi tắt).

## 2. Tiêu chí nghiệm thu
- Bấm `🔄` hoàn tất trong ~0,5–2 giây; để app mở lâu không tăng RAM đột biến.
- Chuyển 4 tab mượt, 0px dịch ngang; Dark Mode hiển thị rõ nét trên mọi thành phần và hộp thoại.
