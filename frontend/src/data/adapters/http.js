/* Lưu dữ liệu qua backend (Python). Chưa bật: đổi VITE_DATA_SOURCE=http trong .env khi backend sẵn sàng.
   Quy ước API (backend cần làm theo):
     GET    /api/data/{key}   → 200 + JSON đã lưu · 404 nếu chưa có
     PUT    /api/data/{key}   ← JSON cần lưu
     DELETE /api/data/{key}
   key: 'settings' · 'countdownEvents' · 'countdownActive' · 'pomoTasks' · 'pomoTaskActive' (xem các file *.repo.js) */
import { api } from '../../core/api.js';

export const httpAdapter = {
  async read(key, fallback) {
    try {
      return (await api(`/data/${encodeURIComponent(key)}`)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  async write(key, value) {
    await api(`/data/${encodeURIComponent(key)}`, { method: 'PUT', body: value });
  },
  async remove(key) {
    await api(`/data/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },
};
