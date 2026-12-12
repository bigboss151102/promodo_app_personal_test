# Plan 03: Onboarding Flow

- **Mục tiêu:** Hướng dẫn người dùng mới làm quen nhanh các tính năng cốt lõi của Timer Traker ngay trong lần truy cập đầu tiên mà không gây khó chịu cho người dùng cũ.
- **Độ ưu tiên:** Low
- **Phạm vi:** `frontend/` (`components/onboarding/`, `core/storage.js`, `main.js`, `i18n/strings.js`).

---

## 1. Yêu cầu & Nguyên tắc UX

- **Nhanh gọn (3–5 bước):** Không bắt buộc đọc dài dòng; có nút **Bỏ qua (Skip)** ở mọi bước và **Xem lại hướng dẫn** trong phần Trợ giúp/Cài đặt.
- **An toàn với dữ liệu & Theater mode:** Nếu đang ở chế độ Theater hoặc màn hình nhỏ (`<= 640px`), popover hướng dẫn tự tính vị trí để không bị tràn khung hình.
- **Không phụ thuộc thư viện nặng:** Viết component nhẹ thuần JS/CSS (`onboarding.html`, `onboarding.css`, `onboarding.js`) theo đúng convention của `frontend/README.md`.

---

## 2. Kịch bản các bước Onboarding đề xuất

1. **Bước 1 — Chào mừng & Chọn ngôn ngữ/mục tiêu nhanh:**
   - Giới thiệu ngắn Timer Traker + cho phép chọn nhanh ngôn ngữ (`Tiếng Việt` / `English`) hoặc chế độ Sáng/Tối nếu là người dùng mới hoàn toàn.
2. **Bước 2 — Đồng hồ Pomodoro & Thanh tiến độ phiên (`#ringWrap`, `.modes`):**
   - Giải thích 3 chế độ (Tập trung / Nghỉ ngắn / Nghỉ dài), bấm trực tiếp vào vòng tròn để Bắt đầu/Tạm dừng, và các thanh dọc biểu thị số phiên trong chu kỳ.
3. **Bước 3 — Danh sách Công việc (`.tasks`) & Video YouTube / Theater (`#theaterBtn`):**
   - Cách gắn công việc đang làm để đếm số phiên thực tế (`act/est`), dán link YouTube học tập/lofi và bật chế độ **Xem lớn (Theater)**.
4. **Bước 4 — Đếm ngược & Lịch (`.tabs`):**
   - Giới thiệu tab Đếm ngược (sự kiện quan trọng) và Lịch (xem Âm lịch, ngày lễ VN, kéo thả lịch tuần/ngày).
5. **Bước 5 — Thông báo & Hoàn tất (`#notifyBtn`):**
   - Gợi ý bật thông báo trình duyệt để không bỏ lỡ khi hết giờ, nút **Bắt đầu ngay**.

---

## 3. Thiết kế kỹ thuật

- **Trạng thái lưu trữ:**
  - Dùng `store.get('onboardingDone', false)` trong [core/storage.js](../frontend/src/core/storage.js) (browser state) hoặc thêm key đồng bộ nếu cần.
  - Chỉ tự động mở khi `onboardingDone === false` **và** chưa có dữ liệu cũ (kiểm tra nhanh xem user đã từng có tasks/events chưa để tránh làm phiền user cũ khi deploy bản mới, hoặc hiển thị banner/nút gợi ý nhẹ).
- **Cơ chế Highlight Spotlight:**
  - Overlay mờ (`position: fixed; inset: 0; z-index: 70`) + khung highlight lấy `target.getBoundingClientRect()` (cập nhật khi `resize` / `scroll`).
  - Tự động chuyển tab (`showTab('pomo')` / `showTab('cal')`…) nếu bước đó trỏ tới phần tử ở tab khác, sau đó trả về tab mặc định khi kết thúc.
  - Hỗ trợ phím `Esc` để đóng/skip, `Enter`/`ArrowRight` để sang bước tiếp theo.
- **Khởi chạy lại:**
  - Cung cấp hàm `startOnboarding(force = true)` để gọi từ mục Hướng dẫn / FAQ / Cài đặt (`Plan 04`).

---

## 4. Tiêu chí nghiệm thu
- [ ] User mới vào app lần đầu thấy hướng dẫn từng bước rõ ràng, hỗ trợ cả Tiếng Việt & Tiếng Anh.
- [ ] Bấm **Bỏ qua** hoặc **Hoàn tất** sẽ không tự bật lại ở các lần mở sau.
- [ ] Có thể mở lại Onboarding thủ công từ nút hướng dẫn.
- [ ] Hoạt động mượt trên cả Desktop, Theater mode và Mobile (`375px`).
