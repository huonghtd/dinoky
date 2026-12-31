# 🦖 Dinoky — Trợ lý cá nhân & Đa sổ thu chi gia đình (v2.4)

<p align="center">
  <img src="./public/og-dino.png" alt="Dino Thư ký" width="140">
</p>

<p align="center">
  <strong>Web App siêu nhẹ · Không tốn phí máy chủ ($0) · Kiến trúc 3 tầng chuẩn Senior (SRP + Lazy Loading)</strong><br>
  Chạy mượt trên <strong>Antigravity · OpenAI Codex · Claude Code · Google AI Studio · Firebase Hosting · PWA iPhone/Android &amp; Windows</strong>
</p>

---

## ✨ Tính năng nổi bật

| Mảng nghiệp vụ | Tính năng chính |
| :--- | :--- |
| **🏠 Hôm nay** | Nhập việc bằng **giọng nói tiếng Việt / gõ tự nhiên** (tự nhận ngày, giờ, mức ưu tiên `P1–P3`, nhắc trước, sinh nhật hằng năm) · **Việc làm trước (*Eat the Frog*)** có ô tìm nhanh & thêm việc ưu tiên `P1` · **Thói quen (*Habit Tracker*)** · **Ma trận Eisenhower 4 ô** (tìm kiếm không dấu) · **Kế hoạch tuần** kéo-thả + **Nhân bản / Lặp tuần / Chép tuần** · **Âm lịch Việt Nam** |
| **📣 Bài đăng** | Nhập nhanh bằng giọng nói/gõ tự nhiên (tự nhận Kênh, Ngày giờ, Trạng thái, Link) · Quản lý đa kênh mạng xã hội (tự thêm/sửa/xóa kênh) |
| **💳 Thu chi gia đình** | Chọn kỳ **Tháng / Quý / Năm** kiểu Windows 11 · Quản lý Quỹ & thanh trạng thái màu · **Quét nhiều ảnh hóa đơn cùng lúc bằng AI** (Firebase AI Logic `gemini-3.5-flash-lite` miễn phí **$0**, chống trùng 2 lớp, tự học phân loại) · **Sổ thu chi chung vợ & chồng** qua mã bí mật (giữ riêng tư tuyệt đối cho Công việc, Thói quen, Bài đăng) |
| **📊 Tổng kết & Tiện ích** | Dashboard 4 mảng · **Chế độ Sáng / Tối** chuẩn tương phản WCAG · **Bộ icon SVG màu (Duotone)** · Đồng bộ **Firebase CRDT** tức thì + **Google Calendar & Tasks** 2 chiều · Thông báo nhắc nhở · Ghim nổi mini (PiP) · Cài App PWA trên iPhone, Android, Windows |

---

## 🚀 Cài đặt & Chạy trong 3 bước

### Bước 1 — Tải mã nguồn về máy
- Bấm nút xanh **`<> Code` → `Download ZIP`** (hoặc bấm **Fork** về GitHub riêng của bạn), sau đó giải nén.
- Hoặc chạy lệnh:
  ```bash
  git clone https://github.com/huonghtd/dinoky.git
  cd dinoky
  npm install
  npm run dev
  ```

### Bước 2 — Gắn Firebase miễn phí ($0/tháng) để đồng bộ & quét hóa đơn AI
1. Tạo dự án miễn phí (Spark Plan) tại https://console.firebase.google.com/
2. Bật **Authentication (Google)**, **Cloud Firestore** (`asia-southeast1`) và **AI Logic (Gemini Developer API)**.
   > ⚠️ **Lưu ý quan trọng:** Vào **App Check → APIs → Firebase AI Logic** → chuyển sang **Monitoring (Unenforced)** để không gặp lỗi `401` khi quét ảnh hóa đơn.
3. Mở file `src/services/firebase-app.js` và dán khối `firebaseConfig` của bạn vào `DEFAULT_FIREBASE_CONFIG`.
4. Đổi Project ID trong `.firebaserc` thành Project ID của bạn.

### Bước 3 — Đưa lên mạng bằng Firebase Hosting ($0)
```bash
npm run build
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```
Mở đường link `https://<project-id>.web.app` trên **Safari (iPhone)** hoặc **Chrome (Android / Windows)** để cài thành App độc lập.

---

## 📚 Tài liệu hướng dẫn, Prompt & Skill đi kèm

- 📖 **Hướng dẫn xây dựng Dinoky (PDF có ảnh chụp màn hình):** [`docs/Huong-dan-va-Prompt-Dinoky-v2.4.pdf`](./docs/Huong-dan-va-Prompt-Dinoky-v2.4.pdf) | [`docs/HUONG-DAN-TAO-THU-KY-DINO-TOAN-TAP.md`](./docs/HUONG-DAN-TAO-THU-KY-DINO-TOAN-TAP.md)
- 🌐 **Hướng dẫn đưa tài nguyên lên GitHub (PDF có ảnh chụp):** [`docs/Huong-dan-Dua-Tai-Nguyen-Len-GitHub.pdf`](./docs/Huong-dan-Dua-Tai-Nguyen-Len-GitHub.pdf)
- 💬 **Bộ Prompt copy-dán cho Antigravity / Codex / Claude / AI Studio:** [`docs/BO-PROMPT-DA-NEN-TANG.md`](./docs/BO-PROMPT-DA-NEN-TANG.md)
- 🛡️ **Skill quy định kỹ thuật chuẩn Senior (để nâng cấp không tái lỗi):** [`skills/dino-engineering-standards/SKILL.md`](./skills/dino-engineering-standards/SKILL.md)
- 📋 **Tài liệu đặc tả nghiệp vụ sống (Living SRS):** thư mục [`docs/srs/`](./docs/srs/)
