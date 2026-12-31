/* Header: analog clock + today's date, Report button, Notifications popover, Settings button, Account / Google SSO button */
import html from './header.html?raw';
import notifyPanel from '../settings/panels/notify.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { currentUser, logout } from '../../data/auth.repo.js';
import { pad } from '../../lib/date.js';
import { t, fmtDate, capitalize } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { hasNotify, notify } from '../../services/notify.js';
import { openSettings } from '../settings/settings-modal.js';
import { openReport } from '../report/report.js';
import { openAuthModal, openDeleteAccountModal } from '../auth/auth-modal.js';
import { openLegal } from '../legal/legal-modal.js';
import { isRunning } from '../pomodoro/state.js';

let lastNowTime = '';

function initials(name = '', email = '') {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function avatarHtml(user) {
  if (user?.avatarUrl) {
    return `<img class="auth-avatar-img" src="${esc(user.avatarUrl)}" alt="" referrerpolicy="no-referrer" loading="lazy">`;
  }
  return `<span class="auth-avatar-init">${esc(initials(user?.displayName, user?.email))}</span>`;
}

export function renderAuthHeader() {
  const btn = $('#authBtn');
  const popUser = $('#authPopUser');
  if (!btn) return;
  const user = currentUser();
  btn.classList.toggle('is-signed', !!user);
  if (!user) {
    btn.innerHTML = '<i class="bi bi-person-circle ic" aria-hidden="true"></i>';
    btn.title = t('authSignIn');
    btn.setAttribute('aria-label', t('authSignIn'));
    closeAuthPop();
    return;
  }
  btn.innerHTML = avatarHtml(user);
  const label = user.displayName || user.email;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  if (popUser) {
    const tier = user.planTier === 'pro' ? 'Pro' : 'Free';
    popUser.innerHTML = `
      ${avatarHtml(user)}
      <div class="auth-pop-info">
        <div class="auth-pop-name">${esc(user.displayName || user.email)}</div>
        <div class="auth-pop-email">${esc(user.email)}</div>
        <div class="auth-pop-badges">
          <span class="auth-badge">${esc(tier)}</span>
          <span class="auth-badge is-sync"><i class="bi bi-cloud-check ic" aria-hidden="true"></i> ${esc(t('authSyncedBadge'))}</span>
        </div>
      </div>`;
  }
}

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

export const isNotifyOpen = () => !$('#notifyPop')?.hidden;
export function closeNotify() {
  if (!isNotifyOpen()) return;
  $('#notifyPop').hidden = true;
  $('#notifyBtn').setAttribute('aria-expanded', 'false');
}
function toggleNotify(open = isNotifyOpen() === false) {
  if (open) closeAuthPop();
  $('#notifyPop').hidden = !open;
  $('#notifyBtn').setAttribute('aria-expanded', String(open));
  if (open) fillNotify();
}

export const isAuthPopOpen = () => !$('#authPop')?.hidden;
export function closeAuthPop() {
  if (!isAuthPopOpen()) return;
  $('#authPop').hidden = true;
  $('#authBtn')?.setAttribute('aria-expanded', 'false');
}
function toggleAuthPop(open = isAuthPopOpen() === false) {
  if (open) closeNotify();
  $('#authPop').hidden = !open;
  $('#authBtn')?.setAttribute('aria-expanded', String(open));
  if (open) renderAuthHeader();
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
    closeAuthPop();
    openReport('overview');
  };
  $('#notifyBtn').onclick = () => toggleNotify();
  $('#notifyClose').onclick = closeNotify;
  $('#setBtn').onclick = () => {
    closeNotify();
    closeAuthPop();
    openSettings();
  };
  $('#authBtn').onclick = () => {
    closeNotify();
    if (currentUser()) toggleAuthPop();
    else openAuthModal();
  };
  $('#authPopRank').onclick = () => {
    closeAuthPop();
    openReport('ranking');
  };
  $('#authPopPrivacy').onclick = () => {
    closeAuthPop();
    openLegal('privacy');
  };
  $('#authPopLogout').onclick = async () => {
    closeAuthPop();
    await logout();
    toast(t('authLogoutDone'), true);
  };
  $('#authPopDelete').onclick = () => {
    closeAuthPop();
    openDeleteAccountModal();
  };
  document.addEventListener('pointerdown', e => {
    if (isNotifyOpen() && !e.target.closest('#notifyPop, #notifyBtn')) closeNotify();
    if (isAuthPopOpen() && !e.target.closest('#authPop, #authBtn')) closeAuthPop();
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
  renderAuthHeader();
  on('auth:changed', renderAuthHeader);
  on('settings:filled', fillNotify);
  on('lang:changed', () => {
    renderToday();
    fillNotify();
    renderAuthHeader();
  });
}
