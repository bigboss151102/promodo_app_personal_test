// Simple popup (Add event / Add task): closes via ✕, the Cancel button (data-close) or clicking outside
export function closableModal(modal) {
  modal.addEventListener('click', e => {
    if (e.target === modal || e.target.closest('[data-close]')) modal.hidden = true;
  });
}
