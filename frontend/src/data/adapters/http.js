/* Stores data via the (Python) backend. Not enabled yet: set VITE_DATA_SOURCE=http in .env once the backend is ready.
   API contract (the backend must follow it):
     GET    /api/data/{key}   → 200 + saved JSON · 404 if not set yet
     PUT    /api/data/{key}   ← JSON to save
     DELETE /api/data/{key}
   key: 'settings' · 'countdownEvents' · 'countdownActive' · 'pomoTasks' · 'pomoTaskActive' (see the *.repo.js files) */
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
