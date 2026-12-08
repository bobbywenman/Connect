import type { AsyncKeyValueStorage } from '@/lib/secureStorage';

import { createStudyQueue, newId, parseQueue, type PendingOp } from './queue';

function memoryStorage(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  const storage: AsyncKeyValueStorage = {
    getItem: async (key) => data[key] ?? null,
    setItem: async (key, value) => {
      data[key] = value;
    },
    removeItem: async (key) => {
      delete data[key];
    },
  };
  return { data, storage };
}

const session: PendingOp = {
  kind: 'session',
  row: { id: 's1', deck_type: 'all', deck_params: {}, started_at: '2026-12-08T10:00:00Z' },
};
const result = (id: string): PendingOp => ({
  kind: 'result',
  row: {
    id,
    session_id: 's1',
    person_id: 'p1',
    prompt_type: 'who',
    result: 'knew',
    response_time_ms: 1200,
  },
});

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('newId', () => {
  it('makes distinct v4-shaped ids', () => {
    const ids = new Set(Array.from({ length: 50 }, newId));
    expect(ids.size).toBe(50);
    for (const id of ids)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('parseQueue', () => {
  it('drops malformed entries and bad JSON', () => {
    expect(parseQueue(null)).toEqual([]);
    expect(parseQueue('nope')).toEqual([]);
    expect(parseQueue('{"kind":"end"}')).toEqual([]);
    expect(
      parseQueue(
        JSON.stringify([session, { kind: 'end' }, { kind: 'end', sessionId: 's1', endedAt: 'x' }]),
      ),
    ).toEqual([session, { kind: 'end', sessionId: 's1', endedAt: 'x' }]);
  });
});

describe('createStudyQueue', () => {
  it('saves on the device first, sends, then clears', async () => {
    const { data, storage } = memoryStorage();
    const write = jest.fn(async () => {
      // While sending, the ops are already on the device.
      expect(parseQueue(data['knowthem.studyQueue.u1'] ?? null)).toEqual([session, result('r1')]);
    });
    const queue = createStudyQueue({ storage, write });

    await queue.enqueue('u1', [session, result('r1')]);
    await queue.flush('u1');

    expect(write).toHaveBeenCalledWith([session, result('r1')]);
    expect(queue.pending('u1')).toBe(0);
    expect(data['knowthem.studyQueue.u1']).toBeUndefined();
  });

  it('keeps everything when sending fails, and sends it on the next flush', async () => {
    const { data, storage } = memoryStorage();
    const write = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined);
    const queue = createStudyQueue({ storage, write });

    await queue.enqueue('u1', [session]);
    await settle();
    expect(queue.pending('u1')).toBe(1);
    expect(parseQueue(data['knowthem.studyQueue.u1'] ?? null)).toEqual([session]);

    await expect(queue.flush('u1')).resolves.toBe(true);
    expect(write).toHaveBeenLastCalledWith([session]);
    expect(queue.pending('u1')).toBe(0);
  });

  it('survives an app restart: a new queue picks up what was stored', async () => {
    const { storage } = memoryStorage({
      'knowthem.studyQueue.u1': JSON.stringify([session, result('r1')]),
    });
    const write = jest.fn(async () => {});
    const queue = createStudyQueue({ storage, write });

    await expect(queue.flush('u1')).resolves.toBe(true);
    expect(write).toHaveBeenCalledWith([session, result('r1')]);
  });

  it('never loses ops queued while a send is running', async () => {
    const { storage } = memoryStorage();
    let release: () => void = () => {};
    const write = jest
      .fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)))
      .mockResolvedValue(undefined);
    const queue = createStudyQueue({ storage, write });

    await queue.enqueue('u1', [session]);
    await queue.enqueue('u1', [result('r1')]);
    release();
    await queue.flush('u1');

    const sent = write.mock.calls.flatMap(([ops]) => ops as PendingOp[]);
    expect(sent).toEqual([session, result('r1')]);
    expect(queue.pending('u1')).toBe(0);
  });

  it('keeps each user separate', async () => {
    const { data, storage } = memoryStorage();
    const write = jest.fn().mockRejectedValue(new Error('offline'));
    const queue = createStudyQueue({ storage, write });

    await queue.enqueue('u1', [session]);
    await settle();
    expect(queue.pending('u2')).toBe(0);
    expect(data['knowthem.studyQueue.u2']).toBeUndefined();
  });
});
