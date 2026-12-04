# Frontend

Vite + JavaScript thuần (không framework), chia theo component.

## Cấu trúc

```
frontend/
├─ index.html            khung trang: các <div data-slot="…"> để component gắn HTML vào
├─ src/
│  ├─ main.js            khởi động: tải dữ liệu → gắn HTML → gắn sự kiện → vẽ lần đầu
│  ├─ core/              dom ($, $$, esc, mount) · storage (localStorage) · bus (kênh sự kiện) · api (gọi backend)
│  ├─ data/              lớp dữ liệu: settings / events / tasks (*.repo.js) + nơi lưu (adapters/)
│  ├─ i18n/              t('khoá') · strings.js (bảng chữ Việt/Anh)
│  ├─ lib/               logic thuần, có test: ngày giờ, âm lịch, ngày lễ, sự kiện, link YouTube
│  ├─ services/          âm thanh (chuông, tích tắc), thông báo trình duyệt, nhắc sự kiện
│  ├─ ui/                mảnh giao diện dùng chung: toast, báo lỗi form, bảng chọn ngày (flatpickr), popup
│  ├─ components/
│  │  ├─ header/         đồng hồ kim, ngày hôm nay, nút Cài đặt
│  │  ├─ tabs/           thanh tab chính
│  │  ├─ pomodoro/       timer (vòng tròn, vạch phiên) · tasks · music (YouTube, menu ⚙) · theater (Xem lớn)
│  │  ├─ countdown/      khung đếm ngược + danh sách · popup Thêm sự kiện
│  │  ├─ calendar/       Tháng · Năm · Tuần/Ngày (time-grid) · chi tiết ngày · kéo thả
│  │  ├─ events/         hiển thị & thao tác sự kiện dùng chung cho Đếm ngược và Lịch
│  │  ├─ settings/       hộp Cài đặt (panels/ = từng tab) · theme · hình nền · sao lưu
│  │  └─ shortcuts/      phím tắt
│  └─ styles/            CSS dùng chung + index.css (gom toàn bộ CSS theo thứ tự)
└─ tests/                test cho src/lib (Vitest)
```

Mỗi component thường có 3 file nằm cạnh nhau: `tên.html` (template), `tên.css`, `tên.js`. File `.js` có:

- `mountX()` gắn template vào `<div data-slot="…">`.
- `initX()` gắn sự kiện (click, nghe bus…).

Cả hai được gọi trong `main.js`.

## Quy ước

**Component báo cho nhau qua `core/bus.js`**, không import chéo để gọi vẽ lại. Ví dụ thêm sự kiện thì repo phát `events:changed`, rồi Đếm ngược và Lịch tự vẽ lại. Danh sách sự kiện bus đang dùng nằm ở đầu `core/bus.js`.

**Dữ liệu người dùng chỉ đọc/ghi qua `src/data/*.repo.js`**, không gọi thẳng `localStorage`.
- Đọc: hàm đồng bộ (dữ liệu giữ sẵn trong bộ nhớ).
- Ghi: cập nhật bộ nhớ, phát sự kiện, rồi lưu nền qua `data/source.js`.
- Trạng thái riêng của trình duyệt (tab đang mở, vị trí video…) thì dùng `core/storage.js`.

**Chữ hiển thị** luôn dùng `t('khoá')`; thêm chữ mới vào `i18n/strings.js` (đủ cả tiếng Việt và tiếng Anh). Chữ cố định trong HTML dùng thuộc tính `data-i18n`, `data-i18n-ph` (placeholder), `data-i18n-title`.

**Chữ người dùng nhập** phải qua `esc()` trước khi chèn vào `innerHTML`.

**CSS:** thêm file `.css` mới thì khai báo trong `src/styles/index.css`. Thứ tự trong đó là thứ tự áp dụng, file sau ghi đè file trước.

**Mã bản ghi:** bản ghi mới dùng UUID (`lib/id.js`). Dữ liệu cũ có mã số, nên so sánh mã bằng `sameId()`.

## Thêm một component mới (ví dụ `stats`)

1. Tạo `src/components/stats/stats.html`, `stats.css`, `stats.js` (export `mountStats`, `initStats`).
2. Thêm `<div data-slot="stats"></div>` vào `index.html` (hoặc vào template của component cha).
3. Gọi `mountStats()` và `initStats()` trong `src/main.js`.
4. Thêm `@import '../components/stats/stats.css';` vào `src/styles/index.css`.
5. Cần vẽ lại khi đổi ngôn ngữ: `on('lang:changed', render)`.

## Nối backend

Đặt trong `.env` (xem `.env.example`):

```
VITE_DATA_SOURCE=http
VITE_API_URL=https://api.example.com   # để trống khi chạy ở máy
```

Khi `npm run dev`, Vite chuyển các request `/api` sang `http://localhost:8000`. API cần có được mô tả trong `src/data/adapters/http.js` và `../backend/README.md`.
