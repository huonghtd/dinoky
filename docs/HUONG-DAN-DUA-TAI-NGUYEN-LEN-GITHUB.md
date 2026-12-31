# HƯỚNG DẪN ĐƯA MÃ NGUỒN & TÀI NGUYÊN LÊN GITHUB ĐỂ CHIA SẺ / FORK
**Quy trình chuẩn an toàn (không lộ khóa cá nhân) · Có ảnh chụp màn hình từng bước · Dành cho người mới & học viên**

---

## 1. Chuẩn bị trước khi đưa lên GitHub (Rất quan trọng!)

Trước khi công khai mã nguồn lên GitHub (chế độ **Public**), luôn kiểm tra 3 nguyên tắc bảo mật sau:
1. **Không đưa khóa bí mật / thông tin cá nhân lên GitHub:**
   - Gỡ bỏ `firebaseConfig` thật (đặt về `null`), email cá nhân, Project ID riêng.
   - Đảm bảo có file **`.gitignore`** để tự động loại trừ các thư mục nặng và file mật:
     ```text
     node_modules/
     dist/
     dist-web/
     .firebase/
     .env
     .env.local
     ```
2. **Tạo sẵn file `README.md` ở thư mục gốc:**
   - GitHub sẽ tự động hiển thị nội dung `README.md` ngay ở mặt tiền kho lưu trữ (nên có logo/ảnh minh họa, tóm tắt tính năng và 3 bước cài đặt nhanh).
3. **Đóng gói sẵn thư mục tài liệu (`docs/`) và bộ quy tắc (`skills/`):**
   - Để người nhận chỉ cần tải 1 nơi duy nhất là có đủ mã nguồn + hướng dẫn PDF + Prompt + Skill.

---

## 2. Bước 1 — Tạo kho lưu trữ (Repository) mới trên GitHub

1. Đăng nhập tài khoản GitHub của bạn rồi truy cập https://github.com/new (hoặc bấm dấu **`+`** góc trên phải → **New repository**).
2. Điền đúng 4 mục sau:
   - **Repository name:** đặt tên ngắn gọn, không dấu, dễ nhớ (ví dụ: `dinoky`).
   - **Description:** mô tả ngắn 1–2 dòng về sản phẩm của bạn.
   - **Choose visibility:** chọn **`Public`** *(để học viên/cộng đồng tải về hoặc bấm Fork được ngay)*.
   - **Add README:** gạt sang **`Off`** *(vì bạn đã có sẵn file `README.md` trong thư mục máy tính — để `Off` sẽ tránh xung đột lúc đẩy lên)*.
3. Giữ nguyên các mục còn lại (`No .gitignore`, `No license`) rồi bấm nút xanh **`Create repository`**.

---

## 3. Bước 2 — Màn hình kho trống & Chọn cách đẩy tài nguyên lên

Sau khi bấm *Create repository*, GitHub sẽ mở trang **Quick setup** của kho trống (ví dụ `https://github.com/huonghtd/dinoky`). Bạn có **2 cách** để đưa mã nguồn lên:

### Cách A — Đẩy bằng dòng lệnh Git *(Khuyên dùng khi dự án có nhiều thư mục con)*

Mở Terminal (PowerShell / VS Code / Antigravity) tại thư mục dự án sạch của bạn và chạy lần lượt:

```powershell
# 1. Khởi tạo Git và đóng gói lần đầu (commit)
git init
git add .
git commit -m "Release v1.0"
git branch -M main

# 2. Gắn địa chỉ kho GitHub vừa tạo
git remote add origin https://github.com/<TEN-GITHUB>/<TEN-KHO>.git

# 3. Đăng nhập GitHub CLI nếu chưa đăng nhập đúng tài khoản (chỉ làm 1 lần)
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git

# 4. Đẩy toàn bộ mã nguồn lên GitHub
git push -u origin main
```

> **Mẹo khi chạy `gh auth login --web`:** Terminal sẽ hiện một mã 8 ký tự (VD: `8416-A4B7`). Bạn chỉ cần mở https://github.com/login/device trên trình duyệt đang đăng nhập GitHub, dán mã đó rồi bấm **Authorize** — không cần gõ mật khẩu hay tạo token thủ công.

### Cách B — Kéo thả trực tiếp trên web *(Nhanh, không cần gõ lệnh — hợp với dự án dưới 100 file)*

1. Trên trang kho trống, bấm dòng chữ xanh **`uploading an existing file`**.
2. Mở thư mục dự án trên máy tính → nhấn **`Ctrl + A`** chọn toàn bộ file/thư mục → **kéo thả** vào khung upload.
3. Chờ tải xong → kéo xuống dưới cùng bấm nút xanh **`Commit changes`**.

---

## 4. Bước 3 — Kiểm tra kết quả kho đã xuất bản

Tải lại trang `https://github.com/<TEN-GITHUB>/<TEN-KHO>` (ví dụ: https://github.com/huonghtd/dinoky):
- Kiểm tra đủ các thư mục (`src/`, `public/`, `docs/`, `skills/`), không có `node_modules/`.
- Kiểm tra mặt tiền `README.md` hiển thị đầy đủ hình ảnh, bảng tính năng và hướng dẫn cài đặt.

---

## 5. Bước 4 — Cách người nhận / học viên tải về hoặc Fork ngay

Chỉ cần gửi 1 đường link duy nhất **`https://github.com/<TEN-GITHUB>/<TEN-KHO>`**:
- **Cách 1 (Không cần tài khoản GitHub — dễ nhất):** Bấm nút xanh **`<> Code`** → chọn **`Download ZIP`** → giải nén trên máy tính rồi mở bằng Antigravity / Codex / Claude.
- **Cách 2 (Có tài khoản GitHub):** Bấm nút **`Fork`** ở góc trên phải để sao chép toàn bộ kho sang tài khoản GitHub riêng của mình.
- **Cách 3 (Dùng dòng lệnh):** Copy link HTTPS trong nút **`<> Code`** và chạy `git clone <link>`.

---

## 6. Cách cập nhật phiên bản mới về sau (Chỉ 3 lệnh)

Mỗi khi bạn nâng cấp thêm tính năng mới và muốn cập nhật lên GitHub, chỉ cần mở Terminal tại đúng thư mục đó và chạy:

```powershell
git add .
git commit -m "Cap nhat tinh nang moi"
git push
```

Mọi thay đổi sẽ tự động lên GitHub trong vài giây!
