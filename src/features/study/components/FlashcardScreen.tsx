import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, ConfirmDialog, EmptyState, Screen } from '@/components';
import { colors, fontSizes, fontWeights, minTapTarget, radii, spacing } from '@/constants';

import type { StudyPerson } from '../deck';
import { useEndStudySession, useRateCard, useStudyData, useStudySync } from '../hooks';
import type { Rating } from '../queue';
import { progressLabel, RATING_LABELS, RATINGS } from '../session';
import { useStudyStore } from '../store';
import { Flashcard } from './Flashcard';

const RATING_COLORS: Record<Rating, string> = {
  knew: colors.success,
  sortof: colors.warning,
  didnt: colors.error,
};

/** Small mark beside each rating label, so the buttons never rely on color alone. */
const RATING_MARKS: Record<Rating, string> = { knew: '✓', sortof: '~', didnt: '✗' };

/** The flashcards: one card at a time, flip, rate, next. */
export function FlashcardScreen() {
  const router = useRouter();
  useStudySync();
  const active = useStudyStore((s) => s.active);
  const index = useStudyStore((s) => s.index);
  const { data } = useStudyData();
  const rateCard = useRateCard();
  const endSession = useEndStudySession();
  // Which card is turned over; a new card always starts face up.
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const shownAt = useRef(0);

  const people = useMemo(
    () => new Map<string, StudyPerson>((data?.people ?? []).map((p) => [p.id, p])),
    [data],
  );
  const cards = active?.cards ?? [];
  const card = cards[index];
  const finished = !!active && index >= cards.length;
  const flipped = !!card && flippedId === card.id;
  const flip = () => {
    if (card) setFlippedId(card.id);
  };

  // A new card: its response time counts from now.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [card?.id]);

  useEffect(() => {
    if (!finished) return;
    endSession();
    router.replace('/study/complete');
  }, [finished, endSession, router]);

  if (!active) {
    return (
      <Screen>
        <View style={styles.centered}>
          <EmptyState
            title="No study session"
            subtitle="Pick something to study to get started."
            ctaLabel="Choose a deck"
            onCtaPress={() => router.replace('/study')}
          />
        </View>
      </Screen>
    );
  }
  if (!card) return <Screen>{null}</Screen>;

  const quit = () => {
    setConfirmQuit(false);
    endSession();
    if (router.canGoBack()) router.back();
    else router.replace('/study');
  };

  return (
    <Screen>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quit studying"
          onPress={() => setConfirmQuit(true)}
          style={styles.quit}
          hitSlop={spacing.sm}
        >
          <Text style={styles.quitText}>Quit</Text>
        </Pressable>
        <Text style={styles.progress} accessibilityRole="text" accessibilityLiveRegion="polite">
          {progressLabel(index, cards.length)}
        </Text>
        <View style={styles.quit} />
      </View>
      <View
        style={styles.bar}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: cards.length, now: index }}
      >
        <View style={[styles.barFill, { width: `${(index / cards.length) * 100}%` }]} />
      </View>

      <Flashcard
        key={card.id}
        card={card}
        person={people.get(card.personId)}
        flipped={flipped}
        onFlip={flip}
      />

      <View style={styles.actions}>
        {flipped ? (
          <View style={styles.ratings}>
            {RATINGS.map((rating) => (
              <Pressable
                key={rating}
                accessibilityRole="button"
                accessibilityLabel={RATING_LABELS[rating]}
                onPress={() => rateCard(card, rating, shownAt.current)}
                style={({ pressed }) => [
                  styles.rating,
                  { backgroundColor: RATING_COLORS[rating] },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.ratingText}>
                  {RATING_MARKS[rating]} {RATING_LABELS[rating]}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Button label="Reveal" size="lg" onPress={flip} />
        )}
      </View>

      <ConfirmDialog
        visible={confirmQuit}
        title="Stop studying?"
        message="Your answers so far are saved."
        confirmLabel="Quit"
        cancelLabel="Keep going"
        onConfirm={quit}
        onCancel={() => setConfirmQuit(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quit: { minWidth: minTapTarget, minHeight: minTapTarget, justifyContent: 'center' },
  quitText: { fontSize: fontSizes.base, color: colors.primary, fontWeight: fontWeights.medium },
  progress: { fontSize: fontSizes.base, fontWeight: fontWeights.medium, color: colors.text },
  bar: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    marginVertical: spacing.base,
  },
  barFill: { height: '100%', backgroundColor: colors.accent },
  actions: { minHeight: 64, justifyContent: 'center', marginTop: spacing.lg },
  ratings: { flexDirection: 'row', gap: spacing.sm },
  rating: {
    flex: 1,
    minHeight: minTapTarget + 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    paddingHorizontal: spacing.xs,
  },
  ratingText: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.bold,
    color: colors.textOnPrimary,
    textAlign: 'center',
  },
  pressed: { opacity: 0.8 },
});
