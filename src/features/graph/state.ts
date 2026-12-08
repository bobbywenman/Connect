// What the graph view is showing (KT-35): everyone, or centered on one person. Pure, so
// the tap/hop rules are unit tested without rendering.
import type { Graph } from './model';
import { WINDOW_HOPS, isLargeNetwork, withinHops } from './window';

export interface GraphViewState {
  /** Null = everyone (normal networks only). */
  centeredId: string | null;
  /** Large network: always centered, showing only a window around the center. */
  large: boolean;
  selfId: string | null;
}

export type GraphEvent =
  | { type: 'tapNode'; id: string }
  | { type: 'tapEmpty' }
  | { type: 'find'; id: string }
  | { type: 'dataChanged'; graph: Graph };

export function initialGraphState(graph: Graph): GraphViewState {
  const large = isLargeNetwork(graph);
  const selfId = graph.selfId ?? null;
  return { centeredId: large ? selfId : null, large, selfId };
}

export function graphReducer(state: GraphViewState, event: GraphEvent): GraphViewState {
  switch (event.type) {
    case 'tapNode':
    case 'find':
      return { ...state, centeredId: event.id };
    case 'tapEmpty':
      return { ...state, centeredId: state.large ? state.selfId : null };
    case 'dataChanged': {
      const fresh = initialGraphState(event.graph);
      const stillThere =
        state.centeredId !== null && event.graph.nodes.some((n) => n.id === state.centeredId);
      return stillThere ? { ...fresh, centeredId: state.centeredId } : fresh;
    }
  }
}

/** Ids to draw; null means everyone. */
export function visibleIds(state: GraphViewState, graph: Graph): Set<string> | null {
  if (!state.large || state.centeredId === null) return null;
  return withinHops(graph, state.centeredId, WINDOW_HOPS);
}
