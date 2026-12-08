import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { deviceStorage } from '@/lib/secureStorage';
import { queryKeys } from '@/lib/queryKeys';
import { useSession } from '@/store/session';

import { getPersonStudyResults, getStudyData, listStudyHistory, writeOps } from './api';
import type { DeckSource, StudyCard } from './deck';
import type { Rating } from './queue';
import { createStudyQueue, newId } from './queue';
import { personStudyStats, summarizeSessions } from './history';
import { responseTime } from './session';
import { useStudyStore } from './store';

/** The app-wide study write queue: device storage first, then Supabase. */
export const studyQueue = createStudyQueue({ storage: deviceStorage, write: writeOps });

/** Everyone not archived plus relationships. Always refetched on mount so a deck is current. */
export function useStudyData() {
  return useQuery({
    queryKey: queryKeys.study.data,
    queryFn: getStudyData,
    refetchOnMount: 'always',
  });
}

/** Sends any queued study writes now and whenever the app comes back to the foreground. */
export function useStudySync() {
  const userId = useSession((s) => s.userId);
  useEffect(() => {
    if (!userId) return;
    void studyQueue.flush(userId);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void studyQueue.flush(userId);
    });
    return () => sub.remove();
  }, [userId]);
}

export interface StartSessionInput {
  source: DeckSource;
  title: string;
  cards: StudyCard[];
  now?: Date;
}

/**
 * Starts a session: queues the `study_sessions` row (sent at once when online, later
 * otherwise) and puts the deck in the study store. Returns the new session id.
 */
export function useStartStudySession() {
  const userId = useSession((s) => s.userId);
  const start = useStudyStore((s) => s.start);
  return useCallback(
    async ({ source, title, cards, now = new Date() }: StartSessionInput) => {
      if (!userId) throw new Error('Not signed in');
      const id = newId();
      const startedAt = now.toISOString();
      start({ id, source, title, cards, startedAt });
      await studyQueue.enqueue(userId, [
        {
          kind: 'session',
          row: {
            id,
            deck_type: source.type,
            deck_params: { ...source, title },
            started_at: startedAt,
          },
        },
      ]);
      return id;
    },
    [start, userId],
  );
}

/**
 * Rates a card: queues its `study_results` row (with the time since the card was shown)
 * and moves the session on to the next card.
 */
export function useRateCard() {
  const userId = useSession((s) => s.userId);
  return useCallback(
    (card: StudyCard, rating: Rating, shownAt: number, now: number = Date.now()) => {
      const { active, index, rate } = useStudyStore.getState();
      if (!active || active.cards[index]?.id !== card.id) return;
      rate(card.id, rating);
      if (!userId) return;
      void studyQueue.enqueue(userId, [
        {
          kind: 'result',
          row: {
            id: newId(),
            session_id: active.id,
            person_id: card.personId,
            prompt_type: card.prompt,
            result: rating,
            response_time_ms: responseTime(shownAt, now),
          },
        },
      ]);
    },
    [userId],
  );
}

/** Sets `ended_at` on the current session, once (on finishing the deck or quitting). */
export function useEndStudySession() {
  const userId = useSession((s) => s.userId);
  return useCallback(
    (now: Date = new Date()) => {
      const { active, ended, markEnded } = useStudyStore.getState();
      if (!active || ended) return;
      markEnded();
      if (!userId) return;
      void studyQueue.enqueue(userId, [
        { kind: 'end', sessionId: active.id, endedAt: now.toISOString() },
      ]);
    },
    [userId],
  );
}

/** Past sessions, newest first, summarized (KT-26). Refetched on every visit. */
export function useStudyHistory() {
  return useQuery({
    queryKey: queryKeys.study.history,
    queryFn: listStudyHistory,
    select: summarizeSessions,
    refetchOnMount: 'always',
  });
}

/** When a person was last studied and how their ratings are going (KT-26). */
export function usePersonStudyStats(personId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.study.person(personId ?? ''),
    queryFn: () => getPersonStudyResults(personId as string),
    select: personStudyStats,
    enabled: !!personId,
    refetchOnMount: 'always',
  });
}
