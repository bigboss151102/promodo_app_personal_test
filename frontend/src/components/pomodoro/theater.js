/* Theater mode: video takes 2/3 of the screen, timer 1/3 */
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
// Measure the space from the top of the video to the bottom of the screen so the video does not overflow in Theater mode
export function fitPlayer() {
  const panel = $('#panel-pomo');
  if (!document.body.classList.contains('theater') || innerWidth <= 900) return panel.style.removeProperty('--fit-h');
  const top = $('.player').getBoundingClientRect().top + scrollY;
  panel.style.setProperty('--fit-h', Math.max(200, innerHeight - top - 60) + 'px'); // 60 = status line + card bottom padding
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
