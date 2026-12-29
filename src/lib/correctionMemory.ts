/**
 * What KaiWriter remembers from the spelling corrections a person chooses, on this device only:
 * - the word they picked for a misspelling, so it is offered first next time ("recieve" → "receive"),
 *   the most recent choice winning when they have picked different words;
 * - how often they kept an unknown word ("Ignore"), so the card can offer to add it to their
 *   dictionary. A word is only ever added when they press the button.
 * Only the misspelt word and the chosen word are kept, never the sentence around them.
 * Learning can be switched off, and everything remembered can be cleared.
 */
import { storageKey } from './idb';

const MAX = 500;
const WORD = /^[\p{L}'’-]{1,60}$/u;
export interface Choice { typo: string; word: string; times: number; last: number }
interface Memory { learn: boolean; choices: Choice[]; kept: Record<string, number> }

const key = () => storageKey('kaiwriter-correction-memory-v1');
const lower = (w: string) => w.toLowerCase().replace(/’/g, "'");
export function loadCorrectionMemory(): Memory {
  try { return cleanCorrectionMemory(JSON.parse(localStorage.getItem(key()) ?? '{}')); } catch { return { learn: true, choices: [], kept: {} }; }
}
/** Only well-formed entries of a stored or backed-up memory; anything else is dropped. */
export function cleanCorrectionMemory(v: unknown): Memory {
  try {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not a memory');
    const m = v as { learn?: unknown; choices?: unknown; kept?: unknown };
    const choices = (Array.isArray(m.choices) ? m.choices as Choice[] : []).filter((c) => c && typeof c.typo === 'string' && typeof c.word === 'string' && WORD.test(c.typo) && WORD.test(c.word) && Number.isFinite(c.times) && Number.isFinite(c.last))
      .map((c) => ({ typo: lower(c.typo), word: lower(c.word), times: c.times, last: c.last })).slice(0, MAX);
    const kept: Record<string, number> = {};
    if (m.kept && typeof m.kept === 'object') for (const [w, n] of Object.entries(m.kept).slice(0, MAX)) if (WORD.test(w) && typeof n === 'number' && n > 0) kept[lower(w)] = n;
    return { learn: m.learn !== false, choices, kept };
  } catch { return { learn: true, choices: [], kept: {} }; }
}
function save(m: Memory) {
  try { localStorage.setItem(key(), JSON.stringify(m)); } catch { /* storage full: nothing is remembered */ }
  window.dispatchEvent(new Event('kaiwriter-correction-memory-changed'));
}

/** The person picked `word` for the misspelling `typo`. */
export function rememberChoice(typo: string, word: string, now = Date.now()) {
  const m = loadCorrectionMemory();
  if (!m.learn || !WORD.test(typo) || !WORD.test(word) || lower(typo) === lower(word)) return;
  const at = m.choices.findIndex((c) => lower(c.typo) === lower(typo) && lower(c.word) === lower(word));
  const entry = at >= 0 ? { ...m.choices[at], times: m.choices[at].times + 1, last: now } : { typo: lower(typo), word: lower(word), times: 1, last: now };
  const rest = m.choices.filter((_, i) => i !== at);
  // Newest first; the oldest choices drop off once the list is full.
  save({ ...m, choices: [entry, ...rest].slice(0, MAX) });
}

/** The suggestions with the person's own past choice for this misspelling first, when it is among them. */
export function withRememberedFirst(typo: string, suggestions: string[], m = loadCorrectionMemory()): string[] {
  if (!m.learn) return suggestions;
  const picks = m.choices.filter((c) => lower(c.typo) === lower(typo)).sort((a, b) => b.last - a.last);
  for (const p of picks) {
    const i = suggestions.findIndex((s) => lower(s) === p.word);
    if (i > 0) return [suggestions[i], ...suggestions.slice(0, i), ...suggestions.slice(i + 1)];
    if (i === 0) return suggestions;
  }
  return suggestions;
}

/** The person kept `word` as written. Returns how many times they have now kept it. */
export function noteKept(word: string): number {
  const m = loadCorrectionMemory();
  if (!m.learn || !WORD.test(word)) return 0;
  const w = lower(word);
  const kept = { ...m.kept, [w]: (m.kept[w] ?? 0) + 1 };
  const names = Object.keys(kept);
  if (names.length > MAX) delete kept[names[0]];
  save({ ...m, kept });
  return kept[w];
}
export const timesKept = (word: string, m = loadCorrectionMemory()) => (m.learn ? m.kept[lower(word)] ?? 0 : 0);
export const forgetKept = (word: string) => { const m = loadCorrectionMemory(); const kept = { ...m.kept }; delete kept[lower(word)]; save({ ...m, kept }); };

export const setLearning = (learn: boolean) => save({ ...loadCorrectionMemory(), learn });
export const forgetChoice = (typo: string, word: string) => { const m = loadCorrectionMemory(); save({ ...m, choices: m.choices.filter((c) => !(c.typo === typo && c.word === word)) }); };
export const clearCorrectionMemory = () => save({ ...loadCorrectionMemory(), choices: [], kept: {} });

/**
 * Adds a backed-up memory to this device's: choices this device lacks are added (newest first,
 * 500 at most) and kept counts take the larger number. This device's own entries and its
 * learning setting are never replaced.
 */
export function mergeCorrectionMemory(backup: unknown): number {
  const from = cleanCorrectionMemory(backup), mine = loadCorrectionMemory();
  const have = new Set(mine.choices.map((c) => `${c.typo}>${c.word}`));
  const added = from.choices.filter((c) => !have.has(`${c.typo}>${c.word}`));
  const kept = { ...mine.kept };
  for (const [w, n] of Object.entries(from.kept)) kept[w] = Math.max(kept[w] ?? 0, n);
  save({ ...mine, choices: [...mine.choices, ...added].sort((a, b) => b.last - a.last).slice(0, MAX), kept });
  return added.length;
}
