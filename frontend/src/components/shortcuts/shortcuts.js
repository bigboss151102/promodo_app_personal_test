/* Keyboard shortcuts: Space, R, 1/2/3, P, V, comma (,), ? and Esc */
import { $, $$ } from '../../core/dom.js';
import { settings } from '../../data/settings.repo.js';
import { toggleTimer, resetTimer, pickMode, isResetMenuOpen, closeResetMenu } from '../pomodoro/timer.js';
import { isTheater, setTheater } from '../pomodoro/theater.js';
import { togglePip } from '../pomodoro/pip.js';
import { isYTPopOpen, closeYTPop } from '../pomodoro/music.js';
import { isAmbientOpen, closeAmbient } from '../pomodoro/ambient-ui.js';
import { isNotifyOpen, closeNotify, isAuthPopOpen, closeAuthPop } from '../header/header.js';
import { openSettings } from '../settings/settings-modal.js';
import { openHelp } from '../help/help-modal.js';
import { isOnboardingOpen, handleOnboardingKey } from '../onboarding/onboarding.js';
import { showTab } from '../tabs/tabs.js';
import { isDragging, cancelDrag } from '../calendar/drag-drop.js';

function onKey(e) {
  if (isOnboardingOpen()) return handleOnboardingKey(e);
  if (e.key === 'Escape' && isDragging()) return cancelDrag();
  const popup = $$('.modal').find(m => !m.hidden); // Settings / Add event / Add task / Report / Help
  if (popup) {
    if (e.key === 'Escape') popup.hidden = true;
    return;
  }
  if (e.key === 'Escape' && isResetMenuOpen()) return closeResetMenu(true);
  if (e.key === 'Escape' && isAmbientOpen()) return closeAmbient();
  if (e.key === 'Escape' && isYTPopOpen()) return closeYTPop();
  if (e.key === 'Escape' && isNotifyOpen()) return closeNotify();
  if (e.key === 'Escape' && isAuthPopOpen()) return closeAuthPop();
  if (e.key === 'Escape' && isTheater() && !e.target.closest?.('input, select')) return setTheater(false);
  if (!settings.shortcuts || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (e.key === '?') {
    e.preventDefault();
    return openHelp('guide');
  }
  const k = e.key.toLowerCase();
  if (k === ' ') {
    if (e.target.closest?.('button, [role=button], [role=tab], a')) return; // let Space press the focused button
    e.preventDefault();
    toggleTimer();
  } else if (k === 'r') resetTimer();
  else if (k === '1' || k === '2' || k === '3') pickMode(+k - 1);
  else if (k === 'p') return togglePip();
  else if (k === ',') return openSettings();
  else if (k === 'v') return setTheater($('#panel-pomo').hidden || !isTheater());
  else return;
  if ($('#panel-pomo').hidden) showTab('pomo');
}
export const initShortcuts = () => document.addEventListener('keydown', onKey);
