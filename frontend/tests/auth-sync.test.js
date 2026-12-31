/* Unit tests for core/api.js (401 refresh retry), data/source.js (hybrid local/http isolation),
   and data/auth.repo.js (Google SSO login, first-login local->cloud migration, logout, deleteAccount). */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const storageMap = new Map();
const localStorageMock = {
  getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: k => storageMap.delete(k),
  clear: () => storageMap.clear(),
};

vi.stubGlobal('localStorage', localStorageMock);

import { api, setToken, getToken, setRefreshHandler } from '../src/core/api.js';
import { source, setDataSourceMode, getDataSourceMode } from '../src/data/source.js';
import { loginWithGoogle, logout, deleteAccount, updateProfile, currentUser } from '../src/data/auth.repo.js';

function jsonRes(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('core/api & auth cloud sync', () => {
  beforeEach(() => {
    storageMap.clear();
    setToken(null);
    setRefreshHandler(null);
    setDataSourceMode('local');
    vi.restoreAllMocks();
  });

  it('retries once after refreshing an expired access token on 401', async () => {
    setToken('expired-jwt');
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, opts) => {
        calls++;
        if (calls === 1) {
          expect(opts.headers.Authorization).toBe('Bearer expired-jwt');
          expect(opts.credentials).toBe('include');
          return jsonRes({ detail: 'Access token has expired' }, 401);
        }
        expect(opts.headers.Authorization).toBe('Bearer fresh-jwt');
        return jsonRes({ ok: true }, 200);
      }),
    );

    const onRefresh = vi.fn(async () => {
      setToken('fresh-jwt');
      return true;
    });
    setRefreshHandler(onRefresh);

    const res = await api('/auth/me');
    expect(res).toEqual({ ok: true });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(calls).toBe(2);
  });

  it('keeps Guest localStorage isolated from Cloud httpAdapter and migrates local data on first login', async () => {
    // Seed Guest local data before login
    localStorage.setItem('pomoTasks', JSON.stringify([{ id: 't1', name: 'Local Task', est: 2, act: 0, done: false }]));
    localStorage.setItem('settings', JSON.stringify({ theme: 'dark', wallpaper: 'upload' }));
    localStorage.setItem(
      'pomoSessions',
      JSON.stringify([
        {
          id: 's1',
          mode: 0,
          durationSec: 1500,
          startedAt: '2026-12-26T08:00:00.000Z',
          endedAt: '2026-12-26T08:25:00.000Z',
          date: '2026-12-26',
          taskName: 'Local Task',
        },
      ]),
    );

    const cloudStore = {};
    const syncedSessions = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, opts = {}) => {
        const method = opts.method || 'GET';
        if (url.endsWith('/api/auth/google') && method === 'POST') {
          return jsonRes({
            accessToken: 'jwt-alice',
            expiresIn: 1200,
            user: { id: 'u-alice', email: 'alice@example.com', displayName: 'Alice', planTier: 'free', rankingOptIn: false },
          });
        }
        if (url.endsWith('/api/data') && method === 'GET') {
          return jsonRes(cloudStore);
        }
        if (url.includes('/api/data/') && method === 'PUT') {
          const key = decodeURIComponent(url.split('/api/data/')[1]);
          cloudStore[key] = JSON.parse(opts.body);
          return jsonRes(null, 204);
        }
        if (url.endsWith('/api/reports/sessions') && method === 'POST') {
          syncedSessions.push(...JSON.parse(opts.body).sessions);
          return jsonRes({ created: 1, duplicates: 0, rejected: 0, results: [] });
        }
        if (url.endsWith('/api/auth/me') && method === 'PATCH') {
          const patch = JSON.parse(opts.body);
          return jsonRes({
            id: 'u-alice',
            email: 'alice@example.com',
            displayName: 'Alice',
            planTier: 'free',
            rankingOptIn: !!patch.rankingOptIn,
            publicName: patch.publicName || 'Focus #UALICE',
          });
        }
        if (url.endsWith('/api/auth/logout') && method === 'POST') {
          return jsonRes(null, 204);
        }
        if (url.endsWith('/api/auth/me') && method === 'DELETE') {
          return jsonRes(null, 204);
        }
        return jsonRes({ detail: 'Not found' }, 404);
      }),
    );

    const { user, migrated } = await loginWithGoogle('google-id-token-credential-mock');
    expect(user.email).toBe('alice@example.com');
    expect(migrated).toBe(true);
    expect(getToken()).toBe('jwt-alice');
    expect(getDataSourceMode()).toBe('http');
    // Wallpaper 'upload' must be sanitized before cloud upload
    expect(cloudStore.settings.wallpaper).toBe('none');
    expect(cloudStore.pomoTasks).toHaveLength(1);
    expect(syncedSessions).toHaveLength(1);

    // Update ranking opt-in profile
    const updated = await updateProfile({ rankingOptIn: true, publicName: 'AliceDeep' });
    expect(updated.rankingOptIn).toBe(true);
    expect(updated.publicName).toBe('AliceDeep');

    // Logout clears in-memory token and restores Guest localAdapter
    await logout();
    expect(getToken()).toBeNull();
    expect(currentUser()).toBeNull();
    expect(getDataSourceMode()).toBe('local');
    expect(await source.read('pomoTasks', [])).toHaveLength(1);

    // Re-login & permanently delete account
    await loginWithGoogle('google-id-token-credential-mock');
    await deleteAccount();
    expect(getToken()).toBeNull();
    expect(currentUser()).toBeNull();
    expect(getDataSourceMode()).toBe('local');
  });
});
