import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Screen } from '@/components';
import { colors, fontSizes, fontWeights, minTapTarget, radii, spacing } from '@/constants';
import { useNetworks } from '@/features/networks/hooks';
import { collectTags } from '@/features/people/listing';

import { lockMessage, selectPeople, studyLockState, type DeckSource } from '../deck';
import { useStudyData, useStudySync } from '../hooks';
import { deckParams } from '../source';

function countLabel(n: number): string {
  return `${n} ${n === 1 ? 'person' : 'people'}`;
}

/** The Study tab: "What do you want to study?" */
export function StudyHomeScreen() {
  const router = useRouter();
  useStudySync();
  const { data, isPending, isError, refetch, isRefetching } = useStudyData();
  const { data: networks } = useNetworks();

  const options = useMemo(() => {
    if (!data) return null;
    const now = new Date();
    const count = (source: DeckSource) => selectPeople(source, data, now).length;
    return {
      everyone: count({ type: 'all' }),
      recent: count({ type: 'recent' }),
      tags: collectTags(data.people.filter((p) => !p.is_self)).map((tag) => ({
        tag,
        count: count({ type: 'tag', tag }),
      })),
    };
  }, [data]);

  const open = (source: DeckSource) =>
    router.push({ pathname: '/study/deck', params: deckParams(source) });

  if (isPending) {
    return (
      <Screen>
        <View style={styles.centered} accessibilityLabel="Loading study options">
          <ActivityIndicator />
        </View>
      </Screen>
    );
  }
  if (isError || !data || !options) {
    return (
      <Screen>
        <View style={styles.centered}>
          <Text accessibilityRole="header" style={styles.errorTitle}>
            Couldn&apos;t load your people
          </Text>
          <Text style={styles.muted}>Check your connection and try again.</Text>
          <Button label="Retry" onPress={() => void refetch()} isLoading={isRefetching} />
        </View>
      </Screen>
    );
  }

  const lock = lockMessage(studyLockState(data));
  if (lock) {
    return (
      <Screen>
        <View style={styles.centered}>
          <EmptyState
            title="Study unlocks soon"
            subtitle={lock}
            ctaLabel="Go to my networks"
            onCtaPress={() => router.push('/networks')}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Text accessibilityRole="header" style={styles.title}>
        What do you want to study?
      </Text>

      <Option
        title="Everyone"
        subtitle={countLabel(options.everyone)}
        onPress={() => open({ type: 'all' })}
      />
      <Option
        title="Recently added"
        subtitle={`${countLabel(options.recent)} in the last 30 days`}
        onPress={() => open({ type: 'recent' })}
      />

      {networks && networks.length > 0 ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            A network
          </Text>
          {networks.map((n) => (
            <Option
              key={n.id}
              title={n.name}
              subtitle={countLabel(n.personCount)}
              onPress={() => open({ type: 'network', networkId: n.id })}
            />
          ))}
        </View>
      ) : null}

      {options.tags.length > 0 ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            A group or tag
          </Text>
          <View style={styles.tags}>
            {options.tags.map(({ tag, count }) => (
              <Pressable
                key={tag}
                accessibilityRole="button"
                accessibilityLabel={`Study ${tag}, ${countLabel(count)}`}
                onPress={() => open({ type: 'tag', tag })}
                style={({ pressed }) => [styles.tag, pressed && styles.pressed]}
              >
                <Text style={styles.tagText}>
                  {tag} · {count}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <Button
        label="Study history"
        variant="secondary"
        onPress={() => router.push('/study/history')}
        style={styles.history}
      />
    </Screen>
  );
}

function Option({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`Study ${title}, ${subtitle}`}
      style={styles.option}
    >
      <Text style={styles.optionTitle}>{title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  title: {
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.bold,
    color: colors.text,
    marginBottom: spacing.base,
  },
  section: { marginTop: spacing.lg },
  sectionTitle: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.bold,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  option: { marginBottom: spacing.sm, gap: spacing.xxs },
  optionTitle: { fontSize: fontSizes.lg, fontWeight: fontWeights.medium, color: colors.text },
  muted: { fontSize: fontSizes.sm, color: colors.textSecondary },
  errorTitle: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.text },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    minHeight: minTapTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.base,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tagText: { fontSize: fontSizes.base, color: colors.text },
  pressed: { opacity: 0.7 },
  history: { marginTop: spacing.xl },
});
