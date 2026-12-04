// Xử lý ngày giờ (không phụ thuộc giao diện)
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const startOfToday = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};
export const daysLeft = s => Math.round((toDate(s) - startOfToday()) / 864e5);
export const nowMin = () => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};
// Giờ dạng "HH:MM" ⇄ số phút trong ngày
export const toMin = s => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};
export const fromMin = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
// "dd/mm"
export const dm = s => {
  const d = toDate(s);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
