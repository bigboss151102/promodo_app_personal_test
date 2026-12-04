/* Gọi backend (Python). Chưa dùng cho tới khi có backend: xem src/data/adapters/http.js.
   Địa chỉ API lấy từ biến môi trường VITE_API_URL (file .env). Khi chạy `npm run dev`,
   các request /api được Vite chuyển sang backend ở máy (xem vite.config.js). */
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
