/* Báo lỗi ngay dưới ô nhập (form dùng novalidate để tắt bong bóng mặc định của trình duyệt) */
import { esc } from '../core/dom.js';
import { t } from '../i18n/i18n.js';

const ICON_ALERT = '<i class="bi bi-exclamation-circle-fill ic" aria-hidden="true"></i>';
export function clearErrors(form) {
  form.querySelectorAll('.field-err').forEach(x => x.remove());
  form.querySelectorAll('.invalid').forEach(x => {
    x.classList.remove('invalid');
    x.removeAttribute('aria-invalid');
    x.removeAttribute('aria-describedby');
  });
  form.classList.remove('has-err');
}
// Ô dùng bảng chọn ngày giờ: ô người dùng nhìn thấy là altInput (máy tính) hoặc mobileInput (điện thoại)
const shownInput = input => input._flatpickr?.altInput || input._flatpickr?.mobileInput || input;
export function fieldError(input, key) {
  const form = input.form,
    vis = shownInput(input);
  clearErrors(form);
  void vis.offsetWidth; // chạy lại hiệu ứng rung nếu bấm lại
  vis.classList.add('invalid');
  vis.setAttribute('aria-invalid', 'true');
  vis.setAttribute('aria-describedby', input.id + 'Err');
  input
    .closest('.field')
    .insertAdjacentHTML('beforeend', `<div class="field-err" id="${input.id}Err" role="alert">${ICON_ALERT}<span>${esc(t(key))}</span></div>`);
  form.classList.add('has-err');
  vis.focus();
}
// Trả về true nếu mọi ô hợp lệ; checks = [[ô, khoá thông báo lỗi], …]
export const validate = checks => {
  for (const [input, key] of checks)
    if (!input.value.trim()) {
      fieldError(input, key);
      return false;
    }
  return true;
};

// Gõ lại vào ô đang báo lỗi thì ẩn lỗi
export function initForms() {
  document.addEventListener('input', e => {
    if (e.target.classList?.contains('invalid') && e.target.form) clearErrors(e.target.form);
  });
}
