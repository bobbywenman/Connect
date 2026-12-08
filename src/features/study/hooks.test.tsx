import { renderHook } from '@testing-library/react-native';

import { useSession } from '@/store/session';

import { studyQueue, useEndStudySession, useRateCard, useStartStudySession } from './hooks';
import { useStudyStore } from './store';

jest.mock('./api', () => ({ getStudyData: jest.fn(), writeOps: jest.fn(async () => {}) }));

beforeEach(() => jest.restoreAllMocks());

describe('useStartStudySession', () => {
  it('puts the deck in the store and queues the study_sessions row', async () => {
    useSession.setState({ userId: 'u1' });
    const enqueue = jest.spyOn(studyQueue, 'enqueue').mockResolvedValue();
    const { result } = await renderHook(() => useStartStudySession());

    const now = new Date('2026-12-08T10:00:00Z');
    const card = {
      id: 'job:a',
      prompt: 'job' as const,
      personId: 'a',
      question: 'q',
      answer: 'a',
      details: [],
    };
    const id = await result.current({
      source: { type: 'network', networkId: 'n1' },
      title: 'Family',
      cards: [card],
      now,
    });

    expect(useStudyStore.getState().active).toEqual({
      id,
      source: { type: 'network', networkId: 'n1' },
      title: 'Family',
      cards: [card],
      startedAt: now.toISOString(),
    });
    expect(enqueue).toHaveBeenCalledWith('u1', [
      {
        kind: 'session',
        row: {
          id,
          deck_type: 'network',
          deck_params: { type: 'network', networkId: 'n1', title: 'Family' },
          started_at: now.toISOString(),
        },
      },
    ]);
  });
});

const cardA = {
  id: 'job:a',
  prompt: 'job' as const,
  personId: 'a',
  question: 'q',
  answer: 'a',
  details: [],
};
const cardB = { ...cardA, id: 'group:b', prompt: 'group' as const, personId: 'b' };

function startSession() {
  useStudyStore.getState().start({
    id: 's1',
    source: { type: 'all' },
    title: 'Everyone',
    cards: [cardA, cardB],
    startedAt: '2026-12-08T10:00:00Z',
  });
}

describe('useRateCard', () => {
  it('rates the current card, moves on and queues a study_results row', async () => {
    useSession.setState({ userId: 'u1' });
    const enqueue = jest.spyOn(studyQueue, 'enqueue').mockResolvedValue();
    startSession();
    const { result } = await renderHook(() => useRateCard());

    result.current(cardA, 'sortof', 1_000, 3_500);

    expect(useStudyStore.getState().index).toBe(1);
    expect(useStudyStore.getState().ratings).toEqual({ 'job:a': 'sortof' });
    expect(enqueue).toHaveBeenCalledWith('u1', [
      {
        kind: 'result',
        row: {
          id: expect.any(String),
          session_id: 's1',
          person_id: 'a',
          prompt_type: 'job',
          result: 'sortof',
          response_time_ms: 2_500,
        },
      },
    ]);
  });

  it('ignores a card that is not the current one (a double tap)', async () => {
    useSession.setState({ userId: 'u1' });
    const enqueue = jest.spyOn(studyQueue, 'enqueue').mockResolvedValue();
    startSession();
    const { result } = await renderHook(() => useRateCard());
    result.current(cardA, 'knew', 0, 10);
    enqueue.mockClear();
    result.current(cardA, 'knew', 0, 20);
    expect(enqueue).not.toHaveBeenCalled();
    expect(useStudyStore.getState().index).toBe(1);
  });
});

describe('useEndStudySession', () => {
  it('queues ended_at once', async () => {
    useSession.setState({ userId: 'u1' });
    const enqueue = jest.spyOn(studyQueue, 'enqueue').mockResolvedValue();
    startSession();
    const { result } = await renderHook(() => useEndStudySession());
    const now = new Date('2026-12-08T10:05:00Z');
    result.current(now);
    result.current(now);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith('u1', [
      { kind: 'end', sessionId: 's1', endedAt: now.toISOString() },
    ]);
    expect(useStudyStore.getState().ended).toBe(true);
  });
});
