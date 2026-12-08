import { hitTest, toGraphPoint } from './hitTest';
import type { Positions } from './layout';

const positions: Positions = new Map([
  ['a', { x: 0, y: 0 }],
  ['b', { x: 100, y: 0 }],
  ['c', { x: 30, y: 0 }],
]);
const identity = { scale: 1, tx: 0, ty: 0 };

describe('toGraphPoint', () => {
  it('undoes zoom and pan', () => {
    expect(toGraphPoint({ x: 250, y: 60 }, { scale: 2, tx: 50, ty: 20 })).toEqual({
      x: 100,
      y: 20,
    });
  });
});

describe('hitTest', () => {
  it('finds the person under a tap after zooming and panning', () => {
    // b sits at screen (100 * 2 + 50, 0 * 2 + 20) = (250, 20).
    expect(hitTest({ x: 252, y: 24 }, { scale: 2, tx: 50, ty: 20 }, positions, null, 20)).toBe('b');
  });

  it('returns null on empty space', () => {
    expect(hitTest({ x: 60, y: 80 }, identity, positions, null, 20)).toBeNull();
  });

  it('ignores people outside the visible window', () => {
    expect(hitTest({ x: 100, y: 0 }, identity, positions, new Set(['a']), 20)).toBeNull();
  });

  it('picks the nearer of two overlapping people', () => {
    // 12 is within 20 of both a (0) and c (30), but closer to a.
    expect(hitTest({ x: 12, y: 0 }, identity, positions, null, 20)).toBe('a');
    expect(hitTest({ x: 18, y: 0 }, identity, positions, null, 20)).toBe('c');
  });
});
