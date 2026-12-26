/* Pomodoro timer: mode selection, start / pause / reset, switching sessions when time is up, session bars in the ring */
import html from './pomodoro.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';
import { currentTask } from '../../data/tasks.repo.js';
import { recordSession } from '../../data/sessions.repo.js';
import { pad, ymd } from '../../lib/date.js';
import { nowISO } from '../../lib/id.js';
import { getCycleProgress, createCycleSnapshot, restoreCycleSnapshot } from '../../lib/cycle.js';
import { t, modeVars } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { audioCtx, ring, tick } from '../../services/audio.js';
import { notify } from '../../services/notify.js';
import { pomo } from './state.js';
import { creditTask } from './tasks.js';
import { musicLoad, musicPlay, musicPause, onModeChange } from './music.js';

const RING = 2 * Math.PI * 132;
let cycleMutationId = 0;

function renderClock() {
  const { left, total } = pomo;
  $('#clock').textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
  $('#ringBar').style.strokeDashoffset = RING * (1 - left / total);
  $('#pips .pip.live')?.style.setProperty('--p', 1 - left / total);
  $('#panel-pomo').classList.toggle('running', !!pomo.timer);
  $('#panel-pomo').classList.toggle('paused', !pomo.timer && left < total);
  document.title = pomo.timer || left < total ? `${$('#clock').textContent} - ${t('mode' + pomo.modeIdx)}` : t('appName');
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
  const fullTime = `${pad(Math.floor(pomo.total / 60))}:${pad(pomo.total % 60)}`;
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

function stop() {
  clearInterval(pomo.timer);
  pomo.timer = null;
  renderStartBtn();
  renderClock();
  if (settings.musicAuto) musicPause();
}
export function resetTimer() {
  closeResetMenu();
  stop();
  pomo.left = pomo.total;
  pomo.startedAt = null;
  pomo.warned = false;
  renderClock();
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
  stop();
  pomo.total = pomo.left = settings.minutes[i] * 60;
  pomo.warned = false;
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
function start() {
  if (pomo.timer) return;
  closeResetMenu();
  audioCtx(); // unlock audio on the user click so the alarm can ring when time is up
  if (!pomo.startedAt) pomo.startedAt = nowISO();
  const end = Date.now() + pomo.left * 1000,
    warnAt = settings.warnBefore * 60;
  if (pomo.left <= warnAt) pomo.warned = true; // session too short or already past the heads-up point
  pomo.timer = setInterval(() => {
    const prev = pomo.left;
    pomo.left = Math.max(0, Math.round((end - Date.now()) / 1000));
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
  renderStartBtn();
  renderClock();
  if (settings.musicAuto) musicPlay();
}
// Time is up: Focus → Short Break (or Long Break after enough sessions), Break → Focus
function finish() {
  stop();
  ring();
  const ended = pomo.modeIdx;
  const endedAt = nowISO();
  const startedAt = pomo.startedAt || new Date(new Date(endedAt).getTime() - pomo.total * 1000).toISOString();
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
  setMode(next, next === 0 ? settings.autoFocus : settings.autoBreak);
  if (next === 2) {
    pomo.cycleDone = true;
    renderSessions();
  }
  const a = t('mode' + ended),
    b = t('mode' + next);
  toast(t('timeUp', { a, b }) + (taskMsg ? ' - ' + taskMsg : ''), taskMsg ? true : 'bell');
  notify(t('notifyDoneTitle', { a }), t('notifyDoneBody', { b }) + (taskMsg ? ' - ' + taskMsg : ''));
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
  on('lang:changed', () => {
    renderStartBtn();
    renderClock();
    ringTip();
    renderSessions();
  });
  on('settings:changed', (key, i) => {
    // Minutes changed for the current mode while the timer is stopped: apply right away
    if (key === 'minutes' && i === pomo.modeIdx && !pomo.timer) {
      pomo.total = pomo.left = settings.minutes[i] * 60;
      renderClock();
    }
    renderSessions();
  });
}
