# SRS-03: Quản Lý Bài Đăng Mạng Xã Hội

- **Chủ sở hữu module:** `src/features/social/*`
- **Nguồn dữ liệu:** `dino.social.v1` (`{ channels, posts }`) ↔ `users/{uid}/dino/state.social`.

## 1. Quy tắc nghiệp vụ
- **`BR-SOC-01` — Quản lý kênh động:**
  - Mặc định có 3 kênh (*Facebook cá nhân*, *Fanpage*, *YouTube*); người dùng được thêm/sửa/xóa kênh tự do (phải giữ lại tối thiểu 1 kênh). Xóa kênh không làm mất bài viết đã lưu.
- **`BR-SOC-02` — 4 trạng thái chuẩn:** `idea` (Ý tưởng), `draft` (Đang viết), `scheduled` (Chờ đăng), `published` (Đã đăng).
- **`BR-SOC-03 [CRITICAL RULE]` — Nhập nhanh bằng chữ hoặc giọng nói tiếng Việt (`vi-VN`):**
  - Tự động tách: URL (`link`), Ghi chú sau `nội dung:`/`ghi chú:`/`|`/`\n` (`content`), Kênh (ưu tiên khớp tên kênh dài nhất trước, sau đó đến biệt danh), Trạng thái, Ngày & Giờ tiếng Việt tự nhiên.
  - Nếu không nói rõ trạng thái: có ngày tương lai hoặc giờ đăng → mặc định `scheduled`; ngược lại → `idea`.
  - Hiển thị thanh xem trước nhãn nhận diện theo thời gian thực + nút `✎ Sửa chi tiết`.
- **`BR-SOC-04 [CRITICAL RULE]` — Đồng bộ toàn vẹn:**
  - Hợp nhất kênh và bài đăng theo `id` (Last-Write-Wins theo `updatedAt`, $O(N)$ dùng `Map`).
  - Luôn giữ riêng tư trong `users/{uid}`, không chia sẻ sang `shared_finance`.

## 2. Tiêu chí nghiệm thu
- Tab Bài đăng được lazy-load khi người dùng bấm vào; giao diện tối giản; nhập giọng nói và lọc theo kênh/trạng thái/từ khóa hoạt động mượt.
