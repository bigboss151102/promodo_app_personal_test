/* Main tab bar: Pomodoro / Countdown / Calendar / Report */
import html from './tabs.html?raw';
import { $$, mount } from '../../core/dom.js';
import { emit } from '../../core/bus.js';
import { store } from '../../core/storage.js';

export function showTab(name) {
  if (!['pomo', 'count', 'cal', 'report'].includes(name)) name = 'pomo';
  $$('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name));
  $$('.panel').forEach(p => (p.hidden = p.id !== 'panel-' + name));
  store.set('tab', name);
  emit('tab:changed', name);
}

export const mountTabs = () => mount('tabs', html);
export function initTabs() {
  $$('.tab').forEach(b => {
    b.onclick = () => showTab(b.dataset.tab);
    b.onkeydown = e => {
      if (e.key === 'Enter') showTab(b.dataset.tab);
    };
  });
}
