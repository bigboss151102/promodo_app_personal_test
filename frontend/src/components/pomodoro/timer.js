/* Pomodoro timer: mode selection, start / pause / reset, switching sessions when time is up, session bars in the ring */
import html from './pomodoro.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';
import { currentTask } from '../../data/tasks.repo.js';
import { recordSession, allSessions } from '../../data/sessions.repo.js';
import { pad, ymd } from '../../lib/date.js';
import { nowISO } from '../../lib/id.js';
import { getCycleProgress, createCycleSnapshot, restoreCycleSnapshot } from '../../lib/cycle.js';
import { serializeTimerState, reconcileTimerState, extendTimerState } from '../../lib/timer-persist.js';
import { getDailyGoalProgress } from '../../lib/heatmap.js';
import { t, modeVars } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { audioCtx, ring, tick } from '../../services/audio.js';
import { notify } from '../../services/notify.js';
import { pomo } from './state.js';
import { creditTask } from './tasks.js';
import { musicLoad, musicPlay, musicPause, onModeChange } from './music.js';
import { openReport } from '../report/report.js';

const RING = 2 * Math.PI * 132;
const TAB_ID = Math.random().toString(36).slice(2, 10);
let cycleMutationId = 0;

function hasActiveSession() {
  const defaultSec = settings.minutes[pomo.modeIdx] * 60;
  return !!pomo.timer || !!pomo.startedAt || pomo.left < pomo.total || pomo.total !== defaultSec;
}

function persistTimerState({ onlyIfOwner = false } = {}) {
  const existing = store.get('pomoTimerState', null);
  if (onlyIfOwner && existing && existing.owner !== TAB_ID) return;
  const isRunning = !!pomo.timer && Number.isFinite(pomo.endAt);
  const isPausedActive = !isRunning && pomo.left > 0 && (pomo.left < pomo.total || !!pomo.startedAt);
  if (!isRunning && !isPausedActive) {
    if (!existing || existing.owner === TAB_ID) store.del('pomoTimerState');
    return;
  }
  store.set('pomoTimerState', {
    ...serializeTimerState({
      modeIdx: pomo.modeIdx,
      total: pomo.total,
      left: pomo.left,
      running: isRunning,
      endAt: pomo.endAt,
      startedAt: pomo.startedAt,
    }),
    owner: TAB_ID,
  });
}

function renderSubActs() {
  const wrap = $('#pomoSubActs');
  if (!wrap) return;
  const showExtend = hasActiveSession();
  const showSkip = pomo.modeIdx !== 0;
  const ext = $('#extendBtn');
  const skip = $('#skipBreakBtn');
  if (ext) ext.hidden = !showExtend;
  if (skip) skip.hidden = !showSkip;
  wrap.hidden = !showExtend && !showSkip;
}

function renderClock() {
  const { left, total } = pomo;
  const active = hasActiveSession();
  $('#clock').textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
  $('#ringBar').style.strokeDashoffset = RING * (1 - left / total);
  $('#pips .pip.live')?.style.setProperty('--p', 1 - left / total);
  $('#panel-pomo').classList.toggle('running', !!pomo.timer);
  $('#panel-pomo').classList.toggle('paused', !pomo.timer && active);
  renderSubActs();
  document.title = active ? `${$('#clock').textContent} - ${t('mode' + pomo.modeIdx)}` : t('appName');
  emit('pomo:changed');
}
const renderStartBtn = () => {
  $('#startBtn').innerHTML = `<i class="bi bi-${pomo.timer ? 'pause-fill' : 'play-fill'} ic" aria-hidden="true"></i> ${t(pomo.timer ? 'pause' : 'start')}`;
  emit('pomo:changed');
};

// Split Reset button menu (only visible when there is cycle progress to reset)
export const isResetMenuOpen = () => {
  const menu = $('#resetMenu');
  return !!menu && !menu.hidden;
};
export function closeResetMenu(returnFocus = false) {
  const menu = $('#resetMenu');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  $('#resetMoreBtn')?.setAttribute('aria-expanded', 'false');
  $('#resetSplit')?.classList.remove('is-open');
  if (returnFocus) $('#resetMoreBtn')?.focus();
}
function renderResetSplit(
  prog = getCycleProgress({ cycle: pomo.cycle, longInterval: settings.longInterval, cycleDone: pomo.cycleDone, modeIdx: pomo.modeIdx }),
) {
  const split = $('#resetSplit');
  const moreBtn = $('#resetMoreBtn');
  if (!split || !moreBtn) return;
  split.classList.toggle('has-cycle', prog.hasProgress);
  moreBtn.hidden = !prog.hasProgress;
  if (!prog.hasProgress) {
    closeResetMenu();
    return;
  }
  const tip = t('resetMoreTip', { c: prog.current, n: prog.total });
  moreBtn.title = tip;
  moreBtn.setAttribute('aria-label', tip);
  const defaultSec = settings.minutes[pomo.modeIdx] * 60;
  const fullTime = `${pad(Math.floor(defaultSec / 60))}:${pad(defaultSec % 60)}`;
  const sub = $('#resetTimerSub');
  if (sub) sub.textContent = t('resetTimerSub', { time: fullTime, mode: t('mode' + pomo.modeIdx) });
  const badge = $('#resetCycleBadge');
  if (badge) badge.textContent = `${prog.current}/${prog.total} → 0/${prog.total}`;
}
function toggleResetMenu(open = !isResetMenuOpen()) {
  const menu = $('#resetMenu');
  if (!menu) return;
  if (!open) return closeResetMenu();
  const prog = getCycleProgress({ cycle: pomo.cycle, longInterval: settings.longInterval, cycleDone: pomo.cycleDone, modeIdx: pomo.modeIdx });
  if (!prog.hasProgress) return closeResetMenu();
  renderResetSplit(prog);
  menu.hidden = false;
  $('#resetMoreBtn')?.setAttribute('aria-expanded', 'true');
  $('#resetSplit')?.classList.add('is-open');
}

const fmtShortGoal = sec => {
  const m = Math.round((Number(sec) || 0) / 60);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}${t('hUnit')} ${r}${t('mUnit')}`;
  if (h) return `${h}${t('hUnit')}`;
  return `${r}${t('mUnit')}`;
};

export function renderDailyGoalPill() {
  const el = $('#pomoGoal');
  if (!el) return;
  const g = getDailyGoalProgress({ sessions: allSessions(), goalMinutes: settings.dailyGoalMin });
  el.hidden = !g.enabled;
  if (!g.enabled) return;
  el.innerHTML = `
    <button type="button" class="pomo-goal-pill${g.reached ? ' is-reached' : ''}" id="pomoGoalBtn" title="${esc(t('tabReport'))}">
      <i class="bi bi-${g.reached ? 'check-circle-fill' : 'bullseye'} ic" aria-hidden="true"></i>
      <span class="pomo-goal-lbl">${esc(t('dailyGoalTitle'))}</span>
      <span class="pomo-goal-track" aria-hidden="true"><span style="width:${g.pct}%"></span></span>
      <span class="pomo-goal-val">${esc(fmtShortGoal(g.focusSec))} / ${esc(fmtShortGoal(g.goalMin * 60))}</span>
    </button>`;
}

// Session ticks in the ring + current task below the Start button
function renderSessions() {
  const task = currentTask(),
    v = modeVars(),
    { modeIdx, cycle, done, left, total } = pomo;
  const prog = getCycleProgress({ cycle, longInterval: settings.longInterval, cycleDone: pomo.cycleDone, modeIdx });
  const { current: c, total: n, remaining: r, onLong } = prog;
  const pips = $('#pips'),
    tip = t(onLong ? 'pipsDone' : 'pipsTip', { c, n, r, done, ...v });
  pips.innerHTML = Array.from({ length: n }, (_, i) =>
    i === c && modeIdx === 0 ? `<span class="pip live" style="--p:${1 - left / total}"></span>` : `<span class="pip${i < c ? ' full' : ''}"></span>`,
  ).join('');
  pips.title = tip;
  pips.setAttribute('aria-label', tip);
  renderResetSplit(prog);
  $('#sessions').innerHTML = task
    ? `<div class="cur-task"><i class="bi bi-pencil-square ic" aria-hidden="true"></i> ${t('workingOn')} <b>${esc(task.name)}</b> (${task.act}/${task.est})</div>`
    : '';
  emit('pomo:changed');
}

function stop(persist = true) {
  clearInterval(pomo.timer);
  pomo.timer = null;
  pomo.endAt = null;
  if (persist) persistTimerState();
  renderStartBtn();
  renderClock();
  if (settings.musicAuto) musicPause();
}
export function resetTimer() {
  closeResetMenu();
  stop(false);
  pomo.total = pomo.left = settings.minutes[pomo.modeIdx] * 60;
  pomo.startedAt = null;
  pomo.warned = false;
  persistTimerState();
  renderClock();
}
export function extendTimer(addSec = 300) {
  const res = extendTimerState({ left: pomo.left, total: pomo.total, addSec });
  if (res.addedSec <= 0) return;
  pomo.left = res.left;
  pomo.total = res.total;
  if (!pomo.startedAt) pomo.startedAt = nowISO();
  if (pomo.timer && Number.isFinite(pomo.endAt)) pomo.endAt += res.addedSec * 1000;
  if (pomo.left > settings.warnBefore * 60) pomo.warned = false;
  persistTimerState();
  renderClock();
  toast(t('extended5m'), true);
}
export function skipBreak() {
  if (pomo.modeIdx === 0) return;
  setMode(0, false);
  toast(t('skippedBreak'), true);
}
export const toggleTimer = () => (pomo.timer ? stop() : start());

// Quick cycle reset from the timer split menu (keeps completed-session report history intact, with Undo toast)
function undoCycleReset(snapshot, expectedId) {
  if (cycleMutationId !== expectedId) return;
  cycleMutationId++;
  const restored = restoreCycleSnapshot(snapshot, pomo.modeIdx);
  pomo.cycle = restored.cycle;
  pomo.cycleDone = restored.cycleDone;
  store.set('pomoCycle', pomo.cycle);
  renderSessions();
  const prog = getCycleProgress({ cycle: pomo.cycle, longInterval: settings.longInterval, cycleDone: pomo.cycleDone, modeIdx: pomo.modeIdx });
  toast(t('resetCycleUndone', { c: prog.current, n: prog.total }), true);
}
export function resetCycle() {
  const prog = getCycleProgress({ cycle: pomo.cycle, longInterval: settings.longInterval, cycleDone: pomo.cycleDone, modeIdx: pomo.modeIdx });
  closeResetMenu();
  if (!prog.hasProgress) return;
  const snapshot = createCycleSnapshot(pomo);
  const myId = ++cycleMutationId;
  pomo.cycle = 0;
  pomo.cycleDone = false;
  store.set('pomoCycle', 0);
  renderSessions();
  toast(t('resetCycleDone', { c: prog.current, n: prog.total }), true, {
    action: {
      label: t('undo'),
      onClick: () => undoCycleReset(snapshot, myId),
    },
  });
}

// run = start the timer (and music) right after switching modes
export function setMode(i, run) {
  closeResetMenu();
  pomo.modeIdx = i;
  pomo.cycleDone = false;
  pomo.startedAt = null;
  $('#panel-pomo').dataset.mode = i;
  $$('.mode').forEach(x => x.setAttribute('aria-pressed', +x.dataset.i === i));
  stop(false);
  pomo.total = pomo.left = settings.minutes[i] * 60;
  pomo.warned = false;
  if (!run) persistTimerState();
  renderClock();
  renderSessions();
  onModeChange();
  if (run) start(); // start() loads and plays the new mode's video itself
  if (!run || !settings.musicAuto) musicLoad(false);
}
// Clicking a mode (or pressing 1/2/3): switch mode without auto-starting the timer
export function pickMode(i) {
  if (i === pomo.modeIdx && pomo.timer) return;
  setMode(i, false);
}
function start({ endAt: customEndAt, fromRestore = false } = {}) {
  if (pomo.timer) return;
  closeResetMenu();
  if (!fromRestore) audioCtx(); // unlock audio on user click so alarm can ring when time is up
  if (!pomo.startedAt) pomo.startedAt = nowISO();
  pomo.endAt = Number.isFinite(customEndAt) ? customEndAt : Date.now() + pomo.left * 1000;
  const warnAt = settings.warnBefore * 60;
  if (pomo.left <= warnAt) pomo.warned = true; // session too short or already past the heads-up point
  pomo.timer = setInterval(() => {
    const prev = pomo.left;
    pomo.left = Math.max(0, Math.round((pomo.endAt - Date.now()) / 1000));
    if (pomo.left === prev) return;
    renderClock();
    if (pomo.left === 0) return finish();
    if (settings.tick && pomo.modeIdx === 0) tick();
    if (warnAt && !pomo.warned && pomo.left <= warnAt) {
      pomo.warned = true;
      const n = Math.ceil(pomo.left / 60),
        mode = t('mode' + pomo.modeIdx);
      ring(1, settings.bellVol / 200);
      toast(t('warnToast', { n, mode }), 'bell');
      notify(t('warnToast', { n, mode }), '');
    }
  }, 250);
  persistTimerState();
  renderStartBtn();
  renderClock();
  if (settings.musicAuto && !fromRestore) musicPlay();
}
// Time is up: Focus → Short Break (or Long Break after enough sessions), Break → Focus
function finish({ endedAt: endedAtOverride, quietBell = false } = {}) {
  stop(false);
  const ended = pomo.modeIdx;
  const endedAt = endedAtOverride || nowISO();
  const startedAt = pomo.startedAt || new Date(new Date(endedAt).getTime() - pomo.total * 1000).toISOString();
  const finishSig = `${startedAt}|${ended}|${pomo.total}`;
  const prevFinish = store.get('pomoLastFinish', null);
  if (prevFinish && prevFinish.sig === finishSig && Date.now() - prevFinish.at < 15000) {
    // Another open tab already recorded this exact completion
    store.del('pomoTimerState');
    pomo.done = store.get('pomoDone', pomo.done);
    pomo.cycle = store.get('pomoCycle', pomo.cycle);
    setMode(0, false);
    return;
  }
  store.set('pomoLastFinish', { sig: finishSig, at: Date.now() });
  store.del('pomoTimerState');
  if (!quietBell) ring();
  const task = currentTask();
  recordSession({
    mode: ended,
    durationSec: pomo.total,
    startedAt,
    endedAt,
    date: ymd(new Date(endedAt)),
    taskId: task?.id ?? null,
    taskName: task?.name ?? '',
    eventId: task?.eventId ?? null,
  });
  let next = 0,
    taskMsg = '';
  if (ended === 0) {
    cycleMutationId++;
    pomo.done++;
    pomo.cycle++;
    store.set('pomoDone', pomo.done);
    taskMsg = creditTask();
    next = pomo.cycle >= settings.longInterval ? 2 : 1;
  }
  if (next === 2 || ended === 2) {
    cycleMutationId++;
    pomo.cycle = 0;
  }
  store.set('pomoCycle', pomo.cycle);
  setMode(next, quietBell ? false : next === 0 ? settings.autoFocus : settings.autoBreak);
  if (next === 2) {
    pomo.cycleDone = true;
    renderSessions();
  }
  const a = t('mode' + ended),
    b = t('mode' + next);
  toast(t('timeUp', { a, b }) + (taskMsg ? ' - ' + taskMsg : ''), taskMsg ? true : 'bell');
  notify(t('notifyDoneTitle', { a }), t('notifyDoneBody', { b }) + (taskMsg ? ' - ' + taskMsg : ''));
}

// Restore persisted running/paused timer after reload (F5 / accidental tab close)
export function restoreTimerOnStart() {
  const saved = store.get('pomoTimerState', null);
  const rec = reconcileTimerState(saved);
  if (!rec) {
    if (saved) store.del('pomoTimerState');
    setMode(0);
    return;
  }
  if (rec.status === 'expired') {
    store.del('pomoTimerState');
    setMode(0);
    toast(t('timerExpiredAway'), 'warn');
    return;
  }
  pomo.modeIdx = rec.modeIdx;
  pomo.cycleDone = false;
  pomo.total = rec.total;
  pomo.left = rec.status === 'completed' ? 0 : rec.left;
  pomo.startedAt = rec.startedAt;
  pomo.warned = false;
  $('#panel-pomo').dataset.mode = rec.modeIdx;
  $$('.mode').forEach(x => x.setAttribute('aria-pressed', +x.dataset.i === rec.modeIdx));
  if (rec.status === 'completed') {
    finish({ endedAt: rec.endedAt, quietBell: true });
    return;
  }
  renderClock();
  renderSessions();
  onModeChange();
  musicLoad(false);
  if (rec.status === 'running') {
    start({ endAt: rec.endAt, fromRestore: true });
    toast(t('timerResumedRun'), true);
  } else {
    renderStartBtn();
    persistTimerState();
    const time = `${pad(Math.floor(pomo.left / 60))}:${pad(pomo.left % 60)}`;
    toast(t('timerResumedPause', { time }), true);
  }
}
// Settings → General → Reset session counter
export function resetCounter() {
  cycleMutationId++;
  closeResetMenu();
  pomo.done = 0;
  pomo.cycle = 0;
  pomo.cycleDone = false;
  store.set('pomoDone', 0);
  store.set('pomoCycle', 0);
  renderSessions();
}

export const mountPomodoro = () => mount('pomodoro', html);
export function initTimer() {
  $('#startBtn').onclick = toggleTimer;
  $('#resetBtn').onclick = resetTimer;
  $('#resetMoreBtn').onclick = () => toggleResetMenu();
  $('#resetTimerItem').onclick = resetTimer;
  $('#resetCycleItem').onclick = resetCycle;
  $('#extendBtn').onclick = () => extendTimer(300);
  $('#skipBreakBtn').onclick = skipBreak;
  $('#pomoGoal')?.addEventListener('click', e => {
    if (e.target.closest('#pomoGoalBtn')) openReport();
  });
  window.addEventListener('pagehide', () => persistTimerState({ onlyIfOwner: true }));
  window.addEventListener('storage', e => {
    if (e.key === 'pomoCycle' || e.key === 'pomoDone') {
      pomo.done = store.get('pomoDone', pomo.done);
      pomo.cycle = store.get('pomoCycle', pomo.cycle);
      renderSessions();
    }
    if (e.key === 'pomoTimerState') {
      const saved = store.get('pomoTimerState', null);
      if (saved?.owner === TAB_ID) return;
      // Another tab took over or reset/finished the timer: stop our local interval to prevent duplicate bells/records
      if (pomo.timer) stop(false);
      if (!saved) {
        pomo.left = pomo.total;
        pomo.startedAt = null;
        renderClock();
      }
    }
  });
  $('#resetMenu').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = $$('#resetMenu [role="menuitem"]');
      const idx = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  });
  document.addEventListener('pointerdown', e => {
    if (isResetMenuOpen() && !e.target.closest('#resetSplit')) closeResetMenu();
  });
  const ringEl = $('#ringWrap'),
    ringTip = () => {
      const tip = t('ringTip');
      ringEl.title = tip;
      ringEl.setAttribute('aria-label', tip);
    };
  ringEl.onclick = toggleTimer;
  ringEl.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleTimer();
    }
  };
  ringTip();
  $$('.mode').forEach(b => {
    b.onclick = () => pickMode(+b.dataset.i);
    b.onkeydown = e => {
      if (e.key === 'Enter') pickMode(+b.dataset.i);
    };
  });
  on('tasks:changed', renderSessions);
  on('sessions:changed', renderDailyGoalPill);
  on('lang:changed', () => {
    renderStartBtn();
    renderClock();
    ringTip();
    renderSessions();
    renderDailyGoalPill();
  });
  on('settings:changed', (key, i) => {
    // Minutes or preset changed for the current mode while the timer is stopped: apply right away and clear stale paused state
    const untouched = !hasActiveSession();
    if ((key === 'minutes' && i === pomo.modeIdx && !pomo.timer) || (key === 'preset' && untouched)) {
      pomo.total = pomo.left = settings.minutes[pomo.modeIdx] * 60;
      pomo.startedAt = null;
      pomo.warned = false;
      persistTimerState();
      renderClock();
    }
    renderSessions();
    if (key === 'dailyGoalMin') renderDailyGoalPill();
  });
  renderDailyGoalPill();
}
