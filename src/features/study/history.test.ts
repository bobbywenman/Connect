import {
  formatReviewed,
  formatSessionDate,
  personStudyStats,
  sessionTitle,
  summarizeSession,
  summarizeSessions,
  type PersonResult,
} from './history';

describe('sessionTitle', () => {
  it('uses the saved title, else one from the deck type', () => {
    expect(sessionTitle('network', { type: 'network', title: 'Family' })).toBe('Family');
    expect(sessionTitle('all', {})).toBe('Everyone');
    expect(sessionTitle('recent', null)).toBe('Recently added');
    expect(sessionTitle('tag', { tag: 'Soccer' })).toBe('Soccer');
    expect(sessionTitle('tag', [])).toBe('A group');
    expect(sessionTitle('network', { title: '  ' })).toBe('A network');
    expect(sessionTitle('event', {})).toBe('An event');
    expect(sessionTitle('other', {})).toBe('Study session');
  });
});

describe('summarizeSession', () => {
  it('counts rated cards and the share known, ignoring unknown values', () => {
    expect(
      summarizeSession({
        id: 's1',
        deck_type: 'all',
        deck_params: { title: 'Everyone' },
        started_at: '2026-12-08T10:00:00Z',
        results: [
          { result: 'knew' },
          { result: 'knew' },
          { result: 'sortof' },
          { result: 'didnt' },
          { result: 'bogus' },
        ],
      }),
    ).toEqual({
      id: 's1',
      title: 'Everyone',
      startedAt: '2026-12-08T10:00:00Z',
      cardCount: 4,
      percentKnew: 50,
    });
  });

  it('handles a session with no ratings', () => {
    const s = summarizeSession({
      id: 's',
      deck_type: 'all',
      deck_params: {},
      started_at: 't',
      results: [],
    });
    expect([s.cardCount, s.percentKnew]).toEqual([0, 0]);
  });

  it('lists newest first', () => {
    const row = (id: string, started_at: string) => ({
      id,
      deck_type: 'all',
      deck_params: {},
      started_at,
      results: [],
    });
    expect(
      summarizeSessions([
        row('old', '2026-12-01T10:00:00Z'),
        row('new', '2026-12-08T10:00:00Z'),
        row('mid', '2026-12-05T10:00:00Z'),
      ]).map((s) => s.id),
    ).toEqual(['new', 'mid', 'old']);
  });
});

describe('personStudyStats', () => {
  const r = (result: string, day: number): PersonResult => ({
    result,
    created_at: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`,
  });

  it('is empty for someone never studied', () => {
    expect(personStudyStats([])).toEqual({ lastReviewed: null, recent: [], trend: null });
  });

  it('finds the last review and keeps the latest ratings oldest first', () => {
    const stats = personStudyStats([r('knew', 3), r('didnt', 1), r('sortof', 2)]);
    expect(stats.lastReviewed).toBe('2026-12-03T10:00:00Z');
    expect(stats.recent).toEqual(['didnt', 'sortof', 'knew']);
    expect(stats.trend).toBeNull();
  });

  it('keeps only the last 6 ratings', () => {
    const stats = personStudyStats([1, 2, 3, 4, 5, 6, 7, 8].map((d) => r('knew', d)));
    expect(stats.recent).toHaveLength(6);
  });

  it('calls a trend from the older and newer halves', () => {
    expect(personStudyStats([r('didnt', 1), r('didnt', 2), r('knew', 3), r('knew', 4)]).trend).toBe(
      'improving',
    );
    expect(
      personStudyStats([r('knew', 1), r('knew', 2), r('sortof', 3), r('didnt', 4)]).trend,
    ).toBe('slipping');
    expect(
      personStudyStats([r('knew', 1), r('sortof', 2), r('sortof', 3), r('knew', 4)]).trend,
    ).toBe('steady');
  });
});

describe('dates', () => {
  it('says how long ago a person was reviewed, by calendar day', () => {
    const now = new Date(2026, 11, 8, 9, 0);
    expect(formatReviewed(new Date(2026, 11, 8, 8, 0).toISOString(), now)).toBe('today');
    expect(formatReviewed(new Date(2026, 11, 7, 23, 0).toISOString(), now)).toBe('yesterday');
    expect(formatReviewed(new Date(2026, 11, 5, 12, 0).toISOString(), now)).toBe('3 days ago');
  });

  it('formats a session date, with the year only when it differs', () => {
    const now = new Date(2026, 11, 8);
    expect(formatSessionDate(new Date(2026, 11, 8, 10).toISOString(), now)).toBe('Tue, Dec 8');
    expect(formatSessionDate(new Date(2025, 0, 2, 10).toISOString(), now)).toBe('Thu, Jan 2, 2025');
  });
});
