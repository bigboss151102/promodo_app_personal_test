import { $, esc } from '../core/dom.js';

// toast(msg, true) → with a check mark icon · 'warn' → exclamation mark · 'bell' → bell
const ICON_CHECK = '<i class="bi bi-check-lg ic" aria-hidden="true"></i>';
const TOAST_IC = { warn: '<i class="bi bi-exclamation-lg ic" aria-hidden="true"></i>', bell: '<i class="bi bi-bell-fill ic" aria-hidden="true"></i>' };
export const toast = (msg, kind) => {
  const el = $('#toast');
  el.innerHTML = (kind ? `<span class="toast-ic ${TOAST_IC[kind] ? kind : ''}">${TOAST_IC[kind] || ICON_CHECK}</span>` : '') + `<span>${esc(msg)}</span>`;
  el.classList.add('show');
  clearTimeout(el._h);
  el._h = setTimeout(() => el.classList.remove('show'), 2800);
};
