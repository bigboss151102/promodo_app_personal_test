/* Ngôn ngữ: t('khoá', { biến }) trả về chữ theo ngôn ngữ đang chọn. */
import { STRINGS } from './strings.js';
import { settings } from '../data/settings.repo.js';
import { $$ } from '../core/dom.js';
import { emit } from '../core/bus.js';

export const t = (k, vars = {}) => {
  let s = STRINGS[k]?.[settings.lang === 'en' ? 1 : 0] ?? k;
  if (s.includes('|') && vars.n != null) s = s.split('|')[vars.n === 1 ? 0 : 1];
  return s.replace(/\{(\w+)\}/g, (m, v) => vars[v] ?? m);
};
// Tên 3 chế độ, dùng làm biến {focus} {short} {long} trong chữ
export const modeVars = () => ({ focus: t('mode0'), short: t('mode1'), long: t('mode2') });
export const locale = () => (settings.lang === 'en' ? 'en-US' : 'vi-VN');
export const fmtDate = d => d.toLocaleDateString(locale(), { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
export const capitalize = s => s.replace(/^./, c => c.toUpperCase());

/* Dịch chữ cố định trong HTML (data-i18n, data-i18n-ph, data-i18n-title),
   rồi báo 'lang:changed' để từng component vẽ lại phần chữ của mình. */
export function applyLang() {
  document.documentElement.lang = settings.lang;
  const v = modeVars();
  $$('[data-i18n]').forEach(el => (el.textContent = t(el.dataset.i18n, v)));
  $$('[data-i18n-ph]').forEach(el => (el.placeholder = t(el.dataset.i18nPh)));
  $$('[data-i18n-title]').forEach(el => (el.title = t(el.dataset.i18nTitle)));
  $$('#setModal select[data-set=warnBefore] option, #setModal select[data-set=eventRemind] option').forEach(o => {
    if (+o.value) o.textContent = t('minBefore', { n: +o.value });
  });
  emit('lang:changed');
}
