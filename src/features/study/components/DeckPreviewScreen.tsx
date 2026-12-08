import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, EmptyState, Screen } from '@/components';
import { colors, fontSizes, fontWeights, spacing } from '@/constants';
import { useEvent } from '@/features/events/hooks';
import { useNetwork } from '@/features/networks/hooks';
import { usePhotoUrls } from '@/features/people/photoHooks';

import { buildDeck, lockMessage, studyLockState, type StudyPerson } from '../deck';
import { useStartStudySession, useStudyData } from '../hooks';
import { deckTitle, parseDeckParams } from '../source';

/** How many faces the avatar strip shows before "+N". */
export const AVATAR_STRIP_MAX = 8;

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Deck preview: who is in it, how many cards, and Start. */
export function DeckPreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const source = useMemo(() => parseDeckParams(params), [params]);
  const { data, isPending, isError, refetch, isRefetching } = useStudyData();
  const { data: network } = useNetwork(source.type === 'network' ? source.networkId : undefined);
  const event = useEvent(source.type === 'event' ? source.eventId : undefined);
  const startSession = useStartStudySession();
  const [starting, setStarting] = useState(false);

  const title = deckTitle(source, { network: network?.name, event: event.data?.name });
  // An event deck holds only that event's attendees (KT-30).
  const eventAttendeeIds = useMemo(
    () => event.data?.attendees.map((a) => a.id) ?? [],
    [event.data],
  );
  const deck = useMemo(
    () => (data ? buildDeck(source, data, { now: new Date(), eventAttendeeIds }) : null),
    [data, source, eventAttendeeIds],
  );

  const start = async () => {
    if (!data || starting) return;
    setStarting(true);
    try {
      // Shuffle afresh at Start, so every session has its own order.
      const fresh = buildDeck(source, data, { now: new Date(), eventAttendeeIds });
      if (fresh.cards.length === 0) return;
      await startSession({ source, title, cards: fresh.cards });
      router.replace('/study/session');
    } finally {
      setStarting(false);
    }
  };

  const eventPending = source.type === 'event' && event.isPending;
  if (isPending || eventPending) {
    return (
      <Screen>
        <View style={styles.centered} accessibilityLabel="Loading deck">
          <ActivityIndicator />
        </View>
      </Screen>
    );
  }
  if (isError || event.isError || !data || !deck) {
    return (
      <Screen>
        <View style={styles.centered}>
          <Text accessibilityRole="header" style={styles.header}>
            Couldn&apos;t build this deck
          </Text>
          <Text style={styles.muted}>Check your connection and try again.</Text>
          <Button
            label="Retry"
            onPress={() => {
              void refetch();
              if (event.isError) void event.refetch();
            }}
            isLoading={isRefetching || event.isRefetching}
          />
        </View>
      </Screen>
    );
  }

  const lock = lockMessage(studyLockState(data));
  if (lock) {
    return (
      <Screen>
        <View style={styles.centered}>
          <EmptyState title="Study unlocks soon" subtitle={lock} />
        </View>
      </Screen>
    );
  }

  if (deck.cards.length === 0) {
    const subtitle =
      deck.skippedPeople.length > 0
        ? 'Add a photo, a job, a group or a relationship to the people here, and they will show up in study.'
        : 'Nobody matches this deck yet.';
    return (
      <Screen>
        <View style={styles.centered}>
          <EmptyState title={`Nothing to study in ${title}`} subtitle={subtitle} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['bottom']}>
      <Text accessibilityRole="header" style={styles.header}>
        {title}
      </Text>
      <Text style={styles.count}>
        {plural(deck.people.length, 'person', 'people')} in this deck ·{' '}
        {plural(deck.cards.length, 'card', 'cards')}
      </Text>
      <AvatarStrip people={deck.people} />
      {deck.skippedPeople.length > 0 ? (
        <Text style={styles.muted}>
          {plural(deck.skippedPeople.length, 'person has', 'people have')} nothing to quiz on yet.
          Add a photo, a job, a group or a relationship to include them.
        </Text>
      ) : null}
      <Button
        label="Start studying"
        size="lg"
        onPress={() => void start()}
        isLoading={starting}
        style={styles.start}
      />
    </Screen>
  );
}

function AvatarStrip({ people }: { people: StudyPerson[] }) {
  const shown = people.slice(0, AVATAR_STRIP_MAX);
  const more = people.length - shown.length;
  const { data: urls } = usePhotoUrls(shown.map((p) => p.photo_path));
  return (
    <View style={styles.strip} testID="avatar-strip">
      {shown.map((p) => (
        <View key={p.id} style={styles.stripItem}>
          <Avatar
            firstName={p.first_name}
            lastName={p.last_name ?? undefined}
            photoUrl={p.photo_path ? (urls?.[p.photo_path] ?? null) : null}
            photoCacheKey={p.photo_path ? `${p.photo_path}?v=${p.updated_at ?? ''}` : undefined}
            size="md"
          />
        </View>
      ))}
      {more > 0 ? (
        <Text style={styles.more} accessibilityLabel={`and ${more} more`}>
          +{more}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  header: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.text },
  count: { fontSize: fontSizes.base, color: colors.textSecondary, marginTop: spacing.xs },
  muted: { fontSize: fontSizes.sm, color: colors.textSecondary, marginTop: spacing.base },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: spacing.base,
    gap: spacing.xs,
  },
  stripItem: { marginRight: -spacing.xs },
  more: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.medium,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
  },
  start: { marginTop: spacing.lg },
});
