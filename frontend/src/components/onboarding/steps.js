/* Pure onboarding step definitions, first-time user detection, and spotlight/popover geometry */

export const ONBOARDING_STEPS = [
  { id: 'welcome', icon: 'stopwatch', target: null, titleKey: 'obStep1Title', descKey: 'obStep1Desc' },
  {
    id: 'pomo',
    icon: 'pip',
    target: '#ringWrap',
    targets: ['#ringWrap', '.pomo-main .row'],
    tab: 'pomo',
    titleKey: 'obStep2Title',
    descKey: 'obStep2Desc',
  },
  { id: 'tasks', icon: 'play-btn', target: '.tasks', fallbackTarget: '#theaterBtn', tab: 'pomo', titleKey: 'obStep3Title', descKey: 'obStep3Desc' },
  { id: 'tabs', icon: 'bar-chart-line', target: '.tabs', fallbackTarget: '#reportBtn', titleKey: 'obStep4Title', descKey: 'obStep4Desc' },
  { id: 'notify', icon: 'bell', target: '#notifyBtn', titleKey: 'obStep5Title', descKey: 'obStep5Desc' },
];

export function shouldAutoStartOnboarding({ onboardingDone, hasTasks, hasSessions, pomoDone, hasCustomEvents, hasSavedSettings }) {
  if (onboardingDone) return false;
  return !hasTasks && !hasSessions && !pomoDone && !hasCustomEvents && !hasSavedSettings;
}

/** Merge one or more DOM rects into a single padded spotlight box clamped to the viewport. */
export function mergeTargetRects(rects, viewport, pad = 8) {
  const valid = (rects || []).filter(r => r && r.width > 0 && r.height > 0);
  if (!valid.length) return null;
  const minLeft = Math.min(...valid.map(r => r.left));
  const minTop = Math.min(...valid.map(r => r.top));
  const maxRight = Math.max(...valid.map(r => r.left + r.width));
  const maxBottom = Math.max(...valid.map(r => r.top + r.height));
  const top = Math.max(6, minTop - pad);
  const left = Math.max(6, minLeft - pad);
  const width = Math.max(24, Math.min(viewport.width - left - 6, maxRight - minLeft + pad * 2));
  const height = Math.max(24, Math.min(viewport.height - top - 6, maxBottom - minTop + pad * 2));
  return { top, left, width, height };
}

/** Compute popover top/left around a spotlight box without overlapping the highlighted target when space allows. */
export function computePopoverRect(spot, card, viewport, opts = {}) {
  const gap = opts.gap ?? 14;
  const margin = opts.margin ?? 16;
  const cw = card.width || 390;
  const ch = card.height || 240;
  const vw = viewport.width;
  const vh = viewport.height;

  const spaceBelow = vh - (spot.top + spot.height) - margin;
  const spaceAbove = spot.top - margin;
  const spaceRight = vw - (spot.left + spot.width) - margin;
  const spaceLeft = spot.left - margin;

  const centerX = spot.left + spot.width / 2 - cw / 2;
  const centerY = spot.top + spot.height / 2 - ch / 2;

  let top;
  let left;

  if (opts.preferSide === 'left' && spaceLeft >= cw + gap) {
    left = spot.left - cw - gap;
    top = centerY;
  } else if (opts.preferSide === 'right' && spaceRight >= cw + gap) {
    left = spot.left + spot.width + gap;
    top = centerY;
  } else if (spaceBelow >= ch + gap) {
    left = centerX;
    top = spot.top + spot.height + gap;
  } else if (spaceAbove >= ch + gap) {
    left = centerX;
    top = spot.top - ch - gap;
  } else if (spaceLeft >= cw + gap) {
    left = spot.left - cw - gap;
    top = centerY;
  } else if (spaceRight >= cw + gap) {
    left = spot.left + spot.width + gap;
    top = centerY;
  } else {
    left = centerX;
    top = spot.top + spot.height + gap;
  }

  return {
    left: Math.round(Math.min(vw - cw - margin, Math.max(margin, left))),
    top: Math.round(Math.min(vh - ch - margin, Math.max(margin, top))),
  };
}
