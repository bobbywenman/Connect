import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { useEvent } from '@/features/events/hooks';
import { useNetwork } from '@/features/networks/hooks';
import { usePhotoUrls } from '@/features/people/photoHooks';

import type { StudyData, StudyPerson } from '../deck';
import { useStartStudySession, useStudyData } from '../hooks';
import { DeckPreviewScreen } from './DeckPreviewScreen';

const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../hooks', () => ({ useStudyData: jest.fn(), useStartStudySession: jest.fn() }));
jest.mock('@/features/networks/hooks');
jest.mock('@/features/events/hooks');
jest.mock('@/features/people/photoHooks');

const mockUseStudyData = jest.mocked(useStudyData);
const mockStart = jest.fn(async () => 'session-1');

const person = (id: string, o: Partial<StudyPerson> = {}): StudyPerson => ({
  id,
  first_name: id.charAt(0).toUpperCase() + id.slice(1),
  last_name: null,
  preferred_name: null,
  photo_path: null,
  job_title: null,
  company: null,
  tags: [],
  is_self: false,
  created_at: '2020-01-01T00:00:00Z',
  networkIds: ['n1'],
  ...o,
});

const data: StudyData = {
  people: [
    person('me', { is_self: true, networkIds: [] }),
    person('ann', { job_title: 'Nurse' }),
    person('ben', { tags: ['Soccer'] }),
    person('cat'),
    person('dan', { networkIds: ['n2'], job_title: 'Chef' }),
  ],
  relationships: [
    {
      source_person_id: 'ann',
      target_person_id: 'dan',
      type: 'friend',
      inverse_type: 'friend',
      custom_label: null,
      inverse_custom_label: null,
    } as StudyData['relationships'][number],
  ],
  selfId: 'me',
};

function state(d: StudyData | undefined, overrides: Record<string, unknown> = {}) {
  mockUseStudyData.mockReturnValue({
    data: d,
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useStudyData>);
}

beforeEach(() => {
  mockReplace.mockClear();
  mockStart.mockClear();
  mockParams = { networkId: 'n1' };
  jest.mocked(useStartStudySession).mockReturnValue(mockStart);
  jest
    .mocked(useNetwork)
    .mockReturnValue({ data: { name: 'Family' } } as unknown as ReturnType<typeof useNetwork>);
  jest.mocked(useEvent).mockReturnValue({
    data: undefined,
    isPending: true,
    isError: false,
  } as unknown as ReturnType<typeof useEvent>);
  jest
    .mocked(usePhotoUrls)
    .mockReturnValue({ data: {} } as unknown as ReturnType<typeof usePhotoUrls>);
});

describe('DeckPreviewScreen', () => {
  it('previews the network deck: people, cards, skipped people', async () => {
    state(data);
    await render(<DeckPreviewScreen />);
    expect(screen.getByText('Family')).toBeOnTheScreen();
    expect(screen.getByText(/2 people in this deck · 2 cards/)).toBeOnTheScreen();
    expect(screen.getByText(/1 person has nothing to quiz on yet/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Ann')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ben')).toBeOnTheScreen();
  });

  it('starts a session with the shuffled cards and moves to the flashcards', async () => {
    state(data);
    await render(<DeckPreviewScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start studying' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/study/session'));
    expect(mockStart).toHaveBeenCalledWith({
      source: { type: 'network', networkId: 'n1' },
      title: 'Family',
      cards: expect.arrayContaining([
        expect.objectContaining({ id: 'job:ann' }),
        expect.objectContaining({ id: 'group:ben' }),
      ]),
    });
  });

  it('shows an empty state and no Start for an empty deck', async () => {
    mockParams = { tag: 'Nobody' };
    state(data);
    await render(<DeckPreviewScreen />);
    expect(screen.getByText('Nothing to study in Nobody')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Start studying' })).toBeNull();
  });

  it('explains how to include people when nobody has anything to quiz on', async () => {
    mockParams = { networkId: 'n1' };
    state({ ...data, people: data.people.map((p) => ({ ...p, job_title: null, tags: [] })) });
    await render(<DeckPreviewScreen />);
    expect(screen.getByText(/Add a photo, a job, a group or a relationship/)).toBeOnTheScreen();
  });

  it('stays locked below 3 people and a relationship', async () => {
    state({ ...data, relationships: [] });
    await render(<DeckPreviewScreen />);
    expect(screen.getByText('Study unlocks soon')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Start studying' })).toBeNull();
  });

  it('shows a loader and an error', async () => {
    state(undefined, { isPending: true });
    await render(<DeckPreviewScreen />);
    expect(screen.getByLabelText('Loading deck')).toBeOnTheScreen();
    state(undefined, { isError: true });
    await render(<DeckPreviewScreen />);
    expect(screen.getByText("Couldn't build this deck")).toBeOnTheScreen();
  });

  it('builds an event deck from only the attendees and names it after the event', async () => {
    mockParams = { eventId: 'e1' };
    state(data);
    jest.mocked(useEvent).mockReturnValue({
      data: { id: 'e1', name: 'Smith wedding', attendees: [{ id: 'ben' }, { id: 'me' }] },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useEvent>);
    await render(<DeckPreviewScreen />);
    expect(jest.mocked(useEvent)).toHaveBeenCalledWith('e1');
    expect(screen.getByText('Smith wedding')).toBeOnTheScreen();
    expect(screen.getByText(/1 person in this deck · 1 card/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Ben')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Ann')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Start studying' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/study/session'));
    expect(mockStart).toHaveBeenCalledWith({
      source: { type: 'event', eventId: 'e1' },
      title: 'Smith wedding',
      cards: [expect.objectContaining({ id: 'group:ben' })],
    });
  });

  it('waits for the event before building its deck', async () => {
    mockParams = { eventId: 'e1' };
    state(data);
    await render(<DeckPreviewScreen />);
    expect(screen.getByLabelText('Loading deck')).toBeOnTheScreen();
  });
});
