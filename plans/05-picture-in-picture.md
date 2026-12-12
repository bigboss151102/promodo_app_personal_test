# Plan 05: Feature Picture in Picture (PiP)

- **Mục tiêu:** Cho phép người dùng bật một cửa sổ nổi **Picture-in-Picture (PiP)** hiển thị đồng hồ đếm ngược Pomodoro (và công việc đang làm) luôn nổi trên các cửa sổ/ứng dụng khác khi đang làm việc.
- **Độ ưu tiên:** Medium
- **Phạm vi:** `frontend/` (`components/pomodoro/pip.js` + `pip.css`, `pomodoro.html`, `timer.js`, `shortcuts.js`, `i18n/strings.js`).

---

## 1. Phân tích kỹ thuật & Hạn chế trình duyệt

Trong app hiện có 2 đối tượng người dùng có thể nghĩ tới khi nói PiP:
1. **Đồng hồ Pomodoro + Task hiện tại** (quan trọng nhất cho app tập trung):
   - **Document Picture-in-Picture API (`window.documentPictureInPicture`)** (hỗ trợ Chrome/Edge >= 116): mở một cửa sổ HTML thực thụ nổi trên mọi app, cho phép render đồng hồ `25:00`, tên chế độ/màu `--mode`, nút **Start/Pause**, **Reset**, và tên công việc đang làm, đồng thời nhận click trực tiếp từ người dùng!
   - **Fallback cho trình duyệt chưa hỗ trợ Document PiP (Safari / Firefox):** vẽ đồng hồ + thanh tiến độ lên `<canvas>` ẩn → `canvas.captureStream()` → `<video>.requestPictureInPicture()`. Chế độ fallback chỉ hiển thị (read-only), nhưng vẫn luôn nổi đồng hồ mượt mà.
2. **Video YouTube nhúng (`#ytPlayer`):**
   - Do iframe YouTube là cross-origin (`youtube.com`), trang web cha không thể gọi `requestPictureInPicture()` trực tiếp lên `<video>` bên trong iframe. Người dùng vẫn có thể dùng nút PiP gốc của trình duyệt/YouTube (hoặc chuột phải 2 lần vào video). Cần ghi chú rõ hành vi này để tránh nhầm lẫn.

---

## 2. Thiết kế UI & Luồng hoạt động

### 2.1. Vị trí nút kích hoạt
- Thêm nút **PiP** nhỏ gọn cạnh nút **Xem lớn (Theater)** trong khu vực công cụ (hoặc trong hàng điều khiển của `.pomo-main`, ví dụ góc trên khối Timer với icon `bi-pip`).
- Hỗ trợ phím tắt gợi ý (ví dụ phím `P` trong `shortcuts.js` khi `settings.shortcuts` bật).

### 2.2. Giao diện bên trong cửa sổ Document PiP
- Kích thước đề xuất: `width: 300, height: 190` (nhỏ gọn, không che nội dung làm việc).
- Đồng bộ CSS variables hiện tại (`--bg`, `--card`, `--text`, `--muted`, `--mode`, `--line`) sang document của cửa sổ PiP (và cập nhật lại nếu user đổi theme hoặc đổi chế độ Focus/Break).
- Nội dung hiển thị:
  - Badge chế độ hiện tại (`Tập trung` / `Nghỉ ngắn` / `Nghỉ dài`) + tiến độ chu kỳ nhỏ.
  - Đồng hồ lớn `tabular-nums` cập nhật mỗi giây theo `renderClock()`.
  - Tên công việc đang chọn (`currentTask()?.name`) cắt gọn 1 dòng.
  - 2 nút điều khiển tương tác trực tiếp: `Bắt đầu / Tạm dừng` (gọi `toggleTimer()`) và `Đặt lại` (gọi `resetTimer()`).

### 2.3. Vòng đời & Đồng bộ trạng thái
- Bấm nút PiP khi chưa mở → mở cửa sổ PiP (hoặc fallback Canvas-Video PiP); bấm lần nữa → đóng PiP (`pipWindow.close()` / `document.exitPictureInPicture()`).
- Khi cửa sổ PiP bị đóng bằng nút `×` của hệ thống (`pagehide` trên `pipWindow` hoặc `leavepictureinpicture` trên `<video>`): cập nhật lại trạng thái `aria-pressed="false"` trên nút PiP ở app chính.
- Khi `renderClock()`, `renderStartBtn()`, `renderSessions()`, `applyTheme()`, `applyLang()` chạy → nếu PiP đang mở thì cập nhật DOM trong PiP (hoặc vẽ lại frame trên Canvas fallback).

---

## 3. Lưu ý triển khai
- `documentPictureInPicture.requestWindow()` **bắt buộc phải được gọi trực tiếp trong user gesture** (`click` handler) — không được `await` bất kỳ tác vụ bất đồng bộ nào trước khi gọi.
- Khi dùng fallback Canvas, chỉ vẽ lại khi giây thay đổi hoặc trạng thái đổi (1 FPS khi chạy, 0 FPS khi dừng) để không tốn CPU/pin.
- Dọn sạch `<video>` / stream tracks (`track.stop()`) khi thoát PiP.

---

## 4. Tiêu chí nghiệm thu
- [ ] Trên Chrome/Edge: bấm nút PiP mở ra cửa sổ nổi đúng màu theme & mode, bấm Start/Pause/Reset ngay trên cửa sổ PiP hoạt động chính xác.
- [ ] Chuyển sang ứng dụng khác (VS Code, Word, trình duyệt khác), cửa sổ PiP vẫn nổi và đếm giây chính xác.
- [ ] Trên trình duyệt không có Document PiP: tự chuyển sang Canvas Video PiP, vẫn nổi và đếm giờ bình thường (nếu trình duyệt hỗ trợ Video PiP), không văng lỗi console.
- [ ] Đóng PiP bằng nút `×` hoặc nút PiP trên app cập nhật đúng trạng thái nút.
