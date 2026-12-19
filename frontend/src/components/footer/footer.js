/* App footer: mounts template and opens Help modal tabs or Onboarding tour */
import html from './footer.html?raw';
import { $, mount } from '../../core/dom.js';
import { openHelp } from '../help/help-modal.js';
import { startOnboarding } from '../onboarding/onboarding.js';

export const mountFooter = () => mount('footer', html);

export function initFooter() {
  const footer = $('#appFooter');
  if (!footer) return;
  footer.addEventListener('click', e => {
    const tabBtn = e.target.closest('[data-help-tab]');
    if (tabBtn) {
      openHelp(tabBtn.dataset.helpTab);
      return;
    }
    if (e.target.closest('#footerTourBtn')) {
      startOnboarding(true);
    }
  });
}
