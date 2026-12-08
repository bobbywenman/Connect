import { createPerson } from '@/features/people/api';
import { createFakePeople } from '@/test-utils/fakePeople';
import { fakeSupabase } from '@/test-utils/fakeSupabase';

import { listImportedSourceIds } from './api';
import { contactToCandidate } from './contactMapping';

let people: ReturnType<typeof createFakePeople>;
let uninstall: () => void;

beforeEach(() => {
  fakeSupabase.reset();
  people = createFakePeople();
  uninstall = people.install();
});
afterEach(() => uninstall());

describe('listImportedSourceIds', () => {
  it('returns the contact ids of people imported from contacts only', async () => {
    people.seedPerson({ import_source: 'contacts', external_ids: { contacts: 'c1' } });
    people.seedPerson({ import_source: 'contacts', external_ids: {} });
    people.seedPerson({ import_source: 'linkedin', external_ids: { linkedin: 'in-1' } });
    people.seedPerson({ import_source: 'manual', external_ids: {} });

    expect([...(await listImportedSourceIds('contacts'))]).toEqual(['c1']);
    expect([...(await listImportedSourceIds('linkedin'))]).toEqual(['in-1']);
  });

  it('pages past the 1000-row limit', async () => {
    for (let i = 0; i < 1001; i += 1) {
      people.seedPerson({
        import_source: 'contacts',
        external_ids: { contacts: `c${i}` },
        created_at: `2026-11-01T00:00:${String(i).padStart(6, '0')}Z`,
      });
    }

    const ids = await listImportedSourceIds('contacts');

    expect(ids.size).toBe(1001);
    expect(people.calls.filter((c) => c.table === 'persons')).toHaveLength(2);
  });

  it('throws when the query fails', async () => {
    people.failOn('persons', 'select', new Error('offline'));
    await expect(listImportedSourceIds('contacts')).rejects.toThrow('offline');
  });
});

describe('createPerson with a source', () => {
  it('records import_source and external_ids and adds the network', async () => {
    const candidate = contactToCandidate({ id: 'c9', givenName: 'Ann', familyName: 'Adams' })!;

    const person = await createPerson(candidate.fields, ['fam'], candidate.source);

    const row = people.tables.persons!.find((p) => p.id === person.id);
    expect(row).toMatchObject({
      first_name: 'Ann',
      last_name: 'Adams',
      import_source: 'contacts',
      external_ids: { contacts: 'c9' },
    });
    expect(people.tables.network_members).toEqual([
      expect.objectContaining({ person_id: person.id, network_id: 'fam' }),
    ]);
    expect([...(await listImportedSourceIds('contacts'))]).toEqual(['c9']);
  });

  it('leaves the source columns to their defaults for manual people', async () => {
    const candidate = contactToCandidate({ id: 'c9', givenName: 'Ann' })!;
    const person = await createPerson(candidate.fields, []);
    const row = people.tables.persons!.find((p) => p.id === person.id);
    expect(row).not.toHaveProperty('import_source');
    expect(row).not.toHaveProperty('external_ids');
  });
});
