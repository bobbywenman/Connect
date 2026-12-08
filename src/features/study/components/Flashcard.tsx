import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components';
import { colors, fontSizes, fontWeights, radii, spacing } from '@/constants';
import { usePhotoUrl } from '@/features/people/photoHooks';

import type { StudyCard, StudyPerson } from '../deck';

export const FLIP_MS = 450;

export interface FlashcardProps {
  card: StudyCard;
  person: StudyPerson | undefined;
  flipped: boolean;
  onFlip: () => void;
}

/**
 * One card with a 3D flip around the Y axis. Both faces are stacked with their backs hidden,
 * and each face is also fully transparent past the halfway point, so the front and back never
 * show together (backface-visibility alone is unreliable on Android and the web).
 * Key this component by card id so each card starts face up.
 */
export function Flashcard({ card, person, flipped, onFlip }: FlashcardProps) {
  const rotation = useSharedValue(flipped ? 180 : 0);
  useEffect(() => {
    rotation.value = withTiming(flipped ? 180 : 0, { duration: FLIP_MS });
  }, [flipped, rotation]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${rotation.value}deg` }],
    opacity: rotation.value < 90 ? 1 : 0,
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${rotation.value + 180}deg` }],
    opacity: rotation.value >= 90 ? 1 : 0,
  }));

  const photoUrl = usePhotoUrl(person?.photo_path, person?.updated_at);
  const avatar = person ? (
    <Avatar
      firstName={person.first_name}
      lastName={person.last_name ?? undefined}
      photoUrl={photoUrl}
      photoCacheKey={
        person.photo_path ? `${person.photo_path}?v=${person.updated_at ?? ''}` : undefined
      }
      size="xl"
    />
  ) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={flipped ? `Answer: ${card.answer}` : `${card.question} Tap to reveal`}
      accessibilityState={{ disabled: flipped }}
      disabled={flipped}
      onPress={onFlip}
      style={styles.container}
      testID="flashcard"
    >
      <Animated.View
        style={[styles.face, frontStyle]}
        importantForAccessibility={flipped ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={flipped}
        pointerEvents="none"
        testID="flashcard-front"
      >
        {card.prompt === 'who' ? avatar : null}
        <Text style={styles.question}>{card.question}</Text>
      </Animated.View>
      <Animated.View
        style={[styles.face, styles.back, backStyle]}
        importantForAccessibility={flipped ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!flipped}
        pointerEvents="none"
        testID="flashcard-back"
      >
        {avatar}
        {flipped ? (
          <>
            <Text style={styles.answer}>{card.answer}</Text>
            {card.details.map((line) => (
              <Text key={line} style={styles.detail}>
                {line}
              </Text>
            ))}
          </>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 320 },
  face: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.base,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    backfaceVisibility: 'hidden',
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  back: { backgroundColor: colors.surface },
  question: {
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.bold,
    color: colors.text,
    textAlign: 'center',
  },
  answer: {
    fontSize: fontSizes['2xl'],
    fontWeight: fontWeights.bold,
    color: colors.primary,
    textAlign: 'center',
  },
  detail: { fontSize: fontSizes.base, color: colors.textSecondary, textAlign: 'center' },
});
