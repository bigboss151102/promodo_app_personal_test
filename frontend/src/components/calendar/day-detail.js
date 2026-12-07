/* Calendar: details of the selected day (below the grid) */
import { $, esc } from '../../core/dom.js';
import { settings } from '../../data/settings.repo.js';
import { isFixedEvent } from '../../data/events.repo.js';
import { toDate, daysLeft } from '../../lib/date.js';
import { toLunar, canChi } from '../../lib/lunar.js';
import { t, fmtDate, capitalize } from '../../i18n/i18n.js';
import { timeLabel, evIcon, holIcon } from '../events/format.js';
import { deleteEvent, showInCountdown } from '../events/actions.js';
import { openAdd, openEdit } from '../countdown/add-event-modal.js';
import { cal, calHolidays, holLabel } from './state.js';

const tag = (ic, h, cls = '') => `<span class="tag ${cls}"><i class="bi bi-${ic} ic" aria-hidden="true"></i><span>${h}</span></span>`;

export function renderDayDetail(evs) {
  const d = toDate(cal.selDay),
    dl = daysLeft(cal.selDay);
  const rel = dl === 0 ? t('today') : dl > 0 ? t('relIn', { n: dl }) : t('relAgo', { n: -dl }),
    l = toLunar(d),
    hols = calHolidays(cal.selDay, evs);
  $('#dayDetail').innerHTML = `
      <div class="dd-head">
        <div>
          <div class="dd-title">${capitalize(fmtDate(d))}</div>
          <div class="dd-meta">
            ${tag(dl === 0 ? 'calendar-check' : dl > 0 ? 'hourglass-split' : 'clock-history', rel, dl === 0 ? 'now' : '')}
            ${settings.showLunar ? tag('moon-stars', `${t('lunar')} <b>${l.day}/${l.month}${l.leap ? t('leapShort') : ''}</b> - ${canChi(l.year)}`) : ''}
          </div>
        </div>
        <button class="btn btn-primary btn-sm" data-add-ev><i class="bi bi-plus-lg ic" aria-hidden="true"></i> ${t('addEvent')}</button>
      </div>
      <div class="dd-list">${evs.length || hols.length ? '' : `<div class="dd-empty">${t('dayEmpty')}</div>`}${hols
        .map(
          h => `
        <div class="dd-item hol ${h[3] ? 'off' : ''}">
          <span>${holIcon(h)}</span>
          <span class="tm all">${t(h[3] ? 'dayOff' : 'holiday')}</span>
          <span class="n">${esc(holLabel(h))}</span>
        </div>`,
        )
        .join('')}${evs
        .map(
          e => `
        <div class="dd-item p0" data-id="${e.id}">
          <span>${evIcon(e)}</span>
          <span class="tm ${e.time ? '' : 'all'}">${timeLabel(e)}</span>
          <span class="n" data-go title="${t('viewCountdown')}">${esc(e.name)}</span>
          <span class="item-acts">
            ${isFixedEvent(e) ? '' : `<button class="edit-btn" data-edit="${e.id}" title="${t('editEvent')}"><i class="bi bi-pencil" aria-hidden="true"></i></button>`}
            <button class="del" data-del="${e.id}" title="${t('del')}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
          </span>
        </div>`,
        )
        .join('')}</div>`;
}

export function initDayDetail() {
  $('#dayDetail').onclick = e => {
    const del = e.target.closest('[data-del]');
    if (del) return deleteEvent(del.dataset.del);
    const edit = e.target.closest('[data-edit]');
    if (edit) return openEdit(edit.dataset.edit);
    if (e.target.closest('[data-add-ev]')) return openAdd({ date: cal.selDay, allDay: true });
    if (e.target.closest('[data-go]')) showInCountdown(e.target.closest('[data-id]').dataset.id);
  };
}
