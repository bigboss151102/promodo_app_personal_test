/* Bảng chọn ngày giờ theo giao diện app (flatpickr). Trên điện thoại flatpickr tự dùng bảng chọn có sẵn của máy.
   Giá trị thật vẫn nằm trong ô gốc: "YYYY-MM-DDTHH:MM" (datetime) hoặc "YYYY-MM-DD" (date). */
import flatpickr from 'flatpickr';
import { Vietnamese } from 'flatpickr/dist/esm/l10n/vn.js';
import { settings } from '../data/settings.repo.js';
import { clearErrors } from './form.js';

const PICK = {
  datetime: { type: 'datetime-local', fmt: 'Y-m-d\\TH:i', alt: ['d/m/Y · H:i', 'M j, Y · H:i'] },
  date: { type: 'date', fmt: 'Y-m-d', alt: ['d/m/Y', 'M j, Y'] },
};
export function picker(el, mode, value = '') {
  el._flatpickr?.destroy();
  el.type = PICK[mode].type;
  el.defaultValue = el.value = value; // flatpickr đổi ô gốc thành type=hidden, ô ẩn lấy giá trị từ thuộc tính value
  const en = settings.lang === 'en';
  flatpickr(el, {
    locale: { ...(en ? flatpickr.l10ns.default : Vietnamese), firstDayOfWeek: settings.weekStart },
    enableTime: mode === 'datetime',
    time_24hr: true,
    minuteIncrement: 5,
    dateFormat: PICK[mode].fmt,
    altInput: true,
    altFormat: PICK[mode].alt[en ? 1 : 0],
    onChange: (dates, str, fp) => {
      const f = fp.input.form;
      if (f?.querySelector('.invalid')) clearErrors(f);
    },
  });
}
