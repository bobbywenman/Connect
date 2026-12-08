import { fireEvent, render, screen } from '@testing-library/react-native';

import type { SessionSummary } from '../history';
import { useStudyHistory } from '../hooks';
import { StudyHistoryScreen } from './StudyHistoryScreen';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('../hooks', () => ({ useStudyHistory: jest.fn() }));

function state(data: SessionSummary[] | undefined, o: Record<string, unknown> = {}) {
  jest.mocked(useStudyHistory).mockReturnValue({
    data,
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
    ...o,
  } as unknown as ReturnType<typeof useStudyHistory>);
}

beforeEach(() => mockReplace.mockClear());

describe('StudyHistoryScreen', () => {
  it('lists sessions in the order given (newest first) with cards and % knew', async () => {
    state([
      {
        id: 'new',
        title: 'Family',
        startedAt: '2026-12-08T10:00:00Z',
        cardCount: 12,
        percentKnew: 67,
      },
      {
        id: 'old',
        title: 'Soccer',
        startedAt: '2026-12-01T10:00:00Z',
        cardCount: 1,
        percentKnew: 0,
      },
      {
        id: 'none',
        title: 'Everyone',
        startedAt: '2026-11-30T10:00:00Z',
        cardCount: 0,
        percentKnew: 0,
      },
    ]);
    await render(<StudyHistoryScreen />);
    const rows = screen.getAllByTestId(/^session-/).map((r) => r.props.testID);
    expect(rows).toEqual(['session-new', 'session-old', 'session-none']);
    expect(screen.getByText('67%')).toBeOnTheScreen();
    expect(screen.getByText('12 cards')).toBeOnTheScreen();
    expect(screen.getByText('1 card')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Family, .*, 12 cards · 67% knew$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Everyone, .*, No cards rated$/)).toBeOnTheScreen();
  });

  it('has an empty state that leads to studying', async () => {
    state([]);
    await render(<StudyHistoryScreen />);
    expect(screen.getByText('No sessions yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Start studying' }));
    expect(mockReplace).toHaveBeenCalledWith('/study');
  });

  it('shows a loader and an error with Retry', async () => {
    state(undefined, { isPending: true });
    await render(<StudyHistoryScreen />);
    expect(screen.getByLabelText('Loading study history')).toBeOnTheScreen();
    const refetch = jest.fn();
    state(undefined, { isError: true, refetch });
    await render(<StudyHistoryScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });
});
