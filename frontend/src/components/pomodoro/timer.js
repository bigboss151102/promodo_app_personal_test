/* Đồng hồ Pomodoro: chọn chế độ, chạy / dừng / đặt lại, hết giờ thì chuyển phiên, vạch phiên trong vòng tròn */
import html from './pomodoro.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';
import { currentTask } from '../../data/tasks.repo.js';
import { pad } from '../../lib/date.js';
import { t, modeVars } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { audioCtx, ring, tick } from '../../services/audio.js';
import { notify } from '../../services/notify.js';
import { pomo } from './state.js';
import { creditTask } from './tasks.js';
import { musicLoad, musicPlay, musicPause, onModeChange } from './music.js';

const RING = 2 * Math.PI * 128;

function renderClock() {
  const { left, total } = pomo;
  $('#clock').textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
  $('#ringBar').style.strokeDashoffset = RING * (1 - left / total);
  $('#pips .pip.live')?.style.setProperty('--p', 1 - left / total);
  $('#panel-pomo').classList.toggle('running', !!pomo.timer);
  document.title = pomo.timer ? `${$('#clock').textContent} · Pomodoro` : 'Pomodoro';
}
const renderStartBtn = () =>
  ($('#startBtn').innerHTML = `<i class="bi bi-${pomo.timer ? 'pause-fill' : 'play-fill'} ic" aria-hidden="true"></i> ${t(pomo.timer ? 'pause' : 'start')}`);

// Vạch phiên trong vòng tròn + việc đang làm dưới nút Bắt đầu
function renderSessions() {
  const task = currentTask(),
    v = modeVars(),
    n = settings.longInterval,
    { modeIdx, cycle, done, left, total } = pomo;
  const onLong = pomo.cycleDone && modeIdx === 2;
  const c = onLong ? n : Math.min(cycle, n),
    r = n - c;
  const pips = $('#pips'),
    tip = t(onLong ? 'pipsDone' : 'pipsTip', { c, n, r, done, ...v });
  pips.innerHTML = Array.from({ length: n }, (_, i) =>
    i === c && modeIdx === 0 ? `<span class="pip live" style="--p:${1 - left / total}"></span>` : `<span class="pip${i < c ? ' full' : ''}"></span>`,
  ).join('');
  pips.title = tip;
  pips.setAttribute('aria-label', tip);
  $('#sessions').innerHTML = task
    ? `<div class="cur-task"><i class="bi bi-pencil-square ic" aria-hidden="true"></i> ${t('workingOn')} <b>${esc(task.name)}</b> (${task.act}/${task.est})</div>`
    : '';
}

function stop() {
  clearInterval(pomo.timer);
  pomo.timer = null;
  renderStartBtn();
  renderClock();
  if (settings.musicAuto) musicPause();
}
export function resetTimer() {
  stop();
  pomo.left = pomo.total;
  pomo.warned = false;
  renderClock();
}
export const toggleTimer = () => (pomo.timer ? stop() : start());

// run = chạy luôn đồng hồ (và nhạc) sau khi chuyển chế độ
export function setMode(i, run) {
  pomo.modeIdx = i;
  pomo.cycleDone = false;
  $('#panel-pomo').dataset.mode = i;
  $$('.mode').forEach(x => x.setAttribute('aria-pressed', +x.dataset.i === i));
  stop();
  pomo.total = pomo.left = settings.minutes[i] * 60;
  pomo.warned = false;
  $('#pomoLabel').textContent = t('mode' + i);
  renderClock();
  renderSessions();
  onModeChange();
  if (run) start(); // start() tự nạp và phát video của chế độ mới
  if (!run || !settings.musicAuto) musicLoad(false);
}
// Bấm chọn chế độ (hoặc phím 1/2/3): chuyển và chạy luôn nếu bật trong Cài đặt
export function pickMode(i) {
  if (i === pomo.modeIdx && pomo.timer) return;
  setMode(i, settings.modeAutoStart);
}
function start() {
  if (pomo.timer) return;
  audioCtx(); // mở khoá âm thanh ngay khi người dùng bấm, để chuông kêu được lúc hết giờ
  const end = Date.now() + pomo.left * 1000,
    warnAt = settings.warnBefore * 60;
  if (pomo.left <= warnAt) pomo.warned = true; // phiên quá ngắn hoặc đã qua mốc báo trước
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
// Hết giờ: Tập trung → Nghỉ ngắn (hoặc Nghỉ dài sau đủ số phiên), Nghỉ → Tập trung
function finish() {
  stop();
  ring();
  const ended = pomo.modeIdx;
  let next = 0,
    taskMsg = '';
  if (ended === 0) {
    pomo.done++;
    pomo.cycle++;
    store.set('pomoDone', pomo.done);
    taskMsg = creditTask();
    next = pomo.cycle >= settings.longInterval ? 2 : 1;
  }
  if (next === 2 || ended === 2) pomo.cycle = 0;
  store.set('pomoCycle', pomo.cycle);
  setMode(next, next === 0 ? settings.autoFocus : settings.autoBreak);
  if (next === 2) {
    pomo.cycleDone = true;
    renderSessions();
  }
  const a = t('mode' + ended),
    b = t('mode' + next);
  toast(t('timeUp', { a, b }) + (taskMsg ? ' · ' + taskMsg : ''), taskMsg ? true : 'bell');
  notify('🍅 ' + t('notifyDoneTitle', { a }), t('notifyDoneBody', { b }) + (taskMsg ? ' · ' + taskMsg : ''));
}
// Cài đặt → Chung → Đặt lại bộ đếm phiên
export function resetCounter() {
  pomo.done = 0;
  pomo.cycle = 0;
  store.set('pomoDone', 0);
  store.set('pomoCycle', 0);
  renderSessions();
}

export const mountPomodoro = () => mount('pomodoro', html);
export function initTimer() {
  $('#startBtn').onclick = toggleTimer;
  $('#resetBtn').onclick = resetTimer;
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
    $('#pomoLabel').textContent = t('mode' + pomo.modeIdx);
    renderSessions();
  });
  on('settings:changed', (key, i) => {
    // Đổi số phút của chế độ đang chọn khi đồng hồ đang dừng: cập nhật luôn
    if (key === 'minutes' && i === pomo.modeIdx && !pomo.timer) {
      pomo.total = pomo.left = settings.minutes[i] * 60;
      renderClock();
    }
    renderSessions();
  });
}
