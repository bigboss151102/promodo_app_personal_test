/* Sự kiện (dùng chung cho Đếm ngược & Lịch) và sự kiện đang chọn ở Đếm ngược.
   Đọc: allEvents(), findEvent(), activeEventId() — luôn có ngay vì dữ liệu được giữ trong bộ nhớ.
   Ghi: addEvent / updateEvent / removeEvent / setActiveEvent — giao diện cập nhật ngay (phát 'events:changed'),
   phần lưu chạy nền qua src/data/source.js. */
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

// Một bản trước đã đổi emoji sự kiện thành tên icon (vd. "tree"): đổi lại thành emoji
const ICON_TO_EMOJI = {
  balloon: '🎉',
  cake2: '🎂',
  airplane: '✈️',
  book: '📚',
  briefcase: '💼',
  'pin-angle': '📌',
  heart: '❤️',
  tree: '🎄',
  'envelope-paper-heart': '🧧',
  umbrella: '🏖️',
  mortarboard: '🎓',
  star: '⭐',
  hospital: '🏥',
  trophy: '⚽',
  'cup-hot': '🍜',
  gift: '🎉',
  stars: '⭐',
  'suitcase-lg': '✈️',
  laptop: '💼',
  'heart-pulse': '🏥',
  capsule: '🏥',
  people: '❤️',
  'music-note-beamed': '🎉',
  'calendar-event': '📌',
};
const isIconName = v => /^[a-z0-9-]+$/.test(v || '');

// Lần đầu mở app: có sẵn Giáng sinh, Năm mới, Tết sắp tới
function defaultEvents() {
  const thisYear = new Date().getFullYear();
  const nextTet = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03'].find(d => new Date(d + 'T23:59') >= new Date()) || '2030-02-03';
  return [
    { id: 1, emoji: '🎄', name: t('evXmas'), date: `${new Date() > new Date(thisYear, 11, 25) ? thisYear + 1 : thisYear}-12-25` },
    { id: 2, emoji: '🎉', name: t('evNewYear'), date: `${thisYear + 1}-01-01` },
    { id: 3, emoji: '🧧', name: t('evTet'), date: nextTet },
  ];
}

export async function loadEvents() {
  events = (await source.read('countdownEvents', null)) || defaultEvents();
  // Chuyển các việc từ tab "Ưu tiên" cũ thành sự kiện
  const oldTasks = await source.read('tasks', null);
  if (oldTasks) {
    oldTasks.filter(x => !x.done).forEach(x => events.push({ id: x.id, emoji: '📌', name: x.title, date: x.due || ymd(new Date()) }));
    source.remove('tasks');
    persist('countdownEvents', events);
  }
  if (events.some(e => isIconName(e.emoji))) {
    events.forEach(e => {
      if (isIconName(e.emoji)) e.emoji = ICON_TO_EMOJI[e.emoji] || '📌';
    });
    persist('countdownEvents', events);
  }
  activeId = await source.read('countdownActive', null);
}

export const allEvents = () => events;
export const findEvent = id => events.find(e => sameId(e.id, id));
export const activeEventId = () => activeId;

// fields: { emoji, name, date, time?, end?, endDate? }
export function addEvent(fields) {
  const now = nowISO(),
    e = { id: newId(), ...fields, createdAt: now, updatedAt: now };
  events.push(e);
  activeId = e.id;
  changed();
  return e;
}
// patch: các trường cần đổi; giá trị null/undefined = xoá trường đó
export function updateEvent(id, patch) {
  const e = findEvent(id);
  if (!e) return;
  Object.entries(patch).forEach(([k, v]) => {
    if (v == null) delete e[k];
    else e[k] = v;
  });
  e.updatedAt = nowISO();
  changed();
}
export function removeEvent(id) {
  events = events.filter(e => !sameId(e.id, id));
  if (sameId(activeId, id)) activeId = null;
  changed();
}
export function setActiveEvent(id) {
  activeId = findEvent(id)?.id ?? null;
  changed();
}
