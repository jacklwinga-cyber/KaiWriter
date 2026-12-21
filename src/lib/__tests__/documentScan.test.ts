import { describe, expect, it } from 'vitest';
import { cleanScan, findPaper, trimBorders, type Pixels } from '../documentScan';

function canvas(width: number, height: number, fill: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b] = fill(x, y); const i = (y * width + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return { data, width, height };
}

describe('trimBorders (Auto Crop)', () => {
  it('trims plain white margins round the content', () => {
    const px = canvas(200, 100, (x, y) => (x >= 50 && x < 150 && y >= 20 && y < 80 ? [200, 30, 30] : [255, 255, 255]));
    const f = trimBorders(px);
    expect(f.left).toBeCloseTo(0.24, 1); expect(f.right).toBeCloseTo(0.76, 1);
    expect(f.top).toBeCloseTo(0.19, 1); expect(f.bottom).toBeCloseTo(0.81, 1);
  });
  it('leaves a photo with no plain border alone', () => {
    const px = canvas(80, 60, (x, y) => [x * 3, y * 4, 100]);
    expect(trimBorders(px)).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
  });
  it('leaves a picture that is all one colour alone', () => {
    expect(trimBorders(canvas(40, 40, () => [0, 0, 0]))).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
  });
});

describe('findPaper', () => {
  it('finds a light sheet on a dark desk', () => {
    const px = canvas(300, 400, (x, y) => (x >= 60 && x < 240 && y >= 50 && y < 350 ? (y % 20 === 0 && x > 80 && x < 220 ? [30, 30, 30] : [235, 235, 230]) : [70, 50, 40]));
    const f = findPaper(px)!;
    expect(f.left).toBeCloseTo(0.2, 1); expect(f.right).toBeCloseTo(0.8, 1);
    expect(f.top).toBeCloseTo(0.125, 1); expect(f.bottom).toBeCloseTo(0.875, 1);
  });
  it('returns null when the page fills the photo', () => {
    expect(findPaper(canvas(100, 100, () => [240, 240, 240]))).toBeNull();
  });
});

describe('cleanScan', () => {
  it('makes shadowed paper white and keeps the writing dark', () => {
    // Paper fades from bright to a grey shadow; ink is a dark line across it.
    const px = canvas(200, 100, (x, y) => { const paper = 240 - x * 0.6; return y >= 48 && y < 52 ? [40, 40, 40] : [paper, paper, paper]; });
    cleanScan(px);
    const at = (x: number, y: number) => px.data[(y * 200 + x) * 4];
    expect(at(5, 10)).toBe(255);
    expect(at(195, 10)).toBe(255); // the shadow is gone
    expect(at(100, 50)).toBeLessThan(80); // ink stays dark
  });
});
