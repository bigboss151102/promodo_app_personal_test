import { toDate } from './date.js';
import { toLunar } from './lunar.js';

/* Ngày lễ Việt Nam: luôn hiện sẵn trên Lịch, không cần tạo sự kiện.
   'ngày/tháng': [emoji, tên tiếng Việt, tên tiếng Anh, 1 = ngày nghỉ lễ, tên khác (để không trùng với sự kiện cùng tên), áp dụng từ năm] */
export const SOLAR_HOLIDAYS = {
  '1/1': ['🎉', 'Tết Dương lịch', "New Year's Day", 1, ['Năm mới', 'New Year']],
  '14/2': ['💝', 'Lễ Tình nhân', "Valentine's Day"],
  '8/3': ['💐', 'Quốc tế Phụ nữ', "International Women's Day"],
  '30/4': ['🕊️', 'Giải phóng miền Nam', 'Reunification Day', 1],
  '1/5': ['👷', 'Quốc tế Lao động', 'Labour Day', 1],
  '1/6': ['🎈', 'Quốc tế Thiếu nhi', "Children's Day"],
  '27/7': ['🕯️', 'Thương binh Liệt sĩ', "Martyrs' Day"],
  '2/9': ['⭐', 'Quốc khánh', 'National Day', 1],
  '20/10': ['🌷', 'Phụ nữ Việt Nam', "Vietnamese Women's Day"],
  '20/11': ['📚', 'Nhà giáo Việt Nam', "Teachers' Day"],
  '24/11': ['🎭', 'Ngày Văn hóa Việt Nam', 'Vietnam Culture Day', 1, null, 2026], // Nghị quyết 28/2026/QH16
  '22/12': ['🎖️', 'Quân đội Nhân dân', "People's Army Day"],
  '24/12': ['✨', 'Đêm Giáng sinh', 'Christmas Eve'],
  '25/12': ['🎄', 'Giáng sinh', 'Christmas'],
};
export const LUNAR_HOLIDAYS = {
  '1/1': ['🧧', 'Tết Nguyên Đán', 'Lunar New Year', 1],
  '2/1': ['🧧', 'Mùng 2 Tết', 'Tet holiday', 1],
  '3/1': ['🧧', 'Mùng 3 Tết', 'Tet holiday', 1],
  '15/1': ['🏮', 'Rằm tháng Giêng', 'Lantern Festival'],
  '3/3': ['🍡', 'Tết Hàn thực', 'Cold Food Festival'],
  '10/3': ['🏯', 'Giỗ Tổ Hùng Vương', 'Hung Kings Festival', 1],
  '15/4': ['🌸', 'Lễ Phật đản', "Buddha's Birthday"],
  '5/5': ['🍃', 'Tết Đoan Ngọ', 'Doan Ngo Festival'],
  '15/7': ['🙏', 'Lễ Vu Lan', 'Vu Lan Festival'],
  '15/8': ['🥮', 'Tết Trung thu', 'Mid-Autumn Festival'],
  '23/12': ['🐟', 'Ông Công Ông Táo', 'Kitchen Gods Day'],
};
export const NEW_YEARS_EVE = ['🎆', 'Giao thừa', "Lunar New Year's Eve", 1]; // ngày cuối tháng Chạp
const holCache = {};
// Các ngày lễ rơi vào ngày s ("YYYY-MM-DD")
export function holidaysOn(s) {
  if (holCache[s]) return holCache[s];
  const d = toDate(s),
    l = toLunar(d),
    out = [];
  const sol = SOLAR_HOLIDAYS[`${d.getDate()}/${d.getMonth() + 1}`];
  if (!l.leap && LUNAR_HOLIDAYS[`${l.day}/${l.month}`]) out.push(LUNAR_HOLIDAYS[`${l.day}/${l.month}`]);
  const nx = toLunar(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  if (nx.day === 1 && nx.month === 1 && !nx.leap) out.push(NEW_YEARS_EVE);
  if (sol && !(sol[5] > d.getFullYear())) out.push(sol);
  return (holCache[s] = out);
}
export const holName = (h, lang) => h[lang === 'en' ? 2 : 1];
export const isDayOff = s => holidaysOn(s).some(h => h[3]);
// Bỏ ngày lễ trùng tên với một sự kiện đã có trong ngày (vd. sự kiện "Giáng sinh" mặc định ở Đếm ngược)
export const withoutDuplicates = (hols, evs) =>
  hols.filter(h => {
    const names = [h[1], h[2], ...(h[4] || [])].map(x => x.toLowerCase());
    return !evs.some(e => names.includes(e.name.trim().toLowerCase()));
  });
