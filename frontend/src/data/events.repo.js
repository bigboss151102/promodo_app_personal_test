/* Events (shared by Countdown & Calendar) and the event selected in Countdown.
   Read: allEvents(), findEvent(), activeEventId() — always available immediately since data is kept in memory.
   Write: addEvent / updateEvent / removeEvent / setActiveEvent — the UI updates immediately (emits 'events:changed'),
   while saving runs in the background via src/data/source.js. */
import { source, persist } from './source.js';
import { emit } from '../core/bus.js';
import { newId, sameId, nowISO } from '../lib/id.js';
import { ymd } from '../lib/date.js';
import { t } from '../i18n/i18n.js';

let events = [],
  activeId = null;
const save = () => {
  persist('countdownEvents', events);
  persist('countdownActive', activeId);
};
const changed = () => {
  save();
  emit('events:changed');
};

const FIXED_ICONS = { 1: 'tree', 2: 'stars', 3: 'envelope-paper-heart' };
const isIconName = v => /^[a-z0-9-]+$/.test(v || '');

// First launch: preload Christmas, New Year and the upcoming Tet (fixed holidays, not editable)
function defaultEvents() {
  const thisYear = new Date().getFullYear();
  const nextTet = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03'].find(d => new Date(d + 'T23:59') >= new Date()) || '2030-02-03';
  return [
    { id: 1, fixed: true, kind: 'event', emoji: 'tree', name: t('evXmas'), date: `${new Date() > new Date(thisYear, 11, 25) ? thisYear + 1 : thisYear}-12-25` },
    { id: 2, fixed: true, kind: 'event', emoji: 'stars', name: t('evNewYear'), date: `${thisYear + 1}-01-01` },
    { id: 3, fixed: true, kind: 'event', emoji: 'envelope-paper-heart', name: t('evTet'), date: nextTet },
  ];
}
export const isFixedEvent = e => !!e && (!!e.fixed || [1, 2, 3].some(id => sameId(e.id, id)));

export async function loadEvents() {
  events = (await source.read('countdownEvents', null)) || defaultEvents();
  // Convert items from the old "Priorities" tab into events
  const oldTasks = await source.read('tasks', null);
  if (oldTasks) {
    oldTasks.filter(x => !x.done).forEach(x => events.push({ id: x.id, name: x.title, date: x.due || ymd(new Date()) }));
    source.remove('tasks');
    persist('countdownEvents', events);
  }
  let migrated = false;
  events.forEach(e => {
    if (isFixedEvent(e)) {
      const icon = FIXED_ICONS[Number(e.id)] || 'calendar-event';
      if (e.emoji !== icon || !e.fixed || e.kind !== 'event') {
        e.emoji = icon;
        e.fixed = true;
        e.kind = 'event';
        migrated = true;
      }
    } else if (e.emoji && !isIconName(e.emoji)) {
      delete e.emoji;
      migrated = true;
    }
  });
  if (migrated) persist('countdownEvents', events);
  activeId = await source.read('countdownActive', null);
}

export const allEvents = () => events;
export const findEvent = id => events.find(e => sameId(e.id, id));
export const activeEventId = () => activeId;

// fields: { name, date, kind?, priority?, tag?, note?, reminders?, emoji?, time?, end?, endDate? }
export function addEvent(fields) {
  const now = nowISO(),
    e = { id: newId(), kind: 'deadline', ...fields, createdAt: now, updatedAt: now };
  events.push(e);
  activeId = e.id;
  changed();
  return e;
}
// patch: fields to change; a null/undefined value deletes that field
export function updateEvent(id, patch) {
  const e = findEvent(id);
  if (!e || isFixedEvent(e)) return;
  Object.entries(patch).forEach(([k, v]) => {
    if (v == null) delete e[k];
    else e[k] = v;
  });
  e.updatedAt = nowISO();
  changed();
}
export function toggleEventDone(id, forceDone) {
  const e = findEvent(id);
  if (!e || isFixedEvent(e) || e.kind === 'event') return null;
  const next = forceDone !== undefined ? !!forceDone : !e.done;
  e.done = next;
  if (next) e.completedAt = nowISO();
  else delete e.completedAt;
  e.updatedAt = nowISO();
  changed();
  return next;
}
export function removeEvent(id) {
  events = events.filter(e => !sameId(e.id, id));
  if (sameId(activeId, id)) activeId = null;
  changed();
  emit('event:removed', id);
}
export function setActiveEvent(id) {
  activeId = findEvent(id)?.id ?? null;
  changed();
}
