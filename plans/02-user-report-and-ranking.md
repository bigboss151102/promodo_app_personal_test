# Plan 02: User Report (Week / Month / Year, Export CSV) & Ranking (Database Design)

- **Mục tiêu:** Cung cấp báo cáo hiệu suất tập trung cho người dùng theo **Tuần / Tháng / Năm**, xuất dữ liệu chi tiết ra **CSV**, và thiết kế cơ sở dữ liệu phục vụ bảng xếp hạng **Ranking**.
- **Độ ưu tiên:**
  - Report theo **Week / Month / Year** + **Export CSV**: **High**
  - **Ranking (Need design database)**: **Low**
- **Phạm vi:** `frontend/` (`data/`, `components/report/`, `components/pomodoro/timer.js`, `components/tabs/`, `i18n/`) + `backend/` (API & Database schema).

---

## 1. Khoảng trống dữ liệu hiện tại

- Hiện tại [frontend/src/components/pomodoro/state.js](../frontend/src/components/pomodoro/state.js) và [timer.js](../frontend/src/components/pomodoro/timer.js) chỉ lưu 2 số tổng cộng dồn: `pomoDone` (tổng số phiên Focus) và `pomoCycle`.
- **Chưa có lịch sử từng phiên theo mốc thời gian** (`startedAt`, `endedAt`, `durationSec`, `taskId`), nên chưa thể tách báo cáo theo Tuần / Tháng / Năm hoặc xuất chi tiết CSV.
- [frontend/src/data/tasks.repo.js](../frontend/src/data/tasks.repo.js) có `act`, `est`, `createdAt`, `updatedAt` của task, nhưng không biết mỗi `act` hoàn thành vào ngày nào.

---

## 2. Thiết kế theo 2 giai đoạn

### Giai đoạn 1 (High): Session Log + Tab Report (Week / Month / Year) + Export CSV

#### 2.1. Mô hình dữ liệu lịch sử phiên (`pomoSessions`)
Tạo repo mới `frontend/src/data/reports.repo.js` (hoặc `sessions.repo.js`) tuân thủ chuẩn `data/*.repo.js`:
- Lưu qua `source.read('pomoSessions', [])` / `persist('pomoSessions', sessions)` (và thêm `'pomoSessions'` vào `BACKUP_KEYS` trong [backup.js](../frontend/src/components/settings/backup.js)).
- Cấu trúc mỗi bản ghi:
  ```js
  {
    id: string,          // UUID (lib/id.js)
    mode: 0 | 1 | 2,     // 0 = Focus, 1 = Short Break, 2 = Long Break
    durationSec: number, // thời lượng thực tế (ví dụ settings.minutes[mode] * 60)
    startedAt: string,   // ISO timestamp lúc bắt đầu
    endedAt: string,     // ISO timestamp lúc hoàn thành
    date: string,        // YYYY-MM-DD (local date để group nhanh theo ngày)
    taskId: string|null, // id công việc đang chọn lúc xong phiên
    taskName: string     // snapshot tên task (giữ nguyên ngay cả khi user xóa task sau này)
  }
  ```
- Ghi log trong `timer.js`:
  - Lưu `sessionStartedAt` khi `start()` chạy phiên mới.
  - Khi `finish()` hoàn thành phiên (ưu tiên Focus, có thể ghi nhận cả Break với field `mode` để báo cáo lọc theo Focus), gọi `recordSession(...)` → phát bus event `'sessions:changed'`.

#### 2.2. Giao diện Report (`frontend/src/components/report/`)
- Đăng ký tab mới **Báo cáo / Report** trong [tabs.html](../frontend/src/components/tabs/tabs.html) và [tabs.js](../frontend/src/components/tabs/tabs.js) (tuân thủ quy ước `mountReport()` + `initReport()` trong `main.js` và `@import` trong `styles/index.css`).
- **Bộ chuyển chế độ riêng biệt:** `Tuần (Week)` | `Tháng (Month)` | `Năm (Year)` + nút `<` / `Hôm nay` / `>` để xem các kỳ trước.
- **Các khối hiển thị cho từng chế độ:**
  1. **KPI Cards:** Tổng thời gian tập trung (giờ/phút), Số phiên hoàn thành, Chuỗi ngày liên tiếp (Streak), Số công việc hoàn thành trong kỳ.
  2. **Biểu đồ cột/nhiệt (pure SVG/CSS nhẹ, không phụ thuộc thư viện nặng):**
     - *Week:* 7 cột (T2–CN hoặc CN–T7 theo `settings.weekStart`).
     - *Month:* 28–31 cột theo ngày trong tháng (hoặc heatmap theo tuần).
     - *Year:* 12 cột theo tháng (Tháng 1–12).
  3. **Bảng chi tiết theo ngày / công việc (`Detail`)**: nhóm thời gian theo từng công việc + danh sách phiên gần nhất (ngày, khung giờ, thời lượng, công việc).
- **Chức năng Export CSV:**
  - Nút **Xuất CSV** trên header của Report (lọc đúng theo kỳ Week / Month / Year đang xem, hoặc tùy chọn "Tất cả").
  - Tạo file `.csv` thuần client-side kèm **UTF-8 BOM (`\uFEFF`)** để Excel mở tiếng Việt không bị lỗi font.
  - Cột CSV đề xuất: `Date, Start Time, End Time, Mode, Duration (min), Task Name, Session ID` (escape dấu phẩy / ngoặc kép theo RFC 4180).

---

### Giai đoạn 2 (Low): Ranking & Thiết kế Database (Backend)

#### 2.3. Thiết kế Database (PostgreSQL / SQLite tương thích FastAPI + SQLAlchemy)
```sql
-- 1. Log từng phiên Pomodoro (nguồn dữ liệu chuẩn cho Report & Ranking)
CREATE TABLE focus_sessions (
    id           UUID PRIMARY KEY,
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode         SMALLINT NOT NULL DEFAULT 0, -- 0: focus, 1: short, 2: long
    duration_sec INTEGER NOT NULL CHECK (duration_sec BETWEEN 60 AND 10800),
    started_at   TIMESTAMPTZ NOT NULL,
    ended_at     TIMESTAMPTZ NOT NULL,
    local_date   DATE NOT NULL,
    task_id      UUID NULL,
    task_name    VARCHAR(200) NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_focus_sessions_user_date ON focus_sessions (user_id, local_date);
CREATE INDEX idx_focus_sessions_ended_at  ON focus_sessions (ended_at);

-- 2. Bảng tổng hợp theo ngày (tăng tốc Report Year & Ranking, tránh SUM toàn bảng)
CREATE TABLE user_daily_stats (
    user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stat_date     DATE NOT NULL,
    focus_seconds INTEGER NOT NULL DEFAULT 0,
    focus_count   INTEGER NOT NULL DEFAULT 0,
    tasks_done    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, stat_date)
);
CREATE INDEX idx_daily_stats_date_sec ON user_daily_stats (stat_date, focus_seconds DESC);

-- 3. Tuỳ chọn tham gia bảng xếp hạng (trên bảng users hoặc user_profiles)
-- ranking_opt_in BOOLEAN DEFAULT FALSE, public_name VARCHAR(60)
```

#### 2.4. API & Logic Ranking
- `POST /api/reports/sessions`: đồng bộ phiên hoàn thành lên server, kiểm tra hợp lệ (`duration_sec` khớp `ended_at - started_at`, chống spam nhiều phiên trùng giờ).
- `GET /api/reports/summary?type=week|month|year&anchor=YYYY-MM-DD`: trả tổng hợp + series biểu đồ.
- `GET /api/reports/export?type=week|month|year&anchor=YYYY-MM-DD`: stream CSV từ server (hoặc dùng dữ liệu đã tải).
- `GET /api/ranking?period=week|month|year`:
  - Trả Top N (ví dụ Top 50) người dùng `ranking_opt_in = true`, xếp hạng theo `SUM(focus_seconds)` giảm dần (tie-breaker: `focus_count DESC`, `earliest achieved`), kèm **thứ hạng của chính user hiện tại** (`myRank`) kể cả khi nằm ngoài Top 50.
- UI Ranking: đặt như một sub-tab hoặc panel phụ trong tab Report (yêu cầu đăng nhập Google SSO + nút bật/tắt công khai tên trên bảng xếp hạng).

---

## 3. Kiểm thử & Nghiệm thu
- Unit test (Vitest trong `frontend/tests/report.test.js`): test logic gom nhóm Week (tôn trọng `weekStart`), Month, Year, tính Streak và serialize CSV có dấu tiếng Việt + ký tự đặc biệt.
- [ ] Hoàn thành 1 phiên Focus → Report tăng đúng số phút/phiên ở cả Week, Month, Year.
- [ ] Export CSV mở bằng Excel/Google Sheets hiển thị đúng cột, đúng tiếng Việt, đúng kỳ đang lọc.
- [ ] Ranking (khi có Backend + Auth) hiển thị đúng thứ hạng theo Tuần/Tháng/Năm và tôn trọng cài đặt ẩn/hiện tên.
