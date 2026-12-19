/* Pure onboarding step definitions and first-time user detection guard */

export const ONBOARDING_STEPS = [
  { id: 'welcome', icon: 'stopwatch', target: null, titleKey: 'obStep1Title', descKey: 'obStep1Desc' },
  { id: 'pomo', icon: 'pip', target: '#ringWrap', tab: 'pomo', titleKey: 'obStep2Title', descKey: 'obStep2Desc' },
  { id: 'tasks', icon: 'play-btn', target: '.tasks', fallbackTarget: '#theaterBtn', tab: 'pomo', titleKey: 'obStep3Title', descKey: 'obStep3Desc' },
  { id: 'tabs', icon: 'bar-chart-line', target: '.tabs', fallbackTarget: '#reportBtn', titleKey: 'obStep4Title', descKey: 'obStep4Desc' },
  { id: 'notify', icon: 'bell', target: '#notifyBtn', titleKey: 'obStep5Title', descKey: 'obStep5Desc' },
];

export function shouldAutoStartOnboarding({ onboardingDone, hasTasks, hasSessions, pomoDone, hasCustomEvents, hasSavedSettings }) {
  if (onboardingDone) return false;
  return !hasTasks && !hasSessions && !pomoDone && !hasCustomEvents && !hasSavedSettings;
}
