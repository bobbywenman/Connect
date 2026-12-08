import { deckParams, deckTitle, parseDeckParams } from './source';
import type { DeckSource } from './deck';

describe('parseDeckParams', () => {
  it('reads the params existing links use', () => {
    expect(parseDeckParams({ networkId: 'n1' })).toEqual({ type: 'network', networkId: 'n1' });
    expect(parseDeckParams({ eventId: 'e1' })).toEqual({ type: 'event', eventId: 'e1' });
    expect(parseDeckParams({ deck: 'recent' })).toEqual({ type: 'recent' });
    expect(parseDeckParams({ tag: ['Soccer', 'x'] })).toEqual({ type: 'tag', tag: 'Soccer' });
  });

  it('keeps a valid since and drops a bad one', () => {
    expect(parseDeckParams({ deck: 'recent', since: '2026-12-01T06:00:00.000Z' })).toEqual({
      type: 'recent',
      since: '2026-12-01T06:00:00.000Z',
    });
    expect(parseDeckParams({ deck: 'recent', since: 'soon' })).toEqual({ type: 'recent' });
  });

  it('falls back to everyone', () => {
    expect(parseDeckParams({})).toEqual({ type: 'all' });
    expect(parseDeckParams({ networkId: ' ', deck: 'other' })).toEqual({ type: 'all' });
  });

  it('round-trips every source', () => {
    const sources: DeckSource[] = [
      { type: 'all' },
      { type: 'network', networkId: 'n1' },
      { type: 'event', eventId: 'e1' },
      { type: 'tag', tag: 'Soccer' },
      { type: 'recent' },
      { type: 'recent', since: '2026-12-01T06:00:00.000Z' },
    ];
    for (const s of sources) expect(parseDeckParams(deckParams(s))).toEqual(s);
  });
});

describe('deckTitle', () => {
  it('names each deck', () => {
    expect(deckTitle({ type: 'all' })).toBe('Everyone');
    expect(deckTitle({ type: 'network', networkId: 'n' }, { network: 'Family' })).toBe('Family');
    expect(deckTitle({ type: 'network', networkId: 'n' })).toBe('Network');
    expect(deckTitle({ type: 'event', eventId: 'e' }, { event: 'Wedding' })).toBe('Wedding');
    expect(deckTitle({ type: 'tag', tag: ' Soccer ' })).toBe('Soccer');
    expect(deckTitle({ type: 'recent' })).toBe('Added in the last 30 days');
    expect(deckTitle({ type: 'recent', since: 'x' })).toBe('Added this month');
  });
});
