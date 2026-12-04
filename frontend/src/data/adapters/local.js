// Lưu dữ liệu trong localStorage của trình duyệt (cách đang dùng hiện tại)
import { store } from '../../core/storage.js';

export const localAdapter = {
  async read(key, fallback) {
    return store.get(key, fallback);
  },
  async write(key, value) {
    store.set(key, value);
  },
  async remove(key) {
    store.del(key);
  },
};
