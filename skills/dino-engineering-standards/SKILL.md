---
name: dino-engineering-standards
description: Bộ quy tắc kiến trúc, SRP, quản trị dữ liệu, đồng bộ Firebase và nghiệm thu chuẩn Senior/Principal cho dự án Dino Thư ký (và các web app cá nhân/gia đình). Gọi skill này trước khi thiết kế, thêm tính năng, tách file, sửa đồng bộ hoặc refactor để không tái lỗi về sau.
---

# Quy tắc Kỹ thuật & Kiến trúc Dự án (Senior / Principal Standard)

Áp dụng góc nhìn **Senior/Principal Engineer (>20 năm kinh nghiệm)** — chịu trách nhiệm từ thiết kế, toàn vẹn dữ liệu, hiệu suất, khả năng vận hành đến chất lượng nghiệm thu và dọn sạch đường cũ.

---

## 1. Nguyên tắc Kiến trúc & SRP (BẮT BUỘC)

1. **Một file = Một trách nhiệm rõ ràng; Một hàm = Một việc duy nhất.**
   - Không tạo "God-file" gộp domain, storage, API, DOM và dialog trong cùng một file (>500 dòng là dấu hiệu phải rà tách).
   - Chia lớp rõ ràng theo 3 tầng:
     - `src/shared/` — Tiện ích thuần trung lập (ngày giờ, chuẩn hóa chuỗi/tiền tệ, DOM helper, hash, **Single Source of Truth** cho `localStorage`).
     - `src/services/` — Tích hợp hạ tầng ngoài (Firebase App/Auth/Firestore, Google Calendar/Tasks, AI Logic, Notifications). **Cấm đặt code DOM trong `services/`.**
     - `src/features/<domain>/` — Nghiệp vụ độc lập (`tasks/`, `habits/`, `social/`, `finance/`, `report/`, `shell/`).

2. **CẤM bridge, wrapper, re-export hoặc file trung gian chỉ để chuyển tiếp.**
   - Kể cả khi tách file hoặc đổi tên module: phải cập nhật **tất cả caller** trỏ thẳng về module sở hữu mới.
   - Không giữ file cũ kiểu `export * from './new-file.js'` hay hàm bọc 1 dòng chỉ để gọi lại hàm cũ.

3. **CẤM import chéo giữa các tính năng (Zero Cross-Feature Imports).**
   - Ví dụ: `finance/` KHÔNG ĐƯỢC import từ `tasks/`, `social/` hay `habits/` (và ngược lại).
   - Logic hoặc dữ liệu thực sự dùng chung bắt buộc đặt ở `src/shared/` hoặc `src/services/` để mọi màn hình/app gọi trực tiếp.
   - Điều phối chuyển tab hoặc gắn widget giữa các màn hình chỉ đi qua `src/features/shell/` bằng callback.

4. **Lazy Loading đúng tuyến (Code Splitting).**
   - Mỗi tab/route chỉ tải và xử lý đúng phần cần dùng bằng dynamic `import()` (ví dụ: chỉ tải `finance-view.js` khi bấm tab Thu chi, `social-view.js` khi bấm Bài đăng, `task-duplicate.js` khi bấm Nhân bản, `task-pip.js` khi bấm Ghim nổi, `receipt-ai.js` khi bấm Quét ảnh).
   - Không giữ `window.fetch` monkey-patch hay mock API giả khi app chạy local-first — gọi trực tiếp store/service.

---

## 2. Hiệu suất, Trạng thái & Trải nghiệm (Zero Waste)

1. **Cấm thêm cache hoặc snapshot trùng.**
   - Chỉ có một nguồn sự thật (`src/shared/storage.js`). Không lưu bản sao song song dễ lệch state.
2. **Cấm render lại phần không liên quan và cấm polling thừa.**
   - Không chạy `setInterval` mỗi 10–15 giây để `fetch`/`JSON.stringify` lại toàn bộ dữ liệu (gây tốn RAM/CPU và giật UI).
   - Chỉ cập nhật theo sự kiện thực: thay đổi cục bộ (`onLocalMutation`), `onSnapshot` từ cloud, sự kiện `storage` giữa các tab, hoặc khi bước sang ngày mới.
3. **Chống giật giao diện (Layout Shift).**
   - Giữ thanh cuộn ổn định (`overflow-y: scroll; scrollbar-gutter: stable`).
   - Khi chuyển tab, dùng `window.scrollTo(0, 0)` thay vì `scrollIntoView` trên phần tử con gây nhảy trang.
4. **Hệ thống Icon chuẩn (100% Hình vẽ SVG có màu — Zero Emoji/Bitmap).**
   - Toàn bộ icon nút bấm, tab, trạng thái và thành viên phải dùng hình vẽ **SVG có màu (Duotone SVG)** đặt tập trung tại `src/shared/ui-icons.js` và `src/shared/member-icons.js`.
   - Tuyệt đối không dùng emoji Unicode hay ảnh PNG/bitmap làm icon giao diện. Khi chỉnh sửa chế độ Tối (Dark Mode), không thay đổi bảng màu Chế độ Sáng (Light Mode) đã đạt chuẩn.

---

## 3. Toàn vẹn Dữ liệu & Đồng bộ Cloud (CRITICAL RULES)

Mọi thay đổi liên quan đến Firestore / Sync phải tuân thủ 6 quy tắc sống còn sau:

1. **`[CRITICAL RULE]` Không bao giờ gọi `setDoc` vô điều kiện bên trong `onSnapshot`.**
   - Vi phạm sẽ tạo vòng lặp vô tận `onSnapshot -> setDoc -> onSnapshot` gây **Chrome Out of Memory (Aw, Snap!)**.
   - Bỏ qua snapshot cục bộ chưa ghi xong bằng `if (snap.metadata?.hasPendingWrites) return`.
   - Nếu cần đồng bộ lần đầu khi nối sổ chung, chỉ cho phép đẩy tối đa **1 lần** (`hasPushedFamilyOnConnect`).
2. **`[CRITICAL RULE]` Gộp dữ liệu theo chuẩn CRDT LWW + Tombstone.**
   - Hợp nhất từng bản ghi theo `id` (độ phức tạp $O(N)$ dùng `Map`), chọn bản có `updatedAt`/`modified` mới hơn.
   - Bản ghi đã xóa phải lưu vào `deletedIds` (tombstone) để không bị "sống lại" khi đồng bộ từ máy khác.
3. **`[CRITICAL RULE]` Làm sạch dữ liệu trước khi ghi Firestore (`cleanForFirestore`).**
   - Firestore từ chối giá trị `undefined`. Luôn loại bỏ `undefined` trước `setDoc`.
   - Chỉ cập nhật chữ ký so sánh (`lastUserSig`, `lastFamilySig` bằng hash FNV-1a) **SAU KHI** `setDoc` thành công (`.then(...)`).
4. **`[CRITICAL RULE]` Chống treo mạng qua Antivirus (Bitdefender / Firewall).**
   - Khởi tạo Firestore với `initializeFirestore(app, { experimentalForceLongPolling: true })` để không bị treo kết nối WebChannel.
5. **`[CRITICAL RULE]` Không làm mất dữ liệu khi đóng tab nhanh.**
   - Bắt sự kiện `visibilitychange` (khi `hidden`) để đẩy ngay thay đổi đang debounce lên cloud.
   - Coalesce các lần ghi đồng thời (`isPushing` + `pendingPushSnapshot`) để không bỏ sót thay đổi cuối.
6. **`[CRITICAL RULE]` Giữ tương thích ngược 100% khóa lưu trữ & đường dẫn cloud.**
   - Không tự ý đổi tên key `localStorage` (`dino.tasks.v1`, `dino.habits.v1`, `dino.social.v1`, `dino.finance.v1`, `dino.family.id.v1`, `dino.finance.payer.v1`, `dino.notify.prefs.v1`, `dino.theme.v1`) hay đường dẫn Firestore (`users/{uid}/dino/state`, `shared_finance/{familyId}`) khi chưa có kế hoạch di trú.

---

## 4. Quy tắc Firebase AI Logic (Quét ảnh hóa đơn)

1. **Model chuẩn đã kiểm chứng:** Dùng `gemini-3.5-flash-lite` với `{ responseMimeType: 'application/json', temperature: 0.1 }`.
   - Không truyền `thinkingConfig` vào bản `flash-lite` (gây lỗi `400 INVALID_ARGUMENT`).
   - Không dùng các model đã ngừng hỗ trợ cho dự án mới (`gemini-2.0-flash`, `gemini-2.5-flash` dễ trả `404`).
2. **Lỗi `401 App Check token is invalid`:** Kiểm tra Firebase Console → **App Check → APIs → Firebase AI Logic** phải ở chế độ **Monitoring (Unenforced)** nếu chưa tích hợp reCAPTCHA Enterprise.
3. **Chống trùng 2 lớp & Tự học:**
   - So trùng ngày + số tiền ±2 ngày + từ khóa diễn giải trước khi ghi sổ.
   - Khi người dùng sửa phân loại một giao dịch, lưu quy tắc chuẩn hóa tên cửa hàng/người bán vào `finance.rules` để lần quét sau tự xếp đúng 100%.

---

## 5. Quy trình Tài liệu Nghiệp vụ Sống (Living SRS)

1. Mỗi mảng nghiệp vụ có một file SRS riêng trong `docs/srs/`:
   - `00-ARCHITECTURE-AND-DATA.md` (Kiến trúc tổng thể & Schema dữ liệu)
   - `01-TASKS-AND-CALENDAR.md` (Công việc, Ma trận, Kế hoạch tuần, Lịch & Nhân bản)
   - `02-HABITS.md` (Thói quen)
   - `03-SOCIAL-CONTENT.md` (Lịch đăng bài)
   - `04-FINANCE-AND-RECEIPT-AI.md` (Sổ thu chi, Quỹ, Sổ chung & AI Quét hóa đơn)
   - `05-SYNC-NOTIFY-SHELL.md` (Đồng bộ, Thông báo, Dark Mode & Ghim nổi)
2. **Khi người dùng yêu cầu thay đổi nghiệp vụ:**
   - Cập nhật **đúng mục** trong file SRS tương ứng trước hoặc cùng lúc với code.
   - Mọi quy tắc bất biến hoặc có rủi ro dữ liệu bắt buộc gắn nhãn **`[CRITICAL RULE]`**.

---

## 6. Checklist Nghiệm thu & Dọn sạch Đường cũ (Trước khi báo Xong)

Trước khi kết thúc bất kỳ đợt sửa/refactor nào, bắt buộc kiểm đủ 6 mục:

- [ ] **Rà caller & import:** Không còn import chéo giữa `src/features/*`, không còn file bridge/wrapper/re-export.
- [ ] **Gỡ đường cũ:** Đã xóa toàn bộ file, route, cấu hình đã được thay thế. Nếu còn client phụ thuộc, ghi rõ **điều kiện gỡ** vào mục việc còn mở trong SRS.
- [ ] **Kiểm build & chunk:** Chạy `npm run build` sạch lỗi, xác nhận Vite tách chunk lazy-load thực sự cho các tab phụ.
- [ ] **Kiểm bảo mật bản chia sẻ:** Nếu xuất bản template/ZIP cho học viên, xác nhận **0** lộ email cá nhân, `firebaseConfig` thật, hay project ID riêng.
- [ ] **Kiểm preview & runtime:** Mở chạy thực tế (local preview hoặc bản deploy) để kiểm tra không lỗi console, không vỡ layout, không mất dữ liệu cũ.
- [ ] **Báo cáo ngắn gọn:** Nêu rõ những gì đã đổi, chỉ số trước/sau (số file, dòng lớn nhất, kích thước gói khởi đầu vs lazy chunk) và các mục còn mở (nếu có).
