// Layout for the graph view (KT-35): d3-force, run once per data change and then frozen,
// so people never move while the user hops around. Deterministic for a given seed.
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';

import type { Graph } from './model';

export type Point = { x: number; y: number };
export type Positions = Map<string, Point>;
export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export interface ViewTransform {
  scale: number;
  tx: number;
  ty: number;
}

export const MIN_SCALE = 0.3;
export const MAX_SCALE = 3;
/** Room each person needs: avatar plus the name under it (graph units). */
const NODE_SPACE = 36;
const LINK_DISTANCE = 90;
const LONER_GAP = 70;
const DEFAULT_TICKS = 300;

interface LayoutOptions {
  seed?: number;
  ticks?: number;
}

type SimNode = SimulationNodeDatum & { id: string };

/** Small deterministic random source (LCG) so the same seed gives the same layout. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

interface Prepared {
  simulation: Simulation<SimNode, undefined> | null;
  simNodes: SimNode[];
  loners: string[];
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function prepare(graph: Graph, seed: number): Prepared {
  // Sort everything by id: d3 seeds starting positions by array index, and query row order
  // can change on any refetch. Same people and links → same layout.
  const nodes = [...graph.nodes].sort((x, y) => byId(x.id, y.id));
  const loners = nodes
    .filter((n) => !n.isSelf && (graph.adjacency.get(n.id)?.size ?? 0) === 0)
    .map((n) => n.id);
  const lonerSet = new Set(loners);
  const simNodes: SimNode[] = nodes
    .filter((n) => !lonerSet.has(n.id))
    .map((n) => (n.isSelf ? { id: n.id, fx: 0, fy: 0 } : { id: n.id }));
  if (simNodes.length === 0) return { simulation: null, simNodes, loners };

  const links: SimulationLinkDatum<SimNode>[] = [...graph.edges]
    .sort((x, y) => byId(x.key, y.key))
    .map((e) => ({
      source: e.a,
      target: e.b,
    }));
  const simulation = forceSimulation<SimNode>(simNodes)
    .randomSource(seededRandom(seed))
    .force(
      'link',
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(links)
        .id((d) => d.id)
        .distance(LINK_DISTANCE),
    )
    .force('charge', forceManyBody<SimNode>().strength(-220))
    .force('collide', forceCollide<SimNode>(NODE_SPACE))
    .stop();
  // Without a pinned self node, keep the cluster around the origin.
  if (!graph.nodes.some((n) => n.isSelf)) simulation.force('center', forceCenter(0, 0));
  return { simulation, simNodes, loners };
}

function finish({ simNodes, loners }: Prepared): Positions {
  const positions: Positions = new Map();
  for (const node of simNodes) {
    positions.set(node.id, { x: node.x ?? 0, y: node.y ?? 0 });
  }
  if (loners.length > 0) {
    const points = [...positions.values()];
    const cx = points.length ? points.reduce((s, q) => s + q.x, 0) / points.length : 0;
    const cy = points.length ? points.reduce((s, q) => s + q.y, 0) / points.length : 0;
    const reach = Math.max(0, ...points.map((q) => Math.hypot(q.x - cx, q.y - cy)));
    // Enough circumference that loners don't overlap each other.
    const radius = Math.max(reach + LONER_GAP, (loners.length * NODE_SPACE * 2) / (2 * Math.PI));
    loners.forEach((id, i) => {
      const angle = (2 * Math.PI * i) / loners.length - Math.PI / 2;
      positions.set(id, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    });
  }
  return positions;
}

/** Runs the whole layout synchronously. */
export function computeLayout(graph: Graph, opts: LayoutOptions = {}): Positions {
  const prepared = prepare(graph, opts.seed ?? 1);
  prepared.simulation?.tick(opts.ticks ?? DEFAULT_TICKS);
  return finish(prepared);
}

/** Same result as `computeLayout`, but yields between chunks so the UI never freezes. */
export async function computeLayoutChunked(
  graph: Graph,
  opts: LayoutOptions & { ticksPerFrame?: number } = {},
): Promise<Positions> {
  const prepared = prepare(graph, opts.seed ?? 1);
  let remaining = opts.ticks ?? DEFAULT_TICKS;
  const perFrame = Math.max(1, opts.ticksPerFrame ?? 30);
  while (prepared.simulation && remaining > 0) {
    const step = Math.min(perFrame, remaining);
    prepared.simulation.tick(step);
    remaining -= step;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return finish(prepared);
}

/** Bounding box of all positions, or only of `ids` when given. */
export function bounds(positions: Positions, ids?: Iterable<string>): Bounds {
  const points = ids
    ? [...ids].map((id) => positions.get(id)).filter((q): q is Point => q !== undefined)
    : [...positions.values()];
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return {
    minX: Math.min(...points.map((q) => q.x)),
    minY: Math.min(...points.map((q) => q.y)),
    maxX: Math.max(...points.map((q) => q.x)),
    maxY: Math.max(...points.map((q) => q.y)),
  };
}

/** Bounding box of the ends of `edges`, or null when there are none. */
export function edgeBounds(
  edges: readonly { a: string; b: string }[],
  positions: Positions,
): Bounds | null {
  const ids = new Set(edges.flatMap((e) => [e.a, e.b]));
  const known = [...ids].filter((id) => positions.has(id));
  return known.length > 0 ? bounds(positions, known) : null;
}

/** Scale and offset that center `b` in the viewport, clamped to [MIN_SCALE, MAX_SCALE]. */
export function fitTransform(
  b: Bounds,
  viewport: { width: number; height: number },
  padding: number,
): ViewTransform {
  const width = b.maxX - b.minX;
  const height = b.maxY - b.minY;
  const availableW = Math.max(1, viewport.width - padding * 2);
  const availableH = Math.max(1, viewport.height - padding * 2);
  const raw = Math.min(
    width > 0 ? availableW / width : Infinity,
    height > 0 ? availableH / height : Infinity,
  );
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw));
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return { scale, tx: viewport.width / 2 - cx * scale, ty: viewport.height / 2 - cy * scale };
}
