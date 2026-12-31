# SRS-02: Theo Dõi Thói Quen (Habit Tracker)

- **Chủ sở hữu module:** `src/features/habits/*`
- **Nguồn dữ liệu:** `dino.habits.v1` (`{ version, items }`) ↔ `users/{uid}/dino/state.habits`.

## 1. Quy tắc nghiệp vụ
- **`BR-HABIT-01 [CRITICAL RULE]` — Quy tắc lịch & Tạm nghỉ:**
  - Một thói quen đến hạn vào ngày `d` khi: `d >= start`, không nằm trong khoảng tạm nghỉ `breaks`, và khớp các thứ cố định `days` (hoặc mục tiêu linh hoạt `weekly` buổi/tuần).
  - Không cho phép ghi nhận ngày vượt quá ngày hiện tại (`d <= today`).
- **`BR-HABIT-02` — Quản lý phiên bản (Optimistic Versioning):**
  - Mỗi thao tác ghi tăng `version += 1`. Khi đồng bộ 2 chiều, ưu tiên bản có `version` cao hơn để không ghi đè mất lượt tick mới nhất.
- **`BR-HABIT-03` — Tính chuỗi ngày duy trì (Streak):**
  - Tính số ngày liên tiếp đạt `log[d] >= goal` tính ngược từ hôm nay (nếu hôm nay chưa tick thì tính liên tiếp từ hôm qua) để hiển thị trên Dashboard Tổng kết.
- **`BR-HABIT-04` — Hiển thị đa vị trí không coupling:**
  - Hỗ trợ 3 slot hiển thị độc lập: `quick` (thanh Hôm nay), `week` (lưới 7 ngày trong Kế hoạch tuần), `month` (lịch tháng trong Tổng kết).

## 2. Tiêu chí nghiệm thu
- Thêm/sửa/tạm nghỉ/tiếp tục và tick thói quen cập nhật ngay cả 3 slot và đồng bộ Firestore.
