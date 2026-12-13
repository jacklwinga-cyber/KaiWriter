/**
 * Whether an editor update only changed text (ordinary typing): no element
 * was changed on purpose, only text nodes and, through them, their parents.
 * Whole-document indexes can wait for a pause in typing after such updates.
 */
export function isTypingOnly(update: { dirtyElements: Map<string, boolean>; dirtyLeaves: Set<string> }): boolean {
  if (!update.dirtyLeaves.size) return false;
  // Lexical marks the root on every update; any other element changed on purpose is structure.
  for (const [key, intentional] of update.dirtyElements) if (intentional && key !== 'root') return false;
  return true;
}

/** Runs `run` now for structural changes, or once typing pauses for `wait` ms. Returns [schedule, cancel]. */
export function typingDebounce(run: () => void, wait = 350): [(update: { dirtyElements: Map<string, boolean>; dirtyLeaves: Set<string> }) => void, () => void] {
  let timer = 0;
  const cancel = () => { if (timer) { window.clearTimeout(timer); timer = 0; } };
  const schedule = (update: { dirtyElements: Map<string, boolean>; dirtyLeaves: Set<string> }) => {
    if (!update.dirtyElements.size && !update.dirtyLeaves.size) return;
    cancel();
    if (isTypingOnly(update)) timer = window.setTimeout(() => { timer = 0; run(); }, wait);
    else run();
  };
  return [schedule, cancel];
}
