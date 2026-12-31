/* Authentication repository: Google SSO, silent HttpOnly refresh rotation, profile/opt-in updates,
   first-login local->cloud migration, logout, and GDPR/Decree 13 account erasure. */
import { api, setToken, setRefreshHandler } from '../core/api.js';
import { emit } from '../core/bus.js';
import { store } from '../core/storage.js';
import { httpAdapter } from './adapters/http.js';
import { setDataSourceMode } from './source.js';

const AUTH_HINT_KEY = 'tt_auth_hint';
const MIGRATE_KEYS = ['settings', 'countdownEvents', 'countdownActive', 'pomoTasks', 'pomoTaskActive', 'pomoSessions', 'pomoTaskDoneLog'];

let user = null;
let inFlightRefresh = null;

export const getGoogleClientId = () => (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim();
export const isGoogleConfigured = () => !!getGoogleClientId();
export const currentUser = () => user;
export const isLoggedIn = () => !!user;

function setAuthHint(active) {
  if (active) store.set(AUTH_HINT_KEY, 1);
  else store.del(AUTH_HINT_KEY);
}

function hasMeaningfulLocalData() {
  const tasks = store.get('pomoTasks', []);
  const sessions = store.get('pomoSessions', []);
  const events = store.get('countdownEvents', []);
  const settings = store.get('settings', null);
  const customEvents = Array.isArray(events) ? events.filter(e => !e?.fixed && ![1, 2, 3].includes(Number(e?.id))) : [];
  return (
    (Array.isArray(tasks) && tasks.length > 0) ||
    (Array.isArray(sessions) && sessions.length > 0) ||
    customEvents.length > 0 ||
    (settings && typeof settings === 'object' && Object.keys(settings).length > 0)
  );
}

export async function migrateLocalDataIfEmpty() {
  if (!hasMeaningfulLocalData()) return false;
  const remote = await httpAdapter.readAll();
  if (Object.keys(remote).length > 0) return false;

  const writes = [];
  for (const key of MIGRATE_KEYS) {
    const val = store.get(key, undefined);
    if (val !== undefined && val !== null) {
      writes.push(httpAdapter.write(key, val).catch(() => {}));
    }
  }
  await Promise.all(writes);

  // Sync eligible local focus/break sessions into the server reports/ranking table
  const localSessions = store.get('pomoSessions', []);
  if (Array.isArray(localSessions) && localSessions.length > 0) {
    const valid = localSessions.filter(s => s && s.id && Number(s.durationSec) >= 60 && Number(s.durationSec) <= 10800 && s.startedAt && s.endedAt).slice(-500);
    if (valid.length > 0) {
      await api('/reports/sessions', { method: 'POST', body: { sessions: valid } }).catch(() => {});
    }
  }
  return true;
}

export async function refreshSession() {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const data = await api('/auth/refresh', { method: 'POST', skipAuthRefresh: true });
      if (!data?.accessToken || !data?.user) throw new Error('Invalid refresh response');
      setToken(data.accessToken);
      user = data.user;
      setAuthHint(true);
      setDataSourceMode('http');
      emit('auth:changed', user);
      return true;
    } catch {
      const wasLoggedIn = !!user;
      setToken(null);
      user = null;
      setAuthHint(false);
      setDataSourceMode('local');
      if (wasLoggedIn) {
        emit('auth:changed', null);
        emit('auth:reload-data');
      }
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

export async function initAuth() {
  setRefreshHandler(refreshSession);
  const shouldTry = store.get(AUTH_HINT_KEY, 0) === 1 || import.meta.env?.VITE_DATA_SOURCE === 'http';
  if (!shouldTry) return null;
  const ok = await refreshSession();
  return ok ? user : null;
}

export async function loginWithGoogle(credential) {
  const data = await api('/auth/google', {
    method: 'POST',
    body: { credential },
    skipAuthRefresh: true,
  });
  setToken(data.accessToken);
  user = data.user;
  setAuthHint(true);
  setDataSourceMode('http');
  const migrated = await migrateLocalDataIfEmpty();
  emit('auth:changed', user);
  emit('auth:reload-data');
  return { user, migrated };
}

export async function updateProfile(patch) {
  const updated = await api('/auth/me', { method: 'PATCH', body: patch });
  user = updated;
  emit('auth:changed', user);
  return updated;
}

export async function logout() {
  try {
    await api('/auth/logout', { method: 'POST', skipAuthRefresh: true });
  } catch {
    /* always clear local auth state even if offline */
  }
  setToken(null);
  user = null;
  setAuthHint(false);
  setDataSourceMode('local');
  emit('auth:changed', null);
  emit('auth:reload-data');
}

export async function deleteAccount() {
  await api('/auth/me', { method: 'DELETE' });
  setToken(null);
  user = null;
  setAuthHint(false);
  setDataSourceMode('local');
  emit('auth:changed', null);
  emit('auth:reload-data');
}
