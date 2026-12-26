/* Picture-in-Picture (PiP) for Pomodoro timer:
   - Chrome / Edge >= 116: Document PiP window with interactive Start/Pause & Reset buttons
   - Safari / Firefox fallback: hidden Canvas -> captureStream() -> Video PiP (read-only floating timer) */
import { $, esc } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { currentTask } from '../../data/tasks.repo.js';
import { detectPipSupport, buildPipSnapshot } from '../../lib/pip.js';
import { t } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { pomo } from './state.js';
import { toggleTimer, resetTimer } from './timer.js';

const PIP_W = 320;
const PIP_H = 216;
const CANVAS_W = 640;
const CANVAS_H = 400;

const ICON_PLAY =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M4.2 2.7a.75.75 0 0 1 1.14-.64l7.8 4.8a.75.75 0 0 1 0 1.28l-7.8 4.8A.75.75 0 0 1 4.2 12.3V2.7Z"/></svg>';
const ICON_PAUSE =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3.2" height="11" rx="1"/><rect x="9.3" y="2.5" width="3.2" height="11" rx="1"/></svg>';
const ICON_RESET =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4L3 6.2"/><path d="M3 2.8v3.4h3.4"/></svg>';

const DOC_PIP_STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%;
    background: var(--bg);
    color: var(--text);
    font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  .pip-shell {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 14px 16px 14px;
    background:
      radial-gradient(220px 140px at 100% 0%, color-mix(in srgb, var(--mode) 16%, transparent), transparent 72%),
      var(--card);
  }
  .pip-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .pip-mode {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    color: var(--mode);
    background: color-mix(in srgb, var(--mode) 14%, var(--soft));
    white-space: nowrap;
  }
  .pip-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--mode);
  }
  .pip-shell.running .pip-dot {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--mode) 28%, transparent);
  }
  .pip-cycle {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .pip-body {
    text-align: center;
    margin: 4px 0 6px;
  }
  .pip-clock {
    font-size: 46px;
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: -1.5px;
    font-variant-numeric: tabular-nums;
    color: var(--mode);
    transition: opacity 0.2s;
  }
  .pip-shell.paused .pip-clock { opacity: 0.76; }
  .pip-progress {
    height: 4px;
    border-radius: 999px;
    background: var(--soft);
    overflow: hidden;
    margin: 8px 0 6px;
  }
  .pip-progress-bar {
    height: 100%;
    width: 0%;
    border-radius: 999px;
    background: var(--mode);
    transition: width 0.35s ease-out;
  }
  .pip-task {
    min-height: 17px;
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pip-task b { color: var(--text); font-weight: 600; }
  .pip-acts {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
  }
  .pip-btn {
    border: 1px solid var(--line);
    border-radius: 11px;
    padding: 8px 12px;
    font: 700 12.5px/1 inherit;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    background: var(--soft);
    color: var(--text);
    transition: opacity 0.15s, transform 0.12s;
  }
  .pip-btn:hover { opacity: 0.92; }
  .pip-btn:active { transform: scale(0.97); }
  .pip-btn-primary {
    border-color: transparent;
    background: var(--mode);
    color: var(--on-accent);
  }
`;

let pipWin = null;
let canvasEl = null;
let videoEl = null;
let videoStream = null;
let videoTrack = null;
let mode = 'none'; // 'none' | 'document' | 'canvas'
let opening = false;
let cachedPalette = null;
let lastPipModeIdx = -1;
let lastDocState = null;

function resetPipRenderCache() {
  cachedPalette = null;
  lastPipModeIdx = -1;
  lastDocState = null;
}

function getThemePalette(force = false) {
  if (force || !cachedPalette || lastPipModeIdx !== pomo.modeIdx) {
    cachedPalette = readThemePalette();
    lastPipModeIdx = pomo.modeIdx;
  }
  return cachedPalette;
}

function getSnapshot() {
  return buildPipSnapshot({
    modeIdx: pomo.modeIdx,
    left: pomo.left,
    total: pomo.total,
    running: !!pomo.timer,
    cycle: pomo.cycle,
    longInterval: settings.longInterval,
    cycleDone: pomo.cycleDone,
    task: currentTask(),
    labels: {
      mode: t('mode' + pomo.modeIdx),
      start: t('start'),
      pause: t('pause'),
      reset: t('reset'),
      noTask: t('pipNoTask'),
    },
  });
}

function readThemePalette() {
  const rootCs = getComputedStyle(document.documentElement);
  const panelEl = $('#panel-pomo');
  const panelCs = panelEl ? getComputedStyle(panelEl) : rootCs;
  const get = (cs, name, fallback) => cs.getPropertyValue(name).trim() || fallback;
  const isGlass = document.body.classList.contains('has-bg');
  return {
    bg: isGlass ? '#0f1115' : get(rootCs, '--bg', '#fbf7f2'),
    card: isGlass ? '#15171c' : get(rootCs, '--card-o', get(rootCs, '--card', '#ffffff')),
    soft: isGlass ? '#272a32' : get(rootCs, '--soft-o', get(rootCs, '--soft', '#f5efe7')),
    line: isGlass ? 'rgba(255,255,255,0.14)' : get(rootCs, '--line', '#ece4d9'),
    text: isGlass ? '#f4f2ef' : get(rootCs, '--text', '#2a2420'),
    muted: isGlass ? 'rgba(244,242,239,0.68)' : get(rootCs, '--muted', '#8b8178'),
    mode: get(panelCs, '--mode', get(rootCs, '--accent', '#e0604e')),
    onAccent: get(rootCs, '--on-accent', '#ffffff'),
    colorScheme: isGlass || document.documentElement.dataset.base === 'dark' ? 'dark' : 'light',
  };
}

export const isPipOpen = () => mode !== 'none';

function renderPipBtn() {
  const btn = $('#pipBtn');
  if (!btn) return;
  const open = isPipOpen();
  const label = t(open ? 'pipOff' : 'pipOn');
  btn.setAttribute('aria-pressed', String(open));
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = `<i class="bi bi-${open ? 'pip-fill' : 'pip'} ic" aria-hidden="true"></i>`;
}

function applyDocPipTheme(force = false) {
  if (!pipWin || pipWin.closed) return;
  const pal = getThemePalette(force);
  const root = pipWin.document.documentElement;
  root.style.setProperty('--bg', pal.bg);
  root.style.setProperty('--card', pal.card);
  root.style.setProperty('--soft', pal.soft);
  root.style.setProperty('--line', pal.line);
  root.style.setProperty('--text', pal.text);
  root.style.setProperty('--muted', pal.muted);
  root.style.setProperty('--mode', pal.mode);
  root.style.setProperty('--on-accent', pal.onAccent);
  root.style.colorScheme = pal.colorScheme;
}

function renderDocPip() {
  if (!pipWin || pipWin.closed) return;
  const doc = pipWin.document;
  const snap = getSnapshot();
  const shell = doc.getElementById('pipShell');
  if (!shell) return;
  const prev = lastDocState || {};
  if (prev.running !== snap.running) shell.classList.toggle('running', snap.running);
  if (prev.paused !== snap.paused) shell.classList.toggle('paused', snap.paused);
  const title = `${snap.timeText} - ${snap.modeLabel}`;
  if (prev.title !== title) doc.title = title;
  if (prev.modeLabel !== snap.modeLabel) doc.getElementById('pipModeLabel').textContent = snap.modeLabel;
  if (prev.cycleText !== snap.cycleText) doc.getElementById('pipCycle').textContent = snap.cycleText;
  if (prev.timeText !== snap.timeText) doc.getElementById('pipClock').textContent = snap.timeText;
  const width = `${Math.round(snap.progress * 1000) / 10}%`;
  if (prev.width !== width) doc.getElementById('pipProgressBar').style.width = width;
  const taskHtml = snap.taskName ? `<b>${esc(snap.taskName)}</b> (${esc(snap.taskProgress)})` : esc(snap.noTaskLabel);
  if (prev.taskHtml !== taskHtml) doc.getElementById('pipTask').innerHTML = taskHtml;
  const startKey = `${snap.running ? 1 : 0}:${snap.startLabel}`;
  if (prev.startKey !== startKey) {
    doc.getElementById('pipStartBtn').innerHTML = `${snap.running ? ICON_PAUSE : ICON_PLAY}<span>${esc(snap.startLabel)}</span>`;
  }
  if (prev.resetLabel !== snap.resetLabel) {
    const resetBtn = doc.getElementById('pipResetBtn');
    resetBtn.title = snap.resetLabel;
    resetBtn.setAttribute('aria-label', snap.resetLabel);
  }
  lastDocState = {
    running: snap.running,
    paused: snap.paused,
    title,
    modeLabel: snap.modeLabel,
    cycleText: snap.cycleText,
    timeText: snap.timeText,
    width,
    taskHtml,
    startKey,
    resetLabel: snap.resetLabel,
  };
}

function drawCanvasFrame(forceTheme = false) {
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  const pal = getThemePalette(forceTheme);
  const snap = getSnapshot();
  const w = CANVAS_W;
  const h = CANVAS_H;

  ctx.fillStyle = pal.card;
  ctx.fillRect(0, 0, w, h);

  // Subtle top accent glow (works safely with hex, rgb, or hsl CSS colors)
  ctx.save();
  ctx.globalAlpha = 0.12;
  const grad = ctx.createRadialGradient(w * 0.85, 0, 10, w * 0.85, 0, w * 0.72);
  grad.addColorStop(0, pal.mode);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Top bar: mode pill & cycle count
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.mode;
  ctx.fillText(`● ${snap.modeLabel}`, 40, 56);

  ctx.textAlign = 'right';
  ctx.fillStyle = pal.muted;
  ctx.fillText(snap.cycleText, w - 40, 56);

  // Center clock
  ctx.textAlign = 'center';
  ctx.fillStyle = pal.mode;
  ctx.globalAlpha = snap.paused ? 0.75 : 1;
  ctx.font = '800 132px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(snap.timeText, w / 2, h * 0.49);
  ctx.globalAlpha = 1;

  // Progress track
  const barX = 48;
  const barY = h - 104;
  const barW = w - 96;
  const barH = 10;
  ctx.fillStyle = pal.soft;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 5);
  ctx.fill();

  const fillW = Math.max(0, Math.round(barW * snap.progress));
  if (fillW > 0) {
    ctx.fillStyle = pal.mode;
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(10, fillW), barH, 5);
    ctx.fill();
  }

  // Task line
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle = snap.taskName ? pal.text : pal.muted;
  const rawTask = snap.taskName ? `${snap.taskName} (${snap.taskProgress})` : snap.noTaskLabel;
  const taskLine = rawTask.length > 38 ? `${rawTask.slice(0, 37)}…` : rawTask;
  ctx.fillText(taskLine, w / 2, h - 50);

  videoTrack?.requestFrame?.();
}

export function syncPip(forceTheme = false) {
  if (mode === 'document') {
    if (!pipWin || pipWin.closed) return cleanupPip();
    if (forceTheme || !cachedPalette || lastPipModeIdx !== pomo.modeIdx) applyDocPipTheme(forceTheme);
    renderDocPip();
  } else if (mode === 'canvas') {
    if (!videoEl || document.pictureInPictureElement !== videoEl) return;
    drawCanvasFrame(forceTheme);
  }
}

export function cleanupPip() {
  if (pipWin && !pipWin.closed) {
    try {
      pipWin.close();
    } catch {}
  }
  pipWin = null;
  if (videoStream) {
    videoStream.getTracks().forEach(tr => tr.stop());
    videoStream = null;
    videoTrack = null;
  }
  if (videoEl) {
    videoEl.srcObject = null;
    videoEl.remove();
    videoEl = null;
  }
  canvasEl = null;
  mode = 'none';
  opening = false;
  resetPipRenderCache();
  renderPipBtn();
}

export function closePip() {
  if (mode === 'canvas' && document.pictureInPictureElement) {
    document.exitPictureInPicture().catch(() => {});
  }
  cleanupPip();
}

function openDocumentPip() {
  opening = true;
  // IMPORTANT: requestWindow MUST be called synchronously within the user gesture
  window.documentPictureInPicture
    .requestWindow({ width: PIP_W, height: PIP_H })
    .then(win => {
      opening = false;
      pipWin = win;
      mode = 'document';
      const doc = win.document;
      const style = doc.createElement('style');
      style.textContent = DOC_PIP_STYLE;
      doc.head.appendChild(style);
      doc.body.innerHTML = `
        <div class="pip-shell" id="pipShell">
          <div class="pip-head">
            <span class="pip-mode"><span class="pip-dot"></span><span id="pipModeLabel"></span></span>
            <span class="pip-cycle" id="pipCycle"></span>
          </div>
          <div class="pip-body">
            <div class="pip-clock" id="pipClock"></div>
            <div class="pip-progress"><div class="pip-progress-bar" id="pipProgressBar"></div></div>
            <div class="pip-task" id="pipTask"></div>
          </div>
          <div class="pip-acts">
            <button type="button" class="pip-btn pip-btn-primary" id="pipStartBtn"></button>
            <button type="button" class="pip-btn" id="pipResetBtn">${ICON_RESET}</button>
          </div>
        </div>
      `;
      doc.getElementById('pipStartBtn').onclick = () => toggleTimer();
      doc.getElementById('pipResetBtn').onclick = () => resetTimer();
      win.addEventListener('keydown', e => {
        if (e.key === ' ') {
          e.preventDefault();
          toggleTimer();
        } else if (e.key.toLowerCase() === 'r') {
          resetTimer();
        }
      });
      win.addEventListener('pagehide', cleanupPip, { once: true });
      resetPipRenderCache();
      applyDocPipTheme(true);
      renderDocPip();
      renderPipBtn();
    })
    .catch(() => {
      opening = false;
      cleanupPip();
    });
}

function openCanvasPip() {
  opening = true;
  canvasEl = document.createElement('canvas');
  canvasEl.width = CANVAS_W;
  canvasEl.height = CANVAS_H;
  drawCanvasFrame();

  videoStream = canvasEl.captureStream(0);
  videoTrack = videoStream.getVideoTracks()[0] || null;
  if (!videoTrack || typeof videoTrack.requestFrame !== 'function') {
    videoStream.getTracks().forEach(tr => tr.stop());
    videoStream = canvasEl.captureStream(1);
    videoTrack = videoStream.getVideoTracks()[0] || null;
  }

  videoEl = document.createElement('video');
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.className = 'pip-hidden-video';
  videoEl.srcObject = videoStream;
  document.body.appendChild(videoEl);
  videoEl.addEventListener('leavepictureinpicture', cleanupPip, { once: true });

  videoEl
    .play()
    .then(() => videoEl.requestPictureInPicture())
    .then(() => {
      opening = false;
      mode = 'canvas';
      drawCanvasFrame();
      renderPipBtn();
    })
    .catch(() => {
      opening = false;
      cleanupPip();
      toast(t('pipUnsupported'), 'warn');
    });
}

export function togglePip() {
  if (opening) return;
  if (isPipOpen()) {
    closePip();
    return;
  }
  const support = detectPipSupport();
  if (support === 'document') openDocumentPip();
  else if (support === 'canvas') openCanvasPip();
  else toast(t('pipUnsupported'), 'warn');
}

export function initPip() {
  const btn = $('#pipBtn');
  if (btn) btn.onclick = togglePip;
  renderPipBtn();
  on('pomo:changed', () => syncPip(false));
  on('tasks:changed', () => syncPip(false));
  on('theme:changed', () => syncPip(true));
  on('lang:changed', () => {
    renderPipBtn();
    syncPip(false);
  });
  window.addEventListener('pagehide', closePip);
}
