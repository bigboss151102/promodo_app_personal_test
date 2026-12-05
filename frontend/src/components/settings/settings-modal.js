/* Settings dialog: open/close, switch tabs, fill in values, save when the user changes them.
   Changing a setting → emits 'settings:changed' (key) so related parts update themselves. */
import html from './settings-modal.html?raw';
import timerPanel from './panels/timer.html?raw';
import soundPanel from './panels/sound.html?raw';
import notifyPanel from './panels/notify.html?raw';
import lookPanel from './panels/look.html?raw';
import generalPanel from './panels/general.html?raw';
import { $, $$, mount } from '../../core/dom.js';
import { emit } from '../../core/bus.js';
import { settings, saveSettings, DEFAULT_SETTINGS } from '../../data/settings.repo.js';
import { clampInt } from '../../lib/number.js';
import { t, applyLang } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { ring } from '../../services/audio.js';
import { hasNotify, notify } from '../../services/notify.js';

export function fillSettings() {
  [0, 1, 2].forEach(i => ($('#setM' + i).value = settings.minutes[i]));
  $('#setInterval').value = settings.longInterval;
  $$('#setModal [data-set]').forEach(el => {
    const v = settings[el.dataset.set];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = String(v);
  });
  $$('#setModal [data-seg]').forEach(seg =>
    seg.querySelectorAll('[data-val]').forEach(b => b.setAttribute('aria-pressed', b.dataset.val === String(settings[seg.dataset.seg]))),
  );
  $$('#setModal [data-vol]').forEach(el => {
    el.value = settings[el.dataset.vol];
    $('#' + el.id + 'Val').textContent = el.value + '%';
  });
  renderNotifyState();
  emit('settings:filled');
  $('.kbd-list').classList.toggle('off', !settings.shortcuts);
}
function renderNotifyState() {
  const ok = hasNotify(),
    granted = ok && Notification.permission === 'granted';
  $('#notifySw').checked = settings.notify && granted;
  $('#notifySw').disabled = !ok;
  $('#testNotify').hidden = !$('#notifySw').checked;
  $('#notifyHint').textContent = !ok ? t('notifyUnsupported') : ok && Notification.permission === 'denied' ? t('notifyDenied') : t('notifyHintOn');
}
export function openSettings(tab) {
  if (tab) showSetTab(tab);
  fillSettings();
  $('#setModal').hidden = false;
}
const closeSettings = () => {
  $('#setModal').hidden = true;
};
export function showSetTab(name) {
  $$('.set-tab').forEach(b => b.setAttribute('aria-selected', b.dataset.stab === name));
  $$('[data-spanel]').forEach(p => (p.hidden = p.dataset.spanel !== name));
  $('.set-body').scrollTop = 0; // scroll to the top when switching tabs
}

// Side effects when a setting changes (other components listen to 'settings:changed' themselves)
function onSetting(key) {
  if (key === 'lang') {
    applyLang();
    fillSettings();
  }
  if (key === 'bellSound') ring(1);
  if (key === 'shortcuts') $('.kbd-list').classList.toggle('off', !settings.shortcuts);
  emit('settings:changed', key);
}

export function mountSettings() {
  mount('settings-modal', html);
  mount('settings-timer', timerPanel);
  mount('settings-sound', soundPanel);
  mount('settings-notify', notifyPanel);
  mount('settings-look', lookPanel);
  mount('settings-general', generalPanel);
}
export function initSettings() {
  $('.set-tabs').onclick = e => {
    const b = e.target.closest('[data-stab]');
    if (b) showSetTab(b.dataset.stab);
  };
  $('#setOk').onclick = $('#setClose').onclick = closeSettings;
  $('#setModal').onclick = e => {
    if (e.target === e.currentTarget) closeSettings();
  };

  $('#setModal').addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.min != null) {
      const i = +el.dataset.min,
        v = clampInt(el.value, 1, 180, DEFAULT_SETTINGS.minutes[i]);
      settings.minutes[i] = v;
      el.value = v;
      emit('settings:changed', 'minutes', i);
    } else if (el.id === 'setInterval') {
      settings.longInterval = clampInt(el.value, 1, 12, DEFAULT_SETTINGS.longInterval);
      el.value = settings.longInterval;
      emit('settings:changed', 'longInterval');
    } else if (el.dataset.set) {
      settings[el.dataset.set] = el.type === 'checkbox' ? el.checked : el.dataset.num != null ? +el.value : el.value;
      onSetting(el.dataset.set);
    } else if (el.dataset.vol) {
      // already applied while dragging (input), just save
    } else return;
    saveSettings();
  });
  // Option buttons (theme, language, alarm sound)
  $('#setModal').addEventListener('click', e => {
    const b = e.target.closest('[data-seg] [data-val]');
    if (!b) return;
    const key = b.closest('[data-seg]').dataset.seg;
    settings[key] = b.dataset.val;
    saveSettings();
    b.parentElement.querySelectorAll('[data-val]').forEach(x => x.setAttribute('aria-pressed', x === b));
    onSetting(key);
  });
  // Sliders: apply immediately while dragging
  $('#setModal').addEventListener('input', e => {
    const el = e.target.closest('[data-vol]');
    if (!el) return;
    settings[el.dataset.vol] = +el.value;
    $('#' + el.id + 'Val').textContent = el.value + '%';
    emit('settings:input', el.dataset.vol);
  });
  $('#testBell').onclick = () => ring(1);

  // Browser notifications: request permission when turned on
  $('#notifySw').onchange = async e => {
    const sw = e.target;
    if (!sw.checked) {
      settings.notify = false;
      saveSettings();
      return renderNotifyState();
    }
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    settings.notify = p === 'granted';
    saveSettings();
    renderNotifyState();
    toast(settings.notify ? t('notifyOnToast') : t('notifyDenied'), settings.notify || 'warn');
  };
  $('#testNotify').onclick = () => notify(`🍅 ${t('appName')}`, t('testNotifyBody'), true);
}
