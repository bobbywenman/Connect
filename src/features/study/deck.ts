// Study deck generation (KT-22). Pure functions only: no I/O, no clock, no Math.random
// unless injected, so every rule here is unit tested.
import {
  displayName,
  relationToMe,
  sentence,
  type NameLookup,
  type RelationshipRow,
} from '@/features/relationships';
import { fullName } from '@/features/people/listing';

/** What a deck is built from. Persisted as `study_sessions.deck_type` plus `deck_params`. */
export type DeckSource =
  | { type: 'all' }
  | { type: 'network'; networkId: string }
  | { type: 'tag'; tag: string }
  /** Added since `since` (ISO); defaults to the last 30 days. */
  | { type: 'recent'; since?: string }
  | { type: 'event'; eventId: string };

export type DeckType = DeckSource['type'];

export const RECENT_DAYS = 30;
/** Unlock rule (KT-22): at least this many people (not counting You) and one relationship. */
export const MIN_PEOPLE_TO_STUDY = 3;
export const MIN_RELATIONSHIPS_TO_STUDY = 1;

export type PromptType = 'who' | 'relation_to_me' | 'job' | 'group' | 'pair';

/** The person fields deck generation reads. */
export interface StudyPerson {
  id: string;
  first_name: string;
  last_name: string | null;
  preferred_name: string | null;
  photo_path: string | null;
  job_title: string | null;
  company: string | null;
  tags: string[] | null;
  is_self: boolean;
  created_at: string;
  /** Cache-busting version of the photo. */
  updated_at?: string;
  /** Networks the person is explicitly in (empty for You, who is in every network). */
  networkIds: string[];
}

/** Everything the deck builder needs, loaded once. Archived people are already left out. */
export interface StudyData {
  people: StudyPerson[];
  relationships: RelationshipRow[];
  selfId: string | undefined;
}

export interface StudyCard {
  /** Stable within a deck: prompt plus the people it is about. */
  id: string;
  prompt: PromptType;
  /** The person this card is about; its result is stored against them. */
  personId: string;
  /** The second person of a 'pair' card. */
  otherPersonId?: string;
  question: string;
  answer: string;
  /** Extra lines for the back of the card (full name, other facts). */
  details: string[];
}

export interface Deck {
  /** People with at least one card, in deck-builder order (not shuffled). */
  people: StudyPerson[];
  /** People in the source who have nothing to be quizzed on yet. */
  skippedPeople: StudyPerson[];
  /** Shuffled cards. */
  cards: StudyCard[];
}

export interface StudyLockState {
  unlocked: boolean;
  peopleCount: number;
  relationshipCount: number;
}

/** Study unlocks once there are 3 people besides You and at least 1 relationship. */
export function studyLockState(data: StudyData): StudyLockState {
  const peopleCount = data.people.filter((p) => !p.is_self).length;
  const relationshipCount = data.relationships.length;
  return {
    unlocked:
      peopleCount >= MIN_PEOPLE_TO_STUDY && relationshipCount >= MIN_RELATIONSHIPS_TO_STUDY,
    peopleCount,
    relationshipCount,
  };
}

/** A friendly sentence saying what is still missing, or null when study is unlocked. */
export function lockMessage(state: StudyLockState): string | null {
  if (state.unlocked) return null;
  const parts: string[] = [];
  const morePeople = MIN_PEOPLE_TO_STUDY - state.peopleCount;
  if (morePeople > 0) parts.push(`${morePeople} more ${morePeople === 1 ? 'person' : 'people'}`);
  if (state.relationshipCount < MIN_RELATIONSHIPS_TO_STUDY) parts.push('one relationship');
  return `Add ${parts.join(' and ')} to start studying. Flashcards work best when there's something to remember.`;
}

/** The ISO time `days` before `now`. */
export function daysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * The people a source covers, never You. `eventAttendeeIds` is needed for 'event'
 * decks (an unknown event has no people).
 */
export function selectPeople(
  source: DeckSource,
  data: StudyData,
  now: Date,
  eventAttendeeIds: readonly string[] = [],
): StudyPerson[] {
  const others = data.people.filter((p) => !p.is_self);
  switch (source.type) {
    case 'all':
      return others;
    case 'network':
      return others.filter((p) => p.networkIds.includes(source.networkId));
    case 'tag': {
      const wanted = source.tag.trim().toLowerCase();
      return others.filter((p) => (p.tags ?? []).some((t) => t.trim().toLowerCase() === wanted));
    }
    case 'recent': {
      const since = Date.parse(source.since ?? daysAgo(now, RECENT_DAYS));
      return others.filter((p) => Date.parse(p.created_at) >= since);
    }
    case 'event': {
      const ids = new Set(eventAttendeeIds);
      return others.filter((p) => ids.has(p.id));
    }
  }
}

function cleanTags(tags: string[] | null): string[] {
  return (tags ?? []).map((t) => t.trim()).filter(Boolean);
}

function jobLine(person: StudyPerson): string | null {
  const title = person.job_title?.trim();
  if (!title) return null;
  const company = person.company?.trim();
  return company ? `${title} at ${company}` : title;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Every card a person's data supports. Prompts without data are never generated:
 * 'who' needs a photo, 'relation_to_me' a direct relationship to You, 'job' a job title,
 * 'group' a tag. 'pair' cards are made separately (see `buildCards`).
 */
export function cardsForPerson(
  person: StudyPerson,
  relationships: readonly RelationshipRow[],
  selfId: string | undefined,
): StudyCard[] {
  const name = displayName(person);
  const full = fullName(person);
  const job = jobLine(person);
  const tags = cleanTags(person.tags);
  const toMe = selfId
    ? relationships
        .filter(
          (r) =>
            (r.source_person_id === person.id && r.target_person_id === selfId) ||
            (r.target_person_id === person.id && r.source_person_id === selfId),
        )
        .map((r) => relationToMe(r, selfId))
        .filter((label): label is string => label !== null)
        // "Your sister and your coworker"
        .map((label, i) => (i === 0 ? label : lowerFirst(label)))
    : [];

  // Back-of-card facts, minus whatever the card itself answers.
  const facts = (except: PromptType): string[] =>
    [
      except !== 'who' ? full : null,
      except !== 'relation_to_me' && toMe.length > 0 ? joinList(toMe) : null,
      except !== 'job' ? job : null,
      except !== 'group' && tags.length > 0 ? tags.join(', ') : null,
    ].filter((line): line is string => !!line);

  const cards: StudyCard[] = [];
  if (person.photo_path) {
    cards.push({
      id: `who:${person.id}`,
      prompt: 'who',
      personId: person.id,
      question: 'Who is this?',
      answer: full,
      details: facts('who'),
    });
  }
  if (toMe.length > 0) {
    cards.push({
      id: `relation_to_me:${person.id}`,
      prompt: 'relation_to_me',
      personId: person.id,
      question: `How is ${name} related to you?`,
      answer: joinList(toMe),
      details: facts('relation_to_me'),
    });
  }
  if (job) {
    cards.push({
      id: `job:${person.id}`,
      prompt: 'job',
      personId: person.id,
      question: `What does ${name} do?`,
      answer: job,
      details: facts('job'),
    });
  }
  if (tags.length > 0) {
    cards.push({
      id: `group:${person.id}`,
      prompt: 'group',
      personId: person.id,
      question: `Which group is ${name} in?`,
      answer: tags.join(', '),
      details: facts('group'),
    });
  }
  return cards;
}

/**
 * All cards for a set of people, unshuffled: each person's own cards, then one 'pair'
 * card per relationship whose two people are both in the deck (relationships with You
 * are already covered by 'relation_to_me').
 */
export function buildCards(
  people: readonly StudyPerson[],
  relationships: readonly RelationshipRow[],
  selfId: string | undefined,
): StudyCard[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  const names: NameLookup = (id) => byId.get(id);
  const cards = people.flatMap((p) => cardsForPerson(p, relationships, selfId));
  for (const r of relationships) {
    const a = byId.get(r.source_person_id);
    const b = byId.get(r.target_person_id);
    if (!a || !b || a.is_self || b.is_self) continue;
    cards.push({
      id: `pair:${a.id}:${b.id}:${r.type}:${r.custom_label ?? ''}`,
      prompt: 'pair',
      personId: a.id,
      otherPersonId: b.id,
      question: `How are ${displayName(a)} and ${displayName(b)} related?`,
      answer: sentence(r, a.id, names),
      details: [fullName(a), fullName(b)],
    });
  }
  return cards;
}

/** A random number in [0, 1), like Math.random. Injected so tests are repeatable. */
export type Random = () => number;

/** Fisher-Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const held = out[i] as T;
    out[i] = out[j] as T;
    out[j] = held;
  }
  return out;
}

/**
 * Moves cards so the same person never comes up twice in a row when another order
 * allows it (back-to-back cards about one person give the answer away).
 */
export function spreadByPerson(cards: readonly StudyCard[]): StudyCard[] {
  const out = [...cards];
  const personAt = (i: number): string | undefined => out[i]?.personId;
  for (let i = 1; i < out.length; i++) {
    const current = personAt(i);
    const previous = personAt(i - 1);
    if (current !== previous) continue;
    const next = personAt(i + 1);
    let swap = -1;
    for (let j = i + 1; j < out.length; j++) {
      if (personAt(j) !== previous) {
        swap = j;
        break;
      }
    }
    if (swap === -1) {
      // Nothing later fits: look earlier for a card that can move here without a clash.
      for (let j = 0; j < i - 1; j++) {
        const fits =
          personAt(j) !== previous &&
          personAt(j) !== next &&
          current !== personAt(j - 1) &&
          current !== personAt(j + 1);
        if (fits) {
          swap = j;
          break;
        }
      }
    }
    if (swap !== -1) {
      const held = out[i] as StudyCard;
      out[i] = out[swap] as StudyCard;
      out[swap] = held;
    }
  }
  return out;
}

/** Shuffle, then keep the same person from showing twice in a row where possible. */
export function shuffleCards(cards: readonly StudyCard[], random: Random = Math.random): StudyCard[] {
  return spreadByPerson(shuffle(cards, random));
}

/** Builds the deck for a source: the right people, only supported prompts, shuffled. */
export function buildDeck(
  source: DeckSource,
  data: StudyData,
  options: { now: Date; random?: Random; eventAttendeeIds?: readonly string[] },
): Deck {
  const selected = selectPeople(source, data, options.now, options.eventAttendeeIds);
  const cards = buildCards(selected, data.relationships, data.selfId);
  const withCards = new Set(cards.map((c) => c.personId));
  for (const c of cards) if (c.otherPersonId) withCards.add(c.otherPersonId);
  return {
    people: selected.filter((p) => withCards.has(p.id)),
    skippedPeople: selected.filter((p) => !withCards.has(p.id)),
    cards: shuffleCards(cards, options.random),
  };
}
