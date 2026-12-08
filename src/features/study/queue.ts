// Offline-safe writes for study sessions (KT-22/23). Every session and result gets its id on
// the device and is queued in device storage before anything is sent, so a dropped
// connection, a crash or a killed app never loses a session: the queue is retried later and
// the writes are idempotent (see `writeOps` in api.ts).
import type { AsyncKeyValueStorage } from '@/lib/secureStorage';
import type { Json } from '@/types/database';

import type { PromptType } from './deck';

export type Rating = 'knew' | 'sortof' | 'didnt';

export interface StudySessionRow {
  id: string;
  deck_type: string;
  deck_params: NonNullable<Json>;
  started_at: string;
}

export interface StudyResultRow {
  id: string;
  session_id: string;
  person_id: string;
  prompt_type: PromptType;
  result: Rating;
  response_time_ms: number;
}

export type PendingOp =
  | { kind: 'session'; row: StudySessionRow }
  | { kind: 'result'; row: StudyResultRow }
  | { kind: 'end'; sessionId: string; endedAt: string };

/** A random v4 UUID. Uses the platform's crypto when present, otherwise Math.random (ids only need to be unique per owner). */
export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const storageKey = (userId: string) => `knowthem.studyQueue.${userId}`;

function isOp(value: unknown): value is PendingOp {
  if (!value || typeof value !== 'object') return false;
  const op = value as { kind?: unknown; row?: unknown; sessionId?: unknown; endedAt?: unknown };
  if (op.kind === 'session' || op.kind === 'result') return !!op.row && typeof op.row === 'object';
  return op.kind === 'end' && typeof op.sessionId === 'string' && typeof op.endedAt === 'string';
}

/** Reads a stored queue defensively: anything malformed is dropped. */
export function parseQueue(raw: string | null): PendingOp[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isOp) : [];
  } catch {
    return [];
  }
}

export interface StudyQueue {
  /** Adds operations for this user, saves them on the device, then tries to send everything. */
  enqueue: (userId: string, ops: PendingOp[]) => Promise<void>;
  /** Sends whatever is queued for this user. Resolves true when the queue is empty afterwards. */
  flush: (userId: string) => Promise<boolean>;
  /** How many operations are waiting for this user (after `flush` or `enqueue` loaded them). */
  pending: (userId: string) => number;
}

export function createStudyQueue(deps: {
  storage: AsyncKeyValueStorage;
  write: (ops: readonly PendingOp[]) => Promise<void>;
}): StudyQueue {
  const queues = new Map<string, PendingOp[]>();
  const loading = new Map<string, Promise<PendingOp[]>>();
  const flushing = new Map<string, Promise<boolean>>();

  const load = (userId: string): Promise<PendingOp[]> => {
    const loaded = queues.get(userId);
    if (loaded) return Promise.resolve(loaded);
    let pending = loading.get(userId);
    if (!pending) {
      pending = deps.storage
        .getItem(storageKey(userId))
        .catch(() => null)
        .then((raw) => {
          const ops = queues.get(userId) ?? parseQueue(raw);
          queues.set(userId, ops);
          loading.delete(userId);
          return ops;
        });
      loading.set(userId, pending);
    }
    return pending;
  };

  const save = async (userId: string) => {
    const ops = queues.get(userId) ?? [];
    try {
      if (ops.length > 0) await deps.storage.setItem(storageKey(userId), JSON.stringify(ops));
      else await deps.storage.removeItem(storageKey(userId));
    } catch {
      // Storage failing is not fatal: the in-memory queue still syncs while the app runs.
    }
  };

  const flush = (userId: string): Promise<boolean> => {
    const running = flushing.get(userId);
    if (running) {
      // Something may have been queued after the running flush took its snapshot.
      return running.then(() => flush(userId));
    }
    const run = (async () => {
      const ops = await load(userId);
      if (ops.length === 0) return true;
      const batch = ops.slice();
      try {
        await deps.write(batch);
      } catch {
        return false;
      }
      queues.set(userId, (queues.get(userId) ?? []).slice(batch.length));
      await save(userId);
      return (queues.get(userId) ?? []).length === 0;
    })().finally(() => flushing.delete(userId));
    flushing.set(userId, run);
    return run;
  };

  return {
    async enqueue(userId, ops) {
      await load(userId);
      // Read again after the await: another enqueue may have added to the queue meanwhile.
      queues.set(userId, [...(queues.get(userId) ?? []), ...ops]);
      await save(userId);
      void flush(userId);
    },
    flush,
    pending: (userId) => queues.get(userId)?.length ?? 0,
  };
}
