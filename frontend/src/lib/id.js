// Mã định danh cho bản ghi mới. Dùng UUID để không bị trùng khi sau này đồng bộ nhiều máy qua backend.
// Bản ghi cũ vẫn giữ mã số (Date.now()), nên luôn so sánh mã bằng sameId().
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export const sameId = (a, b) => a != null && b != null && String(a) === String(b);
export const nowISO = () => new Date().toISOString();
