import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontSizes, fontWeights, minTapTarget, spacing } from '@/constants';
import { useCreateNetwork, useNetworks } from '@/features/networks/hooks';
import { PersonFormScreen } from '@/features/people/components/PersonFormScreen';
import { useNetworkPeople } from '@/features/people/hooks';
import { primaryLabel, sortPeople } from '@/features/people/listing';
import { usePhotoUrls } from '@/features/people/photoHooks';
import { useCompleteOnboarding } from '@/features/profile/hooks';
import { RelationshipFlow } from '@/features/relationships/components/RelationshipFlow';
import { lockMessage, studyLockState } from '@/features/study/deck';
import { useStudyData } from '@/features/study/hooks';
import { deckParams } from '@/features/study/source';

import {
  addedPeople,
  canGoBack,
  canSkip,
  isConnected,
  nextStep,
  onboardingNetworkId,
  previousStep,
  studyOffer,
  type OnboardingStep,
} from '../steps';
import {
  ConnectStep,
  NetworkStep,
  PeopleStep,
  PreviewStep,
  StudyStep,
  WelcomeStep,
} from './OnboardingSteps';
import { ProgressDots } from './ProgressDots';
import { useSlideIn } from './useSlideIn';

/** A full-screen form shown over the current step: the person form or the relationship flow. */
type Overlay = { kind: 'person' } | { kind: 'relationship'; personId: string } | null;

const FINISH_ERROR = "Couldn't finish setting up. Check your connection and try again.";

/**
 * First-run guide (KT-25): welcome, first network, first people, relationships, a look at
 * the network, then study mode. One route with a step state machine (E2-03); the person form
 * and relationship flow are reused as overlays. Finishing or skipping sets
 * `profiles.onboarding_complete`, after which the gate never shows this again.
 */
export function OnboardingScreen() {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [direction, setDirection] = useState<1 | -1>(1);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [createdNetworkId, setCreatedNetworkId] = useState<string | null>(null);
  const [finishError, setFinishError] = useState<string | null>(null);

  const networks = useNetworks();
  const createNetwork = useCreateNetwork();
  const complete = useCompleteOnboarding();
  const networkId = onboardingNetworkId(createdNetworkId, networks.data);
  const network = networks.data?.find((n) => n.id === networkId);
  const networkPeople = useNetworkPeople(networkId ?? undefined);
  const studyData = useStudyData();

  const everyone = networkPeople.data?.people;
  const people = useMemo(() => addedPeople(everyone), [everyone]);
  const relationships = useMemo(
    () => networkPeople.data?.relationships ?? [],
    [networkPeople.data?.relationships],
  );
  const photoUrls = usePhotoUrls((everyone ?? []).map((p) => p.photo_path)).data;
  const slide = useSlideIn(step, direction);

  const goTo = (to: OnboardingStep | null, dir: 1 | -1) => {
    if (!to) return;
    setDirection(dir);
    setFinishError(null);
    setStep(to);
  };
  const next = () => goTo(nextStep(step), 1);
  const back = () => goTo(previousStep(step), -1);

  /** Marks onboarding done, then lands on the Networks tab (and optionally opens a deck). */
  const finish = async (thenStudy = false) => {
    setFinishError(null);
    try {
      await complete.mutateAsync();
    } catch {
      setFinishError(FINISH_ERROR);
      return;
    }
    router.replace('/networks');
    if (thenStudy && networkId) {
      router.push({ pathname: '/study/deck', params: deckParams({ type: 'network', networkId }) });
    }
  };

  if (overlay?.kind === 'person') {
    return (
      <PersonFormScreen
        mode="create"
        networkId={networkId ?? undefined}
        onSaved={() => setOverlay(null)}
        onCancel={() => setOverlay(null)}
      />
    );
  }
  if (overlay?.kind === 'relationship') {
    return (
      <SafeAreaView style={styles.safe}>
        <RelationshipFlow personId={overlay.personId} onClose={() => setOverlay(null)} />
      </SafeAreaView>
    );
  }

  const selfId = networkPeople.data?.selfId;
  const names = (id: string) => everyone?.find((p) => p.id === id);
  const lock = studyData.data ? studyLockState(studyData.data) : undefined;

  let body;
  switch (step) {
    case 'welcome':
      body = <WelcomeStep onStart={next} />;
      break;
    case 'network':
      body = networks.isError ? (
        <Retry
          message="Couldn't load your networks. Check your connection and try again."
          onRetry={() => void networks.refetch()}
        />
      ) : networks.isPending ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : (
        <NetworkStep
          existing={network}
          isSaving={createNetwork.isPending}
          saveError={
            createNetwork.isError ? "Couldn't create the network. Please try again." : null
          }
          onCreate={(values) =>
            createNetwork.mutate(values, {
              onSuccess: (created) => {
                setCreatedNetworkId(created.id);
                goTo('people', 1);
              },
            })
          }
          onContinue={next}
        />
      );
      break;
    case 'people':
      body = (
        <PeopleStep
          networkName={network?.name ?? 'your network'}
          people={people}
          photoUrls={photoUrls}
          isLoading={networkPeople.isPending}
          loadError={networkPeople.isError}
          onRetry={() => void networkPeople.refetch()}
          onAdd={() => setOverlay({ kind: 'person' })}
          onNext={next}
        />
      );
      break;
    case 'connect':
      body = (
        <ConnectStep
          people={people.map((person) => ({
            person,
            connected: isConnected(person.id, relationships),
          }))}
          photoUrls={photoUrls}
          onConnect={(personId) => setOverlay({ kind: 'relationship', personId })}
          onNext={next}
        />
      );
      break;
    case 'preview':
      body = (
        <PreviewStep
          network={network}
          rows={sortPeople(everyone ?? []).map((person) => ({
            person,
            label: primaryLabel(person, relationships, selfId, names),
          }))}
          photoUrls={photoUrls}
          onNext={next}
        />
      );
      break;
    case 'study':
      body = (
        <StudyStep
          offer={lock ? studyOffer(lock, lockMessage(lock)) : undefined}
          isFinishing={complete.isPending}
          onStudy={() => void finish(true)}
          onFinish={() => void finish()}
        />
      );
      break;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <View style={styles.side}>
            {canGoBack(step) ? (
              <HeaderButton label="‹ Back" a11yLabel="Back" onPress={back} />
            ) : null}
          </View>
          <View style={styles.dots}>
            <ProgressDots step={step} />
          </View>
          <View style={[styles.side, styles.sideRight]}>
            {canSkip(step) ? (
              <HeaderButton
                label="Skip"
                a11yLabel="Skip setup"
                hint="Finishes setup and goes to your networks"
                disabled={complete.isPending}
                onPress={() => void finish()}
              />
            ) : null}
          </View>
        </View>
        {finishError ? (
          <Text accessibilityRole="alert" style={[styles.error, styles.padded]}>
            {finishError}
          </Text>
        ) : null}
        <Animated.View style={[styles.flex, slide]}>
          {step === 'welcome' ? (
            <View style={[styles.flex, styles.padded]}>{body}</View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.padded}
              keyboardShouldPersistTaps="handled"
              testID="onboarding-scroll"
            >
              {body}
            </ScrollView>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function HeaderButton({
  label,
  a11yLabel,
  hint,
  disabled = false,
  onPress,
}: {
  label: string;
  a11yLabel: string;
  hint?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.headerButton}
    >
      <Text style={styles.headerButtonText}>{label}</Text>
    </Pressable>
  );
}

function Retry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.retry}>
      <Text accessibilityRole="alert" style={styles.error}>
        {message}
      </Text>
      <HeaderButton label="Retry" a11yLabel="Retry" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  padded: { padding: spacing.base, flexGrow: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    minHeight: minTapTarget,
  },
  side: { width: 88 },
  sideRight: { alignItems: 'flex-end' },
  dots: { flex: 1 },
  headerButton: {
    minHeight: minTapTarget,
    minWidth: minTapTarget,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonText: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.medium,
    color: colors.primary,
  },
  meta: { fontSize: fontSizes.sm, color: colors.textSecondary },
  error: { fontSize: fontSizes.sm, color: colors.error },
  retry: { gap: spacing.md, alignItems: 'flex-start' },
});
