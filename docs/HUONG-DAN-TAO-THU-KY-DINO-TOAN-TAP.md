# HƯỚNG DẪN XÂY DỰNG TRỢ LÝ CÁ NHÂN DINOKY TOÀN TẬP (v2.4)
**Kiến trúc 3 tầng chuẩn Senior (SRP + Lazy Loading) · Đa sổ thu chi cá nhân & gia đình · Icon SVG màu · Dark Mode WCAG · Quét nhiều ảnh hóa đơn AI \$0 · Cài App iPhone/Android & Windows**

---

## 1. Giới thiệu & Những tính năng mới nhất trên Dinoky v2.4

**Dinoky** là ứng dụng web trợ lý cá nhân tối giản, siêu nhẹ (HTML/CSS/JavaScript thuần + Vite Code Splitting, **\$0 chi phí máy chủ**) tích hợp trọn bộ 4 mảng cuộc sống & công việc:
- **Hôm nay:** Nhập việc bằng gõ chữ hoặc giọng nói tiếng Việt (Rule-based NLP tiếng Việt chạy tức thì, ngoại tuyến), **Việc làm trước (*Eat the Frog*) có ô gõ tìm việc hôm nay/trong tuần + thêm nhanh làm việc ưu tiên `P1`**, Thói quen hằng ngày (*Habit Tracker*), Ma trận ưu tiên Eisenhower 4 ô (có **ô tìm kiếm nhanh không dấu**), Kế hoạch tuần kéo-thả tối giản, **Nhân bản / Lặp lại nhiệm vụ (nút Nhân bản 1 chạm, lặp cố định theo thứ & số tuần, chọn nhiều ngày tự do)** + **nút Chép tuần** sang 1–4 tuần tới, và Lịch tháng có Âm lịch Việt Nam.
- **Bài đăng:** **Khung nhập nhanh bằng giọng nói tiếng Việt / gõ tự nhiên** (tự nhận Kênh, Ngày giờ, Trạng thái, Link & Ghi chú) + quản lý lịch đăng bài đa kênh mạng xã hội (tự thêm/sửa/xóa kênh).
- **Thu chi Đa sổ (Cá nhân + nhiều Sổ chung):**
  - **Tách kho dữ liệu độc lập:** Dùng song song **Sổ cá nhân** (riêng tư tuyệt đối) và **1 hoặc nhiều Sổ chung** (gia đình, nhóm du lịch, lớp học...), chuyển sổ 1 chạm và gắn **Mặc định** cho sổ hay dùng nhất.
  - Bộ chọn kỳ chuyên nghiệp kiểu Windows 11 (**Tháng / Quý / Năm**), ô tìm kiếm có nút `✕` xóa nhanh, **icon SVG thành viên không khung nền** (tự ẩn khi lọc riêng 1 người).
  - Quản lý Quỹ & Hạng mục chi tiêu với **thanh trạng thái màu mỏng** dưới 3 cột số (xanh < 80%, vàng 80–99%, đỏ ≥ 100%) và định dạng số tiền phân tách nhóm 3 chữ số.
  - **Quét nhiều ảnh hóa đơn cùng lúc bằng AI** (Firebase AI Logic `gemini-3.5-flash-lite` miễn phí **\$0**), chống trùng 2 lớp, **tự học thông minh**, và cho phép **chọn sổ đích riêng cho từng hóa đơn** ngay khi quét / thêm / sửa (tự chuyển sổ nguyên tử không trùng).
- **Tổng kết:** **Bảng điều khiển (Dashboard) 4 mảng** (% Hoàn thành công việc tuần · Chuỗi ngày Thói quen · Thu/Chi tháng · Số bài đã đăng).
- **Đồng bộ & Tiện ích:** Toàn bộ icon giao diện vẽ bằng **hình vẽ SVG có màu (Duotone SVG)** đồng nhất trên mọi thiết bị (không dùng emoji hay ảnh bitmap), **Chế độ Tối chuẩn tương phản WCAG** (không lóa), Firebase Auth + Firestore CRDT LWW tức thì (chống trùng, vượt tường lửa/Antivirus qua LongPolling), đồng bộ 2 chiều Google Calendar & Google Tasks, nút **Đồng bộ tất cả** 1 chạm, Thông báo nhắc nhở, Ghim nổi mini (PiP), ảnh chia sẻ Zalo/iMessage cân đối (`og-dino.png`) và Cài thành App trên iPhone, Android, Windows.

### So sánh 4 cách tạo & chạy Dino

| Nền tảng | Chi phí | Đăng nhập Google & Đồng bộ Cloud | Cài App iPhone/Android (PWA) | Phù hợp với ai? |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity + Firebase Hosting** *(Khuyên dùng)* | **\$0** | Mượt 100% (tên miền `.web.app` chính chủ) | Rất đẹp, ẩn thanh trình duyệt, không dính logo nền tảng khác | Người muốn bản hoàn chỉnh, tải nhanh nhờ Code Splitting để dùng lâu dài |
| **OpenAI Codex Site** (`*.chatgpt.site`) | Gói ChatGPT | Tốt (cần thêm tên miền `.chatgpt.site` vào Firebase) | Có | Người đang quen làm việc trong Codex |
| **Google AI Studio Build** (`*.ai.studio`) | **\$0** | Tốt (cần thêm tên miền `.ai.studio` vào Firebase) | Có | Người muốn tạo nhanh trực tiếp trên web Google AI Studio |
| **Claude Artifact / Claude Code** | Gói Claude | Claude Code deploy tốt; Artifact chạy offline + JSON backup | Tải/deploy lên Firebase Hosting để cài PWA | Người muốn tùy biến giao diện cùng Claude |

---

## 2. Lấy mã nguồn Dinoky v2.4 từ GitHub & Cấu trúc chuẩn Senior

### Lấy mã nguồn ngay trong 10 giây
- Truy cập kho GitHub chính thức: **https://github.com/huonghtd/dinoky**
  - **Không cần tài khoản GitHub:** Bấm nút xanh **`<> Code` → `Download ZIP`** rồi giải nén.
  - **Có tài khoản GitHub:** Bấm **`Fork`** (hoặc chạy `git clone https://github.com/huonghtd/dinoky.git`).

### Trong bộ mã nguồn (và gói `Dinoky-Full-Kit-v2.4.zip`) có đầy đủ:
1. Mã nguồn sạch (0 thông tin cá nhân, 0 khóa Firebase riêng) tổ chức chuẩn 3 tầng SRP:
   - `src/shared/`: Tiện ích trung lập (`storage.js` hỗ trợ Đa sổ thu chi, `date-vn.js`, `text-vn.js`, `dom.js`, `hash.js`, `ui-icons.js`, `member-icons.js`).
   - `src/services/`: Hạ tầng ngoài không chứa DOM (`firebase-app.js`, `firebase-auth.js`, `firebase-sync.js`, `google-calendar.js`, `receipt-ai.js`, `notifications.js`).
   - `src/features/`: Từng mảng nghiệp vụ độc lập, nạp động theo tab (`tasks/`, `habits/`, `social/`, `finance/`, `report/`, `shell/`).
   - `docs/`: Tài liệu hướng dẫn PDF, Bộ Prompt và 6 file đặc tả nghiệp vụ sống (`docs/srs/`) đánh dấu sẵn `[CRITICAL RULE]`.
   - `desktop-float/`: Chứa `dino-bubble.ps1` và `dino-transparent.png` tạo chú Dino nổi trên Windows.
2. Thư mục **`skills/dino-engineering-standards/SKILL.md`**: **Bộ quy tắc kỹ thuật chuẩn Senior** để gắn vào Antigravity/Claude/Codex — giúp AI luôn giữ đúng kiến trúc SRP, không import chéo, không tạo vòng lặp đồng bộ gây treo trình duyệt, không làm mất dữ liệu khi mở rộng tính năng về sau.

---

## 3. Thiết lập Firebase miễn phí (Spark Plan — \$0/tháng)

*Dùng để đồng bộ dữ liệu real-time giữa điện thoại và máy tính, và chia sẻ Sổ thu chi gia đình.*

1. Truy cập https://console.firebase.google.com/ → bấm **Create a Firebase project** → đặt tên (ví dụ `dino-cua-toi`) → tắt Google Analytics (cho gọn) → **Create project**.
2. **Bật Đăng nhập Google:**
   - Vào **Build → Authentication → Get started → Sign-in method → Google → Enable** → chọn email hỗ trợ → **Save**.
   - Vào **Authentication → Settings → Authorized domains** → bấm **Add domain** để thêm tên miền nơi bạn chạy app (ví dụ `*.chatgpt.site` hoặc `*.ai.studio`; riêng `*.web.app` đã được Firebase thêm sẵn).
3. **Tạo Cơ sở dữ liệu Cloud Firestore:**
   - Vào **Build → Firestore Database → Create database** → chọn khu vực **`asia-southeast1` (Singapore)** cho tốc độ nhanh tại Việt Nam → chọn **Start in production mode** → **Create**.
   - Chuyển sang tab **Rules**, dán đoạn quy tắc bảo mật sau rồi bấm **Publish**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Dữ liệu cá nhân: chỉ chính chủ tài khoản mới đọc/ghi được
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // Sổ thu chi gia đình: chia sẻ theo mã bí mật giữa người đã đăng nhập
    match /shared_finance/{familyId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

4. **Lấy mã cấu hình `firebaseConfig`:**
   - Bấm biểu tượng bánh răng **Project Settings** → kéo xuống mục **Your apps** → bấm biểu tượng Web `</>` → đặt tên app → **Register app**.
   - Copy khối `const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... }` để gắn vào `DEFAULT_FIREBASE_CONFIG` trong file **`src/services/firebase-app.js`** (giữ nguyên `authDomain` dạng `*.firebaseapp.com` để đăng nhập Google không bị lỗi redirect).

---

## 4. Bật đồng bộ 2 chiều Google Calendar & Google Tasks (Tùy chọn)

*Chỉ cần chủ dự án bật 1 lần duy nhất; mọi người dùng (tối đa 100 người dùng) chỉ việc bấm nút Kết nối trong app.*

1. Truy cập https://console.cloud.google.com/ và chọn đúng dự án Firebase vừa tạo ở Bước 3.
2. Vào **APIs & Services → Library**:
   - Tìm **Google Calendar API** → bấm **Enable**.
   - Tìm **Google Tasks API** → bấm **Enable**.
3. Vào **Google Auth Platform (hoặc OAuth consent screen) → Audience**:
   - Chọn **External**. Có thể để chế độ **Testing** (thêm email của bạn và người thân vào *Test users*) hoặc bấm **Publish App** (chế độ Production dưới 100 người dùng không cần thủ tục kiểm duyệt phức tạp).

---

## 4B. Bật tính năng Quét nhiều ảnh hóa đơn bằng AI (Firebase AI Logic — Miễn phí \$0)

*Chụp hoặc chọn cùng lúc nhiều ảnh hóa đơn siêu thị, quán ăn, chuyển khoản ngân hàng/MoMo (hoặc bấm `Ctrl + V` dán ảnh trên máy tính) → Dino tự đọc Số tiền, Ngày, Ví, Diễn giải, lọc trùng 2 lớp và tự xếp vào đúng Quỹ theo quy tắc đã học.*

1. Trong **Firebase Console** của dự án, chọn **Build → AI Logic** (hoặc mở `https://console.firebase.google.com/project/<PROJECT_ID>/genai`).
2. Bấm **Get started**.
3. Chọn **Gemini Developer API** *(chọn đúng **Gemini Developer API** để chạy miễn phí \$0 trên gói Spark; **không** chọn Vertex AI vì Vertex AI yêu cầu nâng cấp gói trả phí Blaze)*.
4. Bấm **Enable / Continue** để kích hoạt.
5. **Lưu ý sống còn để không gặp lỗi `[401] Firebase App Check token is invalid`:**
   - Vào **Build → App Check → tab APIs** → tìm **Firebase AI Logic** → nếu thấy đang là **Enforced**, bấm vào chọn **Unenforce** (chuyển về **Monitoring**). *(Có hiệu lực sau 1–15 phút).*
6. **Lưu ý kỹ thuật về Model:** Dinoky v2.4 đã cấu hình sẵn model **`gemini-3.5-flash-lite`** (tốc độ đọc ~2–3 giây, không truyền `thinkingConfig` để tránh lỗi `400`).

---

## 5. Đưa lên mạng bằng Firebase Hosting & Cài lên điện thoại (PWA)

### A. Đẩy lên Firebase Hosting (\$0, tên miền `https://<project-id>.web.app`)
Mở terminal tại thư mục dự án (hoặc nhờ Antigravity/Codex chạy giúp):
```bash
npm install
npm run build
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```
Sau ~20 giây, ứng dụng của bạn đã hoạt động tại `https://<project-id>.web.app` với các chunk JS tách riêng siêu nhẹ.

### B. Cài ra màn hình chính điện thoại như App độc lập (PWA)
- **Trên iPhone (Safari):** Mở link `.web.app` bằng **Safari** → bấm nút **Chia sẻ (Share)** → chọn **Thêm vào Màn hình chính (Add to Home Screen)** → **Thêm**.
- **Trên Android (Chrome):** Mở link `.web.app` bằng **Chrome** → bấm menu `⋮` → **Cài đặt ứng dụng**.

---

## 6. Cài thành App Windows tự khởi động + Biểu tượng Dino nổi + Thông báo

### A. Cài App độc lập từ Google Chrome (Tự khởi động + Full Screen + Thông báo)
1. Mở link `https://<project-id>.web.app` trên **Google Chrome** → bấm biểu tượng **Cài đặt ứng dụng** trên thanh địa chỉ.
2. Gõ `chrome://apps` trên thanh địa chỉ Chrome → **chuột phải vào Dinoky** → tích chọn:
   - [x] **Open in window**
   - [x] **Launch at startup** *(Tự khởi động cùng Windows)*
3. Vào **App settings** → bật **Notifications** và **Microphone**.
4. Mở Dinoky, bấm **Đăng nhập Google**, rồi bấm **nút Thông báo** góc trên phải → **Bật thông báo nhắc nhở**.
5. Khi cần cửa sổ mini nổi ngay trong lúc làm Word/Excel/Zoom, bấm **nút Ghim nổi** cạnh nút Thông báo.

### B. Biểu tượng chú Dino nổi cố định trên màn hình (bấm `✕` tắt app vẫn còn nút nổi)
1. Mở file `desktop-float/dino-bubble.ps1`, sửa dòng `$DinoUrl = "https://YOUR-PROJECT-ID.web.app"` thành đúng link của bạn.
2. Nhấn **`Win + R`** → gõ `shell:startup` → **Enter**.
3. Chuột phải vào vùng trống → **New → Shortcut** → dán dòng sau (thay đúng đường dẫn thư mục máy bạn):
   ```text
   powershell.exe -STA -NoProfile -WindowStyle Hidden -File "ĐƯỜNG_DẪN\desktop-float\dino-bubble.ps1"
   ```
4. Đặt tên **`Dino Bubble`** → **Finish** → nhấp đúp để chạy ngay!
   - **Lưu ý nếu dùng phần mềm diệt virus chặt (như Bitdefender):** Nếu bị cách ly file hoặc khóa thư mục dự án, vào **Bitdefender → Quarantine → Restore** và thêm thư mục dự án vào danh sách loại trừ (*Exceptions*).

---

## 7. Dùng Đa sổ thu chi (Sổ cá nhân + nhiều Sổ chung Gia đình / Nhóm)
1. **Tạo & mời vào sổ chung:** Bấm tên tài khoản góc trên phải → mục **Sổ thu chi dùng chung** → đặt tên gợi nhớ (VD: *Gia đình*) → bấm **Tạo mã mới** → bấm **Kết nối sổ này** → bấm **Chép link mời** gửi cho chồng/vợ hoặc thành viên nhóm.
2. **Người được mời tham gia:** Mở đúng link mời (`?family=GD-...`) → bấm **Đăng nhập Google** → chọn vai trò (`Ba chi` / `Mẹ chi`) → thấy dòng xanh **`● Đã kết nối sổ chung`** là tự đồng bộ tức thì.
3. **Chuyển sổ & chọn sổ khi quét/nhập:** Ngay đầu tab **Thu chi**, bấm tên sổ (`Sổ chung` / `Sổ cá nhân`) để chuyển sổ đang xem hoặc bấm biểu tượng ngôi sao SVG để chọn **Sổ mặc định**. Khi **Quét nhiều ảnh hóa đơn**, **Thêm mới** hoặc **Sửa**, bạn đều có thể chọn/đổi sổ lưu cho từng khoản mà không bao giờ trộn nhầm giữa sổ cá nhân và sổ chung.

---

## 8. Cài đặt Skill quy định kỹ thuật để nâng cấp Dino không tái lỗi về sau
Để mỗi lần nhờ AI thêm tính năng mới không làm phình file, không lỗi đồng bộ Firestore hay mất dữ liệu cũ:
- **Trên Antigravity:** Chép thư mục `dino-engineering-standards` (chứa `SKILL.md`) vào `~/.gemini/antigravity/skills/` hoặc `.agents/skills/` trong thư mục dự án. Khi giao việc cho AI, thêm câu: *"Tuân thủ skill `dino-engineering-standards` và cập nhật đúng mục trong `docs/srs/`."*
- **Trên Claude / Codex:** Đính kèm file `dino-engineering-standards/SKILL.md` vào đầu cuộc trò chuyện trước khi yêu cầu sửa code.
