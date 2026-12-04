/* Language: t('key', { vars }) returns the text in the currently selected language. */
import { STRINGS } from './strings.js';
import { settings } from '../data/settings.repo.js';
import { $$ } from '../core/dom.js';
import { emit } from '../core/bus.js';

export const t = (k, vars = {}) => {
  let s = STRINGS[k]?.[settings.lang === 'en' ? 1 : 0] ?? k;
  if (s.includes('|') && vars.n != null) s = s.split('|')[vars.n === 1 ? 0 : 1];
  return s.replace(/\{(\w+)\}/g, (m, v) => vars[v] ?? m);
};
// Names of the 3 modes, used as the {focus} {short} {long} variables in text
export const modeVars = () => ({ focus: t('mode0'), short: t('mode1'), long: t('mode2') });
export const locale = () => (settings.lang === 'en' ? 'en-US' : 'vi-VN');
export const fmtDate = d => d.toLocaleDateString(locale(), { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
export const capitalize = s => s.replace(/^./, c => c.toUpperCase());

/* Translate static text in the HTML (data-i18n, data-i18n-ph, data-i18n-title),
   then emit 'lang:changed' so each component re-renders its own text. */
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
