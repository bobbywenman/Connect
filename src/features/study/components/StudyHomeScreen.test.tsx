import { fireEvent, render, screen } from '@testing-library/react-native';

import { useNetworks } from '@/features/networks/hooks';

import type { StudyData, StudyPerson } from '../deck';
import { useStudyData } from '../hooks';
import { StudyHomeScreen } from './StudyHomeScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../hooks', () => ({ useStudyData: jest.fn(), useStudySync: jest.fn() }));
jest.mock('@/features/networks/hooks');

const mockUseStudyData = jest.mocked(useStudyData);
const mockUseNetworks = jest.mocked(useNetworks);

const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const person = (id: string, o: Partial<StudyPerson> = {}): StudyPerson => ({
  id,
  first_name: id,
  last_name: null,
  preferred_name: null,
  photo_path: null,
  job_title: null,
  company: null,
  tags: [],
  is_self: false,
  created_at: '2020-01-01T00:00:00Z',
  networkIds: [],
  ...o,
});
const rel = {
  source_person_id: 'ann',
  target_person_id: 'ben',
  type: 'friend',
  inverse_type: 'friend',
  custom_label: null,
  inverse_custom_label: null,
} as StudyData['relationships'][number];

function state(data: StudyData | undefined, overrides: Record<string, unknown> = {}) {
  mockUseStudyData.mockReturnValue({
    data,
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useStudyData>);
}

beforeEach(() => {
  mockPush.mockClear();
  mockUseNetworks.mockReturnValue({
    data: [
      {
        id: 'n1',
        name: 'Family',
        type: 'family',
        color: 'green',
        description: null,
        personCount: 2,
      },
    ],
  } as unknown as ReturnType<typeof useNetworks>);
});

const unlocked: StudyData = {
  people: [
    person('me', { is_self: true }),
    person('ann', { tags: ['Soccer'], created_at: recent }),
    person('ben', { tags: ['soccer'] }),
    person('cat'),
  ],
  relationships: [rel],
  selfId: 'me',
};

describe('StudyHomeScreen', () => {
  it('shows a loader, then an error with Retry', async () => {
    state(undefined, { isPending: true });
    await render(<StudyHomeScreen />);
    expect(screen.getByLabelText('Loading study options')).toBeOnTheScreen();

    const refetch = jest.fn();
    state(undefined, { isError: true, refetch });
    await render(<StudyHomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('is locked with a friendly explanation until 3 people and a relationship exist', async () => {
    state({
      people: [person('me', { is_self: true }), person('ann')],
      relationships: [],
      selfId: 'me',
    });
    await render(<StudyHomeScreen />);
    expect(screen.getByText('Study unlocks soon')).toBeOnTheScreen();
    expect(screen.getByText(/Add 2 more people and one relationship/)).toBeOnTheScreen();
    expect(screen.queryByText('What do you want to study?')).toBeNull();
  });

  it('lists every deck type with counts and opens the deck preview', async () => {
    state(unlocked);
    await render(<StudyHomeScreen />);

    expect(screen.getByText('What do you want to study?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Study Everyone, 3 people')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Study Recently added, 1 person in the last 30 days'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Study Family, 2 people'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/study/deck',
      params: { networkId: 'n1' },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Study Soccer, 2 people' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/study/deck',
      params: { tag: 'Soccer' },
    });

    await fireEvent.press(
      screen.getByLabelText('Study Recently added, 1 person in the last 30 days'),
    );
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/study/deck',
      params: { deck: 'recent' },
    });

    await fireEvent.press(screen.getByLabelText('Study Everyone, 3 people'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study/deck', params: {} });
  });

  it('opens the study history', async () => {
    state(unlocked);
    await render(<StudyHomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Study history' }));
    expect(mockPush).toHaveBeenLastCalledWith('/study/history');
  });
});
