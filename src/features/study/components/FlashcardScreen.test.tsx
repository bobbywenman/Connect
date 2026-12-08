import { fireEvent, render, screen } from '@testing-library/react-native';

import { usePhotoUrls } from '@/features/people/photoHooks';

import type { StudyCard, StudyData, StudyPerson } from '../deck';
import { useEndStudySession, useRateCard, useStudyData, useStudySync } from '../hooks';
import { useStudyStore } from '../store';
import { FlashcardScreen } from './FlashcardScreen';

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, canGoBack: () => true }),
}));
jest.mock('../hooks', () => ({
  useStudyData: jest.fn(),
  useStudySync: jest.fn(),
  useRateCard: jest.fn(),
  useEndStudySession: jest.fn(),
}));
jest.mock('@/features/people/photoHooks');

const person = (id: string): StudyPerson => ({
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
});

const cards: StudyCard[] = [
  {
    id: 'job:Ann',
    prompt: 'job',
    personId: 'Ann',
    question: 'What does Ann do?',
    answer: 'Nurse at Regions',
    details: ['Soccer'],
  },
  {
    id: 'group:Ben',
    prompt: 'group',
    personId: 'Ben',
    question: 'Which group is Ben in?',
    answer: 'Book club',
    details: [],
  },
];

const data: StudyData = {
  people: [person('Ann'), person('Ben')],
  relationships: [],
  selfId: undefined,
};

// The real store, so rating moves through the deck the way the app does.
const mockRate = jest.fn((card: StudyCard, rating: 'knew' | 'sortof' | 'didnt') => {
  useStudyStore.getState().rate(card.id, rating);
});
const mockEnd = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useStudyStore.getState().clear();
  jest.mocked(useStudyData).mockReturnValue({ data } as unknown as ReturnType<typeof useStudyData>);
  jest.mocked(useStudySync).mockReturnValue(undefined);
  jest.mocked(useRateCard).mockReturnValue(mockRate);
  jest.mocked(useEndStudySession).mockReturnValue(mockEnd);
  jest
    .mocked(usePhotoUrls)
    .mockReturnValue({ data: {} } as unknown as ReturnType<typeof usePhotoUrls>);
});

function startSession() {
  useStudyStore.getState().start({
    id: 's1',
    source: { type: 'all' },
    title: 'Everyone',
    cards,
    startedAt: '2026-12-08T10:00:00Z',
  });
}

describe('FlashcardScreen', () => {
  it('sends people without a session back to choose a deck', async () => {
    await render(<FlashcardScreen />);
    expect(screen.getByText('No study session')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a deck' }));
    expect(mockReplace).toHaveBeenCalledWith('/study');
  });

  it('shows the question, then the answer and ratings after Reveal', async () => {
    startSession();
    await render(<FlashcardScreen />);
    expect(screen.getByText('Card 1 of 2')).toBeOnTheScreen();
    expect(screen.getByText('What does Ann do?')).toBeOnTheScreen();
    expect(screen.queryByText('Nurse at Regions')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Knew it' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
    expect(screen.getByText('Nurse at Regions')).toBeOnTheScreen();
    expect(screen.getByText('Soccer')).toBeOnTheScreen();
    for (const label of ['Knew it', 'Sort of', "Didn't know"]) {
      expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
    }
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
  });

  it('flips when the card itself is tapped', async () => {
    startSession();
    await render(<FlashcardScreen />);
    await fireEvent.press(screen.getByTestId('flashcard'));
    expect(screen.getByText('Nurse at Regions')).toBeOnTheScreen();
  });

  it('rates, moves to the next card face up, and finishes on the last card', async () => {
    startSession();
    await render(<FlashcardScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Sort of' }));
    expect(mockRate).toHaveBeenCalledWith(cards[0], 'sortof', expect.any(Number));
    expect(screen.getByText('Card 2 of 2')).toBeOnTheScreen();
    expect(screen.getByText('Which group is Ben in?')).toBeOnTheScreen();
    expect(screen.queryByText('Book club')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Knew it' }));
    expect(mockEnd).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/study/complete');
  });

  it('asks before quitting, then ends the session and goes back', async () => {
    startSession();
    await render(<FlashcardScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Quit studying' }));
    expect(screen.getByText('Your answers so far are saved.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep going' }));
    expect(mockEnd).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Quit studying' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Quit' }));
    expect(mockEnd).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalled();
  });
});
