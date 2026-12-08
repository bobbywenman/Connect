import { MAX_SCALE, MIN_SCALE } from './layout';
import { HIT_RADIUS, MIN_TAP_RADIUS_PT, hitRadius, panBy, zoomAround } from './camera';

const t = { scale: 2, tx: 10, ty: 20 };

describe('panBy', () => {
  it('moves by the finger movement since the last frame', () => {
    expect(panBy(t, 5, -3)).toEqual({ scale: 2, tx: 15, ty: 17 });
  });

  it('accumulates frame by frame without drifting', () => {
    let next = t;
    for (let i = 0; i < 10; i++) next = panBy(next, 1, 2);
    expect(next).toEqual({ scale: 2, tx: 20, ty: 40 });
  });
});

describe('zoomAround', () => {
  it('keeps the point under the fingers still', () => {
    const focal = { x: 100, y: 50 };
    const before = { x: (focal.x - t.tx) / t.scale, y: (focal.y - t.ty) / t.scale };
    const next = zoomAround(t, 1.5, focal);
    expect(next.scale).toBe(3);
    expect(before.x * next.scale + next.tx).toBeCloseTo(focal.x);
    expect(before.y * next.scale + next.ty).toBeCloseTo(focal.y);
  });

  it('clamps the zoom and does not move when already at the limit', () => {
    const atMax = { scale: MAX_SCALE, tx: 0, ty: 0 };
    expect(zoomAround(atMax, 2, { x: 50, y: 50 })).toEqual(atMax);
    expect(zoomAround({ scale: MIN_SCALE, tx: 0, ty: 0 }, 0.1, { x: 0, y: 0 }).scale).toBe(
      MIN_SCALE,
    );
  });

  it('combines with panning in any order on the same frame', () => {
    const a = panBy(zoomAround(t, 1.2, { x: 80, y: 80 }), 4, 4);
    const b = zoomAround(panBy(t, 4, 4), 1.2, { x: 84, y: 84 });
    expect(a.scale).toBeCloseTo(b.scale);
  });
});

describe('hitRadius', () => {
  it('never drops below a 44pt-wide target on screen', () => {
    for (const scale of [0.3, 0.5, 1, 2, 3]) {
      expect(hitRadius(scale) * scale).toBeGreaterThanOrEqual(MIN_TAP_RADIUS_PT);
    }
  });

  it('uses the avatar-sized radius when zoomed in', () => {
    expect(hitRadius(3)).toBe(HIT_RADIUS);
  });
});
