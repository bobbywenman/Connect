import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/constants';

import { ONBOARDING_STEPS, progressLabel, stepIndex, type OnboardingStep } from '../steps';

export interface ProgressDotsProps {
  step: OnboardingStep;
}

/**
 * One dot per step. Done and current dots are filled and the current one is wider, so the
 * position reads by shape as well as color; screen readers hear "Step 3 of 6: Add people".
 */
export function ProgressDots({ step }: ProgressDotsProps) {
  const current = stepIndex(step);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={progressLabel(step)}
      accessibilityValue={{ min: 1, max: ONBOARDING_STEPS.length, now: current + 1 }}
      style={styles.row}
      testID="onboarding-progress"
    >
      {ONBOARDING_STEPS.map((name, i) => (
        <View
          key={name}
          testID={`onboarding-dot-${name}`}
          style={[styles.dot, i <= current && styles.filled, i === current && styles.current]}
        />
      ))}
    </View>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.border },
  filled: { backgroundColor: colors.accent },
  current: { width: DOT * 3 },
});
