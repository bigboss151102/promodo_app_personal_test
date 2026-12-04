// Shared DOM helpers
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];

// Escape HTML characters before inserting user-entered text into innerHTML
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Mount a component's HTML template at <div data-slot="name"> (replacing the placeholder element itself)
export function mount(slot, html) {
  const el = document.querySelector(`[data-slot="${slot}"]`);
  if (!el) throw new Error(`Slot "${slot}" not found`);
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  el.replaceWith(tpl.content);
}
