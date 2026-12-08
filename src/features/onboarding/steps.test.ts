import type { StudyLockState } from '@/features/study/deck';

import {
  ONBOARDING_STEPS,
  addedPeople,
  canGoBack,
  canLeavePeopleStep,
  canSkip,
  isConnected,
  nextStep,
  onboardingNetworkId,
  peopleHint,
  previousStep,
  progressLabel,
  studyOffer,
} from './steps';

describe('step order', () => {
  it('has the six steps from the ticket, in order', () => {
    expect(ONBOARDING_STEPS).toEqual([
      'welcome',
      'network',
      'people',
      'connect',
      'preview',
      'study',
    ]);
  });

  it('moves forward and back, stopping at the ends', () => {
    expect(nextStep('welcome')).toBe('network');
    expect(nextStep('preview')).toBe('study');
    expect(nextStep('study')).toBeNull();
    expect(previousStep('connect')).toBe('people');
    expect(previousStep('welcome')).toBeNull();
  });

  it('labels progress for screen readers', () => {
    expect(progressLabel('welcome')).toBe('Step 1 of 6: Welcome');
    expect(progressLabel('people')).toBe('Step 3 of 6: Add people');
    expect(progressLabel('study')).toBe('Step 6 of 6: Try study mode');
  });
});

describe('skip and back', () => {
  it('offers Skip only on steps 3 to 6', () => {
    expect(ONBOARDING_STEPS.filter(canSkip)).toEqual(['people', 'connect', 'preview', 'study']);
  });

  it('offers Back only from step 3 on', () => {
    expect(ONBOARDING_STEPS.filter(canGoBack)).toEqual(['people', 'connect', 'preview', 'study']);
  });
});

describe('people step', () => {
  it('nudges towards 3 people, which unlocks study mode', () => {
    expect(peopleHint(0)).toMatch(/Start with 3 people/);
    expect(peopleHint(1)).toBe('1 added. Add 2 more to unlock study mode.');
    expect(peopleHint(2)).toBe('2 added. Add 1 more to unlock study mode.');
    expect(peopleHint(3)).toBe("3 added. That's enough to start studying.");
    expect(peopleHint(5)).toBe("5 added. That's enough to start studying.");
  });

  it('needs one person before Next', () => {
    expect(canLeavePeopleStep(0)).toBe(false);
    expect(canLeavePeopleStep(1)).toBe(true);
  });

  it('leaves You out of the added people', () => {
    const people = [
      { id: 'me', is_self: true },
      { id: 'ann', is_self: false },
    ];
    expect(addedPeople(people)).toEqual([{ id: 'ann', is_self: false }]);
    expect(addedPeople(undefined)).toEqual([]);
  });
});

describe('isConnected', () => {
  const rels = [{ source_person_id: 'ann', target_person_id: 'me' }];
  it('is true for either side of a relationship', () => {
    expect(isConnected('ann', rels)).toBe(true);
    expect(isConnected('me', rels)).toBe(true);
    expect(isConnected('ben', rels)).toBe(false);
  });
});

describe('onboardingNetworkId', () => {
  it('prefers the network made in this run', () => {
    expect(onboardingNetworkId('new', [{ id: 'old' }])).toBe('new');
  });
  it('falls back to the oldest existing network so a restart carries on', () => {
    expect(onboardingNetworkId(null, [{ id: 'old' }, { id: 'newer' }])).toBe('old');
  });
  it('is null with no network', () => {
    expect(onboardingNetworkId(null, [])).toBeNull();
    expect(onboardingNetworkId(null, undefined)).toBeNull();
  });
});

describe('studyOffer', () => {
  const lock = (unlocked: boolean): StudyLockState => ({
    unlocked,
    peopleCount: unlocked ? 3 : 1,
    relationshipCount: unlocked ? 1 : 0,
  });
  it('offers study when unlocked', () => {
    expect(studyOffer(lock(true), null)).toEqual({ kind: 'study' });
  });
  it('passes on what is missing when locked', () => {
    expect(studyOffer(lock(false), 'Add 2 more people.')).toEqual({
      kind: 'locked',
      message: 'Add 2 more people.',
    });
  });
  it('has a fallback message', () => {
    expect(studyOffer(undefined, null).kind).toBe('locked');
  });
});
