import type { NetworkPerson } from '@/features/people/listing';
import { buildRelationship, type RelationshipRow } from '@/features/relationships';

import { buildGraph, edgeLabel, graphShape, nodeAccessibilityLabel, type Graph } from './model';

function p(id: string, first: string, last: string | null, extra: Partial<NetworkPerson> = {}) {
  return {
    id,
    first_name: first,
    last_name: last,
    preferred_name: null,
    photo_path: null,
    tags: [],
    job_title: null,
    is_self: false,
    ...extra,
  } satisfies NetworkPerson;
}

const me = p('me', 'Alex', 'Wenman', { is_self: true });
const mom = p('mom', 'Mom', 'Wenman');
const sarah = p('sarah', 'Sarah', 'Wenman');
const jake = p('jake', 'Jake', 'Wenman');
const people = [me, mom, sarah, jake];

function edge(graph: Graph, a: string, b: string) {
  const found = graph.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  if (!found) throw new Error(`no edge ${a}-${b}`);
  return found;
}

describe('buildGraph', () => {
  it('drops archived people and edges touching people not in the list', () => {
    const archived = p('old', 'Old', 'Friend', { archived_at: '2026-01-01T00:00:00Z' });
    const rows: RelationshipRow[] = [
      buildRelationship('mom', 'sarah', 'parent'),
      buildRelationship('sarah', 'old', 'friend'),
      buildRelationship('sarah', 'stranger', 'friend'),
    ];
    const graph = buildGraph([...people, archived], rows, 'me');
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(['jake', 'me', 'mom', 'sarah']);
    expect(graph.edges).toHaveLength(1);
    expect(graph.selfId).toBe('me');
    expect(graph.nodes.find((n) => n.id === 'me')?.isSelf).toBe(true);
  });

  it('merges two rows for the same pair into one edge, whatever their direction', () => {
    const rows = [
      buildRelationship('sarah', 'jake', 'sibling'),
      buildRelationship('jake', 'sarah', 'coworker'),
    ];
    const graph = buildGraph(people, rows, 'me');
    expect(graph.edges).toHaveLength(1);
    const only = edge(graph, 'sarah', 'jake');
    expect(only.rows).toHaveLength(2);
    expect(only.a < only.b).toBe(true);
    expect(only.key).toBe(`${only.a}|${only.b}`);
  });

  it('lists neighbors both ways', () => {
    const graph = buildGraph(people, [buildRelationship('mom', 'sarah', 'parent')], 'me');
    expect([...(graph.adjacency.get('mom') ?? [])]).toEqual(['sarah']);
    expect([...(graph.adjacency.get('sarah') ?? [])]).toEqual(['mom']);
    expect(graph.adjacency.get('jake')?.size ?? 0).toBe(0);
  });
});

describe('edgeLabel', () => {
  it('reads what the connected person is to the centered person', () => {
    const graph = buildGraph(people, [buildRelationship('mom', 'sarah', 'parent')], 'me');
    const e = edge(graph, 'mom', 'sarah');
    // Sarah centered: Sarah's parent is Mom.
    expect(edgeLabel(e, 'sarah', 'mom')).toBe('Parent');
    // Mom centered: Mom's child is Sarah.
    expect(edgeLabel(e, 'mom', 'sarah')).toBe('Child');
  });

  it('joins several relationships between the same two people', () => {
    const rows = [
      buildRelationship('sarah', 'jake', 'sibling'),
      buildRelationship('jake', 'sarah', 'coworker'),
    ];
    const graph = buildGraph(people, rows, 'me');
    expect(edgeLabel(edge(graph, 'sarah', 'jake'), 'sarah', 'jake')).toBe('Sibling · Coworker');
  });

  it('uses the connected side of a custom label and falls back to the catalog label', () => {
    const named = buildRelationship('sarah', 'jake', 'custom', {
      label: 'mentor',
      inverseLabel: 'mentee',
    });
    const graph = buildGraph(people, [named], 'me');
    // Jake centered: what Sarah is to Jake is "mentor".
    expect(edgeLabel(edge(graph, 'sarah', 'jake'), 'jake', 'sarah')).toBe('Mentor');

    const blank: RelationshipRow = { ...named, inverse_custom_label: null };
    const graph2 = buildGraph(people, [blank], 'me');
    const label = edgeLabel(edge(graph2, 'sarah', 'jake'), 'sarah', 'jake');
    expect(label).toBe('Custom');
    expect(label).not.toContain('undefined');
  });
});

describe('nodeAccessibilityLabel', () => {
  const rows = [
    buildRelationship('mom', 'sarah', 'parent'),
    buildRelationship('me', 'sarah', 'sibling'),
  ];
  const graph = buildGraph(people, rows, 'me');
  const node = (id: string) => graph.nodes.find((n) => n.id === id)!;

  it('says what the person is to the centered person', () => {
    expect(nodeAccessibilityLabel(node('mom'), node('sarah'), edge(graph, 'mom', 'sarah'))).toBe(
      "Mom Wenman, Sarah's parent",
    );
  });

  it('uses "your" when You are centered', () => {
    expect(nodeAccessibilityLabel(node('sarah'), node('me'), edge(graph, 'me', 'sarah'))).toBe(
      'Sarah Wenman, your sibling',
    );
  });

  it('is just the name when nothing is centered or they are not connected', () => {
    expect(nodeAccessibilityLabel(node('jake'), null, null)).toBe('Jake Wenman');
    expect(nodeAccessibilityLabel(node('jake'), node('sarah'), null)).toBe('Jake Wenman');
  });

  it('calls the self person "You"', () => {
    expect(nodeAccessibilityLabel(node('me'), null, null)).toBe('You');
  });
});

describe('graphShape', () => {
  it('ignores row order, so a refetch that only reorders rows keeps the layout', () => {
    const rows = [
      buildRelationship('mom', 'sarah', 'parent'),
      buildRelationship('me', 'jake', 'sibling'),
    ];
    const a = buildGraph(people, rows, 'me');
    const b = buildGraph([...people].reverse(), [...rows].reverse(), 'me');
    expect(graphShape(a)).toBe(graphShape(b));
  });

  it('changes when someone is added or a relationship appears', () => {
    const base = buildGraph(people, [], 'me');
    const linked = buildGraph(people, [buildRelationship('mom', 'sarah', 'parent')], 'me');
    expect(graphShape(base)).not.toBe(graphShape(linked));
  });
});
