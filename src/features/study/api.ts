// The ONLY place the study feature talks to Supabase.
import type { RelationshipRow } from '@/features/relationships';
import { supabase } from '@/lib/supabase';

import type { StudyData, StudyPerson } from './deck';
import type { PersonResult, SessionHistoryRow } from './history';
import type { PendingOp, StudyResultRow, StudySessionRow } from './queue';

const PERSON_COLUMNS =
  'id, first_name, last_name, preferred_name, photo_path, job_title, company, tags, is_self, created_at, updated_at, network_members(network_id)';
const RELATIONSHIP_COLUMNS =
  'source_person_id, target_person_id, type, inverse_type, custom_label, inverse_custom_label';

/**
 * Everyone who is not archived (You included, with their networks) and every relationship,
 * in two parallel queries. Decks are built from this on the device (see `deck.ts`).
 * Relationships are capped at PostgREST's 1,000 rows per request, as in D-12.
 */
export async function getStudyData(): Promise<StudyData> {
  const [persons, relationships] = await Promise.all([
    supabase.from('persons').select(PERSON_COLUMNS).is('archived_at', null),
    supabase.from('relationships').select(RELATIONSHIP_COLUMNS),
  ]);
  if (persons.error) throw persons.error;
  if (relationships.error) throw relationships.error;

  const people: StudyPerson[] = (persons.data ?? []).map(({ network_members, ...p }) => ({
    ...p,
    networkIds: (network_members ?? []).map((m) => m.network_id),
  }));
  const ids = new Set(people.map((p) => p.id));
  return {
    people,
    selfId: people.find((p) => p.is_self)?.id,
    // Relationships to archived people are left out, like the people themselves.
    relationships: ((relationships.data ?? []) as RelationshipRow[]).filter(
      (r) => ids.has(r.source_person_id) && ids.has(r.target_person_id),
    ),
  };
}

/** Insert sessions by client-made id; a row that already exists is left alone (retries are safe). */
export async function saveSessions(rows: StudySessionRow[]): Promise<void> {
  const { error } = await supabase
    .from('study_sessions')
    .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

/** Insert results by client-made id; duplicates from a retried sync are ignored. */
export async function saveResults(rows: StudyResultRow[]): Promise<void> {
  const { error } = await supabase
    .from('study_results')
    .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

/** Set when a session finished. Only fills an empty ended_at, so a late retry never moves it. */
export async function endSession(sessionId: string, endedAt: string): Promise<void> {
  const { error } = await supabase
    .from('study_sessions')
    .update({ ended_at: endedAt })
    .eq('id', sessionId)
    .is('ended_at', null);
  if (error) throw error;
}

/** Writes queued operations in order, batching consecutive sessions or results. */
export async function writeOps(ops: readonly PendingOp[]): Promise<void> {
  let sessions: StudySessionRow[] = [];
  let results: StudyResultRow[] = [];
  const flushBatches = async () => {
    if (sessions.length > 0) await saveSessions(sessions);
    if (results.length > 0) await saveResults(results);
    sessions = [];
    results = [];
  };
  for (const op of ops) {
    if (op.kind === 'session') {
      if (results.length > 0) await flushBatches();
      sessions.push(op.row);
    } else if (op.kind === 'result') {
      if (sessions.length > 0) await flushBatches();
      results.push(op.row);
    } else {
      await flushBatches();
      await endSession(op.sessionId, op.endedAt);
    }
  }
  await flushBatches();
}

/** How many past sessions the history screen lists. */
export const HISTORY_LIMIT = 100;

/**
 * The latest study sessions with each one's ratings embedded (one query), newest first.
 * Sessions still waiting in the device queue show up once they are sent.
 */
export async function listStudyHistory(): Promise<SessionHistoryRow[]> {
  const { data, error } = await supabase
    .from('study_sessions')
    .select('id, deck_type, deck_params, started_at, results:study_results(result)')
    .order('started_at', { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, results: row.results ?? [] }));
}

/** How many of a person's latest ratings are read for their progress. */
export const PERSON_RESULTS_LIMIT = 50;

/**
 * A person's latest ratings. Each is dated by its session's start, which is when they studied
 * (a result's own `created_at` is when it reached the server, later if it waited offline).
 */
export async function getPersonStudyResults(personId: string): Promise<PersonResult[]> {
  const { data, error } = await supabase
    .from('study_results')
    .select('result, created_at, session:study_sessions(started_at)')
    .eq('person_id', personId)
    .order('created_at', { ascending: false })
    .limit(PERSON_RESULTS_LIMIT);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    result: r.result,
    created_at: r.session?.started_at ?? r.created_at,
  }));
}
