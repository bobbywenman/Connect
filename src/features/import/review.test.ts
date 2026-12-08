import type { DuplicatePerson } from '@/features/people/duplicates';

import { contactToCandidate } from './contactMapping';
import {
  buildReviewRows,
  candidatesToImport,
  clearSelection,
  countSkipped,
  filterRows,
  selectAll,
  setKey,
  toggleKey,
  type ReviewInput,
} from './review';
import type { ImportCandidate } from './types';

function candidate(
  id: string,
  givenName: string,
  familyName?: string,
  extra: { company?: string } = {},
): ImportCandidate {
  return contactToCandidate({ id, givenName, familyName, ...extra })!;
}

const existing: DuplicatePerson[] = [
  {
    id: 'p1',
    first_name: 'Robert',
    last_name: 'Wenman',
    preferred_name: null,
    networkIds: ['fam'],
  },
];

function input(overrides: Partial<ReviewInput>): ReviewInput {
  return {
    candidates: [],
    existing,
    dismissals: [],
    importedIds: new Set(),
    networkId: 'fam',
    networkNames: new Map([['fam', 'Family']]),
    ...overrides,
  };
}

describe('buildReviewRows', () => {
  it('marks new, already imported and duplicate rows, sorted by last then first name', () => {
    const rows = buildReviewRows(
      input({
        candidates: [
          candidate('c1', 'Zoe', 'Adams'),
          candidate('c2', 'Robert', 'Wenman'),
          candidate('c3', 'Amy', 'Baker'),
          candidate('c4', 'Cher'),
        ],
        importedIds: new Set(['c3']),
      }),
    );

    expect(rows.map((r) => [r.name, r.status])).toEqual([
      ['Zoe Adams', 'new'],
      ['Amy Baker', 'already'],
      ['Cher', 'new'],
      ['Robert Wenman', 'duplicate'],
    ]);
    expect(rows.find((r) => r.status === 'duplicate')?.note).toBe(
      'Robert Wenman is already in Family.',
    );
  });

  it('flags a person listed twice in the same import', () => {
    const rows = buildReviewRows(
      input({ candidates: [candidate('a', 'Sam', 'Lee'), candidate('b', 'Sam', 'Lee')] }),
    );
    expect(rows.map((r) => r.status)).toEqual(['new', 'duplicate']);
    expect(rows[1]?.note).toBe('Appears more than once in this list.');
  });

  it('builds search text from name, company and job', () => {
    const rows = buildReviewRows(
      input({ candidates: [candidate('c', 'José', 'Núñez', { company: 'Acme' })] }),
    );
    expect(filterRows(rows, 'jose')).toHaveLength(1);
    expect(filterRows(rows, 'ACME')).toHaveLength(1);
    expect(filterRows(rows, 'zzz')).toHaveLength(0);
    expect(filterRows(rows, '  ')).toHaveLength(1);
  });
});

describe('selection helpers', () => {
  const rows = buildReviewRows(
    input({
      candidates: [
        candidate('n1', 'Ann', 'Adams'),
        candidate('n2', 'Ben', 'Brown'),
        candidate('d1', 'Robert', 'Wenman'),
        candidate('a1', 'Cal', 'Cole'),
      ],
      importedIds: new Set(['a1']),
    }),
  );

  it('select all picks only plain new rows that are visible', () => {
    expect([...selectAll(new Set(), rows)].sort()).toEqual(['n1', 'n2']);
    expect([...selectAll(new Set(['d1']), filterRows(rows, 'ann'))].sort()).toEqual(['d1', 'n1']);
  });

  it('toggles, sets and clears keys without mutating the input', () => {
    const start = new Set(['n1']);
    expect([...toggleKey(start, 'n1')]).toEqual([]);
    expect([...toggleKey(start, 'n2')].sort()).toEqual(['n1', 'n2']);
    expect([...setKey(start, 'd1', true)].sort()).toEqual(['d1', 'n1']);
    expect([...setKey(start, 'n1', false)]).toEqual([]);
    expect([...start]).toEqual(['n1']);
    expect(clearSelection().size).toBe(0);
  });

  it('imports selected rows, including duplicates set to Import anyway, never already-imported ones', () => {
    const selected = new Set(['n1', 'd1', 'a1']);
    expect(candidatesToImport(rows, selected).map((c) => c.key)).toEqual(['n1', 'd1']);
  });

  it('counts skipped rows: already imported plus duplicates left on Skip', () => {
    expect(countSkipped(rows, new Set(['n1']))).toEqual({ already: 1, duplicates: 1 });
    expect(countSkipped(rows, new Set(['d1']))).toEqual({ already: 1, duplicates: 0 });
  });
});
