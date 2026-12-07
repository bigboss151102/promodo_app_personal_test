import { toDate } from './date.js';
import { toLunar } from './lunar.js';

/* Vietnamese holidays: always shown on the Calendar, no need to create events.
   'day/month': [bootstrapIcon, Vietnamese name, English name, 1 = public day off, alternative names (to avoid duplicating a same-named event), applies from year] */
export const SOLAR_HOLIDAYS = {
  '1/1': ['stars', 'Tết Dương lịch', "New Year's Day", 1, ['Năm mới', 'New Year']],
  '14/2': ['heart', 'Lễ Tình nhân', "Valentine's Day"],
  '8/3': ['flower1', 'Quốc tế Phụ nữ', "International Women's Day"],
  '30/4': ['peace', 'Giải phóng miền Nam', 'Reunification Day', 1],
  '1/5': ['tools', 'Quốc tế Lao động', 'Labour Day', 1],
  '1/6': ['balloon', 'Quốc tế Thiếu nhi', "Children's Day"],
  '27/7': ['brightness-high', 'Thương binh Liệt sĩ', "Martyrs' Day"],
  '2/9': ['flag', 'Quốc khánh', 'National Day', 1],
  '20/10': ['flower3', 'Phụ nữ Việt Nam', "Vietnamese Women's Day"],
  '20/11': ['book', 'Nhà giáo Việt Nam', "Teachers' Day"],
  '24/11': ['palette', 'Ngày Văn hóa Việt Nam', 'Vietnam Culture Day', 1, null, 2026], // Resolution 28/2026/QH16
  '22/12': ['award', 'Quân đội Nhân dân', "People's Army Day"],
  '24/12': ['moon-stars', 'Đêm Giáng sinh', 'Christmas Eve'],
  '25/12': ['tree', 'Giáng sinh', 'Christmas'],
};
export const LUNAR_HOLIDAYS = {
  '1/1': ['envelope-paper-heart', 'Tết Nguyên Đán', 'Lunar New Year', 1],
  '2/1': ['envelope-paper-heart', 'Mùng 2 Tết', 'Tet holiday', 1],
  '3/1': ['envelope-paper-heart', 'Mùng 3 Tết', 'Tet holiday', 1],
  '15/1': ['lamp', 'Rằm tháng Giêng', 'Lantern Festival'],
  '3/3': ['cup-hot', 'Tết Hàn thực', 'Cold Food Festival'],
  '10/3': ['bank', 'Giỗ Tổ Hùng Vương', 'Hung Kings Festival', 1],
  '15/4': ['flower2', 'Lễ Phật đản', "Buddha's Birthday"],
  '5/5': ['sun', 'Tết Đoan Ngọ', 'Doan Ngo Festival'],
  '15/7': ['heart', 'Lễ Vu Lan', 'Vu Lan Festival'],
  '15/8': ['moon-stars', 'Tết Trung thu', 'Mid-Autumn Festival'],
  '23/12': ['fire', 'Ông Công Ông Táo', 'Kitchen Gods Day'],
};
export const NEW_YEARS_EVE = ['stars', 'Giao thừa', "Lunar New Year's Eve", 1]; // last day of the 12th lunar month
const holCache = {};
// Holidays falling on day s ("YYYY-MM-DD")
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
// Drop holidays whose name matches an existing event on that day (e.g. the default "Christmas" event in Countdown)
export const withoutDuplicates = (hols, evs) =>
  hols.filter(h => {
    const names = [h[1], h[2], ...(h[4] || [])].map(x => x.toLowerCase());
    return !evs.some(e => names.includes(e.name.trim().toLowerCase()));
  });
