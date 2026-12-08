// Pure helpers for study history (KT-26): session summaries and a person's progress. Unit tested.
import { formatRelativeDay, todayIso } from '@/features/events/dates';
import type { Json } from '@/types/database';

import type { Rating } from './queue';
import { countRatings, percentKnew } from './session';

export interface SessionHistoryRow {
  id: string;
  deck_type: string;
  deck_params: Json;
  started_at: string;
  results: { result: string }[];
}

export interface SessionSummary {
  id: string;
  title: string;
  startedAt: string;
  cardCount: number;
  percentKnew: number;
}

export interface PersonResult {
  result: string;
  created_at: string;
}

export type Trend = 'improving' | 'steady' | 'slipping';

export interface PersonStudyStats {
  /** Latest `created_at` among the person's results; null when never studied. */
  lastReviewed: string | null;
  /** Up to `RECENT_RESULTS` ratings, oldest first. */
  recent: Rating[];
  /** Null until there are enough ratings to compare. */
  trend: Trend | null;
}

/** How many of a person's latest ratings the trend looks at. */
export const RECENT_RESULTS = 6;
/** Fewest ratings before a trend is shown. */
export const MIN_RESULTS_FOR_TREND = 4;

const SCORE: Record<Rating, number> = { knew: 2, sortof: 1, didnt: 0 };

export function isRating(value: string): value is Rating {
  return value === 'knew' || value === 'sortof' || value === 'didnt';
}

function ratingsOf(results: readonly { result: string }[]): Record<string, Rating> {
  const out: Record<string, Rating> = {};
  results.forEach((r, i) => {
    if (isRating(r.result)) out[i] = r.result;
  });
  return out;
}

/** The deck's name: the title saved with the session, else one from its type. */
export function sessionTitle(deckType: string, params: Json): string {
  const p = params && typeof params === 'object' && !Array.isArray(params) ? params : {};
  const saved = typeof p.title === 'string' ? p.title.trim() : '';
  if (saved) return saved;
  switch (deckType) {
    case 'all':
      return 'Everyone';
    case 'recent':
      return 'Recently added';
    case 'tag':
      return typeof p.tag === 'string' && p.tag.trim() ? p.tag.trim() : 'A group';
    case 'network':
      return 'A network';
    case 'event':
      return 'An event';
    default:
      return 'Study session';
  }
}

/** One row of the history list. Sessions with no ratings count as 0 cards and 0%. */
export function summarizeSession(row: SessionHistoryRow): SessionSummary {
  const counts = countRatings(ratingsOf(row.results));
  return {
    id: row.id,
    title: sessionTitle(row.deck_type, row.deck_params),
    startedAt: row.started_at,
    cardCount: counts.knew + counts.sortof + counts.didnt,
    percentKnew: percentKnew(counts),
  };
}

/** Newest first, whatever order the rows came in. */
export function summarizeSessions(rows: readonly SessionHistoryRow[]): SessionSummary[] {
  return [...rows].sort((a, b) => b.started_at.localeCompare(a.started_at)).map(summarizeSession);
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * A person's study progress from their results (any order): when they were last reviewed,
 * their latest ratings, and whether the newer half of those is better or worse than the older
 * half (Knew it 2, Sort of 1, Didn't know 0; a difference of half a point or more counts).
 */
export function personStudyStats(results: readonly PersonResult[]): PersonStudyStats {
  const valid = results
    .filter((r): r is PersonResult & { result: Rating } => isRating(r.result))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const last = valid[valid.length - 1];
  const recent = valid.slice(-RECENT_RESULTS).map((r) => r.result);
  let trend: Trend | null = null;
  if (recent.length >= MIN_RESULTS_FOR_TREND) {
    const half = Math.floor(recent.length / 2);
    const older = mean(recent.slice(0, half).map((r) => SCORE[r]));
    const newer = mean(recent.slice(recent.length - half).map((r) => SCORE[r]));
    const diff = newer - older;
    trend = diff >= 0.5 ? 'improving' : diff <= -0.5 ? 'slipping' : 'steady';
  }
  return { lastReviewed: last?.created_at ?? null, recent, trend };
}

/** "today", "yesterday", "3 days ago" for a timestamp, by the local calendar day. */
export function formatReviewed(timestamp: string, now: Date = new Date()): string {
  return formatRelativeDay(todayIso(new Date(timestamp)), todayIso(now));
}

/** "Mon, Dec 8" for a session's start, with the year when it is not this year. */
export function formatSessionDate(timestamp: string, now: Date = new Date()): string {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export const TREND_LABELS: Record<Trend, string> = {
  improving: 'Getting better',
  steady: 'Holding steady',
  slipping: 'Slipping',
};
