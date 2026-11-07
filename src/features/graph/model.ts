// Pure graph model for the network graph view (KT-35): nodes, one edge per related pair,
// and the label text read from the centered person's point of view. No I/O.
import { fullName, type NetworkPerson } from '@/features/people/listing';
import {
  describeFrom,
  displayName,
  getRelationshipType,
  possessive,
  type RelationshipRow,
} from '@/features/relationships';

export interface GraphNode {
  id: string;
  person: NetworkPerson;
  isSelf: boolean;
}

/** One line between two people; `rows` holds every relationship between them. */
export interface GraphEdge {
  /** `${a}|${b}` */
  key: string;
  /** The smaller id of the pair. */
  a: string;
  /** The larger id of the pair. */
  b: string;
  rows: RelationshipRow[];
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  adjacency: Map<string, Set<string>>;
  selfId: string | undefined;
}

/** Non-archived people become nodes; relationships between two of them become merged edges. */
export function buildGraph(
  people: readonly NetworkPerson[],
  relationships: readonly RelationshipRow[],
  selfId: string | undefined,
): Graph {
  const nodes: GraphNode[] = people
    .filter((person) => !person.archived_at)
    .map((person) => ({ id: person.id, person, isSelf: person.is_self }));
  const ids = new Set(nodes.map((n) => n.id));
  const adjacency = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set<string>()]));
  const byKey = new Map<string, GraphEdge>();

  for (const row of relationships) {
    const s = row.source_person_id;
    const t = row.target_person_id;
    if (!ids.has(s) || !ids.has(t) || s === t) continue;
    const [a, b] = s < t ? [s, t] : [t, s];
    const key = `${a}|${b}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      byKey.set(key, { key, a, b, rows: [row] });
      adjacency.get(a)?.add(b);
      adjacency.get(b)?.add(a);
    }
  }

  return { nodes, edges: [...byKey.values()], adjacency, selfId };
}

/**
 * Identity of the graph's structure (who is in it and who is linked), independent of row
 * order. The layout is recomputed only when this changes.
 */
export function graphShape(graph: Graph): string {
  const ids = graph.nodes.map((n) => n.id).sort();
  const keys = graph.edges.map((e) => e.key).sort();
  return `${ids.join(',')}|${keys.join(',')}`;
}

/** What `connectedId` is to the other person in one row, e.g. "Parent" or a custom label. */
function labelOf(row: RelationshipRow, connectedId: string): string {
  const view = describeFrom(row, connectedId);
  const text = view.customLabel ?? getRelationshipType(view.type)?.label ?? view.type;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The pill on a highlighted line: what the connected person is to the centered person
 * ("Sarah's parent is Mom" → "Parent"). Several relationships are joined with " · ".
 */
export function edgeLabel(edge: GraphEdge, centeredId: string, connectedId: string): string {
  void centeredId; // The pair is fixed by the edge; kept for call-site clarity.
  return edge.rows.map((row) => labelOf(row, connectedId)).join(' · ');
}

/** Screen-reader label: the name, plus what they are to the centered person when connected. */
export function nodeAccessibilityLabel(
  node: GraphNode,
  centered: GraphNode | null,
  edge: GraphEdge | null,
): string {
  const name = node.isSelf ? 'You' : fullName(node.person);
  if (!centered || !edge || centered.id === node.id) return name;
  const owner = centered.isSelf ? 'your' : possessive(displayName(centered.person));
  return `${name}, ${owner} ${edgeLabel(edge, centered.id, node.id).toLowerCase()}`;
}
