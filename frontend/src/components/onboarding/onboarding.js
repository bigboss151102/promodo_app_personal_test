/* 5-step interactive Onboarding tour for first-time users, re-runnable anytime from Footer / Help / Settings */
import html from './onboarding.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { allTasks } from '../../data/tasks.repo.js';
import { allSessions } from '../../data/sessions.repo.js';
import { allEvents, isFixedEvent } from '../../data/events.repo.js';
import { applyLang, t } from '../../i18n/i18n.js';
import { hasNotify } from '../../services/notify.js';
import { toast } from '../../ui/toast.js';
import { pomo } from '../pomodoro/state.js';
import { showTab } from '../tabs/tabs.js';
import { applyTheme } from '../settings/theme.js';
import { ONBOARDING_STEPS, shouldAutoStartOnboarding, mergeTargetRects, computePopoverRect } from './steps.js';

const STORAGE_KEY = 'onboardingDone';

let active = false;
let stepIdx = 0;
let prevTab = null;

export const isOnboardingOpen = () => active;

function resolveTargets(step) {
  const pick = sel => {
    if (!sel) return null;
    const el = $(sel);
    if (!el || el.hidden) return null;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? el : null;
  };
  if (Array.isArray(step.targets) && step.targets.length) {
    const found = step.targets.map(pick).filter(Boolean);
    if (found.length) return found;
  }
  const single = pick(step.target) || pick(step.fallbackTarget);
  return single ? [single] : [];
}

function positionPopover(step, targets) {
  const layer = $('#onboardingLayer');
  const spot = $('#obSpot');
  const card = $('#obCard');
  if (!layer || !spot || !card) return;

  if (!targets || !targets.length) {
    layer.classList.add('is-centered');
    spot.hidden = true;
    return;
  }

  layer.classList.remove('is-centered');
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const pad = targets.length > 1 ? 10 : 8;
  const spotRect = mergeTargetRects(
    targets.map(el => el.getBoundingClientRect()),
    viewport,
    pad,
  );
  if (!spotRect) {
    layer.classList.add('is-centered');
    spot.hidden = true;
    return;
  }

  spot.hidden = false;
  spot.style.top = `${spotRect.top}px`;
  spot.style.left = `${spotRect.left}px`;
  spot.style.width = `${spotRect.width}px`;
  spot.style.height = `${spotRect.height}px`;
  spot.style.borderRadius = targets.length === 1 && targets[0].id === 'ringWrap' ? '50%' : '20px';

  if (viewport.width <= 640) return; // CSS docks card neatly at the bottom on small screens

  const cardRect = card.getBoundingClientRect();
  const isTheaterSidebar = document.body.classList.contains('theater') && viewport.width > 980 && (step.id === 'pomo' || step.id === 'tasks');
  const pos = computePopoverRect(spotRect, { width: cardRect.width || 390, height: cardRect.height || 240 }, viewport, {
    preferSide: isTheaterSidebar ? 'left' : null,
  });
  card.style.left = `${pos.left}px`;
  card.style.top = `${pos.top}px`;
}

function renderExtra(step) {
  const extra = $('#obExtra');
  if (!extra) return;
  if (step.id === 'welcome') {
    extra.hidden = false;
    const isDark = settings.theme === 'dark';
    extra.innerHTML = `
      <div class="ob-quick-row">
        <span class="ob-quick-label">${esc(t('langSub'))}</span>
        <div class="seg two">
          <button type="button" data-ob-lang="vi" aria-pressed="${settings.lang === 'vi'}">Tiếng Việt</button>
          <button type="button" data-ob-lang="en" aria-pressed="${settings.lang === 'en'}">English</button>
        </div>
      </div>
      <div class="ob-quick-row">
        <span class="ob-quick-label">${esc(t('theme'))}</span>
        <div class="seg two">
          <button type="button" data-ob-theme="light" aria-pressed="${!isDark}">${esc(t('thLight'))}</button>
          <button type="button" data-ob-theme="dark" aria-pressed="${isDark}">${esc(t('thDark'))}</button>
        </div>
      </div>
    `;
    return;
  }
  if (step.id === 'notify') {
    extra.hidden = false;
    const ok = hasNotify();
    const granted = ok && Notification.permission === 'granted' && settings.notify;
    if (granted) {
      extra.innerHTML = `<div class="ob-notify-ok"><i class="bi bi-check-circle-fill ic" aria-hidden="true"></i> ${esc(t('obNotifyEnabled'))}</div>`;
    } else if (ok) {
      extra.innerHTML = `<button type="button" class="btn btn-ghost btn-sm ob-notify-btn" id="obEnableNotify"><i class="bi bi-bell ic" aria-hidden="true"></i> ${esc(t('obNotifyBtn'))}</button>`;
    } else {
      extra.hidden = true;
      extra.innerHTML = '';
    }
    return;
  }
  extra.hidden = true;
  extra.innerHTML = '';
}

function renderStep() {
  if (!active) return;
  const step = ONBOARDING_STEPS[stepIdx];
  if (step.tab && $(`#panel-${step.tab}`)?.hidden) {
    showTab(step.tab);
  }
  const total = ONBOARDING_STEPS.length;
  $('#obStepCount').textContent = t('obStepCounter', { n: stepIdx + 1, total });
  $('#obIcon').innerHTML = `<i class="bi bi-${step.icon} ic" aria-hidden="true"></i>`;
  $('#obTitle').textContent = t(step.titleKey);
  $('#obDesc').textContent = t(step.descKey);
  renderExtra(step);

  $('#obDots').innerHTML = ONBOARDING_STEPS.map((_, i) => `<span class="ob-dot${i === stepIdx ? ' on' : ''}"></span>`).join('');
  $('#obPrev').hidden = stepIdx === 0;
  $('#obNext').textContent = t(stepIdx === total - 1 ? 'obDone' : 'obNext');

  const targets = resolveTargets(step);
  if (targets.length) {
    const r = targets[0].getBoundingClientRect();
    if (r.top < 20 || r.bottom > window.innerHeight - 20) {
      targets[0].scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }
  requestAnimationFrame(() => {
    if (active) positionPopover(step, resolveTargets(step));
  });
}

export function closeOnboarding(markDone = true) {
  if (!active) return;
  active = false;
  if (markDone) store.set(STORAGE_KEY, true);
  const layer = $('#onboardingLayer');
  if (layer) layer.hidden = true;
  if (prevTab && prevTab !== 'pomo' && $(`#panel-${prevTab}`)) {
    showTab(prevTab);
  }
  prevTab = null;
}

export function startOnboarding(force = false) {
  if (!force && store.get(STORAGE_KEY, false)) return;
  const activeTabBtn = $('.tab[aria-selected="true"]');
  prevTab = activeTabBtn ? activeTabBtn.dataset.tab : null;
  stepIdx = 0;
  active = true;
  const layer = $('#onboardingLayer');
  if (layer) layer.hidden = false;
  renderStep();
}

export function handleOnboardingKey(e) {
  if (!active) return false;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeOnboarding(true);
    return true;
  }
  if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest?.('button'))) {
    e.preventDefault();
    if (stepIdx < ONBOARDING_STEPS.length - 1) {
      stepIdx++;
      renderStep();
    } else {
      closeOnboarding(true);
    }
    return true;
  }
  if (e.key === 'ArrowLeft' && stepIdx > 0) {
    e.preventDefault();
    stepIdx--;
    renderStep();
    return true;
  }
  return true;
}

export const mountOnboarding = () => mount('onboarding', html);

export function initOnboarding() {
  const layer = $('#onboardingLayer');
  if (!layer) return;

  $('#obSkip').onclick = () => closeOnboarding(true);
  $('#obPrev').onclick = () => {
    if (stepIdx > 0) {
      stepIdx--;
      renderStep();
    }
  };
  $('#obNext').onclick = () => {
    if (stepIdx < ONBOARDING_STEPS.length - 1) {
      stepIdx++;
      renderStep();
    } else {
      closeOnboarding(true);
    }
  };

  $('#obExtra').addEventListener('click', async e => {
    const langBtn = e.target.closest('[data-ob-lang]');
    if (langBtn) {
      settings.lang = langBtn.dataset.obLang;
      saveSettings();
      applyLang();
      emit('settings:changed', 'lang');
      renderStep();
      return;
    }
    const themeBtn = e.target.closest('[data-ob-theme]');
    if (themeBtn) {
      settings.theme = themeBtn.dataset.obTheme;
      saveSettings();
      applyTheme();
      emit('settings:changed', 'theme');
      renderStep();
      return;
    }
    if (e.target.closest('#obEnableNotify')) {
      if (!hasNotify()) return;
      let perm = Notification.permission;
      if (perm === 'default') perm = await Notification.requestPermission();
      settings.notify = perm === 'granted';
      saveSettings();
      emit('settings:filled');
      toast(settings.notify ? t('notifyOnToast') : t('notifyDenied'), settings.notify || 'warn');
      renderStep();
    }
  });

  const reposition = () => {
    if (active) {
      const step = ONBOARDING_STEPS[stepIdx];
      positionPopover(step, resolveTargets(step));
    }
  };
  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, { passive: true });
  on('lang:changed', () => {
    if (active) renderStep();
  });

  // Auto-start only for brand-new users; silently mark done for existing users so upgrades never interrupt them
  let hasSavedSettings = false;
  try {
    hasSavedSettings = localStorage.getItem('settings') !== null;
  } catch {}
  const autoStart = shouldAutoStartOnboarding({
    onboardingDone: !!store.get(STORAGE_KEY, false),
    hasTasks: allTasks().length > 0,
    hasSessions: allSessions().length > 0,
    pomoDone: pomo.done > 0,
    hasCustomEvents: allEvents().some(ev => !isFixedEvent(ev)),
    hasSavedSettings,
  });
  if (autoStart) {
    setTimeout(() => startOnboarding(false), 320);
  } else if (!store.get(STORAGE_KEY, false)) {
    store.set(STORAGE_KEY, true);
  }
}
