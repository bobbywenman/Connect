import { renderHook } from '@testing-library/react-native';

import { useSession } from '@/store/session';

import { studyQueue, useStartStudySession } from './hooks';
import { useStudyStore } from './store';

jest.mock('./api', () => ({ getStudyData: jest.fn(), writeOps: jest.fn(async () => {}) }));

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
