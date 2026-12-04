/* Cài đặt của người dùng.
   `settings` là một object dùng chung cho cả app: đọc trực tiếp settings.xxx, đổi xong thì gọi saveSettings(). */
import { source, persist } from './source.js';
import { store } from '../core/storage.js';

export const DEFAULT_SETTINGS = {
  lang: 'vi',
  theme: 'light',
  custom: { bg: '#eef7f2', accent: '#2e9d6a' },
  minutes: [25, 5, 15],
  longInterval: 4, // nghỉ dài sau bao nhiêu phiên Tập trung
  autoFocus: true,
  autoBreak: true, // tự bắt đầu phiên tiếp theo khi hết giờ
  modeAutoStart: true, // bấm chọn chế độ là chạy luôn
  autoComplete: true, // tự đánh dấu xong việc khi đủ số phiên
  shortcuts: true,
  music: [
    'https://www.youtube.com/watch?v=lTRiuFIWV54', // 1 A.M Study Session – Lofi Girl
    'https://www.youtube.com/watch?v=n61ULEU7CO0', // Best of lofi hip hop 2021 – Lofi Girl
    'https://www.youtube.com/watch?v=tRsQsTMvPNg', // Claude FM
  ],
  musicAuto: true,
  musicVol: 40,
  bellSound: 'bell',
  bellRepeat: 3,
  bellVol: 70,
  tick: false,
  tickVol: 30,
  notify: false,
  warnBefore: 0, // phút; 0 = tắt
  eventRemind: 0, // phút; 0 = tắt
  defaultTab: 'last',
  weekStart: 1, // 1 = Thứ 2, 0 = Chủ nhật
  showLunar: true,
  showHolidays: true,
  wallpaper: 'none', // hình nền: 'none' | khoá ảnh có sẵn | 'upload'
  bgDim: 30,
  panelClear: 55, // % làm tối nền · % trong suốt của khung
};

export const settings = structuredClone(DEFAULT_SETTINGS);
const replace = obj => {
  Object.keys(settings).forEach(k => delete settings[k]);
  Object.assign(settings, structuredClone(obj));
};

export async function loadSettings() {
  const stored = await source.read('settings', {});
  // Chuyển đổi dữ liệu từ phiên bản cũ
  if (stored.accent && !stored.theme) {
    if (stored.accent !== '#ad594e' || stored.bg !== '#faf7f2') {
      stored.theme = 'custom';
      stored.custom = { bg: stored.bg, accent: stored.accent };
    }
  }
  delete stored.accent;
  delete stored.bg;
  store.del('texts'); // chữ tự sửa của chế độ Chỉnh sửa cũ (đã bỏ)
  replace({ ...DEFAULT_SETTINGS, ...stored });
}
export const saveSettings = () => persist('settings', settings);
// Khôi phục mặc định (giữ lại một số khoá, vd. ngôn ngữ)
export function resetSettings(keep = {}) {
  replace({ ...DEFAULT_SETTINGS, ...keep });
  return saveSettings();
}
