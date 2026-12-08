// The six onboarding step bodies (KT-25). Each is presentational: data and navigation come
// from OnboardingScreen, so the steps stay easy to test.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, BrandTitle, Button, Card } from '@/components';
import { colors, fontSizes, fontWeights, minTapTarget, radii, spacing } from '@/constants';
import { networkTypeLabel, resolveNetworkColor } from '@/features/networks/colors';
import { NetworkForm } from '@/features/networks/components/NetworkForm';
import type { NetworkFormValues } from '@/features/networks/schemas';
import { photoCacheKey } from '@/features/people/detail';
import { fullName, type NetworkPerson } from '@/features/people/listing';

import { SUGGESTED_PEOPLE, peopleHint, type StudyOffer } from '../steps';

function Heading({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  );
}

/** An avatar beside a name that is already read out, so screen readers skip it (as in PersonRow). */
function QuietAvatar({ person, photoUrl }: { person: NetworkPerson; photoUrl?: string | null }) {
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Avatar
        firstName={person.first_name}
        lastName={person.last_name ?? undefined}
        photoUrl={photoUrl}
        photoCacheKey={photoCacheKey(person)}
        size="sm"
      />
    </View>
  );
}

function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

/** Step 1: app name, tagline, Get started. */
export function WelcomeStep({ onStart }: { onStart: () => void }) {
  return (
    <View style={styles.welcome}>
      <View style={styles.brand}>
        <BrandTitle subtitle="Remember the people in your life" />
        <Text style={styles.body}>
          Map your family, friends and coworkers, connect them, then quiz yourself so names stick.
          Setup takes about two minutes.
        </Text>
      </View>
      <Button label="Get started" size="lg" onPress={onStart} />
    </View>
  );
}

export interface NetworkStepProps {
  /** A network that already exists (made earlier in onboarding, or before the app restarted). */
  existing: { id: string; name: string; type: string; color: string | null } | undefined;
  isSaving: boolean;
  saveError: string | null;
  onCreate: (values: NetworkFormValues) => void;
  onContinue: () => void;
}

/** Step 2: create the first network, or carry on with the one already made. */
export function NetworkStep({
  existing,
  isSaving,
  saveError,
  onCreate,
  onContinue,
}: NetworkStepProps) {
  const [creatingAnother, setCreatingAnother] = useState(false);
  if (existing && !creatingAnother) {
    return (
      <View style={styles.stack}>
        <Heading title="Your first network" body="You're set up with this network." />
        <NetworkPreview network={existing} />
        <Button label={`Continue with ${existing.name}`} size="lg" onPress={onContinue} />
        <Button
          label="Create a different network"
          variant="ghost"
          onPress={() => setCreatingAnother(true)}
        />
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      <Heading
        title="Create your first network"
        body="A network is a group of people you know, like your family or your team."
      />
      <NetworkForm
        initialValues={{ type: 'family' }}
        submitLabel="Create network"
        isSubmitting={isSaving}
        submitError={saveError}
        onSubmit={onCreate}
      />
    </View>
  );
}

function NetworkPreview({
  network,
}: {
  network: { name: string; type: string; color: string | null };
}) {
  return (
    <Card accessibilityLabel={`${network.name}, ${networkTypeLabel(network.type)} network`}>
      <View style={styles.networkRow}>
        <View
          style={[styles.networkBar, { backgroundColor: resolveNetworkColor(network.color) }]}
        />
        <View style={styles.flex}>
          <Text style={styles.networkName} numberOfLines={1}>
            {network.name}
          </Text>
          <Text style={styles.meta}>{networkTypeLabel(network.type)}</Text>
        </View>
      </View>
    </Card>
  );
}

function PersonChip({ person, photoUrl }: { person: NetworkPerson; photoUrl?: string | null }) {
  return (
    <View accessible accessibilityLabel={fullName(person)} style={styles.chip}>
      <QuietAvatar person={person} photoUrl={photoUrl} />
      <Text style={styles.chipText} numberOfLines={1}>
        {person.preferred_name?.trim() || person.first_name}
      </Text>
    </View>
  );
}

export interface PeopleStepProps {
  networkName: string;
  people: NetworkPerson[];
  photoUrls: Record<string, string> | undefined;
  isLoading: boolean;
  loadError: boolean;
  onRetry: () => void;
  onAdd: () => void;
  onNext: () => void;
}

/** Step 3: add the first 2 or 3 people; they show as chips. */
export function PeopleStep({
  networkName,
  people,
  photoUrls,
  isLoading,
  loadError,
  onRetry,
  onAdd,
  onNext,
}: PeopleStepProps) {
  return (
    <View style={styles.stack}>
      <Heading title={`Add people to ${networkName}`} body={peopleHint(people.length)} />
      {loadError ? (
        <View style={styles.stack}>
          <ErrorText message="Couldn't load the people in this network." />
          <Button label="Retry" variant="secondary" onPress={onRetry} />
        </View>
      ) : isLoading ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : people.length > 0 ? (
        <View style={styles.chips} testID="onboarding-people-chips">
          {people.map((p) => (
            <PersonChip
              key={p.id}
              person={p}
              photoUrl={p.photo_path ? photoUrls?.[p.photo_path] : undefined}
            />
          ))}
        </View>
      ) : null}
      <Button
        label={people.length === 0 ? 'Add a person' : 'Add another person'}
        variant={people.length >= SUGGESTED_PEOPLE ? 'secondary' : 'primary'}
        size="lg"
        onPress={onAdd}
      />
      <Button
        label="Next"
        variant={people.length >= SUGGESTED_PEOPLE ? 'primary' : 'secondary'}
        size="lg"
        disabled={people.length === 0}
        accessibilityHint={people.length === 0 ? 'Add at least one person first' : undefined}
        onPress={onNext}
      />
    </View>
  );
}

export interface ConnectStepProps {
  people: { person: NetworkPerson; connected: boolean }[];
  photoUrls: Record<string, string> | undefined;
  onConnect: (personId: string) => void;
  onNext: () => void;
}

/** Step 4: for each person added, open the relationship flow. */
export function ConnectStep({ people, photoUrls, onConnect, onNext }: ConnectStepProps) {
  return (
    <View style={styles.stack}>
      <Heading
        title="Connect your people"
        body="Say how each person relates to you or to each other, like sister or coworker."
      />
      {people.map(({ person, connected }) => {
        const name = fullName(person);
        return (
          <View key={person.id} style={styles.connectRow}>
            <QuietAvatar
              person={person}
              photoUrl={person.photo_path ? photoUrls?.[person.photo_path] : undefined}
            />
            <View style={styles.flex}>
              <Text style={styles.personName} numberOfLines={1}>
                {name}
              </Text>
              {connected ? (
                <View style={styles.connected}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={styles.connectedText}>Connected</Text>
                </View>
              ) : null}
            </View>
            <Button
              label={connected ? 'Add more' : 'Connect'}
              variant={connected ? 'ghost' : 'secondary'}
              size="sm"
              accessibilityLabel={
                connected ? `Add another relationship for ${name}` : `Connect ${name}`
              }
              onPress={() => onConnect(person.id)}
            />
          </View>
        );
      })}
      <Button label="Next" size="lg" onPress={onNext} />
    </View>
  );
}

export interface PreviewStepProps {
  network: { name: string; type: string; color: string | null } | undefined;
  rows: { person: NetworkPerson; label: string | null }[];
  photoUrls: Record<string, string> | undefined;
  onNext: () => void;
}

/** Step 5: what the network's list looks like now. */
export function PreviewStep({ network, rows, photoUrls, onNext }: PreviewStepProps) {
  return (
    <View style={styles.stack}>
      <Heading
        title="Here's your network"
        body="You'll find it on the Networks tab, where you can add people any time."
      />
      {network ? <NetworkPreview network={network} /> : null}
      <View testID="onboarding-preview-list">
        {rows.map(({ person, label }) => (
          <View
            key={person.id}
            accessible
            accessibilityLabel={[fullName(person), person.is_self ? 'You' : label]
              .filter(Boolean)
              .join(', ')}
            style={styles.previewRow}
          >
            <QuietAvatar
              person={person}
              photoUrl={person.photo_path ? photoUrls?.[person.photo_path] : undefined}
            />
            <View style={styles.flex}>
              <Text style={styles.personName} numberOfLines={1}>
                {fullName(person)}
              </Text>
              {person.is_self || label ? (
                <Text style={styles.meta} numberOfLines={1}>
                  {person.is_self ? 'You' : label}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      <Button label="Next" size="lg" onPress={onNext} />
    </View>
  );
}

export interface StudyStepProps {
  offer: StudyOffer | undefined;
  isFinishing: boolean;
  onStudy: () => void;
  onFinish: () => void;
}

/** Step 6: "Want to test yourself?" with Start studying, or what is still missing. */
export function StudyStep({ offer, isFinishing, onStudy, onFinish }: StudyStepProps) {
  if (!offer) {
    return (
      <View style={styles.stack}>
        <Heading title="Want to test yourself?" />
        <Text style={styles.meta}>Loading…</Text>
      </View>
    );
  }
  if (offer.kind === 'study') {
    return (
      <View style={styles.stack}>
        <Heading
          title="Want to test yourself?"
          body="Study mode turns your people into flashcards: who is this, how do they relate to you, what do they do."
        />
        <Button label="Start studying" size="lg" isLoading={isFinishing} onPress={onStudy} />
        <Button label="Maybe later" variant="ghost" disabled={isFinishing} onPress={onFinish} />
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      <Heading title="Want to test yourself?" body={offer.message} />
      <Button label="Go to my networks" size="lg" isLoading={isFinishing} onPress={onFinish} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: spacing.base },
  heading: { gap: spacing.sm },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.text },
  body: { fontSize: fontSizes.base, color: colors.textSecondary, lineHeight: 22 },
  meta: { fontSize: fontSizes.sm, color: colors.textSecondary },
  error: { fontSize: fontSizes.sm, color: colors.error },
  welcome: { flex: 1, justifyContent: 'space-between', gap: spacing.xl },
  brand: { flex: 1, justifyContent: 'center', gap: spacing.base },
  networkRow: { flexDirection: 'row', alignItems: 'stretch' },
  networkBar: { width: 4, borderRadius: radii.pill, marginRight: spacing.md },
  networkName: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTapTarget,
    paddingVertical: spacing.xs,
    paddingLeft: spacing.xs,
    paddingRight: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: fontSizes.base, color: colors.text, maxWidth: 140 },
  connectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTapTarget,
  },
  personName: { fontSize: fontSizes.base, fontWeight: fontWeights.medium, color: colors.text },
  connected: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  connectedText: { fontSize: fontSizes.sm, color: colors.success },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
