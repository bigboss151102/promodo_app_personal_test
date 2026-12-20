/* Calendar → Week / Day view: time grid */
import { $, esc } from '../../core/dom.js';
import { settings } from '../../data/settings.repo.js';
import { pad, ymd, toDate, addDays, nowMin } from '../../lib/date.js';
import { toLunar } from '../../lib/lunar.js';
import { evStart, evEnd, timeRange, isMulti } from '../../lib/event-time.js';
import { t } from '../../i18n/i18n.js';
import { WEEKDAYS } from '../../i18n/strings.js';
import { evPrefix, holIcon, calColorClass } from '../events/format.js';
import { cal, HOUR, calHolidays, isOff, holLabel } from './state.js';

const wdName = d => WEEKDAYS[settings.lang === 'en' ? 'en' : 'vi'][d.getDay()];

// Days shown in Week / Day view
export function gridDays() {
  const d = toDate(cal.selDay);
  if (cal.mode === 'day') return [d];
  const first = addDays(d, -((d.getDay() - settings.weekStart + 7) % 7));
  return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(first, i));
}

// Overlapping events are split into narrow side-by-side columns (like Google Calendar)
function layoutDay(list) {
  const items = list
    .map(e => {
      const s = evStart(e),
        en = evEnd(e);
      return { e, s, en, vis: Math.max(en, s + 25) };
    })
    .sort((a, b) => a.s - b.s || b.en - a.en);
  let group = [],
    lanes = [],
    groupEnd = -1;
  const flush = () => {
    group.forEach(it => (it.n = lanes.length));
    group = [];
    lanes = [];
  };
  items.forEach(it => {
    if (it.s >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    let li = lanes.findIndex(end => end <= it.s);
    if (li < 0) {
      li = lanes.length;
      lanes.push(0);
    }
    lanes[li] = it.vis;
    it.lane = li;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.vis);
  });
  flush();
  return items;
}
const evBlock = ({ e, s, en, lane, n }) => {
  const h = ((en - s) * HOUR) / 60;
  return `<div class="tg-ev ${calColorClass(e)}${e.done ? ' is-done' : ''}${h < 36 ? ' short' : ''}" data-eid="${e.id}" title="${esc(`${evPrefix(e)}${e.name}\n${timeRange(e)}`)}"
      style="top:${(s * HOUR) / 60}px;height:${Math.max(h, 18) - 2}px;left:calc(${(lane * 100) / n}% + 2px);width:calc(${100 / n}% - 4px)">
      <b>${evPrefix(e)}${esc(e.name)}</b><span>${timeRange(e)}</span><i class="tg-rz"></i></div>`;
};

export function renderGrid(byDate) {
  const days = gridDays(),
    todayS = ymd(new Date()),
    g = $('#calGrid');
  const keep = g.querySelector('.tg-scroll')?.scrollTop; // keep the scroll position when changing week / re-rendering
  let head = '',
    allDay = '',
    cols = '',
    firstMin = null;
  days.forEach(d => {
    const s = ymd(d),
      evs = byDate[s] || [],
      l = toLunar(d),
      hols = calHolidays(s, evs);
    const cls = [d.getDay() === 0 && 'sun', isOff(s) && 'off', s === todayS && 'is-today', cal.mode === 'week' && s === cal.selDay && 'sel']
      .filter(Boolean)
      .join(' ');
    head += `<button class="tg-dh ${cls}" data-date="${s}"><span>${wdName(d)}</span><b>${d.getDate()}</b>${settings.showLunar ? `<small>${l.day}/${l.month}${l.leap ? t('leapShort') : ''}</small>` : ''}</button>`;
    allDay += `<div class="tg-ad" data-date="${s}">${hols.map(h => `<span class="ev hol ${h[3] ? 'off' : ''}" title="${esc(holLabel(h))}">${holIcon(h)} ${esc(holLabel(h))}</span>`).join('')}${evs
      .filter(e => !e.time || isMulti(e))
      .map(e => `<span class="ev ${calColorClass(e)}${e.done ? ' is-done' : ''}" data-eid="${e.id}" title="${esc(e.name)}">${evPrefix(e)}${esc(e.name)}</span>`)
      .join('')}</div>`;
    const timed = layoutDay(evs.filter(e => e.time && !isMulti(e)));
    timed.forEach(it => {
      if (firstMin == null || it.s < firstMin) firstMin = it.s;
    });
    cols += `<div class="tg-col ${s === todayS ? 'is-today' : ''}" data-date="${s}">${timed.map(evBlock).join('')}${s === todayS ? `<div class="tg-now" style="top:${(nowMin() * HOUR) / 60}px"></div>` : ''}</div>`;
  });
  const hours = Array.from({ length: 23 }, (_, i) => `<span style="top:${(i + 1) * HOUR}px">${pad(i + 1)}:00</span>`).join('');
  g.className = 'tg';
  g.style.setProperty('--cols', days.length);
  g.style.setProperty('--hour', HOUR + 'px');
  g.innerHTML = `<div class="tg-scroll">
      <div class="tg-top">
        <div class="tg-row"><div></div>${head}</div>
        <div class="tg-row"><div class="tg-gl">${t('allDay')}</div>${allDay}</div>
      </div>
      <div class="tg-row tg-body"><div class="tg-hours">${hours}</div>${cols}</div>
    </div>`;
  const inRange = days.some(d => ymd(d) === todayS);
  g.querySelector('.tg-scroll').scrollTop = keep ?? (Math.max(0, inRange ? nowMin() - 90 : (firstMin ?? 480) - 30) * HOUR) / 60;
}
// "Now" line in the time grid (called every minute)
export function updateNowLine() {
  const now = $('#calGrid .tg-now');
  if (now) now.style.top = (nowMin() * HOUR) / 60 + 'px';
}
