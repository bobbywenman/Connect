// Pure helpers for a study session in progress (KT-23/24). Unit tested.
import type { StudyCard } from './deck';
import type { Rating } from './queue';

export const RATINGS: readonly Rating[] = ['knew', 'sortof', 'didnt'];

export const RATING_LABELS: Record<Rating, string> = {
  knew: 'Knew it',
  sortof: 'Sort of',
  didnt: "Didn't know",
};

/** "Card 3 of 12" for a 0-based index, clamped to the deck. */
export function progressLabel(index: number, total: number): string {
  const shown = Math.min(Math.max(index + 1, 1), Math.max(total, 1));
  return `Card ${shown} of ${total}`;
}

/** Milliseconds from showing a card to rating it, never negative, whole numbers. */
export function responseTime(shownAt: number, ratedAt: number): number {
  return Math.max(0, Math.round(ratedAt - shownAt));
}

export type RatingCounts = Record<Rating, number>;

/** How many cards got each rating. */
export function countRatings(ratings: Readonly<Record<string, Rating>>): RatingCounts {
  const counts: RatingCounts = { knew: 0, sortof: 0, didnt: 0 };
  for (const rating of Object.values(ratings)) counts[rating] += 1;
  return counts;
}

/** The cards rated "Sort of" or "Didn't know", in their original order (KT-24 "Study again"). */
export function lowConfidenceCards(
  cards: readonly StudyCard[],
  ratings: Readonly<Record<string, Rating>>,
): StudyCard[] {
  return cards.filter((c) => ratings[c.id] === 'sortof' || ratings[c.id] === 'didnt');
}

/** Share of rated cards marked "Knew it", 0-100, rounded; 0 when nothing was rated. */
export function percentKnew(counts: RatingCounts): number {
  const total = counts.knew + counts.sortof + counts.didnt;
  return total === 0 ? 0 : Math.round((counts.knew / total) * 100);
}
