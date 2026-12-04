# Backend (Python) — chưa làm

Thư mục để sẵn cho backend. Frontend hiện vẫn lưu dữ liệu trong trình duyệt (localStorage) và chạy độc lập.

## Gợi ý

- **Framework:** FastAPI. Nó tự sinh tài liệu API (Swagger) ở `/docs`, frontend nhìn vào đó để nối.
- **Cấu trúc:**
  ```
  backend/
  ├─ app/
  │  ├─ main.py          tạo FastAPI app, CORS, gắn router
  │  ├─ routers/         các nhóm API (data, auth…)
  │  ├─ models/          bảng dữ liệu
  │  └─ schemas/         kiểu dữ liệu vào/ra (Pydantic)
  ├─ tests/
  ├─ pyproject.toml      (hoặc requirements.txt)
  └─ .env.example
  ```
- **Chạy ở máy** ở cổng 8000: `uvicorn app.main:app --reload --port 8000`. Lúc này `npm run dev` của frontend tự chuyển các request `/api` sang đây.

## API frontend đang chờ sẵn

Frontend đã có sẵn lớp nối API trong `frontend/src/data/adapters/http.js`. Bật bằng `VITE_DATA_SOURCE=http`. Bản đầu tiên chỉ cần lưu và đọc theo khoá:

| Method | Đường dẫn | Việc |
|---|---|---|
| `GET` | `/api/data/{key}` | trả JSON đã lưu, `404` nếu chưa có |
| `PUT` | `/api/data/{key}` | lưu JSON trong body |
| `DELETE` | `/api/data/{key}` | xoá |

`key`: `settings`, `countdownEvents`, `countdownActive`, `pomoTasks`, `pomoTaskActive`.

**Dữ liệu:**
- Sự kiện có dạng `{ id, emoji, name, date, time?, end?, endDate?, createdAt, updatedAt }`.
- Công việc có dạng `{ id, name, est, act, done, createdAt, updatedAt }`.
- Bản ghi mới dùng UUID làm `id`; bản ghi cũ có thể là số.

**Đăng nhập:** khi có tài khoản, frontend gửi token qua header `Authorization: Bearer …` (`setToken()` trong `frontend/src/core/api.js`).

**Âm lịch và ngày lễ:** nếu backend cần tính (ví dụ gửi nhắc ngày lễ), dùng test trong `frontend/tests/lunar.test.js` và `holidays.test.js` làm bộ dữ liệu đối chiếu cho bản Python.
