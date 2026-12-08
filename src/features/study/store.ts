// The study session in progress (client state, Zustand). Results are written through the
// offline queue (queue.ts); this store only holds what the screens need while studying.
import { create } from 'zustand';

import type { DeckSource, StudyCard } from './deck';
import type { Rating } from './queue';

export interface ActiveSession {
  /** `study_sessions.id`, made on the device. */
  id: string;
  source: DeckSource;
  title: string;
  cards: StudyCard[];
  startedAt: string;
}

interface StudyState {
  active: ActiveSession | null;
  /** The card being shown (0-based). Equal to `cards.length` once every card is rated. */
  index: number;
  /** Rating per card id; one per card. */
  ratings: Record<string, Rating>;
  /** True once the session was ended (completed or quit), so it is ended only once. */
  ended: boolean;
  start: (session: ActiveSession) => void;
  /** Rate the current card and move on. Ignored when the card is not the current one. */
  rate: (cardId: string, rating: Rating) => void;
  markEnded: () => void;
  clear: () => void;
}

export const useStudyStore = create<StudyState>()((set) => ({
  active: null,
  index: 0,
  ratings: {},
  ended: false,
  start: (active) => set({ active, index: 0, ratings: {}, ended: false }),
  rate: (cardId, rating) =>
    set((state) => {
      const current = state.active?.cards[state.index];
      if (!current || current.id !== cardId) return state;
      return { ratings: { ...state.ratings, [cardId]: rating }, index: state.index + 1 };
    }),
  markEnded: () => set({ ended: true }),
  clear: () => set({ active: null, index: 0, ratings: {}, ended: false }),
}));
