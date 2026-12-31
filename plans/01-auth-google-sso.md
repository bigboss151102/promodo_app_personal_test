# Plan 01: Authentication & Google SSO

- **Mục tiêu:** Xây dựng hệ thống xác thực người dùng với đăng nhập **Google SSO**, phục vụ đồng bộ dữ liệu đa thiết bị và làm nền cho tính năng Report nâng cao / Ranking.
- **Độ ưu tiên:** Medium
- **Phạm vi:** `backend/` (khởi tạo FastAPI + DB) + `frontend/` (`core/api.js`, `data/adapters/http.js`, header UI, auth store).

---

## 1. Hiện trạng Codebase

- `backend/` hiện mới có tài liệu hướng dẫn [backend/README.md](../backend/README.md), chưa có mã nguồn.
- Frontend đã chuẩn bị sẵn:
  - [frontend/src/core/api.js](../frontend/src/core/api.js): hàm `api(path, options)` và `setToken(t)` để tự động gắn header `Authorization: Bearer <token>`.
  - [frontend/src/data/adapters/http.js](../frontend/src/data/adapters/http.js): `httpAdapter` đọc/ghi theo key (`GET/PUT/DELETE /api/data/{key}`) cho 5 key: `settings`, `countdownEvents`, `countdownActive`, `pomoTasks`, `pomoTaskActive`.
  - [frontend/src/data/source.js](../frontend/src/data/source.js): chuyển đổi giữa `localAdapter` và `httpAdapter` qua `VITE_DATA_SOURCE`.

---

## 2. Thiết kế Kiến trúc & Luồng Google SSO

### 2.1. Phương án OAuth2 / OIDC đề xuất
Dùng **Google Identity Services (GIS) / OAuth 2.0 Authorization Code + PKCE** (hoặc Google Sign-In button trả `id_token` → Backend verify chữ ký với Google public keys qua `google-auth`):
1. Người dùng bấm nút **Đăng nhập với Google** ở Header (hoặc từ modal Tài khoản / Onboarding).
2. Frontend nhận `credential` (Google ID token) hoặc `code` (PKCE) và gửi `POST /api/auth/google` lên FastAPI.
3. Backend xác thực token với Google (`aud == GOOGLE_CLIENT_ID`, `iss`, `exp`), upsert bản ghi `users` + `oauth_accounts`.
4. Backend cấp:
   - **Access Token (JWT, ngắn hạn ~15–30 phút)** trả trong JSON body → Frontend giữ trong memory qua `setToken()`.
   - **Refresh Token (HttpOnly, Secure, SameSite=Lax Cookie)** để tự gia hạn session (`POST /api/auth/refresh`) khi tải lại trang mà không lộ token ra `localStorage`.

### 2.2. Thiết kế Database (Backend)
- `users`: `id (UUID PK)`, `email (UNIQUE)`, `display_name`, `avatar_url`, `plan_tier ('free' | 'pro')`, `created_at`, `updated_at`.
- `oauth_accounts`: `id (UUID PK)`, `user_id (FK -> users.id)`, `provider ('google')`, `provider_user_id (sub)`, `UNIQUE(provider, provider_user_id)`.
- `user_sessions` (refresh token rotation): `id (UUID PK)`, `user_id (FK)`, `token_hash`, `expires_at`, `revoked_at`, `created_at`.
- `user_kv_data` (phục vụ contract `GET/PUT/DELETE /api/data/{key}`): `user_id (FK)`, `key`, `value (JSONB)`, `updated_at`, `PRIMARY KEY (user_id, key)`.

---

## 3. Các bước triển khai chi tiết

### Giai đoạn A — Backend FastAPI & Auth API
1. Khởi tạo `backend/app/` theo cấu trúc ở `backend/README.md`: `main.py`, `config.py`, `db.py`, `models/`, `schemas/`, `routers/auth.py`, `routers/data.py`.
2. Cấu hình CORS cho phép origin frontend (localhost + domain Vercel) với `allow_credentials=True`.
3. Implement endpoints:
   - `POST /api/auth/google`: verify Google ID token/code, tạo/cập nhật user, set refresh cookie, trả `{ accessToken, user }`.
   - `POST /api/auth/refresh`: đọc refresh cookie, xoay vòng refresh token, trả `{ accessToken, user }`.
   - `POST /api/auth/logout`: thu hồi refresh token và xóa cookie.
   - `GET /api/auth/me`: trả thông tin user hiện tại.
   - `GET/PUT/DELETE /api/data/{key}`: bảo vệ bởi dependency `get_current_user`, đọc/ghi theo `user_id`.

### Giai đoạn B — Frontend Auth State & UI
1. Tạo `frontend/src/data/auth.repo.js` (hoặc `services/auth.js`):
   - `initAuth()`: gọi `POST /api/auth/refresh` khi khởi động app (trước `loadSettings()` / `loadEvents()` / `loadTasks()` khi `VITE_DATA_SOURCE=http`, hoặc dùng chế độ hybrid: Guest dùng `localStorage`, Logged-in dùng `httpAdapter`).
   - `loginWithGoogle(credential)`, `logout()`, `currentUser()`, phát bus event `auth:changed`.
2. Cập nhật `frontend/src/core/api.js`:
   - Thêm `credentials: 'include'` cho requests tới auth endpoints.
   - Tự động gọi refresh 1 lần khi gặp `401` rồi retry request.
3. Tạo UI ở Header (`frontend/src/components/header/`):
   - Khi chưa đăng nhập: nút **Đăng nhập** gọn cạnh nút Thông báo/Cài đặt → mở modal đăng nhập Google (giải thích rõ lợi ích: đồng bộ dữ liệu & báo cáo).
   - Khi đã đăng nhập: hiển thị avatar nhỏ + dropdown (Tên, Email, gói Plan hiện tại, nút Đăng xuất).
4. **Migration dữ liệu Guest → Account (quan trọng):**
   - Lần đầu user đăng nhập Google từ trình duyệt đang có dữ liệu `localStorage`, kiểm tra nếu server chưa có dữ liệu (`404`) thì hỏi/tự động đẩy `settings`, `pomoTasks`, `countdownEvents`, `pomoSessions` lên server để không mất dữ liệu cũ.
5. Thêm chuỗi i18n (VN/EN) vào `frontend/src/i18n/strings.js`.

---

## 4. Rủi ro, Pháp lý & Bảo mật bắt buộc (Security & Compliance Checklist)
- **Pháp lý / Google OAuth Consent Screen:**
  - Bổ sung trang/modal **Privacy Policy** & **Terms of Service** công khai (bắt buộc để duyệt Google OAuth và tuân thủ Nghị định 13/2023/NĐ-CP & GDPR).
  - Bắt buộc có endpoint & nút **Xóa tài khoản & toàn bộ dữ liệu (`DELETE /api/auth/me`)**; Ranking để **Opt-in** kèm biệt danh (không tự công khai email/tên thật).
- **Bảo mật API & Auth:**
  - Verify `id_token` ở phía Backend bằng `google-auth` (`aud`, `iss`, `exp`) — không tin dữ liệu user gửi thô từ client.
  - Access Token (JWT ngắn hạn) giữ trong memory; Refresh Token đặt trong `HttpOnly; Secure; SameSite` Cookie có rotation + thu hồi khi logout.
  - Mọi endpoint `/api/data/{key}` lấy `user_id` từ token đã xác thực (chống IDOR), có **Rate Limiting** và giới hạn kích thước JSON payload (≤ 1–2MB/key; không đẩy ảnh wallpaper upload base64 lên DB).
  - **Anti-cheat Ranking:** Server kiểm tra tính hợp lý của session (`startedAt`/`endedAt` khớp `durationSec`, tổng giờ Focus ≤ 24h/ngày, chống trùng `session.id`).
  - **Cross-domain Cookie & CSP:** Cấu hình CORS whitelist đúng origin frontend (`allow_credentials=True`, không dùng `*`), dùng HTTPS + `SameSite=None; Secure` (hoặc proxy `/api` qua Vercel rewrites), và cập nhật `Content-Security-Policy` trong `vercel.json` để cho phép `https://accounts.google.com` + backend origin.
- **Chế độ Offline / Guest:** người dùng chưa đăng nhập vẫn phải dùng app bình thường bằng `localStorage`, không bắt buộc login mới được bấm Pomodoro.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)
- [ ] Người dùng bấm đăng nhập Google, xác thực thành công và thấy avatar/tên ở Header.
- [ ] Reload trang vẫn giữ trạng thái đăng nhập qua refresh token, không mất session.
- [ ] Dữ liệu tasks, events, settings, sessions của user A tách biệt hoàn toàn với user B và khách (Guest).
- [ ] Dữ liệu local trước khi đăng nhập được gộp/đồng bộ an toàn khi đăng nhập lần đầu.
- [ ] Đăng xuất xóa token sạch sẽ và quay về chế độ local an toàn.
- [ ] Có Privacy Policy, Terms of Service, nút Xóa tài khoản (`DELETE /api/auth/me`), và Ranking Opt-in.
