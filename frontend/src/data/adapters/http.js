/* Stores data via the FastAPI backend (/api/data/{key}) for authenticated cloud sync.
   API contract:
     GET    /api/data         → 200 + { [key]: value }
     GET    /api/data/{key}   → 200 + saved JSON · 404 if not set yet
     PUT    /api/data/{key}   ← JSON to save
     DELETE /api/data/{key} */
import { api } from '../../core/api.js';

function sanitizeCloudValue(key, value) {
  if (key === 'settings' && value && typeof value === 'object' && value.wallpaper === 'upload') {
    return { ...value, wallpaper: 'none' };
  }
  return value;
}

export const httpAdapter = {
  async readAll() {
    try {
      const data = await api('/data');
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  },
  async read(key, fallback) {
    try {
      return (await api(`/data/${encodeURIComponent(key)}`)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  async write(key, value) {
    await api(`/data/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: sanitizeCloudValue(key, value),
    });
  },
  async remove(key) {
    await api(`/data/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },
};
