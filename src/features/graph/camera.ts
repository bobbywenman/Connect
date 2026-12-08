// Camera maths for the graph (KT-35): pan, pinch-zoom around the fingers, and tap tolerance.
// Pan and pinch both apply per-frame changes to the current transform, so running them
// together never makes one overwrite the other. Worklets: they run on the UI thread.
import { MAX_SCALE, MIN_SCALE, type Point, type ViewTransform } from './layout';

/** Tap tolerance around a person's center, in graph units (about an avatar plus its name). */
export const HIT_RADIUS = 30;
/** Half of the 44pt minimum tap target, in screen points. */
export const MIN_TAP_RADIUS_PT = 22;

export function panBy(t: ViewTransform, dx: number, dy: number): ViewTransform {
  'worklet';
  return { scale: t.scale, tx: t.tx + dx, ty: t.ty + dy };
}

/** Multiplies the zoom by `factor` (clamped), keeping the point under the fingers still. */
export function zoomAround(t: ViewTransform, factor: number, focal: Point): ViewTransform {
  'worklet';
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, t.scale * factor));
  const k = scale / t.scale;
  return { scale, tx: focal.x - (focal.x - t.tx) * k, ty: focal.y - (focal.y - t.ty) * k };
}

/** Graph-unit radius that is never smaller than a 44pt-wide target on screen. */
export function hitRadius(scale: number): number {
  return Math.max(HIT_RADIUS, MIN_TAP_RADIUS_PT / scale);
}
