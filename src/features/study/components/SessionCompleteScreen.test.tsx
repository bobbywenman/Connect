import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { StudyCard } from '../deck';
import { useEndStudySession, useStartStudySession } from '../hooks';
import { useStudyStore } from '../store';
import { SessionCompleteScreen } from './SessionCompleteScreen';

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, canGoBack: () => true }),
}));
jest.mock('../hooks', () => ({ useEndStudySession: jest.fn(), useStartStudySession: jest.fn() }));

const card = (id: string, personId: string): StudyCard => ({
  id,
  prompt: 'job',
  personId,
  question: `q ${id}`,
  answer: `a ${id}`,
  details: [],
});
const cards = [card('c1', 'ann'), card('c2', 'ben'), card('c3', 'cat'), card('c4', 'dan')];

const mockEnd = jest.fn();
const mockStart = jest.fn(async () => 's2');

function finish(ratings: ('knew' | 'sortof' | 'didnt')[]) {
  const store = useStudyStore.getState();
  store.start({
    id: 's1',
    source: { type: 'network', networkId: 'n1' },
    title: 'Family',
    cards,
    startedAt: '2026-12-08T10:00:00Z',
  });
  ratings.forEach((r, i) => useStudyStore.getState().rate(cards[i]!.id, r));
}

beforeEach(() => {
  jest.clearAllMocks();
  useStudyStore.getState().clear();
  jest.mocked(useEndStudySession).mockReturnValue(mockEnd);
  jest.mocked(useStartStudySession).mockReturnValue(mockStart);
});

describe('SessionCompleteScreen', () => {
  it('shows counts that match the ratings and sets ended_at', async () => {
    finish(['knew', 'sortof', 'didnt', 'knew']);
    await render(<SessionCompleteScreen />);
    expect(screen.getByText('Family')).toBeOnTheScreen();
    expect(screen.getByText('You knew 2 of 4 cards (50%)')).toBeOnTheScreen();
    expect(screen.getByTestId('count-knew')).toHaveTextContent('2');
    expect(screen.getByTestId('count-sortof')).toHaveTextContent('1');
    expect(screen.getByTestId('count-didnt')).toHaveTextContent('1');
    expect(screen.getByLabelText("Knew it: 2, Sort of: 1, Didn't know: 1")).toBeOnTheScreen();
    expect(mockEnd).toHaveBeenCalled();
  });

  it('studies again with only the low-confidence cards', async () => {
    finish(['knew', 'sortof', 'didnt', 'knew']);
    await render(<SessionCompleteScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Study again (2 cards)' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/study/session'));
    expect(mockStart).toHaveBeenCalledTimes(1);
    const input = (mockStart.mock.calls[0] as unknown as [{ cards: StudyCard[] }])[0];
    expect(input).toMatchObject({
      source: { type: 'network', networkId: 'n1' },
      title: 'Family',
    });
    expect(input.cards.map((c) => c.id).sort()).toEqual(['c2', 'c3']);
  });

  it('has no Study again when every card was known, and Done goes back', async () => {
    finish(['knew', 'knew', 'knew', 'knew']);
    await render(<SessionCompleteScreen />);
    expect(screen.getByText('You knew 4 of 4 cards (100%)')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Study again/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(mockBack).toHaveBeenCalled();
    expect(useStudyStore.getState().active).toBeNull();
  });

  it('sends people without a session back to choose a deck', async () => {
    await render(<SessionCompleteScreen />);
    expect(screen.getByText('No study session')).toBeOnTheScreen();
  });
});
