import type { NetworkPerson } from '@/features/people/listing';
import { buildRelationship, type RelationshipRow } from '@/features/relationships';

import {
  MAX_SCALE,
  MIN_SCALE,
  bounds,
  computeLayout,
  computeLayoutChunked,
  edgeBounds,
  fitTransform,
  type Positions,
} from './layout';
import { buildGraph } from './model';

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

/** You + a 10-person family where everyone is related to their neighbor, plus 2 loners. */
function fixture() {
  const people = [p('me', { is_self: true }), ...Array.from({ length: 10 }, (_, i) => p(`p${i}`))];
  const rows: RelationshipRow[] = [buildRelationship('me', 'p0', 'sibling')];
  for (let i = 0; i < 9; i++) rows.push(buildRelationship(`p${i}`, `p${i + 1}`, 'friend'));
  people.push(p('loner1'), p('loner2'));
  return buildGraph(people, rows, 'me');
}

// d3-force schedules one internal timer tick when a simulation is created (we stop it
// immediately); let it drain so it doesn't fire after Jest tears the environment down.
afterAll(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

function at(positions: Positions, id: string) {
  const point = positions.get(id);
  if (!point) throw new Error(`no position for ${id}`);
  return point;
}

describe('computeLayout', () => {
  it('gives identical positions for the same seed', () => {
    const graph = fixture();
    expect([...computeLayout(graph, { seed: 7 })]).toEqual([...computeLayout(graph, { seed: 7 })]);
  });

  it('gives every node finite coordinates, including a lone self node and an empty graph', () => {
    const lone = buildGraph([p('me', { is_self: true })], [], 'me');
    const positions = computeLayout(lone);
    expect(at(positions, 'me')).toEqual({ x: 0, y: 0 });
    expect(computeLayout(buildGraph([], [], undefined)).size).toBe(0);
    for (const point of computeLayout(fixture()).values()) {
      expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
    }
  });

  it('places people with no relationships outside the connected cluster', () => {
    const graph = fixture();
    const positions = computeLayout(graph);
    const connected = graph.nodes.filter((n) => !n.id.startsWith('loner'));
    const cx = connected.reduce((s, n) => s + at(positions, n.id).x, 0) / connected.length;
    const cy = connected.reduce((s, n) => s + at(positions, n.id).y, 0) / connected.length;
    const centroid = { x: cx, y: cy };
    const farthest = Math.max(...connected.map((n) => dist(at(positions, n.id), centroid)));
    expect(dist(at(positions, 'loner1'), centroid)).toBeGreaterThanOrEqual(farthest);
    expect(dist(at(positions, 'loner2'), centroid)).toBeGreaterThanOrEqual(farthest);
  });

  it('keeps related people closer together than unrelated ones', () => {
    const graph = fixture();
    const positions = computeLayout(graph);
    const related = new Set(graph.edges.map((e) => e.key));
    const ids = graph.nodes.map((n) => n.id).filter((id) => !id.startsWith('loner'));
    let edgeSum = 0;
    let edgeCount = 0;
    let otherSum = 0;
    let otherCount = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = ids[i]! < ids[j]! ? [ids[i]!, ids[j]!] : [ids[j]!, ids[i]!];
        const d = dist(at(positions, a), at(positions, b));
        if (related.has(`${a}|${b}`)) {
          edgeSum += d;
          edgeCount++;
        } else {
          otherSum += d;
          otherCount++;
        }
      }
    }
    expect(edgeSum / edgeCount).toBeLessThan(otherSum / otherCount);
  });

  it('lays out 100 people and 150 relationships in under 1.5 seconds', () => {
    const people = [
      p('me', { is_self: true }),
      ...Array.from({ length: 99 }, (_, i) => p(`p${i}`)),
    ];
    const rows: RelationshipRow[] = [];
    for (let i = 0; i < 150; i++) {
      const a = `p${i % 99}`;
      const b = `p${(i * 7 + 3) % 99}`;
      if (a !== b) rows.push(buildRelationship(a, b, 'friend'));
    }
    const graph = buildGraph(people, rows, 'me');
    const started = Date.now();
    computeLayout(graph);
    expect(Date.now() - started).toBeLessThan(1500);
  });
});

describe('computeLayout ordering', () => {
  it('gives the same positions whatever order the rows arrive in', () => {
    const graph = fixture();
    const shuffled = {
      ...graph,
      nodes: [...graph.nodes].reverse(),
      edges: [...graph.edges].reverse(),
    };
    expect(new Map([...computeLayout(shuffled)].sort())).toEqual(
      new Map([...computeLayout(graph)].sort()),
    );
  });
});

describe('edgeBounds', () => {
  it('covers only the ends of the given lines', () => {
    const positions = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 100, y: 50 }],
      ['far', { x: 5000, y: 5000 }],
    ]);
    expect(edgeBounds([{ a: 'a', b: 'b' }], positions)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 100,
      maxY: 50,
    });
    expect(edgeBounds([], positions)).toBeNull();
  });
});

describe('computeLayoutChunked', () => {
  it('matches computeLayout for the same seed', async () => {
    const graph = fixture();
    const chunked = await computeLayoutChunked(graph, { seed: 3, ticksPerFrame: 25 });
    expect([...chunked]).toEqual([...computeLayout(graph, { seed: 3 })]);
  });
});

describe('fitTransform', () => {
  const viewport = { width: 400, height: 600 };

  it('centers a single point at the largest zoom', () => {
    const t = fitTransform(bounds(new Map([['a', { x: 10, y: 20 }]])), viewport, 40);
    expect(t.scale).toBe(MAX_SCALE);
    expect(10 * t.scale + t.tx).toBeCloseTo(200);
    expect(20 * t.scale + t.ty).toBeCloseTo(300);
  });

  it('clamps very large bounds to the smallest zoom', () => {
    const huge = new Map([
      ['a', { x: -10000, y: -10000 }],
      ['b', { x: 10000, y: 10000 }],
    ]);
    expect(fitTransform(bounds(huge), viewport, 40).scale).toBe(MIN_SCALE);
  });

  it('fits bounds inside the viewport minus padding', () => {
    const box = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 160, y: 100 }],
    ]);
    const t = fitTransform(bounds(box), viewport, 40);
    expect(t.scale).toBeCloseTo(2); // (400 - 80) / 160
    expect(80 * t.scale + t.tx).toBeCloseTo(200);
    expect(50 * t.scale + t.ty).toBeCloseTo(300);
  });

  it('bounds can be limited to some ids', () => {
    const box = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 100, y: 100 }],
    ]);
    expect(bounds(box, ['b'])).toEqual({ minX: 100, minY: 100, maxX: 100, maxY: 100 });
  });
});
