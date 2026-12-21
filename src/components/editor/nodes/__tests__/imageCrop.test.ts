import { describe, expect, it } from 'vitest';
import { dragFrame, FULL_FRAME, framePixels, isFullFrame, screenToPicture } from '../imageCrop';

describe('crop frame', () => {
  it('trims one edge with a side handle and two with a corner', () => {
    expect(dragFrame(FULL_FRAME, 'w', 0.2, 0.5)).toEqual({ left: 0.2, top: 0, right: 1, bottom: 1 });
    expect(dragFrame(FULL_FRAME, 'se', -0.25, -0.1)).toEqual({ left: 0, top: 0, right: 0.75, bottom: 0.9 });
  });
  it('never lets the frame leave the picture or turn inside out', () => {
    expect(dragFrame(FULL_FRAME, 'n', -0.5, -0.5).top).toBe(0);
    const tiny = dragFrame(FULL_FRAME, 'e', -2, 0);
    expect(tiny.right).toBeCloseTo(0.05);
    expect(tiny.right).toBeGreaterThan(tiny.left);
  });
  it('moves the whole frame without changing its size, stopping at the picture edge', () => {
    const half = { left: 0.25, top: 0.25, right: 0.75, bottom: 0.75 };
    expect(dragFrame(half, 'move', 0.5, -0.1)).toEqual({ left: 0.5, top: 0.15, right: 1, bottom: 0.65 });
  });
  it('keeps the same pixels at any zoom (fractions of the natural size)', () => {
    expect(framePixels({ left: 0.1, top: 0.2, right: 0.6, bottom: 1 }, 4000, 3000)).toEqual({ x: 400, y: 600, width: 2000, height: 2400 });
    expect(isFullFrame(FULL_FRAME)).toBe(true);
  });
});

describe('pointer movement over a turned picture', () => {
  it('maps screen movement into the picture', () => {
    const at = (...a: Parameters<typeof screenToPicture>) => screenToPicture(...a).map((v) => v + 0);
    expect(at(10, 0, 0, false, false)).toEqual([10, 0]);
    // Turned a quarter clockwise: moving down on screen runs along the picture's width.
    expect(at(0, 10, 90, false, false)).toEqual([10, 0]);
    expect(at(10, 0, 270, false, false)).toEqual([0, 10]);
    expect(at(10, 0, 180, false, false)).toEqual([-10, 0]);
    expect(at(10, 0, 0, true, false)).toEqual([-10, 0]);
  });
});
