// Safe localStorage (errors from private mode, full storage, etc. are ignored).
// Used for state local to this browser (open tab, video position, etc.).
// User data (events, tasks, settings) goes through the src/data/ layer.
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage full or blocked */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* blocked */
    }
  },
};
