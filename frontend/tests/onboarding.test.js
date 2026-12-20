import { describe, it, expect } from 'vitest';
import { ONBOARDING_STEPS, shouldAutoStartOnboarding, mergeTargetRects, computePopoverRect } from '../src/components/onboarding/steps.js';

describe('Onboarding flow', () => {
  it('defines 5 ordered steps with unique IDs and i18n keys', () => {
    expect(ONBOARDING_STEPS).toHaveLength(5);
    const ids = new Set(ONBOARDING_STEPS.map(s => s.id));
    expect(ids.size).toBe(5);
    for (const step of ONBOARDING_STEPS) {
      expect(step.titleKey).toBeTruthy();
      expect(step.descKey).toBeTruthy();
    }
    const pomoStep = ONBOARDING_STEPS.find(s => s.id === 'pomo');
    expect(pomoStep.targets).toContain('#ringWrap');
    expect(pomoStep.targets).toContain('.pomo-main .row');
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

  it('merges ring and control row rects into a single spotlight box', () => {
    const spot = mergeTargetRects(
      [
        { left: 1100, top: 200, width: 220, height: 220 },
        { left: 1060, top: 432, width: 300, height: 38 },
      ],
      { width: 1440, height: 900 },
      10,
    );
    expect(spot).toEqual({ top: 190, left: 1050, width: 320, height: 290 });
  });

  it('places popover to the left of right-sidebar spotlight in Theater mode without overlap', () => {
    const spot = { top: 190, left: 1050, width: 320, height: 290 };
    const card = { width: 390, height: 220 };
    const pos = computePopoverRect(spot, card, { width: 1440, height: 900 }, { preferSide: 'left' });
    expect(pos.left + card.width).toBeLessThanOrEqual(spot.left - 14);
    expect(pos.top).toBeGreaterThanOrEqual(16);
  });

  it('places popover below the merged spotlight in normal mode without covering controls', () => {
    const spot = { top: 150, left: 490, width: 320, height: 330 };
    const card = { width: 390, height: 220 };
    const pos = computePopoverRect(spot, card, { width: 1280, height: 900 });
    expect(pos.top).toBeGreaterThanOrEqual(spot.top + spot.height + 14);
  });
});
