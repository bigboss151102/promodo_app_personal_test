/* Bilingual content & filter helpers for Help Modal (Guide Documentation, FAQ, Plan Cost) */

export function normalizeSearch(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

export const GUIDE_SECTIONS = [
  {
    id: 'pomo',
    icon: 'stopwatch',
    title: { vi: '1. Đồng hồ Pomodoro & Cửa sổ nổi (PiP)', en: '1. Pomodoro Timer & Picture-in-Picture (PiP)' },
    summary: {
      vi: 'Chu trình tập trung tiêu chuẩn 25 phút Tập trung → 5 phút Nghỉ ngắn → sau 4 phiên chuyển sang Nghỉ dài 15 phút.',
      en: 'Standard focus cycle: 25 min Focus → 5 min Short Break → after 4 sessions, take a 15 min Long Break.',
    },
    points: {
      vi: [
        'Bấm trực tiếp vào vòng tròn đồng hồ hoặc nhấn Space để Bắt đầu / Tạm dừng; nhấn R để đặt lại phiên.',
        'Đổi chế độ (1 / 2 / 3) không tự chạy ngay để bạn chủ động chuẩn bị trước khi bắt đầu.',
        'Các thanh dọc trong vòng tròn hiển thị tiến độ chu kỳ phiên Tập trung trước kỳ Nghỉ dài. Khi có tiến độ, bấm mũi tên ▾ cạnh nút Đặt lại để bắt đầu chu kỳ mới (không ảnh hưởng Báo cáo).',
        'Bấm biểu tượng PiP cạnh nút Đặt lại (hoặc nhấn phím P) để tách đồng hồ ra cửa sổ nổi luôn nằm trên các ứng dụng khác.',
      ],
      en: [
        'Click the timer ring directly or press Space to Start / Pause; press R to reset the current session.',
        'Switching modes (1 / 2 / 3) stays paused so you can start when ready.',
        'Vertical bars inside the ring track Focus progress toward the next Long Break. When in progress, click the ▾ chevron next to Reset to start a fresh cycle (Report history stays intact).',
        'Click the PiP button next to Reset (or press P) to float the timer on top of other apps.',
      ],
    },
  },
  {
    id: 'tasks-video',
    icon: 'play-btn',
    title: { vi: '2. Công việc, Video YouTube & Chế độ Xem lớn', en: '2. Tasks, YouTube Video & Theater Mode' },
    summary: {
      vi: 'Gắn công việc đang làm để đếm phiên thực tế và kết hợp nhạc nền / video học tập ngay trong màn hình Pomodoro.',
      en: 'Attach an active task to count completed sessions and pair your focus block with study music or YouTube videos.',
    },
    points: {
      vi: [
        'Thêm công việc kèm số phiên dự kiến (est); mỗi phiên Tập trung hoàn thành sẽ tự động cộng 1 phiên thực tế (act/est).',
        'Dán link YouTube (video đơn hoặc playlist) riêng cho từng chế độ Tập trung / Nghỉ ngắn / Nghỉ dài.',
        'Nhấn Xem lớn (hoặc phím V) để mở bố cục Theater: video lớn bên trái, đồng hồ & công việc gọn bên phải.',
      ],
      en: [
        'Add tasks with an estimated session count (est); each finished Focus session increments actual sessions (act/est).',
        'Assign separate YouTube videos or playlists for Focus, Short Break, and Long Break.',
        'Click Theater (or press V) for a widescreen layout with video on the left and timer + tasks on the right.',
      ],
    },
  },
  {
    id: 'countdown-cal',
    icon: 'calendar3',
    title: { vi: '3. Đếm ngược & Lịch Âm-Dương', en: '3. Countdown & Lunar Calendar' },
    summary: {
      vi: 'Theo dõi các mốc sự kiện quan trọng song song với Lịch hỗ trợ Âm lịch và ngày nghỉ lễ Việt Nam.',
      en: 'Track key upcoming milestones alongside a Calendar with Vietnamese Lunar dates and public holidays.',
    },
    points: {
      vi: [
        'Tạo sự kiện 1 lần ở tab Đếm ngược hoặc Lịch — cả hai nơi dùng chung dữ liệu và tự đồng bộ.',
        'Lịch hỗ trợ 4 góc nhìn: Năm, Tháng, Tuần và Ngày; hỗ trợ kéo thả để dời ngày hoặc đổi khung giờ trực tiếp.',
        'Bật/tắt hiển thị Âm lịch, ngày lễ VN và chọn ngày đầu tuần (Thứ 2 / Chủ nhật) trong phần Lịch.',
      ],
      en: [
        'Create events once in Countdown or Calendar — both views share the same synced data.',
        'Switch across Year, Month, Week, and Day views; drag and drop events to reschedule directly on the grid.',
        'Toggle Lunar dates, Vietnamese holidays, and week start day (Monday / Sunday) anytime.',
      ],
    },
  },
  {
    id: 'report',
    icon: 'bar-chart-line',
    title: { vi: '4. Báo cáo hiệu suất & Xuất CSV', en: '4. Focus Reports & CSV Export' },
    summary: {
      vi: 'Bấm biểu tượng Biểu đồ trên Header để xem thống kê thời gian tập trung theo Tuần, Tháng và Năm.',
      en: 'Click the Chart icon in the Header to review focus statistics by Week, Month, and Year.',
    },
    points: {
      vi: [
        'Theo dõi 4 chỉ số chính: Tổng thời gian tập trung, Số phiên hoàn thành, Chuỗi ngày liên tiếp (Streak) và Việc hoàn thành.',
        'Di chuột lên từng cột biểu đồ để xem chi tiết từng ngày/tháng và mức trung bình theo kỳ.',
        'Xuất file CSV (có UTF-8 BOM, mở chuẩn tiếng Việt trong Excel/Google Sheets) theo kỳ đang xem hoặc toàn bộ lịch sử.',
      ],
      en: [
        'Track 4 key KPIs: Total focus time, Sessions done, Day streak, and Tasks completed.',
        'Hover over chart bars to inspect per-day/per-month breakdowns and period averages.',
        'Export CSV (with UTF-8 BOM for clean Excel/Google Sheets compatibility) for the current period or all time.',
      ],
    },
  },
  {
    id: 'customize',
    icon: 'palette',
    title: { vi: '5. Giao diện, Ảnh nền kính mờ & Sao lưu', en: '5. Themes, Glass Wallpapers & Backup' },
    summary: {
      vi: 'Cá nhân hóa màu sắc, ảnh nền và chủ động sao lưu dữ liệu cục bộ an toàn.',
      en: 'Personalize themes, wallpapers, and back up your local data safely at any time.',
    },
    points: {
      vi: [
        'Chọn giao diện Sáng, Tối hoặc Tự chọn màu nền/nhấn cùng màu riêng cho từng chế độ Pomodoro.',
        'Đặt ảnh nền có sẵn hoặc tải ảnh cá nhân kèm thanh chỉnh độ tối nền và độ trong suốt kính mờ.',
        'Vào Cài đặt → Chung để Xuất/Nhập bản sao lưu JSON toàn bộ cài đặt, công việc, sự kiện và lịch sử báo cáo.',
      ],
      en: [
        'Pick Light, Dark, or Custom themes plus custom colors for each Pomodoro mode.',
        'Apply built-in wallpapers or upload your own image with dimming and glass transparency sliders.',
        'Open Settings → General to Export/Import a full JSON backup of settings, tasks, events, and report history.',
      ],
    },
  },
];

export const FAQ_CATEGORIES = [
  { id: 'all', label: { vi: 'Tất cả', en: 'All' } },
  { id: 'pomo', label: { vi: 'Pomodoro & PiP', en: 'Pomodoro & PiP' } },
  { id: 'video', label: { vi: 'Video YouTube', en: 'YouTube Video' } },
  { id: 'calendar', label: { vi: 'Lịch & Thông báo', en: 'Calendar & Alerts' } },
  { id: 'data', label: { vi: 'Dữ liệu & Sao lưu', en: 'Data & Backup' } },
];

export const FAQ_ITEMS = [
  {
    id: 'data-storage',
    cat: 'data',
    q: { vi: 'Dữ liệu của tôi đang được lưu ở đâu?', en: 'Where is my data stored right now?' },
    a: {
      vi: 'Hiện tại toàn bộ cài đặt, công việc, sự kiện và lịch sử báo cáo được lưu cục bộ trong trình duyệt (localStorage) — không cần tài khoản và hoạt động ngay cả khi mất mạng. Bạn có thể Xuất/Nhập JSON trong Cài đặt → Chung để chuyển máy. Tính năng đăng nhập Google SSO & đồng bộ đám mây sẽ có ở bản Pro sắp ra mắt.',
      en: 'All settings, tasks, events, and report sessions are currently stored locally in your browser (localStorage), so the app works instantly without an account or internet. Use Settings → General to Export/Import JSON backups. Google SSO and cloud sync are planned for the upcoming Pro update.',
    },
  },
  {
    id: 'pip-browser',
    cat: 'pomo',
    q: {
      vi: 'Vì sao cửa sổ PiP trên Chrome bấm được nút còn trên Safari/Firefox thì chỉ xem?',
      en: 'Why does PiP have clickable controls on Chrome/Edge but is view-only on Safari/Firefox?',
    },
    a: {
      vi: 'Chrome và Edge (>= 116) hỗ trợ Document Picture-in-Picture API cho phép mở cửa sổ HTML tương tác trực tiếp (bấm Bắt đầu/Tạm dừng, Đặt lại). Trên các trình duyệt chưa hỗ trợ API này, ứng dụng tự chuyển sang chế độ dự phòng vẽ Canvas + Video PiP để bạn vẫn luôn thấy đồng hồ nổi mượt mà.',
      en: 'Chrome and Edge (116+) support the Document Picture-in-Picture API, enabling interactive Start/Pause and Reset controls inside the floating window. On browsers without Document PiP, Timer Traker falls back to a Canvas-to-Video PiP stream so the timer stays visible on top.',
    },
  },
  {
    id: 'pip-youtube',
    cat: 'video',
    q: { vi: 'Nút PiP có bật Picture-in-Picture cho video YouTube không?', en: 'Does the PiP button pop out the embedded YouTube video?' },
    a: {
      vi: 'Nút PiP của ứng dụng dành riêng cho đồng hồ Pomodoro và công việc hiện tại. Do giới hạn bảo mật cross-origin của trình duyệt, trang web không thể gọi PiP trực tiếp lên video bên trong iframe YouTube — nếu muốn tách video YouTube, bạn có thể bấm chuột phải 2 lần vào khung video hoặc dùng nút PiP gốc của trình duyệt.',
      en: 'The built-in PiP button floats your Pomodoro timer and active task. Because of browser cross-origin restrictions on YouTube iframes, web apps cannot programmatically trigger PiP on YouTube video elements — right-click the video twice or use your browser’s native video PiP icon instead.',
    },
  },
  {
    id: 'yt-embed-error',
    cat: 'video',
    q: {
      vi: 'Tại sao một số video YouTube báo lỗi không phát nhúng được (Error 150 / 153)?',
      en: 'Why do some YouTube videos fail to embed (Error 150 / 153)?',
    },
    a: {
      vi: 'Một số kênh hoặc video có bản quyền tắt quyền nhúng (Embed) trên trang web khác, hoặc bị chặn nếu mở file HTML trực tiếp qua giao thức file://. Hãy đổi sang video lofi/học tập khác cho phép nhúng hoặc mở link trực tiếp trên YouTube.',
      en: 'Some copyright-protected videos disable embedding on third-party websites, or playback fails when opened directly via file://. Try another embeddable study/lofi video or open the link directly on YouTube.',
    },
  },
  {
    id: 'notifications',
    cat: 'calendar',
    q: { vi: 'Vì sao tôi không nhận được thông báo trình duyệt khi hết giờ?', en: 'Why am I not seeing browser notifications when time is up?' },
    a: {
      vi: 'Hãy bấm biểu tượng Chuông trên Header để bật công tắc Thông báo và cấp quyền cho trình duyệt. Nếu dùng macOS/Windows, kiểm tra thêm chế độ Không làm phiền (Do Not Disturb). Trên iOS Safari, thông báo web chỉ hoạt động sau khi bạn chọn Chia sẻ → Thêm vào Màn hình chính.',
      en: 'Click the Bell icon in the Header to enable Notifications and grant browser permission. Also check OS Do Not Disturb settings. On iOS Safari, web notifications require adding the app to your Home Screen first.',
    },
  },
  {
    id: 'lunar-holidays',
    cat: 'calendar',
    q: { vi: 'Âm lịch và ngày nghỉ lễ Việt Nam được tính như thế nào?', en: 'How are Vietnamese Lunar dates and public holidays calculated?' },
    a: {
      vi: 'Ứng dụng sử dụng thuật toán thiên văn tính trực tiếp theo múi giờ Việt Nam (UTC+7) ngay trên trình duyệt — không phụ thuộc API ngoài, bao gồm Tết Nguyên Đán, Giỗ Tổ Hùng Vương (10/3 Âm lịch) và các ngày lễ Dương lịch cố định.',
      en: 'Lunar dates and holidays are computed offline in-browser using astronomical algorithms for Vietnam timezone (UTC+7), including Lunar New Year (Tet), Hung Kings’ Festival (10/3 Lunar), and fixed solar holidays.',
    },
  },
  {
    id: 'shortcuts',
    cat: 'pomo',
    q: { vi: 'Các phím tắt bàn phím nào đang được hỗ trợ?', en: 'Which keyboard shortcuts are supported?' },
    a: {
      vi: 'Space: Bắt đầu/Tạm dừng · R: Đặt lại · 1 / 2 / 3: Đổi chế độ · P: Bật/tắt PiP · V: Chế độ Xem lớn (Theater) · , (dấu phẩy): Mở Cài đặt · ?: Mở Hướng dẫn & FAQ · Esc: Đóng hộp thoại hoặc thoát Xem lớn. Bạn có thể bật/tắt phím tắt trong Cài đặt → Đồng hồ.',
      en: 'Space: Start/Pause · R: Reset · 1 / 2 / 3: Switch modes · P: Toggle PiP · V: Theater mode · , (comma): Open Settings · ?: Open Help & FAQ · Esc: Close dialogs or exit Theater. Toggle shortcuts anytime in Settings → Timer.',
    },
  },
  {
    id: 'csv-excel',
    cat: 'data',
    q: {
      vi: 'Mở file CSV xuất từ Báo cáo trong Excel có bị lỗi font tiếng Việt không?',
      en: 'Will exported CSV reports display Vietnamese characters properly in Excel?',
    },
    a: {
      vi: 'Không. File CSV được gắn sẵn UTF-8 BOM (\\uFEFF) và chuẩn hóa ký tự theo RFC 4180 nên mở trực tiếp bằng Microsoft Excel, Google Sheets hay Apple Numbers đều giữ nguyên dấu tiếng Việt và đúng cột.',
      en: 'Yes, they display cleanly. Exported CSV files include a UTF-8 BOM (\\uFEFF) and follow RFC 4180 escaping, so Vietnamese accents and columns open properly in Microsoft Excel, Google Sheets, and Apple Numbers.',
    },
  },
];

export const PLAN_TIERS = [
  {
    id: 'free',
    badge: { vi: 'Đang sử dụng', en: 'Current plan' },
    name: { vi: 'Free', en: 'Free' },
    desc: {
      vi: 'Đầy đủ công cụ tập trung hằng ngày, lưu dữ liệu ngay trên trình duyệt.',
      en: 'Everything you need for daily focus, stored locally in your browser.',
    },
    price: { monthly: { vi: '0đ', en: '$0' }, yearly: { vi: '0đ', en: '$0' } },
    period: { monthly: { vi: '/ tháng', en: '/ month' }, yearly: { vi: '/ năm', en: '/ year' } },
    cta: { vi: 'Đang sử dụng miễn phí', en: 'Active free plan' },
    active: true,
    features: {
      vi: [
        'Pomodoro tùy chỉnh, Công việc (Tasks) & Cửa sổ nổi PiP',
        'Nhúng video/playlist YouTube theo chế độ & Chế độ Xem lớn (Theater)',
        'Đếm ngược & Lịch Năm/Tháng/Tuần/Ngày kèm Âm lịch, ngày lễ VN',
        'Báo cáo hiệu suất Tuần/Tháng/Năm & Xuất CSV (UTF-8 BOM)',
        'Tùy biến giao diện, Ảnh nền kính mờ & Sao lưu JSON thủ công',
      ],
      en: [
        'Custom Pomodoro, Tasks & floating Picture-in-Picture (PiP)',
        'Per-mode YouTube video/playlist & widescreen Theater mode',
        'Countdown & Year/Month/Week/Day Calendar with Lunar dates & VN holidays',
        'Week/Month/Year Focus Reports & UTF-8 BOM CSV export',
        'Custom themes, Glass wallpapers & manual JSON backup',
      ],
    },
  },
  {
    id: 'pro',
    badge: { vi: 'Sắp ra mắt', en: 'Coming soon' },
    name: { vi: 'Pro', en: 'Pro' },
    desc: {
      vi: 'Dành cho người dùng cần đồng bộ đa thiết bị và bảng xếp hạng tập trung.',
      en: 'Designed for multi-device cloud sync, cloud history, and focus leaderboards.',
    },
    price: { monthly: { vi: '49.000đ', en: '$2.99' }, yearly: { vi: '390.000đ', en: '$24' } },
    period: { monthly: { vi: '/ tháng', en: '/ month' }, yearly: { vi: '/ năm', en: '/ year' } },
    saveNote: { vi: 'Tiết kiệm ~33%', en: 'Save ~33%' },
    cta: { vi: 'Sắp ra mắt ở bản tới', en: 'Coming in next release' },
    featured: true,
    features: {
      vi: [
        'Mọi tính năng của gói Free',
        'Đăng nhập Google SSO & tự động đồng bộ đa thiết bị (PC, Mobile)',
        'Lưu trữ lịch sử Báo cáo dài hạn trên Cloud, không lo mất cache',
        'Tham gia Bảng xếp hạng tập trung (Ranking) theo Tuần/Tháng/Năm',
        'Kho giao diện & nhắc lịch nâng cao (ưu tiên cập nhật mới)',
      ],
      en: [
        'Everything included in Free',
        'Google SSO sign-in with real-time multi-device sync (PC & Mobile)',
        'Long-term Cloud Report history — safe even if browser storage clears',
        'Opt-in Focus Leaderboard (Ranking) across Week / Month / Year',
        'Extended themes & advanced reminders (priority feature updates)',
      ],
    },
  },
];

export function filterFaqs(items, { category = 'all', query = '', lang = 'vi' } = {}) {
  const key = lang === 'en' ? 'en' : 'vi';
  const q = normalizeSearch(query);
  return items.filter(item => {
    if (category && category !== 'all' && item.cat !== category) return false;
    if (!q) return true;
    const hay = normalizeSearch(`${item.q[key]} ${item.a[key]}`);
    return hay.includes(q);
  });
}
