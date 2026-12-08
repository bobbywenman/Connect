import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { useCreateNetwork, useNetworks } from '@/features/networks/hooks';
import { useNetworkPeople } from '@/features/people/hooks';
import { usePhotoUrls } from '@/features/people/photoHooks';
import { useCompleteOnboarding } from '@/features/profile/hooks';
import type { StudyData } from '@/features/study/deck';
import { useStudyData } from '@/features/study/hooks';

import { OnboardingScreen } from './OnboardingScreen';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
}));
jest.mock('@/features/networks/hooks', () => ({
  useNetworks: jest.fn(),
  useCreateNetwork: jest.fn(),
}));
jest.mock('@/features/people/hooks', () => ({ useNetworkPeople: jest.fn() }));
jest.mock('@/features/people/photoHooks', () => ({ usePhotoUrls: jest.fn() }));
jest.mock('@/features/profile/hooks', () => ({ useCompleteOnboarding: jest.fn() }));
jest.mock('@/features/study/hooks', () => ({ useStudyData: jest.fn() }));

// The reused screens have their own tests; here they are stand-ins that report back.
jest.mock('@/features/people/components/PersonFormScreen', () => {
  const { Pressable, Text: RNText } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    PersonFormScreen: (props: {
      networkId?: string;
      onSaved: (id: string) => void;
      onCancel: () => void;
    }) => (
      <>
        <RNText>Person form for {props.networkId}</RNText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fake save"
          onPress={() => props.onSaved('new')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fake cancel"
          onPress={props.onCancel}
        />
      </>
    ),
  };
});
jest.mock('@/features/relationships/components/RelationshipFlow', () => {
  const { Pressable, Text: RNText } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    RelationshipFlow: (props: { personId: string; onClose: (saved: boolean) => void }) => (
      <>
        <RNText>Relationship flow for {props.personId}</RNText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fake done"
          onPress={() => props.onClose(true)}
        />
      </>
    ),
  };
});

type Net = { id: string; name: string; type: string; color: string | null };
type Person = {
  id: string;
  first_name: string;
  last_name: string | null;
  preferred_name: string | null;
  photo_path: string | null;
  tags: string[];
  job_title: string | null;
  is_self: boolean;
};

const person = (id: string, o: Partial<Person> = {}): Person => ({
  id,
  first_name: id.charAt(0).toUpperCase() + id.slice(1),
  last_name: null,
  preferred_name: null,
  photo_path: null,
  tags: [],
  job_title: null,
  is_self: false,
  ...o,
});

let networks: Net[] = [];
let members: Person[] = [];
let relationships: {
  source_person_id: string;
  target_person_id: string;
  type: string;
  inverse_type: string;
  custom_label: string | null;
  inverse_custom_label: string | null;
}[] = [];
let studyData: StudyData | undefined;
const mockCreate = jest.fn();
const mockComplete = jest.fn(async () => undefined);

function wireHooks() {
  jest.mocked(useNetworks).mockImplementation(
    () =>
      ({
        data: networks,
        isPending: false,
        isError: false,
        refetch: jest.fn(),
      }) as unknown as ReturnType<typeof useNetworks>,
  );
  jest.mocked(useCreateNetwork).mockReturnValue({
    mutate: mockCreate,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useCreateNetwork>);
  jest.mocked(useNetworkPeople).mockImplementation(
    (networkId) =>
      ({
        data: networkId
          ? { people: [person('me', { is_self: true }), ...members], selfId: 'me', relationships }
          : undefined,
        isPending: !networkId,
        isError: false,
        refetch: jest.fn(),
      }) as unknown as ReturnType<typeof useNetworkPeople>,
  );
  jest
    .mocked(usePhotoUrls)
    .mockReturnValue({ data: {} } as unknown as ReturnType<typeof usePhotoUrls>);
  jest.mocked(useCompleteOnboarding).mockReturnValue({
    mutateAsync: mockComplete,
    isPending: false,
  } as unknown as ReturnType<typeof useCompleteOnboarding>);
  jest
    .mocked(useStudyData)
    .mockImplementation(() => ({ data: studyData }) as unknown as ReturnType<typeof useStudyData>);
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  networks = [];
  members = [];
  relationships = [];
  studyData = { people: [], relationships: [], selfId: 'me' };
  mockComplete.mockImplementation(async () => undefined);
  wireHooks();
});

/** Creates "Family" through the network step and lands on step 3. */
async function toPeopleStep() {
  await render(<OnboardingScreen />);
  await press('Get started');
  expect(screen.getByText('Create your first network')).toBeOnTheScreen();
  mockCreate.mockImplementation((_values, options: { onSuccess: (n: Net) => void }) => {
    networks = [{ id: 'fam', name: 'Family', type: 'family', color: 'blue' }];
    options.onSuccess(networks[0]!);
  });
  await fireEvent.changeText(screen.getByTestId('network-name-input'), 'Family');
  await press('Create network');
}

describe('welcome and network', () => {
  it('starts on the welcome step with no Skip or Back', async () => {
    await render(<OnboardingScreen />);
    expect(screen.getByText('KnowThem')).toBeOnTheScreen();
    expect(screen.getByLabelText('Step 1 of 6: Welcome')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Skip setup' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('creates the first network and moves to adding people', async () => {
    await toPeopleStep();
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Family', type: 'family' }),
      expect.anything(),
    );
    expect(screen.getByText('Add people to Family')).toBeOnTheScreen();
    expect(screen.getByLabelText('Step 3 of 6: Add people')).toBeOnTheScreen();
  });

  it('carries on with an existing network instead of making a second one', async () => {
    networks = [{ id: 'old', name: 'Wenmans', type: 'family', color: 'green' }];
    await render(<OnboardingScreen />);
    await press('Get started');
    await press('Continue with Wenmans');
    expect(screen.getByText('Add people to Wenmans')).toBeOnTheScreen();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('can still create a different network when one exists', async () => {
    networks = [{ id: 'old', name: 'Wenmans', type: 'family', color: 'green' }];
    await render(<OnboardingScreen />);
    await press('Get started');
    await press('Create a different network');
    expect(screen.getByText('Create your first network')).toBeOnTheScreen();
  });
});

describe('people', () => {
  it('opens the person form for the new network and shows added people as chips', async () => {
    await toPeopleStep();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    await press('Add a person');
    expect(screen.getByText('Person form for fam')).toBeOnTheScreen();
    members = [person('ann')];
    await press('Fake save');

    expect(screen.getByText('Add people to Family')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ann')).toBeOnTheScreen();
    expect(screen.getByText('1 added. Add 2 more to unlock study mode.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  it('comes back to the step when the person form is cancelled', async () => {
    await toPeopleStep();
    await press('Add a person');
    await press('Fake cancel');
    expect(screen.getByText('Add people to Family')).toBeOnTheScreen();
  });
});

describe('connect, preview and study', () => {
  async function toConnectStep() {
    await toPeopleStep();
    members = [person('ann'), person('ben', { job_title: 'Chef' })];
    wireHooks();
    await act(async () => {
      screen.rerender(<OnboardingScreen />);
    });
    await press('Next');
  }

  it('opens the relationship flow per person and marks them connected', async () => {
    await toConnectStep();
    expect(screen.getByText('Connect your people')).toBeOnTheScreen();

    await press('Connect Ann');
    expect(screen.getByText('Relationship flow for ann')).toBeOnTheScreen();
    relationships = [
      {
        source_person_id: 'ann',
        target_person_id: 'me',
        type: 'sibling',
        inverse_type: 'sibling',
        custom_label: null,
        inverse_custom_label: null,
      },
    ];
    await press('Fake done');

    expect(screen.getByText('Connected')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Add another relationship for Ann' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Connect Ben' })).toBeOnTheScreen();
  });

  it('previews the network with You first and the added people', async () => {
    await toConnectStep();
    await press('Next');
    expect(screen.getByText("Here's your network")).toBeOnTheScreen();
    expect(screen.getByLabelText('Me, You')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ann')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ben, Chef')).toBeOnTheScreen();
  });

  it('says what is missing when study mode is still locked, and finishes to home', async () => {
    await toConnectStep();
    await press('Next');
    await press('Next');
    expect(screen.getByText('Want to test yourself?')).toBeOnTheScreen();
    expect(screen.getByText(/Add 3 more people and one relationship/)).toBeOnTheScreen();

    await press('Go to my networks');

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/networks'));
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('finishes onboarding and opens the network deck on Start studying', async () => {
    studyData = {
      people: ['me', 'ann', 'ben', 'cat'].map((id) => ({
        ...person(id, { is_self: id === 'me' }),
        company: null,
        created_at: '2026-12-08T00:00:00Z',
        networkIds: ['fam'],
      })),
      relationships: [
        {
          source_person_id: 'ann',
          target_person_id: 'me',
          type: 'sibling',
          inverse_type: 'sibling',
          custom_label: null,
          inverse_custom_label: null,
        } as StudyData['relationships'][number],
      ],
      selfId: 'me',
    };
    wireHooks();
    await toConnectStep();
    await press('Next');
    await press('Next');

    await press('Start studying');

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/study/deck',
        params: { networkId: 'fam' },
      }),
    );
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/networks');
  });
});

describe('skip and back', () => {
  it('Skip finishes onboarding and lands on home', async () => {
    await toPeopleStep();
    await press('Skip setup');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/networks'));
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it('stays put and says so when finishing fails', async () => {
    mockComplete.mockImplementation(async () => {
      throw new Error('offline');
    });
    await toPeopleStep();
    await press('Skip setup');
    expect(await screen.findByText(/Couldn't finish setting up/)).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('Back returns to the network step, which offers the saved network', async () => {
    await toPeopleStep();
    await press('Back');
    expect(screen.getByRole('button', { name: 'Continue with Family' })).toBeOnTheScreen();
  });
});
