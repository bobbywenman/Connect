import type { NetworkPerson } from '@/features/people/listing';
import { buildRelationship } from '@/features/relationships';

import { buildGraph } from './model';
import { graphReducer, initialGraphState, visibleIds } from './state';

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

const small = buildGraph(
  [p('me', { is_self: true }), p('sarah'), p('mom'), p('leo')],
  [buildRelationship('mom', 'sarah', 'parent'), buildRelationship('sarah', 'leo', 'parent')],
  'me',
);

/** You + 101 people in a chain, so the window is meaningful. */
function large() {
  const people = [p('me', { is_self: true }), ...Array.from({ length: 101 }, (_, i) => p(`p${i}`))];
  const rows = [buildRelationship('me', 'p0', 'friend')];
  for (let i = 0; i < 100; i++) rows.push(buildRelationship(`p${i}`, `p${i + 1}`, 'friend'));
  return buildGraph(people, rows, 'me');
}

describe('graph view state', () => {
  it('starts with everyone shown in a normal network', () => {
    const state = initialGraphState(small);
    expect(state).toEqual({ centeredId: null, large: false, selfId: 'me' });
    expect(visibleIds(state, small)).toBeNull();
  });

  it('starts centered on You in a large network, showing two steps out', () => {
    const graph = large();
    const state = initialGraphState(graph);
    expect(state).toEqual({ centeredId: 'me', large: true, selfId: 'me' });
    expect([...(visibleIds(state, graph) ?? [])].sort()).toEqual(['me', 'p0', 'p1']);
  });

  it('centers on a tapped person and hops to the next one', () => {
    let state = graphReducer(initialGraphState(small), { type: 'tapNode', id: 'sarah' });
    expect(state.centeredId).toBe('sarah');
    state = graphReducer(state, { type: 'tapNode', id: 'mom' });
    expect(state.centeredId).toBe('mom');
  });

  it('returns to everyone on empty space in a normal network', () => {
    const state = graphReducer(
      { centeredId: 'sarah', large: false, selfId: 'me' },
      { type: 'tapEmpty' },
    );
    expect(state.centeredId).toBeNull();
  });

  it('re-centers on You on empty space in a large network', () => {
    const state = graphReducer(
      { centeredId: 'p50', large: true, selfId: 'me' },
      { type: 'tapEmpty' },
    );
    expect(state.centeredId).toBe('me');
  });

  it('centers on the person chosen in Find person', () => {
    const graph = large();
    const state = graphReducer(initialGraphState(graph), { type: 'find', id: 'p50' });
    expect(state.centeredId).toBe('p50');
    expect([...(visibleIds(state, graph) ?? [])].sort()).toEqual(
      ['p48', 'p49', 'p50', 'p51', 'p52'].sort(),
    );
  });

  it('keeps the centered person when data changes and they are still there', () => {
    const state = graphReducer(
      { centeredId: 'sarah', large: false, selfId: 'me' },
      {
        type: 'dataChanged',
        graph: small,
      },
    );
    expect(state.centeredId).toBe('sarah');
  });

  it('starts over when the centered person is gone after a data change', () => {
    const without = buildGraph([p('me', { is_self: true }), p('mom')], [], 'me');
    const state = graphReducer(
      { centeredId: 'sarah', large: false, selfId: 'me' },
      {
        type: 'dataChanged',
        graph: without,
      },
    );
    expect(state).toEqual(initialGraphState(without));
  });
});
