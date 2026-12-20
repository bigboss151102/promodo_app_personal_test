import { describe, it, expect } from 'vitest';
import { ONBOARDING_STEPS, shouldAutoStartOnboarding } from '../src/components/onboarding/steps.js';

describe('Onboarding flow', () => {
  it('defines 5 ordered steps with unique IDs and i18n keys', () => {
    expect(ONBOARDING_STEPS).toHaveLength(5);
    const ids = new Set(ONBOARDING_STEPS.map(s => s.id));
    expect(ids.size).toBe(5);
    for (const step of ONBOARDING_STEPS) {
      expect(step.titleKey).toBeTruthy();
      expect(step.descKey).toBeTruthy();
    }
  });

  it('auto-starts only for brand-new users with no existing data', () => {
    expect(
      shouldAutoStartOnboarding({
        onboardingDone: false,
        hasTasks: false,
        hasSessions: false,
        pomoDone: 0,
        hasCustomEvents: false,
        hasSavedSettings: false,
      }),
    ).toBe(true);
  });

  it('does not auto-start when already completed or user already has existing data', () => {
    const base = {
      onboardingDone: false,
      hasTasks: false,
      hasSessions: false,
      pomoDone: 0,
      hasCustomEvents: false,
      hasSavedSettings: false,
    };
    expect(shouldAutoStartOnboarding({ ...base, onboardingDone: true })).toBe(false);
    expect(shouldAutoStartOnboarding({ ...base, hasTasks: true })).toBe(false);
    expect(shouldAutoStartOnboarding({ ...base, hasSessions: true })).toBe(false);
    expect(shouldAutoStartOnboarding({ ...base, pomoDone: 3 })).toBe(false);
    expect(shouldAutoStartOnboarding({ ...base, hasCustomEvents: true })).toBe(false);
    expect(shouldAutoStartOnboarding({ ...base, hasSavedSettings: true })).toBe(false);
  });
});
