/* Header: analog clock + today's date, Report button, Notifications popover, Settings button */
import html from './header.html?raw';
import notifyPanel from '../settings/panels/notify.html?raw';
import { $, $$, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { pad } from '../../lib/date.js';
import { t, fmtDate, capitalize } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { hasNotify, notify } from '../../services/notify.js';
import { openSettings } from '../settings/settings-modal.js';
import { openReport } from '../report/report.js';
import { isRunning } from '../pomodoro/state.js';

let lastNowTime = '';

export function renderToday() {
  const d = new Date();
  $('#today').textContent = capitalize(fmtDate(d));
  $('#todayBox').title = t('todayIs', { d: fmtDate(d) });
  tickClock(true);
}
// Rotate the hands to the current time (called every second)
export function tickClock(force = false) {
  if (!force && document.hidden) return;
  const d = new Date(),
    s = d.getSeconds(),
    m = d.getMinutes() + s / 60,
    h = (d.getHours() % 12) + m / 60;
  $('#hHand').setAttribute('transform', `rotate(${h * 30} 20 20)`);
  $('#mHand').setAttribute('transform', `rotate(${m * 6} 20 20)`);
  $('#sHand').setAttribute('transform', `rotate(${s * 6} 20 20)`);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (hm !== lastNowTime) {
    lastNowTime = hm;
    $('#nowTime').textContent = hm;
  }
}

function renderNotifyState() {
  const ok = hasNotify(),
    granted = ok && Notification.permission === 'granted',
    active = settings.notify && granted;
  $('#notifySw').checked = active;
  $('#notifySw').disabled = !ok;
  $('#testNotify').hidden = !active;
  $('#notifyBtn').classList.toggle('is-on', active);
  $('#notifyHint').textContent = !ok ? t('notifyUnsupported') : ok && Notification.permission === 'denied' ? t('notifyDenied') : t('notifyHintOn');
}
function fillNotify() {
  $$('#notifyPop [data-set]').forEach(el => {
    el.value = String(settings[el.dataset.set]);
  });
  renderNotifyState();
}

export const isNotifyOpen = () => !$('#notifyPop').hidden;
export function closeNotify() {
  if (!isNotifyOpen()) return;
  $('#notifyPop').hidden = true;
  $('#notifyBtn').setAttribute('aria-expanded', 'false');
}
function toggleNotify(open = isNotifyOpen() === false) {
  $('#notifyPop').hidden = !open;
  $('#notifyBtn').setAttribute('aria-expanded', String(open));
  if (open) fillNotify();
}

export function mountHeader() {
  mount('header', html);
  mount('notify-panel', notifyPanel);
}
export function initHeader() {
  $('#brandHome').onclick = () => {
    if (isRunning() && !confirm(t('refreshConfirm'))) return;
    location.reload();
  };
  $('#reportBtn').onclick = () => {
    closeNotify();
    openReport();
  };
  $('#notifyBtn').onclick = () => toggleNotify();
  $('#notifyClose').onclick = closeNotify;
  $('#setBtn').onclick = () => {
    closeNotify();
    openSettings();
  };
  document.addEventListener('pointerdown', e => {
    if (isNotifyOpen() && !e.target.closest('#notifyPop, #notifyBtn')) closeNotify();
  });
  $('#notifyPop').addEventListener('change', e => {
    const el = e.target;
    if (!el.dataset.set) return;
    settings[el.dataset.set] = el.dataset.num != null ? +el.value : el.value;
    saveSettings();
    emit('settings:changed', el.dataset.set);
  });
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
  $('#testNotify').onclick = () => notify(t('appName'), t('testNotifyBody'), true);
  fillNotify();
  on('settings:filled', fillNotify);
  on('lang:changed', () => {
    renderToday();
    fillNotify();
  });
}
