import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, Screen } from '@/components';
import { colors, fontSizes, fontWeights, radii, spacing } from '@/constants';

import { shuffleCards } from '../deck';
import { useEndStudySession, useStartStudySession } from '../hooks';
import type { Rating } from '../queue';
import { countRatings, lowConfidenceCards, percentKnew, RATING_LABELS, RATINGS } from '../session';
import { useStudyStore } from '../store';

const RATING_COLORS: Record<Rating, string> = {
  knew: colors.success,
  sortof: colors.warning,
  didnt: colors.error,
};
const RATING_MARKS: Record<Rating, string> = { knew: '✓', sortof: '~', didnt: '✗' };

/** The end of a session: how it went, Study again for the weak cards, and Done. */
export function SessionCompleteScreen() {
  const router = useRouter();
  const active = useStudyStore((s) => s.active);
  const ratings = useStudyStore((s) => s.ratings);
  const clear = useStudyStore((s) => s.clear);
  const endSession = useEndStudySession();
  const startSession = useStartStudySession();

  // Normally already ended by the flashcards; this makes sure ended_at is set.
  useEffect(() => {
    endSession();
  }, [endSession]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/study');
  };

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

  const counts = countRatings(ratings);
  const rated = counts.knew + counts.sortof + counts.didnt;
  const weak = lowConfidenceCards(active.cards, ratings);

  const done = () => {
    leave();
    clear();
  };
  const studyAgain = async () => {
    await startSession({ source: active.source, title: active.title, cards: shuffleCards(weak) });
    router.replace('/study/session');
  };

  return (
    <Screen>
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          Session complete
        </Text>
        <Text style={styles.deck}>{active.title}</Text>
        <Text style={styles.summary}>
          {`You knew ${counts.knew} of ${rated} ${rated === 1 ? 'card' : 'cards'} (${percentKnew(counts)}%)`}
        </Text>

        <View
          style={styles.bar}
          accessible
          accessibilityLabel={RATINGS.map((r) => `${RATING_LABELS[r]}: ${counts[r]}`).join(', ')}
        >
          {RATINGS.filter((r) => counts[r] > 0).map((r) => (
            <View
              key={r}
              testID={`bar-${r}`}
              style={[styles.segment, { flex: counts[r], backgroundColor: RATING_COLORS[r] }]}
            />
          ))}
        </View>

        <View style={styles.legend}>
          {RATINGS.map((r) => (
            <View key={r} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: RATING_COLORS[r] }]} />
              <Text style={styles.rowLabel}>
                {RATING_MARKS[r]} {RATING_LABELS[r]}
              </Text>
              <Text style={styles.rowCount} testID={`count-${r}`}>
                {counts[r]}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        {weak.length > 0 ? (
          <Button
            label={`Study again (${weak.length} ${weak.length === 1 ? 'card' : 'cards'})`}
            accessibilityHint="Goes over the cards you rated Sort of or Didn't know"
            size="lg"
            onPress={() => void studyAgain()}
          />
        ) : null}
        <Button
          label="Done"
          variant={weak.length > 0 ? 'secondary' : 'primary'}
          size="lg"
          onPress={done}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, justifyContent: 'center', gap: spacing.sm },
  title: {
    fontSize: fontSizes['2xl'],
    fontWeight: fontWeights.bold,
    color: colors.text,
    textAlign: 'center',
  },
  deck: { fontSize: fontSizes.base, color: colors.textSecondary, textAlign: 'center' },
  summary: {
    fontSize: fontSizes.lg,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.base,
  },
  bar: {
    flexDirection: 'row',
    height: 16,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    marginTop: spacing.lg,
    gap: 2,
  },
  segment: { height: '100%' },
  legend: { marginTop: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 12, height: 12, borderRadius: radii.pill },
  rowLabel: { flex: 1, fontSize: fontSizes.base, color: colors.text },
  rowCount: { fontSize: fontSizes.base, fontWeight: fontWeights.bold, color: colors.text },
  actions: { gap: spacing.sm, paddingBottom: spacing.base },
});
