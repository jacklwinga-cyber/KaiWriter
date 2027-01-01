/// <reference lib="webworker" />
/** Finds the page in camera frames away from the screen, so the live preview stays smooth. */
import { findPageCorners } from './pageCorners';

self.onmessage = (e: MessageEvent<{ id: number; data: Uint8ClampedArray; width: number; height: number }>) => {
  const { id, data, width, height } = e.data;
  let found = null;
  try { found = findPageCorners({ data, width, height }); } catch { /* a bad frame: report nothing */ }
  (self as unknown as Worker).postMessage({ id, found });
};
