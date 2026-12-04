/* Kênh sự kiện để các component báo cho nhau mà không cần import lẫn nhau.
   Các sự kiện đang dùng:
   - 'events:changed'            danh sách sự kiện (hoặc cách hiển thị) đổi → Đếm ngược & Lịch vẽ lại
   - 'tasks:changed'             danh sách công việc đổi
   - 'lang:changed'              đổi ngôn ngữ → mọi component vẽ lại chữ
   - 'settings:changed' (key, …) một cài đặt vừa đổi
   - 'settings:input'   (key)    đang kéo thanh trượt trong Cài đặt
   - 'settings:filled'           hộp Cài đặt vừa điền lại giá trị
   - 'tab:changed'      (name)   chuyển tab chính */
const handlers = {};
export const on = (event, fn) => {
  (handlers[event] ||= []).push(fn);
};
export const emit = (event, ...args) => {
  (handlers[event] || []).forEach(fn => fn(...args));
};
