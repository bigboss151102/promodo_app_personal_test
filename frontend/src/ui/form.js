/* Show errors right below the input (forms use novalidate to disable the browser's default bubbles) */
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
// For date/time picker inputs, the one the user sees is altInput (desktop) or mobileInput (phone)
const shownInput = input => input._flatpickr?.altInput || input._flatpickr?.mobileInput || input;
export function fieldError(input, key) {
  const form = input.form,
    vis = shownInput(input);
  clearErrors(form);
  void vis.offsetWidth; // restart the shake animation on repeated submits
  vis.classList.add('invalid');
  vis.setAttribute('aria-invalid', 'true');
  vis.setAttribute('aria-describedby', input.id + 'Err');
  input
    .closest('.field')
    .insertAdjacentHTML('beforeend', `<div class="field-err" id="${input.id}Err" role="alert">${ICON_ALERT}<span>${esc(t(key))}</span></div>`);
  form.classList.add('has-err');
  vis.focus();
}
// Returns true if every input is valid; checks = [[input, error message key], …]
export const validate = checks => {
  for (const [input, key] of checks)
    if (!input.value.trim()) {
      fieldError(input, key);
      return false;
    }
  return true;
};

// Typing into an input that shows an error hides the error
export function initForms() {
  document.addEventListener('input', e => {
    if (e.target.classList?.contains('invalid') && e.target.form) clearErrors(e.target.form);
  });
}
