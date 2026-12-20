/* Calendar → Month view */
import { $, esc } from '../../core/dom.js';
import { settings } from '../../data/settings.repo.js';
import { ymd } from '../../lib/date.js';
import { toLunar } from '../../lib/lunar.js';
import { t } from '../../i18n/i18n.js';
import { WEEKDAYS } from '../../i18n/strings.js';
import { timeLabel, evPrefix, holIcon, calColorClass } from '../events/format.js';
import { cal, calHolidays, isOff, holLabel } from './state.js';

export function renderMonth(byDate) {
  const y = cal.view.getFullYear(),
    m = cal.view.getMonth(),
    ws = settings.weekStart;
  const offset = (new Date(y, m, 1).getDay() - ws + 7) % 7;
  const weeks = Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7);
  const todayS = ymd(new Date());
  let html = [0, 1, 2, 3, 4, 5, 6]
    .map(i => {
      const wd = (ws + i) % 7;
      return `<div class="wd ${wd === 0 ? 'sun' : ''}">${WEEKDAYS[settings.lang === 'en' ? 'en' : 'vi'][wd]}</div>`;
    })
    .join('');
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(y, m, 1 - offset + i),
      s = ymd(d),
      l = toLunar(d);
    const evs = byDate[s] || [],
      hols = calHolidays(s, evs);
    const chips = [
      ...hols.map(h => `<span class="ev hol ${h[3] ? 'off' : ''}">${holIcon(h)} ${esc(holLabel(h))}</span>`),
      ...evs.map(
        e =>
          `<span class="ev ${calColorClass(e)}${e.done ? ' is-done' : ''}" data-eid="${e.id}">${e.time && e.date === s ? e.time + ' ' : ''}${esc(e.name)}</span>`,
      ),
    ];
    const lunar = !settings.showLunar ? '' : l.day === 1 ? `${l.day}/${l.month}${l.leap ? t('leapShort') : ''}` : l.day;
    const cls = ['day', d.getMonth() !== m && 'out', d.getDay() === 0 && 'sun', isOff(s) && 'off', s === todayS && 'is-today', s === cal.selDay && 'sel']
      .filter(Boolean)
      .join(' ');
    html += `<button class="${cls}" data-date="${s}" title="${esc([...hols.map(h => holLabel(h)), ...evs.map(e => `${evPrefix(e)}${e.time ? timeLabel(e) + ' ' : ''}${e.name}`)].join('\n'))}">
        <span class="d-top"><span class="ld ${l.day === 1 || l.day === 15 ? 'hl' : ''}">${lunar}</span><span class="sd">${d.getDate()}</span></span>
        <span class="evs">${chips.slice(0, 2).join('')}${chips.length > 2 ? `<span class="more">${t('more', { n: chips.length - 2 })}</span>` : ''}</span>
      </button>`;
  }
  const g = $('#calGrid');
  g.className = 'cal-grid';
  g.removeAttribute('style');
  g.innerHTML = html;
}
