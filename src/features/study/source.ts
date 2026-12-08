// Deck sources as route params and titles (KT-22). Pure, unit tested.
import { RECENT_DAYS, type DeckSource } from './deck';

type RouteParam = string | string[] | undefined;

function first(value: RouteParam): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.trim() ? v : undefined;
}

/**
 * Reads a deck source from `/study/deck` params. Existing links use `networkId`,
 * `eventId` and `deck=recent`; anything else (or nothing) means everyone.
 */
export function parseDeckParams(params: Record<string, RouteParam>): DeckSource {
  const networkId = first(params.networkId);
  if (networkId) return { type: 'network', networkId };
  const eventId = first(params.eventId);
  if (eventId) return { type: 'event', eventId };
  const tag = first(params.tag);
  if (tag) return { type: 'tag', tag };
  if (first(params.deck) === 'recent') {
    const since = first(params.since);
    return since && !Number.isNaN(Date.parse(since))
      ? { type: 'recent', since }
      : { type: 'recent' };
  }
  return { type: 'all' };
}

/** Route params that `parseDeckParams` turns back into the same source. */
export function deckParams(source: DeckSource): Record<string, string> {
  switch (source.type) {
    case 'all':
      return {};
    case 'network':
      return { networkId: source.networkId };
    case 'event':
      return { eventId: source.eventId };
    case 'tag':
      return { tag: source.tag };
    case 'recent':
      return source.since ? { deck: 'recent', since: source.since } : { deck: 'recent' };
  }
}

/** Short title for a deck: "Everyone", the network or event name, "Soccer", "Added recently". */
export function deckTitle(
  source: DeckSource,
  names: { network?: string | null; event?: string | null } = {},
): string {
  switch (source.type) {
    case 'all':
      return 'Everyone';
    case 'network':
      return names.network?.trim() || 'Network';
    case 'event':
      return names.event?.trim() || 'Event';
    case 'tag':
      return source.tag.trim();
    case 'recent':
      return source.since ? 'Added this month' : `Added in the last ${RECENT_DAYS} days`;
  }
}
