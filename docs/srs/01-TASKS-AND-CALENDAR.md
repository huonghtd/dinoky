# SRS-01: Công Việc, Ma Trận Ưu Tiên, Kế Hoạch Tuần & Đồng Bộ Google

- **Chủ sở hữu module:** `src/features/tasks/*`, `src/services/google-calendar.js`
- **Nguồn dữ liệu:** `dino.tasks.v1` (local) ↔ `users/{uid}/dino/state.tasks` (Firestore) ↔ Google Calendar API v3 & Google Tasks API v1.

## 1. Quy tắc nghiệp vụ
- **`BR-TASK-01 [CRITICAL RULE]` — Phân luồng Google Calendar vs Google Tasks:**
  - Việc có giờ (`time !== ''`) hoặc lịch sinh nhật hằng năm → đồng bộ sang **Google Calendar API v3**.
  - Việc không đặt giờ (`time === ''`) → đồng bộ sang **Google Tasks API v1**.
- **`BR-TASK-02 [CRITICAL RULE]` — Giữ toàn vẹn dữ liệu khi đồng bộ 2 chiều:**
  - Kéo toàn bộ các Task Lists (phân trang `nextPageToken`) và sự kiện Calendar trong cửa sổ **60 ngày quá khứ → 180 ngày tương lai**.
  - Trích xuất metadata từ mô tả (`P1/P2/P3`, nhóm, checklist `GHI CHÚ`, `NHẬT KÝ TIẾN ĐỘ`) để tương thích chéo với Codex/Google.
  - Hợp nhất giữa các thiết bị bằng thuật toán **Last-Write-Wins (LWW)** theo `id` và `modified` ($O(N)$ dùng `Map`).
- **`BR-TASK-03` — Ma trận ưu tiên Eisenhower & Tìm kiếm nhanh:**
  - 4 ô: *Làm ngay* (0), *Lên kế hoạch* (1), *Giao bớt* (2), *Để sau* (3).
  - Ô tìm kiếm nhanh trên tiêu đề Ma trận ưu tiên hỗ trợ **không phân biệt dấu tiếng Việt**, tìm theo tiêu đề + nhóm + ghi chú, chỉ vẽ lại lưới 4 ô (không mất focus), tự mở rộng toàn bộ kết quả khớp khi có từ khóa.
- **`BR-TASK-04 [CRITICAL RULE]` — Nhân bản / Lặp lại & Chép tuần:**
  - Mỗi bản sao sinh ra có `id` UUID mới, `done: false`, reset toàn bộ checkbox checklist (`[x]`/`☑` → `[ ]`/`☐`), gỡ bỏ `gcalId`/`gtaskId`/`frogDay`/`frogAt`/`history` để tránh ghi đè sự kiện gốc.
  - Hỗ trợ 3 chế độ: *Nhanh 1 chạm* (+1 ngày / +7 ngày / +1 tháng), *Lặp tuần cố định* (chọn thứ T2–CN, 1–24 tuần, tùy chọn đánh số `Buổi i/N`), *Chọn nhiều ngày tự do* trên lịch tháng mini.
  - *Chép tuần* cho phép tick chọn việc trong tuần đang xem để nhân bản sang 1–4 tuần tới.
  - Ghi lô nguyên tử (tối đa 45 việc/lần) và chỉ kích hoạt 1 lần đồng bộ đám mây.
- **`BR-TASK-05` — Không polling nền gây tốn máy:**
  - Không dùng `setInterval` gọi lại `fetch('/tasks')` mỗi 15s. Chỉ kiểm tra đổi ngày mới mỗi 60s khi tab đang hiển thị.
- **`BR-TASK-06` — Bộ chọn tìm kiếm cho Việc làm trước hôm nay (Eat the Frog):**
  - Cho phép nhập văn bản tìm kiếm không dấu để lọc theo 2 nhóm: **(1) Hôm nay & sẵn sàng làm** (`!day || day <= today`) và **(2) Chưa xong trong tuần này** (`today < day <= Chủ nhật tuần hiện tại`).
  - Khi gõ từ khóa mà không có việc khớp, hiển thị nút **`＋ Thêm "…" làm việc ưu tiên`** để tạo ngay việc `P1` (`star: true`, `quad: 0`, `day: today`) và ghim thẳng vào Việc làm trước hôm nay.

## 2. Tiêu chí nghiệm thu
- Thêm/sửa/xóa/tick việc bằng gõ chữ hoặc micro tiếng Việt hoạt động không lỗi.
- Kéo-thả hoặc chạm `⠿` chuyển việc mượt, không làm giựt cuộn trang.
- Nhân bản nhanh, lặp tuần, chọn ngày tự do và chép tuần tạo đúng số bản sao và đồng bộ lên Firebase/Google.
