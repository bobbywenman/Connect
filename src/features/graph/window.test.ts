import type { NetworkPerson } from '@/features/people/listing';
import { buildRelationship } from '@/features/relationships';

import { buildGraph } from './model';
import { LARGE_NETWORK_THRESHOLD, WINDOW_HOPS, isLargeNetwork, withinHops } from './window';

function p(id: string, extra: Partial<NetworkPerson> = {}): NetworkPerson {
  return {
    id,
    first_name: id,
    last_name: null,
    preferred_name: null,
    photo_path: null,
    tags: [],
    job_title: null,
    is_self: false,
    ...extra,
  };
}

describe('withinHops', () => {
  // me - a - b - c - d (a chain)
  const chain = buildGraph(
    ['me', 'a', 'b', 'c', 'd'].map((id) => p(id, { is_self: id === 'me' })),
    [
      buildRelationship('me', 'a', 'friend'),
      buildRelationship('a', 'b', 'friend'),
      buildRelationship('b', 'c', 'friend'),
      buildRelationship('c', 'd', 'friend'),
    ],
    'me',
  );

  it('counts the center itself at 0 hops', () => {
    expect([...withinHops(chain, 'b', 0)]).toEqual(['b']);
  });

  it('reaches direct connections at 1 hop and two steps out at 2', () => {
    expect([...withinHops(chain, 'b', 1)].sort()).toEqual(['a', 'b', 'c']);
    expect([...withinHops(chain, 'me', WINDOW_HOPS)].sort()).toEqual(['a', 'b', 'me']);
  });

  it('is empty for an unknown center', () => {
    expect(withinHops(chain, 'nobody', 2).size).toBe(0);
  });
});

describe('isLargeNetwork', () => {
  const people = (count: number) => [
    p('me', { is_self: true }),
    ...Array.from({ length: count }, (_, i) => p(`p${i}`)),
  ];

  it(`is false at ${LARGE_NETWORK_THRESHOLD} people besides You and true above`, () => {
    expect(isLargeNetwork(buildGraph(people(100), [], 'me'))).toBe(false);
    expect(isLargeNetwork(buildGraph(people(101), [], 'me'))).toBe(true);
  });
});
