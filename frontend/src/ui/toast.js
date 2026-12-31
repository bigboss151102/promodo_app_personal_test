import { $, esc } from '../core/dom.js';

// toast(msg, kind, opts) → kind: true (check) | 'warn' | 'bell' · opts: { action: { label, onClick }, duration }
const ICON_CHECK = '<i class="bi bi-check-lg ic" aria-hidden="true"></i>';
const TOAST_IC = { warn: '<i class="bi bi-exclamation-lg ic" aria-hidden="true"></i>', bell: '<i class="bi bi-bell-fill ic" aria-hidden="true"></i>' };
export const toast = (msg, kind, opts) => {
  const el = $('#toast');
  const action = opts?.action && opts.action.label && typeof opts.action.onClick === 'function' ? opts.action : null;
  el.innerHTML =
    (kind ? `<span class="toast-ic ${TOAST_IC[kind] ? kind : ''}">${TOAST_IC[kind] || ICON_CHECK}</span>` : '') +
    `<span>${esc(msg)}</span>` +
    (action ? `<button type="button" class="toast-act">${esc(action.label)}</button>` : '');
  if (action) {
    el.querySelector('.toast-act').onclick = () => {
      clearTimeout(el._h);
      el.classList.remove('show');
      action.onClick();
    };
  }
  el.classList.add('show');
  clearTimeout(el._h);
  const ms = opts?.duration ?? (action ? 5200 : 2800);
  el._h = setTimeout(() => el.classList.remove('show'), ms);
};
