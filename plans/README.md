# Implementation Plans — Product & Engineering Roadmap

Tài liệu này là **nguồn lưu trạng thái và lộ trình thực thi chuẩn** cho các phản hồi sản phẩm của **Timer Traker** (`frontend/` Vite + plain JS theo `core/bus.js` + `data/*.repo.js`, và `backend/` định hướng FastAPI theo `backend/README.md`).

> **Hướng dẫn cho phiên làm việc mới:** Chỉ cần đọc file này và file plan tương ứng để tiếp tục ngay từ **PR #12 (Backend FastAPI + Google SSO + Ranking)** mà không cần nhắc lại bối cảnh.

---

## Trạng thái các PR đã hoàn thành

- **PR #7 (Merged vào `master` `bdf4316`):**
  - Tối ưu tỷ lệ Theater đa màn hình, tách tab Ngôn ngữ trong Cài đặt, đưa Thông báo ra Header, đồng bộ màu Lịch (`--p1` → `--accent`), đổi dấu chấm phiên Pomodoro sang thanh dọc `|` và xóa giờ kết thúc.
- **PR #8 (Merged vào `master` `afe19f8`):**
  - Tắt tự chạy timer khi bấm đổi chế độ (`Focus` → `Short Break` / `Long Break`).
  - Bổ sung `--on-accent` (tính theo luminance ở `theme.js`) giúp chữ trên ô Hôm nay trong Lịch, tab active, nút chính và date picker luôn tương phản theo mọi theme sáng/tối.
  - Sửa lỗi zoom lên xuống không trả về kích thước cũ ở Theater mode (`visualViewport`, `devicePixelRatio` observer và 2-pass `requestAnimationFrame` trong `theater.js`).
  - Bấm logo App ở Header để tải lại trang (có hỏi xác nhận khi timer đang chạy).
- **PR #9 (Merged vào `master` `e0d7286`):**
  - Ghi nhận lịch sử từng phiên hoàn thành (`pomoSessions`) qua `sessions.repo.js` & `timer.js`, đồng bộ `BACKUP_KEYS` trong `backup.js`.
  - Bổ sung Báo cáo / Report (`Week / Month / Year`), KPI Cards (tổng thời gian tập trung, số phiên, chuỗi ngày Streak, số việc hoàn thành), biểu đồ cột SVG tương tác, chi tiết theo công việc và phiên gần đây.
  - Xuất báo cáo **CSV** thuần client-side kèm **UTF-8 BOM** theo kỳ đang xem hoặc tất cả, kèm unit test `frontend/tests/report.test.js`.
- **PR #10 (Merged vào `master` `58f2ba2` — Branch `feat/report-header-modal-polish`):**
  - Đưa nút **Báo cáo / Report** (`48×48` desktop / `40×40` mobile) lên Header giữa **Đồng hồ** và **Thông báo**, mở dạng **Report Modal** và trả thanh tab chính về 3 tab gọn (`Pomodoro | Đếm ngược | Lịch`).
  - Tách bố cục modal thành 2 tầng gọn (Header + `Tuần/Tháng/Năm`, Toolbar điều hướng + Xuất CSV), nâng cấp floating tooltip bám trực tiếp trên cột biểu đồ kèm chỉ số Trung bình/ngày (hoặc tháng), trạng thái trống hợp nhất, bảo toàn số việc hoàn thành (`pomoTaskDoneLog`) khi xóa việc đã xong, và hỗ trợ xóa từng phiên / xóa lịch sử báo cáo.
- **PR #11 (Merged vào `master` `17255bb` — Branch `feat/pip-help-onboarding`):**
  - **Picture-in-Picture (PiP):** Document PiP tương tác (Start/Pause/Reset, đồng bộ theme/mode/ngôn ngữ) cho Chrome/Edge >= 116 + Canvas-Video fallback cho Safari/Firefox + phím tắt `P`.
  - **Footer & Help Modal:** Thanh Footer mới + Modal 3 tab (**Guide Documentation**, **FAQ Accordion** có tìm kiếm không dấu & lọc nhóm, **Plan Cost** Free vs Pro) song ngữ `vi`/`en` + phím tắt `?` + lối vào trong Cài đặt → Chung.
  - **Onboarding Flow:** Tour hướng dẫn 5 bước (spotlight thông minh Desktop/Mobile, cài đặt nhanh ngôn ngữ & theme, bật thông báo, bảo vệ không tự bật cho user cũ, chạy lại bất cứ lúc nào từ Footer/Help/Cài đặt).
- **PR #12 (Đang mở — Branch `feat/deadline-pro-and-onboarding-fix` — Hotfix PR #11 & Deadline Pro):**
  - **Hotfix Onboarding Step 2 & Theater Header:** Hợp nhất vùng spotlight cho `#ringWrap` + `.pomo-main .row` (`Start / Reset / PiP`), ưu tiên đặt popover bên trái cột Pomodoro khi ở Theater mode, và đồng bộ chiều cao `#reportBtn` (`42px`) trên Header Theater mode.
  - **Deadline Pro:** Tách `Deadline` vs `Sự kiện`, checkbox hoàn thành, ghim `Quá hạn` lên đầu, mức độ ưu tiên (`Cao/Trung bình/Thấp`), nhãn màu + ghi chú/link, bộ lọc thông minh + tìm kiếm không dấu + Quick-pick hạn chót, liên kết 2 chiều `Deadline ↔ Pomodoro` (`▶ Tập trung ngay`, thống kê phiên, dải mini Deadline gấp trên Pomodoro), nhắc đa mốc hỗ trợ cả deadline cả ngày, đồng bộ Calendar và xuất file `.ics` chuẩn RFC 5545.

---

## Lộ trình PR gộp gọn còn lại

| PR | Branch đề xuất | Tên & Scope | Độ ưu tiên | Plan chi tiết | Phụ thuộc |
|---|---|---|---|---|---|
| **PR #12** | `feat/deadline-pro-and-onboarding-fix` | **Hotfix Onboarding Step 2 & Theater Header + Nâng cấp quản lý Deadline Pro** | **High** (Đang mở) | Kế hoạch nội bộ + Unit Tests (`deadline`, `ics`, `onboarding`) | Không |
| **PR #13** | `feat/backend-auth-ranking` | **Toàn bộ Backend: FastAPI + DB Core + Google SSO Authentication + Sync Report & Ranking Leaderboard** | Medium | [01-auth-google-sso.md](./01-auth-google-sso.md) & [02-user-report-and-ranking.md](./02-user-report-and-ranking.md) (Giai đoạn 2) | Hạ tầng Backend + DB + Google Client ID |

---

## Bảng ánh xạ nhanh 12 đầu việc từ feedback

| Feedback gốc | Thuộc Plan | Thuộc PR | Trạng thái |
|---|---|---|---|
| `[Bug] Thay dấu tròn về lại dấu \|` | [06-ui-and-timer-bugfixes.md](./06-ui-and-timer-bugfixes.md) | PR #7 | ✅ Đã merge |
| `[Bug] Disable auto run time when use switch type` | [06-ui-and-timer-bugfixes.md](./06-ui-and-timer-bugfixes.md) | PR #8 | ✅ Đã merge |
| `[Bug] Chữ trong lịch không đồng bộ với theme` | [06-ui-and-timer-bugfixes.md](./06-ui-and-timer-bugfixes.md) | PR #7 + PR #8 | ✅ Đã merge |
| `[Bug] Zoom lên xuống thì kích thước k quay như cũ` | [06-ui-and-timer-bugfixes.md](./06-ui-and-timer-bugfixes.md) | PR #8 | ✅ Đã merge |
| `Implement refresh page when use click logo App (Low)` | [04-app-shell-footer-faq-guide-pricing.md](./04-app-shell-footer-faq-guide-pricing.md) | PR #8 | ✅ Đã merge |
| `Implement Feature Report for User (Week/Month/Year - High, Export CSV)` | [02-user-report-and-ranking.md](./02-user-report-and-ranking.md) | PR #9 + PR #10 | ✅ Đã merge |
| `Implement feature Picture in Picture` | [05-picture-in-picture.md](./05-picture-in-picture.md) | PR #11 | ✅ Đã merge |
| `Implement Footer`, `FAQ Question`, `Guide Documentation, Plan Cost` | [04-app-shell-footer-faq-guide-pricing.md](./04-app-shell-footer-faq-guide-pricing.md) | PR #11 | ✅ Đã merge |
| `Implement Feature onboarding Flow (Low)` | [03-onboarding-flow.md](./03-onboarding-flow.md) | PR #11 | ✅ Đã merge |
| `Implement Authentication — Login SSO with Google (Medium)` | [01-auth-google-sso.md](./01-auth-google-sso.md) | **PR #13** | ⏳ Chờ làm |
| `Ranking: Need design database (Low)` | [02-user-report-and-ranking.md](./02-user-report-and-ranking.md) | **PR #13** | ⏳ Chờ làm |

---

## Quy ước cho phiên tiếp theo
1. Trước khi bắt đầu PR mới (ví dụ PR #9), luôn đồng bộ nhánh từ `origin/master` mới nhất: `git fetch origin && git checkout -b <branch> origin/master`.
2. Sau khi code xong luôn chạy trong `frontend/`: `npm run lint`, `npm test`, `npm run build` và `npx prettier --check` cho các file đã sửa.
3. Push lên remote `fork` (`thanhthonggiapsn/promodo_app_personal_test`) và mở PR về `bigboss151102/promodo_app_personal_test` (`master`).
