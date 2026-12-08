// Large networks (KT-35): above this size the graph shows a window of people around the
// centered person instead of everyone, so it stays smooth on a phone.
import type { Graph } from './model';

export const LARGE_NETWORK_THRESHOLD = 100;
export const WINDOW_HOPS = 2;

/** More than LARGE_NETWORK_THRESHOLD people, not counting You. */
export function isLargeNetwork(graph: Graph): boolean {
  return graph.nodes.filter((n) => !n.isSelf).length > LARGE_NETWORK_THRESHOLD;
}

/** Everyone within `hops` relationships of `centerId`, including the center. */
export function withinHops(graph: Graph, centerId: string, hops: number): Set<string> {
  if (!graph.adjacency.has(centerId)) return new Set();
  const seen = new Set([centerId]);
  let frontier = [centerId];
  for (let step = 0; step < hops && frontier.length > 0; step++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const neighbor of graph.adjacency.get(id) ?? []) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }
  return seen;
}
