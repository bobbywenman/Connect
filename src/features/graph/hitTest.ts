// Which person a tap landed on (KT-35). Taps arrive in screen coordinates; positions are
// in graph coordinates, drawn as screen = graph * scale + offset.
import type { Point, Positions, ViewTransform } from './layout';

export function toGraphPoint(screen: Point, t: ViewTransform): Point {
  return { x: (screen.x - t.tx) / t.scale, y: (screen.y - t.ty) / t.scale };
}

/**
 * The visible person nearest the tap within `radius` (graph units), or null for empty
 * space. `visibleIds` null means everyone is visible.
 */
export function hitTest(
  screen: Point,
  t: ViewTransform,
  positions: Positions,
  visibleIds: ReadonlySet<string> | null,
  radius: number,
): string | null {
  const point = toGraphPoint(screen, t);
  let best: string | null = null;
  let bestDistance = radius;
  for (const [id, position] of positions) {
    if (visibleIds && !visibleIds.has(id)) continue;
    const distance = Math.hypot(position.x - point.x, position.y - point.y);
    if (distance <= bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}
