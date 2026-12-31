/* Auth modals: Google Identity Services (GIS) Sign-In and GDPR/Decree 13 Account Deletion */
import html from './auth-modal.html?raw';
import { $, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { getGoogleClientId, isGoogleConfigured, loginWithGoogle, deleteAccount } from '../../data/auth.repo.js';
import { t } from '../../i18n/i18n.js';
import { closableModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { openLegal } from '../legal/legal-modal.js';

let gisPromise = null;
let gisInitialized = false;

function loadGisScript() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-gis-script]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.accounts?.id));
      existing.addEventListener('error', () => reject(new Error('GIS load failed')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.gisScript = '1';
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('GIS unavailable')));
    script.onerror = () => {
      gisPromise = null;
      reject(new Error('GIS load failed'));
    };
    document.head.appendChild(script);
  });
  return gisPromise;
}

function setStatus(msg, isError = false) {
  const el = $('#authStatusMsg');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
  el.classList.toggle('is-err', isError);
}

async function handleGoogleCredential(response) {
  if (!response?.credential) return;
  setStatus(t('authSigningIn'));
  try {
    const { user, migrated } = await loginWithGoogle(response.credential);
    $('#authModal').hidden = true;
    setStatus('');
    toast(migrated ? t('authLoginMigrated', { name: user.displayName || user.email }) : t('authLoginSuccess', { name: user.displayName || user.email }), true);
  } catch (err) {
    setStatus(err?.detail || t('authLoginFailed'), true);
    toast(t('authLoginFailed'), 'warn');
  }
}

async function renderGoogleButton() {
  const slot = $('#googleBtnSlot');
  if (!slot) return;
  slot.innerHTML = '';
  if (!isGoogleConfigured()) {
    setStatus(t('authNotConfigured'));
    return;
  }
  setStatus('');
  try {
    const gsi = await loadGisScript();
    if (!gisInitialized) {
      gsi.initialize({
        client_id: getGoogleClientId(),
        callback: handleGoogleCredential,
        auto_select: false,
        ux_mode: 'popup',
      });
      gisInitialized = true;
    }
    const dark = document.documentElement.dataset.base === 'dark';
    gsi.renderButton(slot, {
      type: 'standard',
      theme: dark ? 'filled_black' : 'outline',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      locale: settings.lang === 'en' ? 'en' : 'vi',
      width: 300,
    });
  } catch {
    setStatus(t('authGisLoadFailed'), true);
  }
}

export function openAuthModal() {
  const modal = $('#authModal');
  if (!modal) return;
  modal.hidden = false;
  renderGoogleButton();
}

export function openDeleteAccountModal() {
  const modal = $('#deleteAccountModal');
  if (!modal) return;
  const chk = $('#delAccCheck');
  const btn = $('#delAccConfirm');
  if (chk) chk.checked = false;
  if (btn) btn.disabled = true;
  modal.hidden = false;
}

export const mountAuth = () => mount('auth-modal', html);

export function initAuthUi() {
  const authModal = $('#authModal');
  const delModal = $('#deleteAccountModal');
  if (authModal) closableModal(authModal);
  if (delModal) closableModal(delModal);

  $('#authOpenTerms')?.addEventListener('click', () => openLegal('terms'));
  $('#authOpenPrivacy')?.addEventListener('click', () => openLegal('privacy'));

  const chk = $('#delAccCheck');
  const confirmBtn = $('#delAccConfirm');
  $('#delAccCancel')?.addEventListener('click', () => {
    if (delModal) delModal.hidden = true;
  });
  chk?.addEventListener('change', () => {
    if (confirmBtn) confirmBtn.disabled = !chk.checked;
  });
  confirmBtn?.addEventListener('click', async () => {
    if (!chk?.checked) return;
    confirmBtn.disabled = true;
    try {
      await deleteAccount();
      if (delModal) delModal.hidden = true;
      toast(t('delAccDone'), true);
    } catch {
      confirmBtn.disabled = false;
      toast(t('delAccFailed'), 'warn');
    }
  });

  on('lang:changed', () => {
    if (authModal && !authModal.hidden) renderGoogleButton();
  });
}
