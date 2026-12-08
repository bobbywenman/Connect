import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, Screen } from '@/components';
import { colors, fontSizes, fontWeights, radii, spacing } from '@/constants';

import { formatSessionDate, type SessionSummary } from '../history';
import { useStudyHistory } from '../hooks';

function cardsLabel(n: number): string {
  return `${n} ${n === 1 ? 'card' : 'cards'}`;
}

/** Past study sessions, newest first: date, deck, cards and how many were known. */
export function StudyHistoryScreen() {
  const router = useRouter();
  const { data, isPending, isError, refetch, isRefetching } = useStudyHistory();

  if (isPending) {
    return (
      <Screen>
        <View style={styles.centered} accessibilityLabel="Loading study history">
          <ActivityIndicator />
        </View>
      </Screen>
    );
  }
  if (isError || !data) {
    return (
      <Screen>
        <View style={styles.centered}>
          <Text accessibilityRole="header" style={styles.errorTitle}>
            Couldn&apos;t load your history
          </Text>
          <Text style={styles.muted}>Check your connection and try again.</Text>
          <Button label="Retry" onPress={() => void refetch()} isLoading={isRefetching} />
        </View>
      </Screen>
    );
  }
  if (data.length === 0) {
    return (
      <Screen>
        <View style={styles.centered}>
          <EmptyState
            title="No sessions yet"
            subtitle="Your study sessions will show up here."
            ctaLabel="Start studying"
            onCtaPress={() => router.replace('/study')}
          />
        </View>
      </Screen>
    );
  }

  const now = new Date();
  return (
    <Screen edges={['bottom']}>
      <FlatList
        data={data}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => <SessionRow session={item} now={now} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.list}
      />
    </Screen>
  );
}

function SessionRow({ session, now }: { session: SessionSummary; now: Date }) {
  const date = formatSessionDate(session.startedAt, now);
  const stats =
    session.cardCount === 0
      ? 'No cards rated'
      : `${cardsLabel(session.cardCount)} · ${session.percentKnew}% knew`;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${session.title}, ${date}, ${stats}`}
      testID={`session-${session.id}`}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {session.title}
        </Text>
        <Text style={styles.muted}>{date}</Text>
      </View>
      <View style={styles.rowStats}>
        <Text style={styles.percent}>
          {session.cardCount === 0 ? '–' : `${session.percentKnew}%`}
        </Text>
        <Text style={styles.muted}>
          {session.cardCount === 0 ? 'no cards' : cardsLabel(session.cardCount)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  errorTitle: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.text },
  muted: { fontSize: fontSizes.sm, color: colors.textSecondary },
  list: { paddingVertical: spacing.base },
  separator: { height: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    padding: spacing.base,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1, gap: spacing.xxs },
  rowTitle: { fontSize: fontSizes.base, fontWeight: fontWeights.medium, color: colors.text },
  rowStats: { alignItems: 'flex-end', gap: spacing.xxs },
  percent: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.text },
});
