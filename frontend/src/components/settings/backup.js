/* Settings → General: back up / restore data, reset the session counter, restore default settings */
import { $ } from '../../core/dom.js';
import { store } from '../../core/storage.js';
import { settings, resetSettings } from '../../data/settings.repo.js';
import { clearSessions } from '../../data/sessions.repo.js';
import { ymd } from '../../lib/date.js';
import { t, applyLang } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { fillSettings } from './settings-modal.js';
import { applyTheme } from './theme.js';
import { applyBg } from './wallpaper.js';
import { pomo } from '../pomodoro/state.js';
import { setMode, resetCounter } from '../pomodoro/timer.js';
import { setMusicVolume } from '../pomodoro/music.js';
import { stopAmbientAudio } from '../../services/ambient.js';

// localStorage keys included in the backup file (keep them unchanged so old backups can still be restored)
const BACKUP_KEYS = [
  'settings',
  'countdownEvents',
  'countdownActive',
  'pomoTasks',
  'pomoTaskActive',
  'pomoDone',
  'pomoCycle',
  'pomoSessions',
  'pomoTaskDoneLog',
  'tab',
  'reminded',
  'ytPos',
  'theater',
  'calMode',
  'repPeriod',
];

function exportBackup() {
  const data = {};
  BACKUP_KEYS.forEach(k => {
    const v = store.get(k, undefined);
    if (v !== undefined) data[k] = v;
  });
  const blob = new Blob([JSON.stringify({ app: 'timer-traker', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `timer-traker-backup-${ymd(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t('exported'), true);
}
async function importBackup(file) {
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    /* not JSON */
  }
  if (!['pomodoro', 'timer-traker'].includes(backup?.app) || typeof backup.data !== 'object' || !backup.data) return toast(t('importBad'), 'warn');
  if (!confirm(t('importConfirm'))) return;
  BACKUP_KEYS.forEach(k => (k in backup.data ? store.set(k, backup.data[k]) : store.del(k)));
  location.reload();
}

export function initBackup() {
  $('#exportBtn').onclick = exportBackup;
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#importFile').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) importBackup(file);
  };
  $('#resetCountBtn').onclick = () => {
    if (!confirm(t('resetCountConfirm'))) return;
    resetCounter();
    toast(t('resetCountDone'), true);
  };
  $('#resetReportBtn').onclick = () => {
    if (!confirm(t('resetReportConfirm'))) return;
    clearSessions();
    toast(t('resetReportDone'), true);
  };
  $('#resetSetBtn').onclick = () => {
    if (!confirm(t('resetSettingsConfirm'))) return;
    resetSettings({ lang: settings.lang });
    applyTheme();
    applyBg();
    setMode(pomo.modeIdx);
    applyLang();
    fillSettings();
    setMusicVolume();
    stopAmbientAudio();
    toast(t('resetSettingsDone'), true);
  };
}
