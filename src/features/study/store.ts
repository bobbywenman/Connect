// The study session in progress (client state, Zustand). Results are written through the
// offline queue (queue.ts); this store only holds what the screens need while studying.
import { create } from 'zustand';

import type { DeckSource, StudyCard } from './deck';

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
  start: (session: ActiveSession) => void;
  clear: () => void;
}

export const useStudyStore = create<StudyState>()((set) => ({
  active: null,
  start: (active) => set({ active }),
  clear: () => set({ active: null }),
}));
