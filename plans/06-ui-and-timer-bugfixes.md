# Plan 06: UI, Theme, Timer & Zoom Bugfixes

> **Trạng thái:** Đã hoàn tất toàn bộ 4 bug ở **PR #7** (dấu `|`, màu `--accent` cho Lịch) và **PR #8** (tắt auto-run khi đổi mode, `--on-accent` tương phản theme, fix zoom trong `theater.js`).

Tài liệu này gom 4 lỗi (Bugs) trong phản hồi để xử lý dứt điểm, kèm nguyên nhân gốc rễ đã kiểm tra trên mã nguồn và hướng sửa chi tiết.

---

## Bug 1: Disable auto run time when user switches type (`Focus` → `Short Break` / `Long Break`)

- **Hiện trạng & Nguyên nhân:**
  - Trong [frontend/src/data/settings.repo.js](../frontend/src/data/settings.repo.js#L15), giá trị mặc định đang là `modeAutoStart: true`.
  - Trong [frontend/src/components/pomodoro/timer.js](../frontend/src/components/pomodoro/timer.js#L98-L101), hàm `pickMode(i)` gọi `setMode(i, settings.modeAutoStart)`. Vì mặc định là `true`, mỗi lần user bấm chuyển từ **Tập trung** sang **Nghỉ ngắn** hoặc **Nghỉ dài** (hoặc bấm phím `1`/`2`/`3`), đồng hồ tự động chạy ngay lập tức.
- **Giải pháp:**
  1. Đổi `DEFAULT_SETTINGS.modeAutoStart` thành `false` trong `settings.repo.js`.
  2. Kiểm tra yêu cầu nghiệp vụ:
     - Nếu **cấm hoàn toàn auto-run khi bấm đổi mode**: sửa `pickMode(i)` luôn gọi `setMode(i, false)` và gỡ/ẩn tuỳ chọn `modeAutoStart` trong `settings/panels/timer.html` (tránh user bật nhầm).
     - (Lưu ý phân biệt: `autoFocus` / `autoBreak` là tự chạy khi *hết giờ tự động chuyển phiên*, khác với *user tự tay bấm chuyển mode* `modeAutoStart` — giữ nguyên `autoFocus`/`autoBreak` theo cài đặt).
  3. Kiểm tra thêm case đang chạy Focus mà user bấm sang Short Break: `setMode` đã gọi `stop()`, đảm bảo timer dừng hẳn và nút hiển thị **Bắt đầu**, không tự đếm tiếp.
- **Kiểm tra:** Bấm chuyển `Focus` → `Short Break` → `Long Break` (cả khi đang dừng và đang chạy), đồng hồ chỉ cập nhật thời gian mới và **không tự chạy** cho đến khi user bấm `Bắt đầu`.

---

## Bug 2: Chữ trong Lịch không đồng bộ với Theme

- **Hiện trạng & Nguyên nhân:**
  1. **Màu cam-đỏ cố định (`--p1`):** Trong [frontend/src/components/calendar/calendar.css](../frontend/src/components/calendar/calendar.css), các phần tử Chủ nhật (`.wd.sun`, `.day.sun .sd`, `.ym-wd.sun`, `.yd.sun`, `.tg-dh.sun`), ngày nghỉ lễ (`.day.off .sd`, `.yd.off`, `.tg-dh.off`, `.ev.hol.off`, `.dd-item.hol.off`) và thanh giờ hiện tại (`.tg-now`) trước đây dùng `var(--p1)` (`#e5534b` / `#ff7b72`) không đổi theo theme *(đã xử lý chuyển sang `var(--accent)` ở PR #7)*.
  2. **Các điểm chữ & tương phản còn lại cần kiểm tra kỹ:**
     - **Chữ trắng `#fff` trên nền `--accent` sáng/pastel:** Khi user dùng theme tuỳ chỉnh chọn `--accent` màu sáng (ví dụ vàng chanh, xanh mint nhạt, kem), các ô `.day.is-today`, `.yd.is-today`, `.tg-dh.is-today b`, `.ev.preview`, `.drag-ghost` đang hardcode `color: #fff` khiến chữ trắng trên nền sáng bị chìm, khó đọc!
     - **Sự kiện ưu tiên mặc định (`p0`) và màu sự kiện (`--p1..--p4`):** kiểm tra `day-detail.js`, `month-view.js`, `time-grid.js` đảm bảo mọi text dùng token `--text`, `--muted`, `--accent` hoặc biến màu tự tính độ tương phản (`--on-accent`: `#fff` hoặc `#1c1815` tính theo `luminance(accent)` trong `theme.js`).
     - **Flatpickr date picker** ([flatpickr-theme.css](../frontend/src/styles/flatpickr-theme.css)): kiểm tra `.flatpickr-day.selected` cũng dùng `--on-accent` thay vì hardcode `#fff`.
- **Giải pháp:**
  - Duy trì `var(--accent)` thay cho `var(--p1)` trong `calendar.css`.
  - Bổ sung CSS token `--on-accent` (tính trong `theme.js` dựa trên `luminance(accent)`: sáng thì chữ tối, tối/đậm thì chữ `#fff`) cho `.day.is-today`, `.yd.is-today`, `.tg-dh.is-today b`, `.tab[aria-selected='true']`, `.btn-primary`, `.flatpickr-day.selected`.
- **Kiểm tra:** Đổi lần lượt qua các preset (Bạc hà, Đại dương, Oải hương, Anh đào, Đêm xanh, Cà phê) + tự chọn màu `--accent` sáng và tối ở cả Month / Year / Week / Day view; mọi chữ ngày, ngày lễ, chủ nhật, hôm nay, ngày âm và chi tiết ngày đều đổi đồng bộ và dễ đọc.

---

## Bug 3: Thay dấu tròn về lại dấu `|` (trong vòng tròn Pomodoro)

- **Hiện trạng & Trạng thái:**
  - Trước PR #7, `.pip` trong [timer.css](../frontend/src/components/pomodoro/timer.css) dùng `width: 7..10px; height: 7..10px; border-radius: 50%` (dấu chấm tròn).
  - PR #7 đã đổi thành thanh dọc (`width: clamp(3.5px, 1.8cqi, 5.5px); height: clamp(14px, 7.2cqi, 22px); border-radius: 999px`) và gỡ dòng giờ kết thúc.
- **Việc cần xác nhận / tinh chỉnh thêm (nếu sếp vẫn thấy chưa ưng trên `master`):**
  - Đảm bảo PR #7 được merge vào `master` để bản deploy có thanh dọc `|`.
  - Kiểm tra hiển thị với `longInterval` từ `2` đến `12` ở cả 3 kích thước (Normal `290px`, Desktop Theater `150–236px`, Mobile) xem độ mảnh/dài của `|` đã cân mắt chưa.

---

## Bug 4: Zoom lên xuống thì kích thước không quay về như cũ

- **Hiện trạng & Nguyên nhân (kiểm tra trong [theater.js](../frontend/src/components/pomodoro/theater.js) & [theater.css](../frontend/src/components/pomodoro/theater.css)):**
  1. **Pinch-zoom / Browser zoom & `visualViewport`:** Hiện tại `theater.js` chỉ nghe `window.addEventListener('resize', fitPlayer)`. Một số trình duyệt (đặc biệt macOS Safari/trackpad pinch-zoom hoặc zoom thay đổi tỷ lệ) kích hoạt `visualViewport.resize` hoặc thay đổi `devicePixelRatio` mà không kích hoạt đầy đủ trình tự reflow trước khi `fitPlayer()` đọc `getBoundingClientRect()`.
  2. **Vòng lặp phụ thuộc giữa `--fit-h`, `.app max-width` và `scrollY`:**
     - Khi user zoom lên cao (ví dụ 150%–200%), nội dung có thể tràn dọc khiến trình duyệt tự cuộn xuống (`scrollY > 0`) hoặc nhảy sang breakpoint `@media (max-width: 980px)`.
     - Khi zoom ngược lại về 100%, `fitPlayer()` dùng `const top = $('.player').getBoundingClientRect().top + scrollY;`:
       - Nếu trình duyệt vẫn giữ `scrollY > 0`, hoặc `.app` đang mang `max-width` cũ trước khi reflow xong, giá trị `--fit-h` / `--pomo-h` có thể bị tính dựa trên frame trung gian và bị giữ lại do `setVar` / cache hoặc không có lần đo lại sau `requestAnimationFrame`.
  3. **Kiểm tra YouTube iframe & `.pomo-main` fixed height:**
     - `body.theater .pomo-main` đặt `height: var(--pomo-h)` và `max-height: var(--pomo-h)`: nếu khi zoom xuống 100% mà `fitPlayer()` đo `musicH` trước khi grid cột 1 ổn định chiều rộng mới, `--pomo-h` sẽ bị kẹt ở chiều cao của mức zoom cũ!
- **Giải pháp sửa triệt để:**
  1. Trong `fitPlayer()` (`theater.js`):
     - Tạm xoá hoặc tính lại trên **2 pha sạch**: tính `--fit-h` dựa trên khoảng cách từ đỉnh trang thực tế (không cộng sai lệch nếu trang không nên cuộn), **gọi `requestAnimationFrame` để xác nhận lại `--pomo-h`** sau khi browser hoàn tất reflow cột video và YouTube iframe.
     - Hoặc dùng `top = $('.player').getBoundingClientRect().top + scrollY` nhưng **reset `scrollY` / bỏ phụ thuộc `max-width` vào `--fit-h` gây vòng lặp** khi đổi mức zoom, đồng thời đo lại theo `ResizeObserver` trên `document.documentElement` (khi `clientWidth`/`clientHeight`/`devicePixelRatio` thay đổi).
  2. Lắng nghe cả `window.visualViewport?.addEventListener('resize', scheduleFit)` và kiểm tra thay đổi `window.devicePixelRatio` trong `ResizeObserver` của `#panel-pomo` / `document.body`.
  3. Bọc `fitPlayer()` với `scheduleFit()` dùng `requestAnimationFrame` (và 1 pass kiểm tra lại sau khi layout ổn định) để đảm bảo khi zoom lên rồi zoom về 100%, `--fit-h`, `--pomo-h` và kích thước `.player` / `.pomo-main` **trở về chính xác 100% pixel ban đầu**.
- **Kiểm tra:**
  - Mở cả chế độ Thường và Theater mode trên Chrome, Safari, Edge.
  - Ghi lại kích thước `.player` và `.pomo-main` ở 100% → Zoom lên 125%, 150%, 175% → Zoom về 100% → kiểm tra kích thước khớp lại đúng giá trị ban đầu (sai số <= 1px) và không bị tràn màn hình.
