/* Pomodoro timer state, shared by timer.js, music.js, tasks.js */
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';

export const pomo = {
  modeIdx: 0, // 0 = Focus · 1 = Short Break · 2 = Long Break
  total: 0,
  left: 0, // session length in seconds · seconds remaining
  timer: null, // active setInterval (null = stopped)
  endAt: null, // epoch ms when the running timer will hit 0 (null when stopped)
  done: 0, // total Focus sessions completed
  cycle: 0, // Focus sessions completed since the last Long Break
  warned: false, // whether the heads-up before time is up has fired
  cycleDone: false, // in a Long Break after completing a full cycle
  startedAt: null, // ISO timestamp when the current session first started
};
export const isRunning = () => !!pomo.timer;

export function initPomoState() {
  pomo.total = pomo.left = settings.minutes[0] * 60;
  pomo.done = store.get('pomoDone', 0);
  pomo.cycle = store.get('pomoCycle', 0);
}
