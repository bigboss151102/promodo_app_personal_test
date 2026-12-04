# Pomodoro

App tập trung kiểu Pomodoro: hẹn giờ kèm video YouTube, danh sách công việc, đếm ngược sự kiện và lịch (âm lịch, ngày lễ Việt Nam).

```
promodo_app/
├─ frontend/    app web (Vite + JavaScript thuần) — xem frontend/README.md
├─ backend/     backend Python (chưa làm) — xem backend/README.md
└─ vercel.json  Vercel build thư mục frontend/
```

## Chạy ở máy

Cần Node.js 20 trở lên.

```bash
cd frontend
npm install
npm run dev        # mở http://localhost:5173
```

Các lệnh khác (chạy trong `frontend/`):

| Lệnh | Việc |
|---|---|
| `npm run build` | build ra `frontend/dist/` |
| `npm run preview` | chạy thử bản build |
| `npm test` | chạy test (Vitest) |
| `npm run lint` | kiểm tra code (ESLint) |
| `npm run format` | định dạng code (Prettier) |

## Deploy

Vercel tự build khi push lên nhánh `master`. `vercel.json` ở thư mục gốc chỉ cho Vercel cài và build trong `frontend/`, rồi đăng thư mục `frontend/dist`.
