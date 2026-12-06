/* Calendar → Year view: 12 mini months, each always 6 rows like the Mac's Calendar */
import { $, esc } from '../../core/dom.js';
import { settings } from '../../data/settings.repo.js';
import { ymd } from '../../lib/date.js';
import { t } from '../../i18n/i18n.js';
import { WEEKDAYS } from '../../i18n/strings.js';
import { evPrefix } from '../events/format.js';
import { cal, calHolidays, isOff, holLabel } from './state.js';

export function renderYear(byDate) {
  const y = cal.view.getFullYear(),
    ws = settings.weekStart,
    en = settings.lang === 'en',
    todayS = ymd(new Date());
  const wds = [0, 1, 2, 3, 4, 5, 6]
    .map(i => {
      const wd = (ws + i) % 7,
        n = WEEKDAYS[en ? 'en' : 'vi'][wd];
      return `<span class="ym-wd ${wd === 0 ? 'sun' : ''}">${en ? n[0] : n}</span>`;
    })
    .join('');
  let html = '';
  for (let m = 0; m < 12; m++) {
    const offset = (new Date(y, m, 1).getDay() - ws + 7) % 7;
    const name = t('monthName', { m: en ? new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long' }) : m + 1 });
    let days = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, 1 - offset + i),
        s = ymd(d),
        out = d.getMonth() !== m;
      const hols = out ? [] : calHolidays(s, byDate[s] || []);
      const cls = [
        'yd',
        out && 'out',
        d.getDay() === 0 && 'sun',
        !out && isOff(s) && 'off',
        !out && byDate[s] && 'has',
        !out && s === todayS && 'is-today',
        !out && s === cal.selDay && 'sel',
      ]
        .filter(Boolean)
        .join(' ');
      const tip = [...hols.map(h => `${h[0]} ${holLabel(h)}`), ...(out ? [] : byDate[s] || []).map(e => `${evPrefix(e)}${e.name}`)].join('\n');
      days += `<button class="${cls}" data-yd="${s}"${tip ? ` title="${esc(tip)}"` : ''}>${d.getDate()}</button>`;
    }
    html += `<div class="ym"><button class="ym-name" data-month="${m}">${name}</button><div class="ym-grid">${wds}${days}</div></div>`;
  }
  const g = $('#calGrid');
  g.className = 'cal-year';
  g.removeAttribute('style');
  g.innerHTML = html;
}
