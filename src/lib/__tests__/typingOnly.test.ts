import { describe, expect, it, vi } from 'vitest';
import { isTypingOnly, typingDebounce } from '../../components/editor/typingOnly';

const upd = (elements: [string, boolean][], leaves: string[]) => ({ dirtyElements: new Map(elements), dirtyLeaves: new Set(leaves) });

describe('typing detection for whole-document refreshes', () => {
  it('treats a text change under the root as typing', () => {
    expect(isTypingOnly(upd([['root', true], ['5', false]], ['7']))).toBe(true);
  });
  it('treats a changed paragraph or a selection-only update as not typing', () => {
    expect(isTypingOnly(upd([['root', true], ['5', true]], ['7']))).toBe(false);
    expect(isTypingOnly(upd([['root', true]], []))).toBe(false);
  });
  it('runs at once for structure and after a pause for typing', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const [schedule, cancel] = typingDebounce(run, 300);
    schedule(upd([['root', true], ['5', true]], []));
    expect(run).toHaveBeenCalledTimes(1);
    schedule(upd([['root', true]], ['7']));
    schedule(upd([['root', true]], ['7']));
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(2);
    schedule(upd([['root', true]], ['7']));
    cancel();
    vi.advanceTimersByTime(300);
    expect(run).toHaveBeenCalledTimes(2);
    schedule(upd([], []));
    expect(run).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
