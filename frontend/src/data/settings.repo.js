/* User settings.
   `settings` is a single object shared across the app: read settings.xxx directly, and call saveSettings() after changing it. */
import { source, persist } from './source.js';
import { store } from '../core/storage.js';
import { DEFAULT_AMBIENT, normalizeAmbientConfig } from '../services/ambient.js';

export const DEFAULT_SETTINGS = {
  lang: 'vi',
  theme: 'light',
  custom: { bg: '#eef7f2', accent: '#2e9d6a' },
  pomoColors: { focus: '', short: '', long: '' }, // '' = follow theme / mode default
  minutes: [25, 5, 15],
  longInterval: 4, // long break after this many Focus sessions
  dailyGoalMin: 120, // daily Focus goal in minutes (0 = off)
  autoFocus: true,
  autoBreak: true, // automatically start the next session when time is up
  modeAutoStart: false, // kept for backward compatibility; switching modes stays paused
  autoComplete: true, // automatically mark a task done once it reaches its session count
  shortcuts: true,
  music: [
    'https://www.youtube.com/watch?v=lTRiuFIWV54', // 1 A.M Study Session – Lofi Girl
    'https://www.youtube.com/watch?v=n61ULEU7CO0', // Best of lofi hip hop 2021 – Lofi Girl
    'https://www.youtube.com/watch?v=tRsQsTMvPNg', // Claude FM
  ],
  musicAuto: true,
  musicVol: 40,
  bellSound: 'bell',
  bellRepeat: 3,
  bellVol: 70,
  tick: false,
  tickVol: 30,
  ambient: structuredClone(DEFAULT_AMBIENT),
  notify: false,
  warnBefore: 0, // minutes; 0 = off
  eventRemind: 0, // minutes; 0 = off
  defaultTab: 'last',
  weekStart: 1, // 1 = Monday, 0 = Sunday
  showLunar: true,
  showHolidays: true,
  showDeadlineStrip: true,
  wallpaper: 'none', // wallpaper: 'none' | built-in image key | 'upload'
  bgDim: 30,
  panelClear: 55, // background dimming % · panel transparency %
};

export const settings = structuredClone(DEFAULT_SETTINGS);
const replace = obj => {
  Object.keys(settings).forEach(k => delete settings[k]);
  Object.assign(settings, structuredClone(obj));
};

export async function loadSettings() {
  const stored = await source.read('settings', {});
  // Migrate data from older versions
  if (stored.accent && !stored.theme) {
    if (stored.accent !== '#ad594e' || stored.bg !== '#faf7f2') {
      stored.theme = 'custom';
      stored.custom = { bg: stored.bg, accent: stored.accent };
    }
  }
  delete stored.accent;
  delete stored.bg;
  if (stored.defaultTab === 'report') stored.defaultTab = 'last';
  store.del('texts'); // custom text from the old Edit mode (removed)
  replace({
    ...DEFAULT_SETTINGS,
    ...stored,
    custom: { ...DEFAULT_SETTINGS.custom, ...stored.custom },
    pomoColors: { ...DEFAULT_SETTINGS.pomoColors, ...stored.pomoColors },
    ambient: normalizeAmbientConfig(stored.ambient),
  });
}
export const saveSettings = () => persist('settings', settings);
// Restore defaults (keeping some keys, e.g. language)
export function resetSettings(keep = {}) {
  replace({ ...DEFAULT_SETTINGS, ...keep });
  return saveSettings();
}
