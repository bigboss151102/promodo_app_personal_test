/* Progressive Web App: Service Worker registration (production only) + optional install prompt handling */
import { emit } from '../core/bus.js';

let deferredInstallPrompt = null;

export const canInstallPwa = () => !!deferredInstallPrompt;

export async function promptInstallPwa() {
  if (!deferredInstallPrompt) return false;
  const ev = deferredInstallPrompt;
  deferredInstallPrompt = null;
  emit('pwa:changed');
  try {
    ev.prompt();
    const res = await ev.userChoice;
    return res?.outcome === 'accepted';
  } catch {
    return false;
  }
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    emit('pwa:changed');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    emit('pwa:changed');
  });

  // Register Service Worker only in production builds (never interfere with Vite dev HMR)
  if (import.meta.env?.PROD && 'serviceWorker' in navigator) {
    const reg = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    if (document.readyState === 'complete') reg();
    else window.addEventListener('load', reg, { once: true });
  }
}
