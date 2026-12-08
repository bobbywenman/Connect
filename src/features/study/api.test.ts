import { supabase } from '@/lib/supabase';

import {
  endSession,
  getPersonStudyResults,
  getStudyData,
  HISTORY_LIMIT,
  listStudyHistory,
  saveResults,
  saveSessions,
  writeOps,
} from './api';
import type { PendingOp } from './queue';

const from = supabase.from as unknown as jest.Mock;

beforeEach(() => from.mockReset());

describe('getStudyData', () => {
  it('loads non-archived people with networks and relationships among them', async () => {
    const is = jest.fn(async () => ({
      data: [
        { id: 'me', first_name: 'Alex', is_self: true, network_members: [] },
        { id: 'ann', first_name: 'Ann', is_self: false, network_members: [{ network_id: 'n1' }] },
      ],
      error: null,
    }));
    const personsSelect = jest.fn(() => ({ is }));
    const relSelect = jest.fn(async () => ({
      data: [
        {
          source_person_id: 'ann',
          target_person_id: 'me',
          type: 'sibling',
          inverse_type: 'sibling',
        },
        {
          source_person_id: 'ann',
          target_person_id: 'archived',
          type: 'friend',
          inverse_type: 'friend',
        },
      ],
      error: null,
    }));
    from.mockImplementation((table: string) =>
      table === 'persons' ? { select: personsSelect } : { select: relSelect },
    );

    const data = await getStudyData();

    expect(is).toHaveBeenCalledWith('archived_at', null);
    expect(data.selfId).toBe('me');
    expect(data.people.map((p) => [p.id, p.networkIds])).toEqual([
      ['me', []],
      ['ann', ['n1']],
    ]);
    expect(data.relationships).toHaveLength(1);
  });

  it('throws on errors', async () => {
    const failure = new Error('boom');
    from.mockImplementation((table: string) =>
      table === 'persons'
        ? { select: () => ({ is: async () => ({ data: null, error: failure }) }) }
        : { select: async () => ({ data: [], error: null }) },
    );
    await expect(getStudyData()).rejects.toBe(failure);
  });
});

describe('writes', () => {
  it('saveSessions and saveResults insert idempotently by id', async () => {
    const upsert = jest.fn(async () => ({ error: null }));
    from.mockReturnValue({ upsert });

    await saveSessions([{ id: 's1', deck_type: 'all', deck_params: {}, started_at: 't' }]);
    await saveResults([]);

    expect(from).toHaveBeenNthCalledWith(1, 'study_sessions');
    expect(from).toHaveBeenNthCalledWith(2, 'study_results');
    expect(upsert).toHaveBeenCalledWith(expect.any(Array), {
      onConflict: 'id',
      ignoreDuplicates: true,
    });
  });

  it('endSession only fills an empty ended_at', async () => {
    const is = jest.fn(async () => ({ error: null }));
    const eq = jest.fn(() => ({ is }));
    const update = jest.fn(() => ({ eq }));
    from.mockReturnValue({ update });

    await endSession('s1', '2026-12-08T10:05:00Z');

    expect(update).toHaveBeenCalledWith({ ended_at: '2026-12-08T10:05:00Z' });
    expect(eq).toHaveBeenCalledWith('id', 's1');
    expect(is).toHaveBeenCalledWith('ended_at', null);
  });

  it('writeOps batches consecutive ops of a kind, in order', async () => {
    const calls: string[] = [];
    const upsert = jest.fn(async (rows: unknown[]) => {
      calls.push(`upsert:${rows.length}`);
      return { error: null };
    });
    const update = jest.fn(() => ({
      eq: () => ({
        is: async () => {
          calls.push('end');
          return { error: null };
        },
      }),
    }));
    from.mockImplementation((table: string) => {
      calls.push(table);
      return { upsert, update };
    });
    const result = (id: string): PendingOp => ({
      kind: 'result',
      row: {
        id,
        session_id: 's1',
        person_id: 'p',
        prompt_type: 'job',
        result: 'knew',
        response_time_ms: 5,
      },
    });

    await writeOps([
      { kind: 'session', row: { id: 's1', deck_type: 'all', deck_params: {}, started_at: 't' } },
      result('r1'),
      result('r2'),
      { kind: 'end', sessionId: 's1', endedAt: 't2' },
    ]);

    expect(calls).toEqual([
      'study_sessions',
      'upsert:1',
      'study_results',
      'upsert:2',
      'study_sessions',
      'end',
    ]);
  });

  it('stops at the first failure', async () => {
    const failure = new Error('offline');
    from.mockReturnValue({ upsert: async () => ({ error: failure }) });
    await expect(
      writeOps([
        { kind: 'session', row: { id: 's1', deck_type: 'all', deck_params: {}, started_at: 't' } },
      ]),
    ).rejects.toBe(failure);
  });
});

describe('listStudyHistory', () => {
  it('reads the latest sessions with their ratings, newest first', async () => {
    const limit = jest.fn(async () => ({
      data: [{ id: 's1', deck_type: 'all', deck_params: {}, started_at: 't', results: null }],
      error: null,
    }));
    const order = jest.fn(() => ({ limit }));
    const select = jest.fn(() => ({ order }));
    from.mockReturnValue({ select });

    const rows = await listStudyHistory();

    expect(from).toHaveBeenCalledWith('study_sessions');
    expect(select).toHaveBeenCalledWith(
      'id, deck_type, deck_params, started_at, results:study_results(result)',
    );
    expect(order).toHaveBeenCalledWith('started_at', { ascending: false });
    expect(limit).toHaveBeenCalledWith(HISTORY_LIMIT);
    expect(rows).toEqual([
      { id: 's1', deck_type: 'all', deck_params: {}, started_at: 't', results: [] },
    ]);
  });

  it('throws on errors', async () => {
    const failure = new Error('boom');
    from.mockReturnValue({
      select: () => ({ order: () => ({ limit: async () => ({ data: null, error: failure }) }) }),
    });
    await expect(listStudyHistory()).rejects.toBe(failure);
  });
});

describe('getPersonStudyResults', () => {
  it("dates each rating by its session's start", async () => {
    const limit = jest.fn(async () => ({
      data: [
        { result: 'knew', created_at: 'late', session: { started_at: 'studied' } },
        { result: 'didnt', created_at: 'own', session: null },
      ],
      error: null,
    }));
    const order = jest.fn(() => ({ limit }));
    const eq = jest.fn(() => ({ order }));
    from.mockReturnValue({ select: jest.fn(() => ({ eq })) });

    const results = await getPersonStudyResults('ann');

    expect(from).toHaveBeenCalledWith('study_results');
    expect(eq).toHaveBeenCalledWith('person_id', 'ann');
    expect(results).toEqual([
      { result: 'knew', created_at: 'studied' },
      { result: 'didnt', created_at: 'own' },
    ]);
  });
});
