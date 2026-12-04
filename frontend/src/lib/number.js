// Coerce to an integer within [lo, hi]; fall back to default d if invalid
export const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v) || d));
