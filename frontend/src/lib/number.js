// Ép về số nguyên trong khoảng [lo, hi]; không hợp lệ thì dùng giá trị mặc định d
export const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v) || d));
