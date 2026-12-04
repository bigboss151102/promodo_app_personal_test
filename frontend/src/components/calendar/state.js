/* Calendar state, shared by the views and drag and drop */
import { store } from '../../core/storage.js';
import { ymd } from '../../lib/date.js';
import { settings } from '../../data/settings.repo.js';
import { holidaysOn, holName, isDayOff, withoutDuplicates } from '../../lib/holidays.js';

const view = new Date();
view.setDate(1);
let mode = store.get('calMode', 'month');
if (!['day', 'week', 'month', 'year'].includes(mode)) mode = 'month';

export const cal = {
  view, // month being viewed (Month / Year view)
  selDay: ymd(new Date()), // selected day; Week/Day view is centered on this day
  mode, // 'day' | 'week' | 'month' | 'year'
};
export const HOUR = 48,
  SNAP = 15; // px per hour in the grid · drag-and-drop step (minutes)
export const coarse = matchMedia('(pointer: coarse)'); // touch screen

// Holidays, per the "Show Vietnamese holidays" setting
export const calHolidays = (s, evs) => (settings.showHolidays ? withoutDuplicates(holidaysOn(s), evs) : []);
export const isOff = s => settings.showHolidays && isDayOff(s); // public holiday: day number shown in red like Sunday
export const holLabel = h => holName(h, settings.lang);
