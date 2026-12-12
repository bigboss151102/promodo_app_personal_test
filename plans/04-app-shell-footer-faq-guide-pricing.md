# Plan 04: Logo Refresh, Footer, FAQ, Guide Documentation & Plan Cost

- **Mục tiêu:** Hoàn thiện khung điều hướng và thông tin sản phẩm cho ứng dụng: bấm logo để làm mới trang, xây dựng Footer đầy đủ liên kết, mục **FAQ**, **Tài liệu hướng dẫn (Guide Documentation)** và **Bảng giá gói sử dụng (Plan Cost)**.
- **Độ ưu tiên:** Low – Medium (trong đó *Click logo refresh page* là Low & có thể làm ngay)
- **Phạm vi:** `frontend/` (`components/header/`, `components/footer/`, `components/help/` hoặc modals, `styles/base.css`, `pomodoro/theater.css`, `i18n/strings.js`).

---

## 1. Phân tích từng hạng mục trong nhóm

### 1.1. Click Logo App để Refresh Page (`Low`)
- **Hiện trạng:** [header.html](../frontend/src/components/header/header.html) có `<div class="brand">` chứa icon đồng hồ + `Timer Traker`, hiện chưa có sự kiện click.
- **Giải pháp:**
  - Biến `.brand` thành `<a href="/" class="brand" id="brandHome">` (hoặc `<button type="button">` với `cursor: pointer`, hiệu ứng hover nhẹ).
  - Khi bấm:
    - Nếu không có phiên Pomodoro đang chạy (`!isRunning()`): gọi `location.reload()` (hoặc điều hướng về `/` để làm mới trang sạch sẽ).
    - **Bảo vệ trải nghiệm:** nếu timer **đang chạy (`isRunning()`)**, hiển thị xác nhận ngắn (`confirm(...)`) trước khi reload để tránh mất phiên đang đếm dở. (Lưu ý `music.js` đã lắng nghe `pagehide` để lưu vị trí YouTube).

### 1.2. Implement Footer
- **Hiện trạng:** `index.html` có `<footer data-i18n="footer"></footer>` chỉ hiển thị 1 dòng chữ chúc ngày làm việc hiệu quả; trong Theater mode (`theater.css:8-10`) đang `display: none`.
- **Thiết kế Footer mới (`components/footer/`):**
  - Bố cục gọn gàng, tối giản, đồng bộ token `--text`, `--muted`, `--line`, `--card`:
    - **Trái:** Tên app + mô tả ngắn + phiên bản / bản quyền.
    - **Giữa/Phải:** Các liên kết mở nhanh popup/drawer:
      - **Hướng dẫn (Guide)**
      - **Hỏi đáp (FAQ)**
      - **Bảng giá (Plan Cost)**
      - **Phím tắt / Xem lại hướng dẫn** (liên kết tới `Plan 03` nếu có)
  - Trong **Theater mode**: giữ gọn hoặc ẩn để không chiếm chiều cao video, nhưng vẫn đảm bảo người dùng mở được Guide/FAQ/Plan từ menu hoặc khi thoát Theater.

### 1.3. FAQ Question (Câu hỏi thường gặp)
- Hiển thị dạng **Accordion** (bấm để mở/thu gọn câu trả lời) trong modal/panel Help:
  - Dữ liệu lưu ở đâu? (LocalStorage vs đồng bộ tài khoản khi có Google SSO)
  - Tại sao video YouTube báo lỗi không nhúng được (error 150 / file://)?
  - Vì sao không thấy thông báo trình duyệt khi hết giờ? (Quyền trình duyệt / iOS Thêm vào MH chính)
  - Âm lịch & ngày nghỉ lễ Việt Nam được tính như thế nào?
  - Phím tắt bàn phím hoạt động ra sao (`Space`, `R`, `1/2/3`, `V`, `,`, `Esc`)?
- Có ô tìm kiếm nhanh hoặc lọc theo nhóm (`Pomodoro`, `Video`, `Lịch`, `Tài khoản & Dữ liệu`).

### 1.4. Guide Documentation (Tài liệu hướng dẫn)
- Trình bày dạng từng mục có cấu trúc rõ ràng (hoặc tab con bên trong Help Modal / Drawer):
  1. **Bắt đầu nhanh (Quick Start):** Chu trình Pomodoro chuẩn (`25p tập trung → 5p nghỉ → 4 phiên nghỉ dài`).
  2. **Quản lý Công việc & Video:** Cách gắn task, tự cộng phiên, đặt video riêng cho từng chế độ, dùng Theater mode.
  3. **Đếm ngược & Lịch:** Tạo sự kiện, chuyển đổi chế độ Năm / Tháng / Tuần / Ngày, kéo thả đổi giờ/ngày trực tiếp trên lịch.
  4. **Tùy biến giao diện & Sao lưu:** Chọn preset màu, ảnh nền, độ trong khung (glass), Xuất/Nhập JSON backup.
- Hỗ trợ song ngữ đầy đủ `vi` / `en` trong `strings.js` (hoặc cấu trúc dữ liệu `help-content.js` theo `{ vi, en }`).

### 1.5. Plan Cost (Bảng giá & Gói sử dụng)
- Thiết kế bảng so sánh rõ ràng 2 gói (hoặc 3 gói tùy định hướng kinh doanh, ví dụ **Free** vs **Pro**):
  - **Free ($0 / Miễn phí):**
    - Đầy đủ Pomodoro, Tasks, YouTube & Theater mode, Đếm ngược, Lịch Âm-Dương & Ngày lễ VN.
    - Lưu dữ liệu cục bộ trên trình duyệt + Xuất/Nhập JSON thủ công.
    - Báo cáo cơ bản (Tuần) / Giới hạn lưu trữ.
  - **Pro (Giá đề xuất / Tháng & Năm — có badge *Tiết kiệm* cho gói Năm):**
    - Đăng nhập Google SSO & đồng bộ đa thiết bị theo thời gian thực.
    - Báo cáo nâng cao Tuần / Tháng / Năm + Export CSV không giới hạn + Ranking.
    - Nhắc lịch nâng cao / Kho giao diện & hình nền mở rộng (tuỳ chỉnh theo định hướng sản phẩm).
- Gắn nút CTA rõ ràng ("Đang sử dụng" cho Free, "Sắp ra mắt / Nâng cấp" cho Pro khi chưa tích hợp cổng thanh toán).

---

## 2. Cấu trúc file đề xuất
- `frontend/src/components/footer/` (`footer.html`, `footer.css`, `footer.js`) — thay thế `<footer>` đơn trong `index.html` bằng `<div data-slot="footer"></div>`.
- `frontend/src/components/help/` (`help-modal.html`, `help-modal.css`, `help-modal.js`, `help-data.js`) — một modal thống nhất có 3 tab: **Hướng dẫn (Guide)** | **FAQ** | **Bảng giá (Plan Cost)**, mở thẳng tới đúng tab khi bấm từ Footer (hoặc phím `?`).

---

## 3. Tiêu chí nghiệm thu
- [ ] Bấm vào Logo ở Header thực hiện refresh trang (có hỏi xác nhận nếu timer đang chạy).
- [ ] Footer hiển thị cân đối trên Desktop & Mobile, đổi ngôn ngữ `vi`/`en` mượt mà.
- [ ] Bấm từng mục `Guide`, `FAQ`, `Plan Cost` ở Footer mở đúng nội dung trong modal, đóng bằng nút `×` / click nền / `Esc`.
- [ ] Giao diện modal tuân thủ theme đang chọn (Sáng / Tối / Custom / Glass).
