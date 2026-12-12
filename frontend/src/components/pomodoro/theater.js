/* Theater mode: adaptive balanced split (~70-76% video on the left, ~24-30% timer & tasks on the right) */
import { $ } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { t } from '../../i18n/i18n.js';
import { showTab } from '../tabs/tabs.js';

const ICON_MAX = '<i class="bi bi-arrows-angle-expand ic" aria-hidden="true"></i>';
const ICON_MIN = '<i class="bi bi-arrows-angle-contract ic" aria-hidden="true"></i>';
const DESKTOP_MIN_W = 980;
let theater = store.get('theater', false);
let fitRaf = 0;
let lastDpr = window.devicePixelRatio || 1;
export const isTheater = () => theater;

function setVar(el, name, val) {
  if (el.style.getPropertyValue(name) !== val) el.style.setProperty(name, val);
}
function scheduleFit() {
  cancelAnimationFrame(fitRaf);
  fitPlayer();
  // Run follow-up passes after browser zoom/pinch reflows text wrapping and iframe dimensions
  fitRaf = requestAnimationFrame(() => {
    fitPlayer();
    fitRaf = requestAnimationFrame(fitPlayer);
  });
}

export function applyTheater() {
  document.body.classList.toggle('theater', theater && !$('#panel-pomo').hidden);
  const b = $('#theaterBtn');
  b.setAttribute('aria-pressed', theater);
  b.innerHTML = (theater ? ICON_MIN : ICON_MAX) + ` <span>${t(theater ? 'theaterOff' : 'theaterOn')}</span>`;
  scheduleFit();
}
// Measure the exact space below the top of the video so both columns stay balanced within the viewport without overflowing
export function fitPlayer() {
  const app = $('.app'),
    panel = $('#panel-pomo');
  const vw = Math.min(innerWidth, document.documentElement.clientWidth || innerWidth);
  const vh = Math.min(innerHeight, document.documentElement.clientHeight || innerHeight);
  if (!document.body.classList.contains('theater') || vw <= DESKTOP_MIN_W) {
    app.style.removeProperty('--fit-h');
    app.style.removeProperty('--pomo-h');
    return;
  }
  const top = $('.player').getBoundingClientRect().top + scrollY;
  const msg = $('#playerMsg');
  const cardStyle = getComputedStyle(panel);
  const cardPadB = parseFloat(cardStyle.paddingBottom) || 0;
  const cardBorderB = parseFloat(cardStyle.borderBottomWidth) || 0;
  const bodyPadB = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
  const msgSpace = msg ? msg.offsetHeight + (parseFloat(getComputedStyle(msg).marginTop) || 0) : 0;
  const bottomReserve = Math.ceil(cardPadB + cardBorderB + bodyPadB) + 2;
  setVar(app, '--fit-h', Math.max(200, Math.round(vh - top - Math.ceil(msgSpace) - bottomReserve)) + 'px');
  const pomoTop = $('.pomo-main').getBoundingClientRect().top + scrollY;
  const viewportAvail = vh - pomoTop - bottomReserve;
  const musicH = $('.music').offsetHeight;
  setVar(app, '--pomo-h', Math.max(280, Math.round(Math.min(viewportAvail, musicH))) + 'px');
}
export function setTheater(on) {
  theater = on;
  store.set('theater', on);
  if (on && $('#panel-pomo').hidden) showTab('pomo');
  applyTheater();
  if (on) window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function initTheater() {
  addEventListener('resize', scheduleFit);
  window.visualViewport?.addEventListener('resize', scheduleFit);
  document.fonts?.ready.then(scheduleFit);
  $('#panel-pomo').addEventListener('animationend', scheduleFit);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fitPlayer).observe($('.music'));
    new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      if (dpr !== lastDpr) {
        lastDpr = dpr;
        scheduleFit();
      }
    }).observe(document.documentElement);
  }
  $('#theaterBtn').onclick = () => setTheater(!theater);
  on('tab:changed', applyTheater);
  on('lang:changed', applyTheater);
}
