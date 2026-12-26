/* Countdown & Deadline Pro: large hero card, smart filter toolbar, and urgency-aware deadline/event list */
import html from './countdown.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { allEvents, findEvent, activeEventId, setActiveEvent, isFixedEvent } from '../../data/events.repo.js';
import { allTasks } from '../../data/tasks.repo.js';
import { allSessions } from '../../data/sessions.repo.js';
import { pad } from '../../lib/date.js';
import { toLunar } from '../../lib/lunar.js';
import {
  isDeadline,
  getPriority,
  getUrgency,
  deadlineTargetTime,
  getTimeProgress,
  sortDeadlines,
  filterEvents,
  countByTabs,
  buildFocusStatsIndex,
  extractSafeUrl,
} from '../../lib/deadline.js';
import { sameId } from '../../lib/id.js';
import { t } from '../../i18n/i18n.js';
import { whenParts, partHTML, status, evIcon, tagLabel, priorityLabel } from '../events/format.js';
import { deleteEvent, toggleDoneAction, focusDeadline, exportEventsIcs } from '../events/actions.js';
import { openAdd, openEdit } from './add-event-modal.js';

let activeFilter = 'todo';
let searchQuery = '';
let lastHeroSig = '';
let focusStatsIndex = null;
let countdownDirty = true;
let searchDebounce = 0;

const EMPTY_STATS = { sessionsCount: 0, totalMinutes: 0, linkedTasksCount: 0 };

const isCountHidden = () => !!$('#panel-count')?.hidden;

function getFocusStatsIndex() {
  if (!focusStatsIndex) focusStatsIndex = buildFocusStatsIndex(allTasks(), allSessions());
  return focusStatsIndex;
}

function getFocusStatsFor(eventId) {
  return getFocusStatsIndex().get(String(eventId)) || EMPTY_STATS;
}

const FILTER_TABS = [
  ['todo', 'dlFilterTodo'],
  ['overdue', 'dlFilterOverdue'],
  ['week', 'dlFilterWeek'],
  ['done', 'dlFilterDone'],
  ['events', 'dlFilterEvents'],
];

function currentFilteredList() {
  return filterEvents(allEvents(), { tab: activeFilter, query: searchQuery });
}

// Event shown in Hero: selected event if still exists, else top of filtered list, else top of sorted all
function heroEvent() {
  const activeId = activeEventId();
  if (activeId != null) {
    const selected = findEvent(activeId);
    if (selected) return selected;
  }
  const filtered = currentFilteredList();
  if (filtered.length) return filtered[0];
  return sortDeadlines(allEvents())[0];
}

function buildCountdownUnits(e, now) {
  const target = deadlineTargetTime(e);
  const diff = target.getTime() - now.getTime();
  if (diff <= 0 || (isDeadline(e) && e.done)) return null;
  const s = Math.floor(diff / 1000);
  return [
    [Math.floor(s / 86400), 'uDays'],
    [Math.floor((s % 86400) / 3600), 'uHours'],
    [Math.floor((s % 3600) / 60), 'uMins'],
    [s % 60, 'uSecs'],
  ];
}

export function renderHero(forceFull = false) {
  const h = $('#hero');
  if (!h) return;
  if (!forceFull && (document.hidden || isCountHidden())) return;
  const e = heroEvent();
  const now = new Date();

  if (!e) {
    if (!forceFull && lastHeroSig === '__empty__' && h.firstElementChild) return;
    lastHeroSig = '__empty__';
    h.className = 'card hero';
    h.innerHTML = `<div class="hero-emoji"><i class="bi bi-calendar-heart" aria-hidden="true"></i></div><div class="hero-title">${t('noEvTitle')}</div><div class="hero-date">${t('noEvSub')}</div>`;
    return;
  }

  const dl = isDeadline(e);
  const urgency = getUrgency(e, now);
  const units = buildCountdownUnits(e, now);
  const statusText = units ? '' : status(e, now)[0];
  const stats = dl ? getFocusStatsFor(e.id) : null;
  const progress = dl ? getTimeProgress(e, now) : null;
  const sig = [
    e.id,
    e.updatedAt || '',
    e.done ? 1 : 0,
    urgency,
    units ? 'u' : `b:${statusText}`,
    stats ? `${stats.sessionsCount}:${stats.totalMinutes}` : '',
    progress ?? '',
    settings.lang,
    settings.showLunar ? 1 : 0,
  ].join('|');

  // Fast 1s tick path: update only changed unit numbers (or skip completely when no live countdown units)
  if (!forceFull && sig === lastHeroSig) {
    if (!units) return;
    const bEls = h.querySelectorAll('.unit b');
    if (bEls.length === 4) {
      units.forEach(([v], i) => {
        const nextTxt = i ? pad(v) : String(v);
        if (bEls[i].textContent !== nextTxt) bEls[i].textContent = nextTxt;
      });
      return;
    }
  }
  lastHeroSig = sig;

  h.className = `card hero${urgency === 'overdue' ? ' is-overdue' : urgency === 'done' ? ' is-done' : ''}`;
  const target = deadlineTargetTime(e);
  const l = toLunar(target);
  const parts = whenParts(e);
  if (settings.showLunar) parts.push(['moon-stars', `${t('lunar')} ${l.day}/${l.month}${l.leap ? t('leapShort') : ''}`]);
  const prio = getPriority(e);
  const safeUrl = extractSafeUrl(e.note);

  const metaChips = [];
  if (dl) metaChips.push(`<span class="hero-meta-chip prio-${prio}"><i class="dl-dot p-${prio}"></i>${esc(priorityLabel(e))}</span>`);
  if (e.tag) metaChips.push(`<span class="hero-meta-chip"><i class="bi bi-tag ic" aria-hidden="true"></i>${esc(tagLabel(e.tag))}</span>`);
  if (stats && stats.sessionsCount > 0) {
    metaChips.push(
      `<span class="hero-meta-chip"><i class="bi bi-stopwatch ic" aria-hidden="true"></i>${esc(t('dlFocusStat', { n: stats.sessionsCount, m: stats.totalMinutes }))}</span>`,
    );
  }

  h.innerHTML = `
      <div class="hero-emoji">${evIcon(e)}</div>
      ${metaChips.length ? `<div class="hero-meta">${metaChips.join('')}</div>` : ''}
      <div class="hero-title">${esc(e.name)}</div>
      <div class="when">${parts.map(x => partHTML(x, 'chip')).join('')}</div>
      ${
        units
          ? `<div class="units">${units.map(([v, k], i) => `<div class="unit"><b>${i ? pad(v) : v}</b><small>${t(k)}</small></div>`).join('')}</div>`
          : `<div class="hero-status-wrap"><span class="badge">${statusText}</span></div>`
      }
      ${
        progress != null
          ? `<div class="hero-prog" title="${esc(t('dlProgress', { p: progress }))}"><div class="hero-prog-bar" style="width:${progress}%"></div></div>`
          : ''
      }
      ${
        e.note
          ? `<div class="hero-note">${esc(e.note)}${
              safeUrl
                ? ` <a class="hero-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-box-arrow-up-right ic" aria-hidden="true"></i>${t('dlOpenLink')}</a>`
                : ''
            }</div>`
          : ''
      }
      <div class="hero-acts">
        ${
          dl && !e.done
            ? `<button type="button" class="hero-act primary" data-hero-focus="${e.id}"><i class="bi bi-play-fill ic" aria-hidden="true"></i> ${t('dlFocusNow')}</button>`
            : ''
        }
        ${
          dl
            ? `<button type="button" class="hero-act" data-hero-done="${e.id}"><i class="bi bi-${e.done ? 'arrow-counterclockwise' : 'check2-circle'} ic" aria-hidden="true"></i> ${t(e.done ? 'dlReopen' : 'dlMarkDone')}</button>`
            : ''
        }
        <button type="button" class="hero-act" data-hero-ics="${e.id}"><i class="bi bi-calendar2-plus ic" aria-hidden="true"></i> .ics</button>
      </div>`;
}

function renderFilters() {
  const counts = countByTabs(allEvents());
  const el = $('#dlFilters');
  if (!el) return;
  el.innerHTML = FILTER_TABS.map(([id, key]) => {
    const n = counts[id] || 0;
    const cls = ['dl-ftab', id === activeFilter && 'on', id === 'overdue' && n > 0 && 'warn'].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" role="tab" aria-selected="${id === activeFilter}" data-ftab="${id}">${t(key)}<span class="dl-fcount">${n}</span></button>`;
  }).join('');
}

export function renderList(force = false) {
  if (!force && isCountHidden()) {
    countdownDirty = true;
    return;
  }
  renderFilters();
  const list = currentFilteredList();
  const cur = heroEvent();
  const now = new Date();
  const statsIndex = getFocusStatsIndex();

  $('#list').innerHTML = list.length
    ? list
        .map(e => {
          const dl = isDeadline(e);
          const prio = getPriority(e);
          const [st, cls] = status(e, now);
          const stats = dl ? statsIndex.get(String(e.id)) || null : null;
          const itemCls = [
            'item',
            cur && sameId(e.id, cur.id) && 'active',
            dl && `is-dl prio-${prio}`,
            dl && e.done && 'is-done',
            cls === 'is-overdue' && 'is-overdue',
          ]
            .filter(Boolean)
            .join(' ');
          return `<div class="${itemCls}" data-id="${e.id}">
        ${
          dl
            ? `<input type="checkbox" class="cbx round dl-cbx" data-toggle-done="${e.id}" ${e.done ? 'checked' : ''} title="${t('markDone')}" aria-label="${esc(e.name)}">`
            : `<div class="em">${evIcon(e)}</div>`
        }
        <div class="info">
          <div class="name">${esc(e.name)}</div>
          <div class="date">
            ${whenParts(e)
              .map(x => partHTML(x))
              .join('')}
            ${e.tag ? `<span class="dl-tag-pill">${esc(tagLabel(e.tag))}</span>` : ''}
            ${stats && stats.sessionsCount > 0 ? `<span class="dl-focus-pill"><i class="bi bi-stopwatch ic" aria-hidden="true"></i>${stats.sessionsCount}</span>` : ''}
            ${e.note ? `<span class="dl-note-ic" title="${esc(e.note)}"><i class="bi bi-sticky ic" aria-hidden="true"></i></span>` : ''}
          </div>
        </div>
        <span class="badge ${cls}">${st}</span>
        <div class="item-acts">
          ${dl && !e.done ? `<button type="button" class="edit-btn dl-focus-act" title="${t('dlFocusNow')}" data-focus="${e.id}"><i class="bi bi-play-fill" aria-hidden="true"></i></button>` : ''}
          <button type="button" class="edit-btn" title="${t('dlExportIcsOne')}" data-ics="${e.id}"><i class="bi bi-calendar2-plus" aria-hidden="true"></i></button>
          ${isFixedEvent(e) ? '' : `<button type="button" class="edit-btn" title="${t('editEvent')}" data-edit="${e.id}"><i class="bi bi-pencil" aria-hidden="true"></i></button>`}
          <button type="button" class="del" title="${t('del')}" data-del="${e.id}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>
      </div>`;
        })
        .join('')
    : `<div class="empty">${t(allEvents().length ? 'dlEmptyFilter' : 'emptyList')}</div>`;
}

const render = (force = false) => {
  if (!force && isCountHidden()) {
    countdownDirty = true;
    return;
  }
  countdownDirty = false;
  renderHero(true);
  renderList(true);
};

export const mountCountdown = () => mount('countdown', html);
export function initCountdown() {
  // On first load, if there are 0 incomplete deadlines but there are holidays/events, start on 'events' so list isn't empty
  const initCounts = countByTabs(allEvents());
  if (initCounts.todo === 0 && initCounts.events > 0) activeFilter = 'events';

  $('#hero').onclick = ev => {
    const focusBtn = ev.target.closest('[data-hero-focus]');
    if (focusBtn) return focusDeadline(focusBtn.dataset.heroFocus);
    const doneBtn = ev.target.closest('[data-hero-done]');
    if (doneBtn) return toggleDoneAction(doneBtn.dataset.heroDone);
    const icsBtn = ev.target.closest('[data-hero-ics]');
    if (icsBtn) {
      const target = allEvents().find(x => sameId(x.id, icsBtn.dataset.heroIcs));
      if (target) exportEventsIcs([target], target.name);
    }
  };

  $('#dlFilters').onclick = ev => {
    const btn = ev.target.closest('[data-ftab]');
    if (!btn) return;
    activeFilter = btn.dataset.ftab;
    renderList();
  };

  $('#dlSearch').oninput = ev => {
    searchQuery = ev.target.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => renderList(), 120);
  };

  $('#dlExportAll').onclick = () => {
    const list = currentFilteredList();
    exportEventsIcs(list);
  };

  $('#list').onclick = ev => {
    if (ev.target.matches('[data-toggle-done]')) return;
    const focusBtn = ev.target.closest('[data-focus]');
    if (focusBtn) return focusDeadline(focusBtn.dataset.focus);
    const icsBtn = ev.target.closest('[data-ics]');
    if (icsBtn) {
      const target = allEvents().find(x => sameId(x.id, icsBtn.dataset.ics));
      if (target) exportEventsIcs([target], target.name);
      return;
    }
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

  $('#list').onchange = ev => {
    const cbx = ev.target.closest('[data-toggle-done]');
    if (cbx) toggleDoneAction(cbx.dataset.toggleDone, cbx.checked);
  };

  $('#addOpen').onclick = () => openAdd({ kind: activeFilter === 'events' ? 'event' : 'deadline' });

  on('events:changed', () => {
    const counts = countByTabs(allEvents());
    if (activeFilter === 'events' && counts.todo > 0 && activeEventId()) {
      const cur = allEvents().find(x => sameId(x.id, activeEventId()));
      if (cur && isDeadline(cur) && !cur.done) activeFilter = 'todo';
    }
    render();
  });
  on('tasks:changed', () => {
    focusStatsIndex = null;
    render();
  });
  on('sessions:changed', () => {
    focusStatsIndex = null;
    render();
  });
  on('lang:changed', () => render());
  on('tab:changed', tab => {
    if (tab !== 'count') return;
    if (countdownDirty) render(true);
    else renderHero();
  });
}
