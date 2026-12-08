import type { RelationshipRow } from '@/features/relationships';

import {
  buildCards,
  buildDeck,
  cardsForPerson,
  lockMessage,
  selectPeople,
  shuffle,
  spreadByPerson,
  studyLockState,
  type StudyCard,
  type StudyData,
  type StudyPerson,
} from './deck';

const NOW = new Date('2026-12-08T12:00:00Z');

function person(id: string, overrides: Partial<StudyPerson> = {}): StudyPerson {
  return {
    id,
    first_name: id.charAt(0).toUpperCase() + id.slice(1),
    last_name: null,
    preferred_name: null,
    photo_path: null,
    job_title: null,
    company: null,
    tags: [],
    is_self: false,
    created_at: '2026-01-01T00:00:00Z',
    networkIds: [],
    ...overrides,
  };
}

function rel(source: string, target: string, type = 'cousin', inverse = type): RelationshipRow {
  return {
    source_person_id: source,
    target_person_id: target,
    type,
    inverse_type: inverse,
    custom_label: null,
    inverse_custom_label: null,
  } as RelationshipRow;
}

/** A seeded generator, so shuffles are repeatable. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const me = person('me', { first_name: 'Alex', is_self: true });

describe('studyLockState / lockMessage', () => {
  it('is locked until there are 3 people besides You and a relationship', () => {
    const data: StudyData = {
      people: [me, person('ann'), person('ben')],
      relationships: [],
      selfId: 'me',
    };
    const state = studyLockState(data);
    expect(state).toEqual({ unlocked: false, peopleCount: 2, relationshipCount: 0 });
    expect(lockMessage(state)).toBe(
      "Add 1 more person and one relationship to start studying. Flashcards work best when there's something to remember.",
    );
  });

  it('asks only for what is missing', () => {
    expect(lockMessage({ unlocked: false, peopleCount: 3, relationshipCount: 0 })).toMatch(
      /^Add one relationship to start/,
    );
    expect(lockMessage({ unlocked: false, peopleCount: 0, relationshipCount: 2 })).toMatch(
      /^Add 3 more people to start/,
    );
  });

  it('unlocks at 3 people and 1 relationship', () => {
    const data: StudyData = {
      people: [me, person('ann'), person('ben'), person('cat')],
      relationships: [rel('ann', 'ben')],
      selfId: 'me',
    };
    expect(studyLockState(data).unlocked).toBe(true);
    expect(lockMessage(studyLockState(data))).toBeNull();
  });
});

describe('selectPeople', () => {
  const data: StudyData = {
    people: [
      me,
      person('ann', {
        networkIds: ['family'],
        tags: ['Soccer'],
        created_at: '2026-12-01T00:00:00Z',
      }),
      person('ben', {
        networkIds: ['work'],
        tags: ['soccer '],
        created_at: '2026-11-08T11:59:59Z',
      }),
      person('cat', {
        networkIds: ['family', 'work'],
        tags: [],
        created_at: '2026-11-08T12:00:00Z',
      }),
    ],
    relationships: [],
    selfId: 'me',
  };
  const ids = (people: StudyPerson[]) => people.map((p) => p.id);

  it('entire collection: everyone but You', () => {
    expect(ids(selectPeople({ type: 'all' }, data, NOW))).toEqual(['ann', 'ben', 'cat']);
  });

  it('network: only its members, never You', () => {
    expect(ids(selectPeople({ type: 'network', networkId: 'family' }, data, NOW))).toEqual([
      'ann',
      'cat',
    ]);
  });

  it('tag: matches ignoring case and spaces', () => {
    expect(ids(selectPeople({ type: 'tag', tag: 'SOCCER' }, data, NOW))).toEqual(['ann', 'ben']);
  });

  it('recent: the last 30 days, inclusive of the boundary', () => {
    expect(ids(selectPeople({ type: 'recent' }, data, NOW))).toEqual(['ann', 'cat']);
  });

  it('recent: honours an explicit start', () => {
    expect(ids(selectPeople({ type: 'recent', since: '2026-11-30T00:00:00Z' }, data, NOW))).toEqual(
      ['ann'],
    );
  });

  it('event: only attendees, never You', () => {
    expect(
      ids(selectPeople({ type: 'event', eventId: 'e1' }, data, NOW, ['cat', 'me', 'nobody'])),
    ).toEqual(['cat']);
  });
});

describe('cardsForPerson', () => {
  it('generates no prompt without its data', () => {
    expect(cardsForPerson(person('ann'), [], 'me')).toEqual([]);
  });

  it('asks "Who is this?" only with a photo, answered with the full name', () => {
    const [card] = cardsForPerson(
      person('ann', { last_name: 'Lee', preferred_name: 'Annie', photo_path: 'o/ann.jpg' }),
      [],
      'me',
    );
    expect(card).toMatchObject({
      id: 'who:ann',
      prompt: 'who',
      question: 'Who is this?',
      answer: 'Ann Lee (Annie)',
    });
  });

  it('asks how someone is related to you only with a direct relationship to You', () => {
    const ann = person('ann');
    expect(cardsForPerson(ann, [rel('ann', 'ben')], 'me')).toEqual([]);
    const cards = cardsForPerson(
      ann,
      [rel('ann', 'me', 'sibling'), rel('me', 'ann', 'coworker')],
      'me',
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      prompt: 'relation_to_me',
      question: 'How is Ann related to you?',
      answer: 'Your sibling and your coworker',
    });
  });

  it('asks what someone does with a job title, adding the company', () => {
    const [card] = cardsForPerson(
      person('ann', { job_title: 'Nurse', company: 'Regions' }),
      [],
      'me',
    );
    expect(card).toMatchObject({
      prompt: 'job',
      question: 'What does Ann do?',
      answer: 'Nurse at Regions',
    });
  });

  it('asks which group with tags, uses the preferred name, and keeps other facts for the back', () => {
    const [card] = cardsForPerson(
      person('ann', {
        preferred_name: 'Annie',
        tags: ['Soccer', ' ', 'Church'],
        job_title: 'Nurse',
      }),
      [],
      'me',
    ).filter((c) => c.prompt === 'group');
    expect(card).toMatchObject({
      question: 'Which group is Annie in?',
      answer: 'Soccer, Church',
      details: ['Ann (Annie)', 'Nurse'],
    });
  });
});

describe('buildCards', () => {
  it('adds one pair card per relationship inside the deck, never with You', () => {
    const people = [person('ann'), person('ben'), person('cat')];
    const cards = buildCards(
      people,
      [rel('ann', 'ben', 'cousin'), rel('ann', 'me', 'sibling'), rel('cat', 'zed', 'friend')],
      'me',
    );
    const pairs = cards.filter((c) => c.prompt === 'pair');
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      personId: 'ann',
      otherPersonId: 'ben',
      question: 'How are Ann and Ben related?',
      answer: "Ann is Ben's cousin",
    });
  });
});

describe('shuffle', () => {
  it('keeps every item and does not mutate the input', () => {
    const input = Array.from({ length: 20 }, (_, i) => i);
    const out = shuffle(input, seeded(7));
    expect([...out].sort((a, b) => a - b)).toEqual(input);
    expect(out).not.toEqual(input);
    expect(input[0]).toBe(0);
  });
});

describe('spreadByPerson', () => {
  const card = (personId: string, n: number): StudyCard => ({
    id: `${personId}-${n}`,
    prompt: 'job',
    personId,
    question: '',
    answer: '',
    details: [],
  });
  const adjacentRepeats = (cards: StudyCard[]) =>
    cards.filter((c, i) => i > 0 && c.personId === cards[i - 1]?.personId).length;

  it('separates back-to-back cards about one person when possible', () => {
    const out = spreadByPerson([card('a', 1), card('a', 2), card('b', 1), card('b', 2)]);
    expect(adjacentRepeats(out)).toBe(0);
    expect(out).toHaveLength(4);
  });

  it('moves an earlier card when nothing later fits', () => {
    const out = spreadByPerson([card('b', 1), card('c', 1), card('a', 1), card('a', 2)]);
    expect(adjacentRepeats(out)).toBe(0);
  });

  it('leaves unavoidable repeats in place', () => {
    const out = spreadByPerson([card('a', 1), card('a', 2), card('a', 3)]);
    expect(out.map((c) => c.id)).toEqual(['a-1', 'a-2', 'a-3']);
  });
});

describe('buildDeck', () => {
  const data: StudyData = {
    people: [
      me,
      person('ann', { photo_path: 'p/ann.jpg', job_title: 'Nurse', networkIds: ['n'] }),
      person('ben', { tags: ['Soccer'], networkIds: ['n'] }),
      person('cat', { networkIds: ['n'] }),
      person('dan', { networkIds: ['n'] }),
      person('eve', { networkIds: ['other'], photo_path: 'p/eve.jpg' }),
    ],
    relationships: [rel('cat', 'me', 'sibling'), rel('ann', 'ben', 'friend')],
    selfId: 'me',
  };

  it('contains only the source people, skips those with nothing to ask', () => {
    const deck = buildDeck({ type: 'network', networkId: 'n' }, data, {
      now: NOW,
      random: seeded(),
    });
    expect(deck.people.map((p) => p.id)).toEqual(['ann', 'ben', 'cat']);
    expect(deck.skippedPeople.map((p) => p.id)).toEqual(['dan']);
    expect(deck.cards.map((c) => c.id).sort()).toEqual(
      ['group:ben', 'job:ann', 'pair:ann:ben:friend:', 'relation_to_me:cat', 'who:ann'].sort(),
    );
  });

  it('randomizes card order (different seeds, different orders)', () => {
    const many: StudyData = {
      people: [me, ...Array.from({ length: 12 }, (_, i) => person(`p${i}`, { job_title: 'Job' }))],
      relationships: [],
      selfId: 'me',
    };
    const a = buildDeck({ type: 'all' }, many, { now: NOW, random: seeded(1) }).cards;
    const b = buildDeck({ type: 'all' }, many, { now: NOW, random: seeded(99) }).cards;
    expect(a.map((c) => c.id)).not.toEqual(b.map((c) => c.id));
    expect(a.map((c) => c.id)).not.toEqual(
      buildCards(many.people.slice(1), [], 'me').map((c) => c.id),
    );
  });

  it('is empty when the source has nobody', () => {
    const deck = buildDeck({ type: 'tag', tag: 'Nope' }, data, { now: NOW });
    expect(deck).toEqual({ people: [], skippedPeople: [], cards: [] });
  });
});
