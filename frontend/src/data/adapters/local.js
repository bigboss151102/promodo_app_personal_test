// Stores data in the browser's localStorage (the current approach)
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
