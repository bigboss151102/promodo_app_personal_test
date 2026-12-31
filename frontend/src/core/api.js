/* Calls the FastAPI backend with in-memory Bearer token, HttpOnly refresh cookie credentials,
   and automatic single-retry refresh on 401 responses. */
const BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

let token = null;
let refreshHandler = null;

export const getApiBase = () => BASE;
export const getToken = () => token;
export const setToken = t => {
  token = t || null;
};
export const setRefreshHandler = fn => {
  refreshHandler = typeof fn === 'function' ? fn : null;
};

async function parseErrorDetail(res) {
  try {
    const data = await res.json();
    if (typeof data?.detail === 'string') return data.detail;
  } catch {
    /* non-JSON error body */
  }
  return '';
}

export async function api(path, { method = 'GET', body, headers = {}, credentials = 'include', skipAuthRefresh = false } = {}) {
  const send = () =>
    fetch(`${BASE}/api${path}`, {
      method,
      credentials,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res = await send();
  if (res.status === 401 && !skipAuthRefresh && refreshHandler && token) {
    const refreshed = await refreshHandler();
    if (refreshed) {
      res = await send();
    }
  }

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    const err = new Error(detail || `API ${method} ${path} → ${res.status}`);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}
