// Onboarding step machine (KT-25). Pure, unit tested.
import { MIN_PEOPLE_TO_STUDY, type StudyLockState } from '@/features/study/deck';

/** The six steps, in order. Kept as data so the dots, labels and skip rules agree. */
export const ONBOARDING_STEPS = [
  'welcome',
  'network',
  'people',
  'connect',
  'preview',
  'study',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

const STEP_LABELS: Record<OnboardingStep, string> = {
  welcome: 'Welcome',
  network: 'Your first network',
  people: 'Add people',
  connect: 'Connect them',
  preview: 'Your network',
  study: 'Try study mode',
};

export function stepIndex(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step);
}

export function stepLabel(step: OnboardingStep): string {
  return STEP_LABELS[step];
}

/** "Step 3 of 6: Add people", for the progress dots' screen reader label. */
export function progressLabel(step: OnboardingStep): string {
  return `Step ${stepIndex(step) + 1} of ${ONBOARDING_STEPS.length}: ${stepLabel(step)}`;
}

/** The step after `step`, or null on the last one. */
export function nextStep(step: OnboardingStep): OnboardingStep | null {
  return ONBOARDING_STEPS[stepIndex(step) + 1] ?? null;
}

/** The step before `step`, or null on the first one. */
export function previousStep(step: OnboardingStep): OnboardingStep | null {
  const i = stepIndex(step);
  return i > 0 ? (ONBOARDING_STEPS[i - 1] ?? null) : null;
}

/** Skip (finish onboarding and go home) is offered on steps 3 to 6, once a network exists. */
export function canSkip(step: OnboardingStep): boolean {
  return stepIndex(step) >= stepIndex('people');
}

/** Back is offered from step 3 on: going back to the welcome or past a saved network helps nobody. */
export function canGoBack(step: OnboardingStep): boolean {
  return stepIndex(step) >= stepIndex('people');
}

/** The spec asks for 2 or 3 people; 3 is what unlocks study mode. */
export const SUGGESTED_PEOPLE = MIN_PEOPLE_TO_STUDY;

/** The line under "Add your first people", depending on how many are in the network so far. */
export function peopleHint(count: number): string {
  if (count === 0)
    return `Start with ${SUGGESTED_PEOPLE} people you see often. Only a first name is needed.`;
  const left = SUGGESTED_PEOPLE - count;
  if (left > 0) {
    return `${count} added. Add ${left} more to unlock study mode.`;
  }
  return `${count} added. That's enough to start studying.`;
}

/** Whether Next on the people step is enabled: at least one person. */
export function canLeavePeopleStep(count: number): boolean {
  return count > 0;
}

/** What the last step offers: a study button when the deck is unlocked, otherwise a way home. */
export type StudyOffer = { kind: 'study' } | { kind: 'locked'; message: string };

export function studyOffer(lock: StudyLockState | undefined, message: string | null): StudyOffer {
  if (lock?.unlocked) return { kind: 'study' };
  return {
    kind: 'locked',
    message: message ?? 'Add a few more people and a relationship, then try study mode.',
  };
}

/** The people the user added to their first network (everyone but You). */
export function addedPeople<T extends { is_self: boolean }>(people: readonly T[] | undefined): T[] {
  return (people ?? []).filter((p) => !p.is_self);
}

interface Pair {
  source_person_id: string;
  target_person_id: string;
}

/** Whether `personId` has at least one relationship among `relationships`. */
export function isConnected(personId: string, relationships: readonly Pair[]): boolean {
  return relationships.some(
    (r) => r.source_person_id === personId || r.target_person_id === personId,
  );
}

/**
 * Which network onboarding works in. A network made in this run wins; otherwise the oldest
 * existing one, so reopening the app mid-onboarding carries on instead of making a second one.
 */
export function onboardingNetworkId(
  createdId: string | null,
  networks: readonly { id: string }[] | undefined,
): string | null {
  return createdId ?? networks?.[0]?.id ?? null;
}
