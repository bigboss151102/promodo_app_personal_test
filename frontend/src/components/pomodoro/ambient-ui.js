/* Ambient Sound Mixer popover UI: multi-layer procedural soundscape controls synced with Pomodoro timer */
import { $, esc } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { t } from '../../i18n/i18n.js';
import { isRunning } from './state.js';
import {
  AMBIENT_TRACKS,
  AMBIENT_PRESETS,
  normalizeAmbientConfig,
  hasActiveMix,
  syncAmbientAudio,
  stopAmbientAudio,
  isAmbientPlaying,
} from '../../services/ambient.js';

let ambOpen = false;
let saveTimer = null;
let lastRunning = false;
let unlockBound = false;

function bindGestureUnlock() {
  if (unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    unlockBound = false;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    applyAudio();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveSettings(), 220);
}

function getCfg() {
  settings.ambient = normalizeAmbientConfig(settings.ambient);
  return settings.ambient;
}

function applyAudio() {
  const cfg = getCfg();
  syncAmbientAudio(cfg, { timerRunning: isRunning() });
  renderAmbientButton();
}

export const isAmbientOpen = () => ambOpen;

export function closeAmbient() {
  if (!ambOpen) return;
  ambOpen = false;
  const pop = $('#ambPop');
  if (pop) pop.hidden = true;
  $('#ambBtn')?.setAttribute('aria-expanded', 'false');
}

function renderAmbientButton() {
  const btn = $('#ambBtn');
  const dot = $('#ambDot');
  if (!btn || !dot) return;
  const cfg = getCfg();
  const playing = isAmbientPlaying();
  const armed = cfg.enabled && hasActiveMix(cfg);
  dot.hidden = !playing && !armed;
  dot.classList.toggle('is-live', playing);
  btn.classList.toggle('is-amb-on', playing || armed);
}

function renderAmbientPop() {
  const pop = $('#ambPop');
  if (!pop) return;
  const cfg = getCfg();
  const activeMix = hasActiveMix(cfg);

  const presetsHtml = AMBIENT_PRESETS.map(p => `<button type="button" class="amb-preset" data-apreset="${p.id}">${esc(t(p.labelKey))}</button>`).join('');

  const tracksHtml = AMBIENT_TRACKS.map(tr => {
    const val = cfg.mix[tr.id] || 0;
    return `
      <div class="amb-track${val > 0 ? ' is-on' : ''}" data-atrack="${tr.id}">
        <button type="button" class="amb-track-ic" data-atoggle="${tr.id}" title="${esc(t(tr.labelKey))}" aria-pressed="${val > 0}">
          <i class="bi bi-${tr.icon}" aria-hidden="true"></i>
        </button>
        <div class="amb-track-main">
          <div class="amb-track-top">
            <span class="amb-track-name">${esc(t(tr.labelKey))}</span>
            <span class="amb-track-val" data-aval="${tr.id}">${val}%</span>
          </div>
          <input type="range" class="amb-range" data-aslid="${tr.id}" min="0" max="100" value="${val}" aria-label="${esc(t(tr.labelKey))}">
        </div>
      </div>`;
  }).join('');

  pop.innerHTML = `
    <div class="amb-head">
      <div class="amb-head-title">
        <i class="bi bi-soundwave ic" aria-hidden="true"></i>
        <span>${esc(t('ambTitle'))}</span>
      </div>
      <div class="amb-head-right">
        <input type="checkbox" class="switch" id="ambEnabledSw" ${cfg.enabled ? 'checked' : ''} aria-label="${esc(t('ambTitle'))}">
        <button type="button" class="del amb-close" id="ambCloseBtn" title="${esc(t('close'))}">
          <i class="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    <div class="amb-presets">${presetsHtml}</div>
    <div class="amb-tracks">${tracksHtml}</div>
    <div class="amb-master">
      <div class="amb-track-top">
        <span class="amb-track-name"><i class="bi bi-volume-up ic" aria-hidden="true"></i> ${esc(t('ambMaster'))}</span>
        <span class="amb-track-val" id="ambMasterVal">${cfg.master}%</span>
      </div>
      <input type="range" class="amb-range" id="ambMasterSlid" min="0" max="100" value="${cfg.master}" aria-label="${esc(t('ambMaster'))}">
    </div>
    <label class="sw-row amb-sync-row">
      <span>${esc(t('ambSyncTimer'))}</span>
      <input type="checkbox" class="switch" id="ambSyncSw" ${cfg.syncTimer ? 'checked' : ''}>
    </label>
    <div class="amb-foot">
      <span class="amb-note">${esc(t('ambOfflineNote'))}</span>
      <button type="button" class="link-btn amb-clear" id="ambClearBtn"${activeMix ? '' : ' hidden'}>${esc(t('ambClear'))}</button>
    </div>`;
}

function toggleAmbient(open = !ambOpen) {
  ambOpen = open;
  const pop = $('#ambPop');
  if (!pop) return;
  if (open) renderAmbientPop();
  pop.hidden = !open;
  $('#ambBtn')?.setAttribute('aria-expanded', String(open));
}

export function initAmbient() {
  const cfg = getCfg();
  // Never blast background sound unexpectedly on cold page load unless synced to timer start
  if (cfg.enabled && !cfg.syncTimer) {
    cfg.enabled = false;
  }
  renderAmbientButton();

  $('#ambBtn')?.addEventListener('click', () => toggleAmbient());

  document.addEventListener('pointerdown', e => {
    if (ambOpen && !e.target.closest('#ambPop, #ambBtn')) closeAmbient();
  });

  const pop = $('#ambPop');
  if (pop) {
    pop.addEventListener('click', e => {
      if (e.target.closest('#ambCloseBtn')) return closeAmbient();
      const presetBtn = e.target.closest('[data-apreset]');
      if (presetBtn) {
        const preset = AMBIENT_PRESETS.find(p => p.id === presetBtn.dataset.apreset);
        if (!preset) return;
        const c = getCfg();
        for (const tr of AMBIENT_TRACKS) c.mix[tr.id] = preset.mix[tr.id] || 0;
        c.enabled = true;
        saveSettings();
        renderAmbientPop();
        applyAudio();
        return;
      }
      const toggleBtn = e.target.closest('[data-atoggle]');
      if (toggleBtn) {
        const id = toggleBtn.dataset.atoggle;
        const c = getCfg();
        c.mix[id] = c.mix[id] > 0 ? 0 : 50;
        if (c.mix[id] > 0) c.enabled = true;
        else if (!hasActiveMix(c)) c.enabled = false;
        saveSettings();
        renderAmbientPop();
        applyAudio();
        return;
      }
      if (e.target.closest('#ambClearBtn')) {
        const c = getCfg();
        for (const tr of AMBIENT_TRACKS) c.mix[tr.id] = 0;
        c.enabled = false;
        saveSettings();
        renderAmbientPop();
        applyAudio();
      }
    });

    pop.addEventListener('input', e => {
      const sl = e.target.closest('[data-aslid]');
      if (sl) {
        const id = sl.dataset.aslid;
        const val = +sl.value;
        const c = getCfg();
        c.mix[id] = val;
        if (val > 0 && !c.enabled) {
          c.enabled = true;
          const sw = $('#ambEnabledSw');
          if (sw) sw.checked = true;
        } else if (!hasActiveMix(c)) {
          c.enabled = false;
          const sw = $('#ambEnabledSw');
          if (sw) sw.checked = false;
        }
        const row = pop.querySelector(`[data-atrack="${id}"]`);
        if (row) row.classList.toggle('is-on', val > 0);
        const btn = pop.querySelector(`[data-atoggle="${id}"]`);
        if (btn) btn.setAttribute('aria-pressed', String(val > 0));
        const valEl = pop.querySelector(`[data-aval="${id}"]`);
        if (valEl) valEl.textContent = `${val}%`;
        const clearBtn = $('#ambClearBtn');
        if (clearBtn) clearBtn.hidden = !hasActiveMix(c);
        scheduleSave();
        applyAudio();
        return;
      }
      if (e.target.id === 'ambMasterSlid') {
        const c = getCfg();
        c.master = +e.target.value;
        const mVal = $('#ambMasterVal');
        if (mVal) mVal.textContent = `${c.master}%`;
        scheduleSave();
        applyAudio();
      }
    });

    pop.addEventListener('change', e => {
      const c = getCfg();
      if (e.target.id === 'ambEnabledSw') {
        c.enabled = e.target.checked;
        if (c.enabled && !hasActiveMix(c)) {
          // If user toggles master switch on with an empty mix, gently turn on Study Rain
          c.mix.rain = 55;
          c.mix.brown = 25;
          renderAmbientPop();
        }
        saveSettings();
        applyAudio();
      } else if (e.target.id === 'ambSyncSw') {
        c.syncTimer = e.target.checked;
        saveSettings();
        applyAudio();
      }
    });
  }

  lastRunning = isRunning();
  on('pomo:changed', () => {
    const runningNow = isRunning();
    if (runningNow === lastRunning) return;
    lastRunning = runningNow;
    const c = getCfg();
    if (c.syncTimer || isAmbientPlaying()) {
      applyAudio();
      if (runningNow && c.enabled && hasActiveMix(c) && !isAmbientPlaying()) bindGestureUnlock();
    }
  });
  on('lang:changed', () => {
    if (ambOpen) renderAmbientPop();
    renderAmbientButton();
  });
  on('settings:filled', () => {
    if (ambOpen) renderAmbientPop();
    renderAmbientButton();
  });
  window.addEventListener('pagehide', stopAmbientAudio);
}
