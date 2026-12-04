// Popup đơn giản (Thêm sự kiện / Thêm việc): đóng bằng ✕, nút Huỷ (data-close) hoặc bấm ra ngoài
export function closableModal(modal) {
  modal.addEventListener('click', e => {
    if (e.target === modal || e.target.closest('[data-close]')) modal.hidden = true;
  });
}
