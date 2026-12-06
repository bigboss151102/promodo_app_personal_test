/* Theater mode: video takes ~80% of the screen, timer ~20% */
import { $ } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { t } from '../../i18n/i18n.js';
import { showTab } from '../tabs/tabs.js';

const ICON_MAX = '<i class="bi bi-arrows-angle-expand ic" aria-hidden="true"></i>';
const ICON_MIN = '<i class="bi bi-arrows-angle-contract ic" aria-hidden="true"></i>';
let theater = store.get('theater', false);
export const isTheater = () => theater;

export function applyTheater() {
  document.body.classList.toggle('theater', theater && !$('#panel-pomo').hidden);
  const b = $('#theaterBtn');
  b.setAttribute('aria-pressed', theater);
  b.innerHTML = (theater ? ICON_MIN : ICON_MAX) + ` <span>${t(theater ? 'theaterOff' : 'theaterOn')}</span>`;
  fitPlayer();
}
// Measure the exact space below the top of the video so the video maximizes height without overflowing in Theater mode
export function fitPlayer() {
  const panel = $('#panel-pomo');
  if (!document.body.classList.contains('theater') || innerWidth <= 900) return panel.style.removeProperty('--fit-h');
  const top = $('.player').getBoundingClientRect().top + scrollY;
  const msg = $('#playerMsg');
  const cardPadB = parseFloat(getComputedStyle(panel).paddingBottom) || 0;
  const bodyPadB = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
  const msgSpace = msg ? msg.offsetHeight + (parseFloat(getComputedStyle(msg).marginTop) || 0) : 0;
  panel.style.setProperty('--fit-h', Math.max(200, innerHeight - top - Math.ceil(msgSpace + cardPadB + bodyPadB) - 2) + 'px');
}
export function setTheater(on) {
  theater = on;
  store.set('theater', on);
  if (on && $('#panel-pomo').hidden) showTab('pomo');
  applyTheater();
  if (on) window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function initTheater() {
  addEventListener('resize', fitPlayer);
  document.fonts?.ready.then(fitPlayer);
  $('#theaterBtn').onclick = () => setTheater(!theater);
  on('tab:changed', applyTheater);
  on('lang:changed', applyTheater);
}
