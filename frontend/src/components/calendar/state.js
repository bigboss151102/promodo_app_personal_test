/* Trạng thái của Lịch, dùng chung cho các chế độ xem và kéo thả */
import { store } from '../../core/storage.js';
import { ymd } from '../../lib/date.js';
import { settings } from '../../data/settings.repo.js';
import { holidaysOn, holName, isDayOff, withoutDuplicates } from '../../lib/holidays.js';

const view = new Date();
view.setDate(1);
let mode = store.get('calMode', 'month');
if (!['day', 'week', 'month', 'year'].includes(mode)) mode = 'month';

export const cal = {
  view, // tháng đang xem (chế độ Tháng / Năm)
  selDay: ymd(new Date()), // ngày đang chọn; chế độ Tuần/Ngày xem quanh ngày này
  mode, // 'day' | 'week' | 'month' | 'year'
};
export const HOUR = 48,
  SNAP = 15; // px cho mỗi giờ trong lưới · bước kéo thả (phút)
export const coarse = matchMedia('(pointer: coarse)'); // màn hình cảm ứng

// Ngày lễ theo cài đặt "Hiện ngày lễ Việt Nam"
export const calHolidays = (s, evs) => (settings.showHolidays ? withoutDuplicates(holidaysOn(s), evs) : []);
export const isOff = s => settings.showHolidays && isDayOff(s); // ngày nghỉ lễ: số ngày tô đỏ như Chủ nhật
export const holLabel = h => holName(h, settings.lang);
