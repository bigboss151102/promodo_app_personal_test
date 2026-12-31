/* App footer: mounts template and opens Help modal tabs or Onboarding tour */
import html from './footer.html?raw';
import { $, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { openHelp } from '../help/help-modal.js';
import { openLegal } from '../legal/legal-modal.js';
import { startOnboarding } from '../onboarding/onboarding.js';
import { canInstallPwa, promptInstallPwa } from '../../services/pwa.js';

export const mountFooter = () => mount('footer', html);

export function initFooter() {
  const footer = $('#appFooter');
  if (!footer) return;
  const syncInstall = () => {
    const btn = $('#footerInstallBtn');
    if (btn) btn.hidden = !canInstallPwa();
  };
  syncInstall();
  on('pwa:changed', syncInstall);
  footer.addEventListener('click', e => {
    const tabBtn = e.target.closest('[data-help-tab]');
    if (tabBtn) {
      openHelp(tabBtn.dataset.helpTab);
      return;
    }
    const legalBtn = e.target.closest('[data-legal-tab]');
    if (legalBtn) {
      openLegal(legalBtn.dataset.legalTab);
      return;
    }
    if (e.target.closest('#footerTourBtn')) {
      startOnboarding(true);
      return;
    }
    if (e.target.closest('#footerInstallBtn')) {
      promptInstallPwa();
    }
  });
}
