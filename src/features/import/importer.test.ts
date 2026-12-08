import type { Person } from '@/features/people/api';

import { contactToCandidate } from './contactMapping';
import { importCandidates, type ImportProgress } from './importer';
import type { ImportCandidate } from './types';

const candidate = (
  id: string,
  givenName: string,
  birthdayWithoutYear = false,
): ImportCandidate => ({
  ...contactToCandidate({ id, givenName })!,
  birthdayWithoutYear,
});

const personFor = (id: string) => ({ id }) as Person;

describe('importCandidates', () => {
  it('creates each person in the target network with their source', async () => {
    const create = jest.fn(async (_fields, _networks, source) =>
      personFor(source.externalIds.contacts),
    );

    const result = await importCandidates([candidate('a', 'Ann'), candidate('b', 'Ben', true)], {
      networkId: 'fam',
      create,
    });

    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ firstName: 'Ann' }),
      ['fam'],
      { importSource: 'contacts', externalIds: { contacts: 'a' } },
    );
    expect(result).toEqual({ imported: 2, failed: [], photosFailed: 0, birthdaysWithoutYear: 1 });
  });

  it('keeps going when one person fails, and reports the reason', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(personFor('a'))
      .mockRejectedValueOnce({ message: 'value too long' })
      .mockRejectedValueOnce('boom')
      .mockResolvedValueOnce(personFor('d'));
    const progress: ImportProgress[] = [];

    const result = await importCandidates(
      ['Ann', 'Ben', 'Cal', 'Dee'].map((n, i) => candidate(String(i), n)),
      { networkId: 'fam', create, batchSize: 2, onProgress: (p) => progress.push(p) },
    );

    expect(result.imported).toBe(2);
    expect(result.failed).toEqual([
      { name: 'Ben', reason: 'value too long' },
      { name: 'Cal', reason: 'Unknown error' },
    ]);
    expect(progress.map((p) => p.done)).toEqual([0, 1, 2, 3, 4]);
    expect(progress.every((p) => p.total === 4)).toBe(true);
  });

  it('counts photo failures but keeps the person', async () => {
    const create = jest.fn(async () => personFor('x'));
    const attachPhoto = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no photo'));

    const result = await importCandidates([candidate('a', 'Ann'), candidate('b', 'Ben')], {
      networkId: 'fam',
      create,
      attachPhoto,
    });

    expect(attachPhoto).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ imported: 2, photosFailed: 1, failed: [] });
  });

  it('does nothing for an empty list', async () => {
    const create = jest.fn();
    const result = await importCandidates([], { networkId: 'fam', create });
    expect(create).not.toHaveBeenCalled();
    expect(result.imported).toBe(0);
  });
});
