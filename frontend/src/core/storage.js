// localStorage an toàn (chế độ ẩn danh, bộ nhớ đầy… thì bỏ qua lỗi).
// Dùng cho trạng thái riêng của trình duyệt này (tab đang mở, vị trí video…).
// Dữ liệu của người dùng (sự kiện, công việc, cài đặt) đi qua lớp src/data/.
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
      /* bộ nhớ đầy hoặc bị chặn */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* bị chặn */
    }
  },
};
