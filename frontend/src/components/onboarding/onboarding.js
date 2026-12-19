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
import { ONBOARDING_STEPS, shouldAutoStartOnboarding } from './steps.js';

const STORAGE_KEY = 'onboardingDone';

let active = false;
let stepIdx = 0;
let prevTab = null;

export const isOnboardingOpen = () => active;

function resolveTarget(step) {
  const pick = sel => {
    if (!sel) return null;
    const el = $(sel);
    if (!el || el.hidden) return null;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? el : null;
  };
  return pick(step.target) || pick(step.fallbackTarget);
}

function positionPopover(target) {
  const layer = $('#onboardingLayer');
  const spot = $('#obSpot');
  const card = $('#obCard');
  if (!layer || !spot || !card) return;

  if (!target) {
    layer.classList.add('is-centered');
    spot.hidden = true;
    return;
  }

  layer.classList.remove('is-centered');
  const pad = 8;
  const r = target.getBoundingClientRect();
  const sTop = Math.max(6, r.top - pad);
  const sLeft = Math.max(6, r.left - pad);
  const sW = Math.min(window.innerWidth - sLeft - 6, r.width + pad * 2);
  const sH = Math.min(window.innerHeight - sTop - 6, r.height + pad * 2);

  spot.hidden = false;
  spot.style.top = `${sTop}px`;
  spot.style.left = `${sLeft}px`;
  spot.style.width = `${Math.max(24, sW)}px`;
  spot.style.height = `${Math.max(24, sH)}px`;
  spot.style.borderRadius = target.id === 'ringWrap' ? '50%' : '16px';

  if (window.innerWidth <= 640) return; // CSS docks card neatly at the bottom on small screens

  const gap = 14;
  const margin = 16;
  const cardRect = card.getBoundingClientRect();
  const cw = cardRect.width || 390;
  const ch = cardRect.height || 240;

  let top;
  let left = sLeft + sW / 2 - cw / 2;

  const spaceBelow = window.innerHeight - (sTop + sH) - margin;
  const spaceAbove = sTop - margin;
  if (spaceBelow >= ch + gap) {
    top = sTop + sH + gap;
  } else if (spaceAbove >= ch + gap) {
    top = sTop - ch - gap;
  } else {
    top = Math.min(window.innerHeight - ch - margin, Math.max(margin, sTop));
    const spaceRight = window.innerWidth - (sLeft + sW) - margin;
    const spaceLeft = sLeft - margin;
    if (spaceRight >= cw + gap) left = sLeft + sW + gap;
    else if (spaceLeft >= cw + gap) left = sLeft - cw - gap;
  }

  left = Math.min(window.innerWidth - cw - margin, Math.max(margin, left));
  top = Math.min(window.innerHeight - ch - margin, Math.max(margin, top));
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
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

  const target = resolveTarget(step);
  if (target) {
    const r = target.getBoundingClientRect();
    if (r.top < 20 || r.bottom > window.innerHeight - 20) {
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }
  requestAnimationFrame(() => {
    if (active) positionPopover(resolveTarget(step));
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
    if (active) positionPopover(resolveTarget(ONBOARDING_STEPS[stepIdx]));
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
