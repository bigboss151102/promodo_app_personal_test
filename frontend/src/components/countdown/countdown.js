/* Countdown: large card (selected event) + event list */
import html from './countdown.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { allEvents, activeEventId, setActiveEvent, isFixedEvent } from '../../data/events.repo.js';
import { pad } from '../../lib/date.js';
import { toLunar } from '../../lib/lunar.js';
import { eventTime, sortEvents } from '../../lib/event-time.js';
import { sameId } from '../../lib/id.js';
import { t } from '../../i18n/i18n.js';
import { whenParts, partHTML, status, evIcon } from '../events/format.js';
import { deleteEvent } from '../events/actions.js';
import { openAdd, openEdit } from './add-event-modal.js';

// Event shown in the large card: the selected event, or the nearest one if none is selected
const heroEvent = () => {
  const list = sortEvents(allEvents());
  return list.find(e => sameId(e.id, activeEventId())) || list[0];
};

export function renderHero() {
  const e = heroEvent(),
    h = $('#hero');
  if (!e) {
    h.innerHTML = `<div class="hero-emoji"><i class="bi bi-calendar-heart" aria-hidden="true"></i></div><div class="hero-title">${t('noEvTitle')}</div><div class="hero-date">${t('noEvSub')}</div>`;
    return;
  }
  const target = eventTime(e),
    diff = target - new Date();
  let units;
  if (diff > 0) {
    const s = Math.floor(diff / 1000);
    units = [
      [Math.floor(s / 86400), 'uDays'],
      [Math.floor((s % 86400) / 3600), 'uHours'],
      [Math.floor((s % 3600) / 60), 'uMins'],
      [s % 60, 'uSecs'],
    ];
  }
  const l = toLunar(target);
  const parts = whenParts(e);
  if (settings.showLunar) parts.push(['moon-stars', `${t('lunar')} ${l.day}/${l.month}${l.leap ? t('leapShort') : ''}`]);
  h.innerHTML = `
      <div class="hero-emoji">${evIcon(e)}</div>
      <div class="hero-title">${esc(e.name)}</div>
      <div class="when">${parts.map(x => partHTML(x, 'chip')).join('')}</div>
      ${
        units
          ? `<div class="units">${units.map(([v, k], i) => `<div class="unit"><b>${i ? pad(v) : v}</b><small>${t(k)}</small></div>`).join('')}</div>`
          : `<div style="margin-top:20px"><span class="badge">${status(e)[0]}</span></div>`
      }`;
}

export function renderList() {
  const list = sortEvents(allEvents()),
    cur = heroEvent();
  $('#list').innerHTML = list.length
    ? list
        .map(e => {
          const [st, cls] = status(e);
          return `<div class="item ${cur && e.id === cur.id ? 'active' : ''}" data-id="${e.id}">
        <div class="em">${evIcon(e)}</div>
        <div class="info">
          <div class="name">${esc(e.name)}</div>
          <div class="date">${whenParts(e)
            .map(x => partHTML(x))
            .join('')}</div>
        </div>
        <span class="badge ${cls}">${st}</span>
        <div class="item-acts">
          ${isFixedEvent(e) ? '' : `<button class="edit-btn" title="${t('editEvent')}" data-edit="${e.id}"><i class="bi bi-pencil" aria-hidden="true"></i></button>`}
          <button class="del" title="${t('del')}" data-del="${e.id}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>
      </div>`;
        })
        .join('')
    : `<div class="empty">${t('emptyList')}</div>`;
}
const render = () => {
  renderHero();
  renderList();
};

export const mountCountdown = () => mount('countdown', html);
export function initCountdown() {
  $('#list').onclick = ev => {
    const del = ev.target.closest('[data-del]');
    if (del) return deleteEvent(del.dataset.del);
    const edit = ev.target.closest('[data-edit]');
    if (edit) return openEdit(edit.dataset.edit);
    const item = ev.target.closest('.item');
    if (item) {
      setActiveEvent(item.dataset.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  $('#addOpen').onclick = () => openAdd();
  on('events:changed', render);
  on('lang:changed', render);
}
