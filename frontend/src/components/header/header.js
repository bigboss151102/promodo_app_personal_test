/* Header: analog clock + today's date, Settings button */
import html from './header.html?raw';
import { $, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { pad } from '../../lib/date.js';
import { t, fmtDate, capitalize } from '../../i18n/i18n.js';
import { openSettings } from '../settings/settings-modal.js';

export function renderToday() {
  const d = new Date();
  $('#today').textContent = capitalize(fmtDate(d));
  $('#todayBox').title = t('todayIs', { d: fmtDate(d) });
  tickClock();
}
// Rotate the hands to the current time (called every second)
export function tickClock() {
  const d = new Date(),
    s = d.getSeconds(),
    m = d.getMinutes() + s / 60,
    h = (d.getHours() % 12) + m / 60;
  $('#hHand').setAttribute('transform', `rotate(${h * 30} 20 20)`);
  $('#mHand').setAttribute('transform', `rotate(${m * 6} 20 20)`);
  $('#sHand').setAttribute('transform', `rotate(${s * 6} 20 20)`);
  $('#nowTime').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const mountHeader = () => mount('header', html);
export function initHeader() {
  $('#setBtn').onclick = () => openSettings();
  on('lang:changed', renderToday);
}
