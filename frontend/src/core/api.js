/* Calls the (Python) backend. Unused until the backend exists: see src/data/adapters/http.js.
   The API address comes from the VITE_API_URL environment variable (.env file). When running `npm run dev`,
   Vite proxies /api requests to the local backend (see vite.config.js). */
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
let token = null;
export const setToken = t => {
  token = t;
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${method} ${path} → ${res.status}`);
  return res.status === 204 ? null : res.json();
}
