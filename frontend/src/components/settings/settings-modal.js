/* Settings dialog: open/close, switch tabs, fill in values, save when the user changes them.
   Changing a setting → emits 'settings:changed' (key) so related parts update themselves. */
import html from './settings-modal.html?raw';
import timerPanel from './panels/timer.html?raw';
import soundPanel from './panels/sound.html?raw';
import lookPanel from './panels/look.html?raw';
import langPanel from './panels/lang.html?raw';
import generalPanel from './panels/general.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { settings, saveSettings, DEFAULT_SETTINGS } from '../../data/settings.repo.js';
import { currentUser, logout } from '../../data/auth.repo.js';
import { clampInt } from '../../lib/number.js';
import { TIMER_PRESETS, findMatchingPreset } from '../../lib/timer-persist.js';
import { t, applyLang } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { ring } from '../../services/audio.js';
import { openHelp } from '../help/help-modal.js';
import { openLegal } from '../legal/legal-modal.js';
import { openAuthModal, openDeleteAccountModal } from '../auth/auth-modal.js';
import { startOnboarding } from '../onboarding/onboarding.js';

function syncTimerPresetUI() {
  const active = findMatchingPreset(settings.minutes, settings.longInterval);
  $$('#timerPresets [data-tpreset]').forEach(b => {
    const on = b.dataset.tpreset === active;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

function renderAccountGeneral() {
  const hint = $('#setAccountHint');
  const actions = $('#setAccountActions');
  if (!hint || !actions) return;
  const user = currentUser();
  if (!user) {
    hint.textContent = t('accountGuestHint');
    actions.innerHTML = `<button type="button" class="btn btn-primary btn-sm" id="setSignInBtn"><i class="bi bi-google ic" aria-hidden="true"></i> ${esc(t('authSignInGoogle'))}</button>`;
    return;
  }
  hint.textContent = t('accountSignedHint', { email: user.email });
  actions.innerHTML = `
    <button type="button" class="btn btn-ghost btn-sm" id="setLogoutBtn"><i class="bi bi-box-arrow-right ic" aria-hidden="true"></i> ${esc(t('authLogout'))}</button>
    <button type="button" class="btn btn-ghost btn-sm btn-danger" id="setDeleteAccBtn"><i class="bi bi-trash3 ic" aria-hidden="true"></i> ${esc(t('delAccBtn'))}</button>`;
}

export function fillSettings() {
  [0, 1, 2].forEach(i => ($('#setM' + i).value = settings.minutes[i]));
  $('#setInterval').value = settings.longInterval;
  const goalEl = $('#setDailyGoal');
  if (goalEl) goalEl.value = settings.dailyGoalMin;
  syncTimerPresetUI();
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
  emit('settings:filled');
  renderAccountGeneral();
  $('.kbd-list').classList.toggle('off', !settings.shortcuts);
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
  mount('settings-look', lookPanel);
  mount('settings-lang', langPanel);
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
      syncTimerPresetUI();
      emit('settings:changed', 'minutes', i);
    } else if (el.id === 'setInterval') {
      settings.longInterval = clampInt(el.value, 1, 12, DEFAULT_SETTINGS.longInterval);
      el.value = settings.longInterval;
      syncTimerPresetUI();
      emit('settings:changed', 'longInterval');
    } else if (el.id === 'setDailyGoal') {
      settings.dailyGoalMin = clampInt(el.value, 0, 720, DEFAULT_SETTINGS.dailyGoalMin);
      el.value = settings.dailyGoalMin;
      emit('settings:changed', 'dailyGoalMin');
    } else if (el.dataset.set) {
      settings[el.dataset.set] = el.type === 'checkbox' ? el.checked : el.dataset.num != null ? +el.value : el.value;
      onSetting(el.dataset.set);
    } else if (el.dataset.vol) {
      // already applied while dragging (input), just save
    } else return;
    saveSettings();
  });
  // Timer quick presets (Classic / Deep Work / Ultradian / Sprint)
  $('#timerPresets')?.addEventListener('click', e => {
    const b = e.target.closest('[data-tpreset]');
    if (!b) return;
    const preset = TIMER_PRESETS.find(p => p.id === b.dataset.tpreset);
    if (!preset) return;
    settings.minutes = preset.minutes.slice();
    settings.longInterval = preset.longInterval;
    saveSettings();
    [0, 1, 2].forEach(i => ($('#setM' + i).value = settings.minutes[i]));
    $('#setInterval').value = settings.longInterval;
    syncTimerPresetUI();
    emit('settings:changed', 'preset');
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
  $('#setOpenHelpBtn').onclick = () => {
    closeSettings();
    openHelp('guide');
  };
  $('#setStartTourBtn').onclick = () => {
    closeSettings();
    startOnboarding(true);
  };
  $('#setOpenPrivacyBtn').onclick = () => openLegal('privacy');
  $('#setOpenTermsBtn').onclick = () => openLegal('terms');
  $('#setAccountActions').addEventListener('click', async e => {
    if (e.target.closest('#setSignInBtn')) {
      closeSettings();
      openAuthModal();
    } else if (e.target.closest('#setLogoutBtn')) {
      await logout();
      toast(t('authLogoutDone'), true);
    } else if (e.target.closest('#setDeleteAccBtn')) {
      closeSettings();
      openDeleteAccountModal();
    }
  });
  on('auth:changed', renderAccountGeneral);
  renderAccountGeneral();
}
