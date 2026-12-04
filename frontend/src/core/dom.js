// Tiện ích DOM dùng chung
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];

// Thoát ký tự HTML trước khi chèn chữ người dùng nhập vào innerHTML
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Gắn template HTML của một component vào chỗ <div data-slot="tên"> (thay thế luôn thẻ giữ chỗ)
export function mount(slot, html) {
  const el = document.querySelector(`[data-slot="${slot}"]`);
  if (!el) throw new Error(`Không tìm thấy slot "${slot}"`);
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  el.replaceWith(tpl.content);
}
