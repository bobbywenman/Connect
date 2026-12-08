import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/constants';

import { formatReviewed, TREND_LABELS } from '../history';
import { usePersonStudyStats } from '../hooks';
import type { Rating } from '../queue';
import { RATING_LABELS } from '../session';

const RATING_COLORS: Record<Rating, string> = {
  knew: colors.success,
  sortof: colors.warning,
  didnt: colors.error,
};
const RATING_MARKS: Record<Rating, string> = { knew: '✓', sortof: '~', didnt: '✗' };

/**
 * Study progress for one person on their detail page: when they were last reviewed and their
 * latest ratings with a trend. Shows nothing while loading or when it can't load, because it is
 * extra to the page.
 */
export function PersonStudyStats({ personId }: { personId: string }) {
  const { data } = usePersonStudyStats(personId);
  if (!data) return null;

  if (!data.lastReviewed) {
    return <Text style={styles.muted}>Not studied yet</Text>;
  }

  const ratingsLabel = data.recent.map((r) => RATING_LABELS[r]).join(', ');
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Last reviewed {formatReviewed(data.lastReviewed)}</Text>
      <View
        style={styles.marks}
        accessible
        accessibilityLabel={`Latest ratings, oldest first: ${ratingsLabel}`}
      >
        {data.recent.map((r, i) => (
          <View key={i} style={[styles.mark, { backgroundColor: RATING_COLORS[r] }]}>
            <Text style={styles.markText}>{RATING_MARKS[r]}</Text>
          </View>
        ))}
      </View>
      {data.trend ? <Text style={styles.muted}>{TREND_LABELS[data.trend]}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  text: { fontSize: fontSizes.base, color: colors.text },
  muted: { fontSize: fontSizes.sm, color: colors.textSecondary },
  marks: { flexDirection: 'row', gap: spacing.xs },
  mark: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { fontSize: fontSizes.sm, color: colors.textOnPrimary },
});
