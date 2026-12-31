# SRS-00: Kiến Trúc Tổng Thể, Hợp Đồng Dữ Liệu & Quản Trị Rủi Ro

- **Phiên bản:** 2.0 (2026-12-28)
- **Phạm vi:** Toàn bộ ứng dụng **Dino Thư ký** (`D:\Dino\Thu-ky\Antigravity`).

## 1. Kiến trúc phân tầng & Ranh giới phụ thuộc
- **`src/shared/` (Tầng trung lập):** Chỉ chứa hàm thuần, helper DOM, ngày giờ VN (+7), chuẩn hóa tiếng Việt, hash FNV-1a, storage & event bus, giọng nói Web Speech. **CẤM** import từ `src/features/` hoặc `src/services/`.
- **`src/services/` (Tầng dịch vụ hạ tầng):** Firebase App/Auth/Sync, Gemini AI Receipt Scanner, Google Calendar/Tasks API, Thông báo. Mỗi tệp sở hữu 1 dịch vụ duy nhất.
- **`src/features/` (Tầng nghiệp vụ):** `tasks/`, `habits/`, `social/`, `finance/`, `report/`, `shell/`.

## 2. Quy tắc kiến trúc bắt buộc
- **`BR-ARCH-01 [CRITICAL RULE]` — Nguyên tắc SRP:** Mỗi tệp và mỗi hàm chỉ đảm nhận 1 trách nhiệm rõ ràng. Không tạo God-file > 500 dòng trộn nhiều miền nghiệp vụ.
- **`BR-ARCH-02 [CRITICAL RULE]` — Cấm bridge / wrapper / re-export:** Khi tách hoặc di chuyển tệp, mọi caller phải import trực tiếp từ tệp chủ sở hữu mới. Cấm tạo file trung gian hoặc barrel `index.js` chỉ để chuyển tiếp.
- **`BR-ARCH-03 [CRITICAL RULE]` — Cấm import chéo giữa các tính năng:** `tasks`, `habits`, `social`, `finance`, `report` không được import lẫn nhau. Dữ liệu đọc chéo (như Dashboard Tổng kết) phải đọc qua `src/shared/storage.js`.
- **`BR-ARCH-04 [CRITICAL RULE]` — Tải lười (Lazy Loading) theo route/tab:** `social`, `finance`, `report`, `task-pip` được tải động bằng `import()` khi người dùng mở tab/tính năng tương ứng. Không tải code chưa dùng lúc khởi động trang *Hôm nay*.
- **`BR-ARCH-05 [CRITICAL RULE]` — Không giữ cache/snapshot trùng & không render thừa:** Chỉ có 1 nguồn sự thật tại `src/shared/storage.js`. Lọc/tìm kiếm chỉ vẽ lại đúng danh sách kết quả (`DocumentFragment`), không rebuild toàn trang và không làm mất focus ô nhập.
- **`BR-ARCH-06 [CRITICAL RULE]` — Gỡ đường cũ dứt điểm:** Sau khi chuyển đổi caller và xác minh build + runtime, xóa tệp cũ ngay (không để code chết lưu hành).

## 3. Hợp đồng lưu trữ (Tương thích ngược 100%)
- **LocalStorage keys (CẤM đổi tên khóa để bảo toàn dữ liệu hiện hữu):**
  - `dino.tasks.v1` — Mảng công việc (`Task[]`)
  - `dino.habits.v1` — `{ version: number, items: Habit[] }`
  - `dino.social.v1` — `{ channels: Channel[], posts: Post[] }`
  - `dino.finance.v1` — `{ wallets, items, plans, openings, rules, deletedIds, funds }`
  - `dino.family.id.v1` — Mã sổ thu chi gia đình (`string`)
  - `dino.finance.payer.v1` — Vai trò mặc định (`'Mẹ chi' | 'Ba chi'`)
  - `dino.notify.prefs.v1` / `dino.notify.sent.v1` — Cài đặt & nhật ký thông báo theo ngày
  - `dino.theme.v1` — `'light' | 'dark'`
- **Cloud Firestore paths:**
  - Cá nhân: `users/{uid}/dino/state` *(riêng tư tuyệt đối: `request.auth.uid == uid`)*
  - Sổ thu chi chung: `shared_finance/{familyId}` *(chia sẻ theo mã bí mật giữa người đã đăng nhập)*

## 4. Nhật ký thay đổi SRS
- `2026-12-28`: Khởi tạo chuẩn kiến trúc v2.0 (tách khỏi God-file `dino-app.js` 2.224 dòng & `finance-ui.js` 1.561 dòng).
