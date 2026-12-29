/**
 * The personal dictionary as a list a person manages: search, add, rename, remove, clear, and
 * moving it in and out as a plain word list. KaiWriter never adds a word by itself; every word
 * here was added by the person. The list stays on this device (and in the workspace backup).
 */
export const MAX_PERSONAL_WORDS = 2000;
const WORD = /^[\p{L}'’-]{1,60}$/u;

export const isPersonalWord = (w: string) => WORD.test(w);

/**
 * Words from a file: one word a line (a KaiWriter export), a Hunspell .dic file (a count on the
 * first line and "/FLAGS" after words), or words separated by commas or spaces. Lines starting
 * with # are comments. Anything that is not a single word is skipped and counted.
 */
export function parseWordList(text: string): { words: string[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const dic = /^\d+\s*$/.test(lines[0] ?? '');
  const words: string[] = []; let skipped = 0;
  for (const [i, raw] of lines.entries()) {
    if (dic && i === 0) continue;
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    for (const part of (dic ? [line.split('/')[0]] : line.split(/[\s,;]+/))) {
      const w = part.trim();
      if (!w) continue;
      if (WORD.test(w)) words.push(w); else skipped += 1;
    }
  }
  return { words, skipped };
}

/** Add words, keeping the list free of repeats (ignoring capitals) and within the limit. */
export function addWords(list: string[], additions: string[]): { words: string[]; added: number; already: number; overLimit: number } {
  const seen = new Set(list.map((w) => w.toLowerCase()));
  const words = [...list]; let added = 0, already = 0, overLimit = 0;
  for (const w of additions) {
    if (seen.has(w.toLowerCase())) { already += 1; continue; }
    if (words.length >= MAX_PERSONAL_WORDS) { overLimit += 1; continue; }
    seen.add(w.toLowerCase()); words.push(w); added += 1;
  }
  return { words, added, already, overLimit };
}

/** Change one word's spelling. Refused (null) if the new spelling is not a word or is already listed. */
export function renameWord(list: string[], from: string, to: string): string[] | null {
  const next = to.trim();
  if (!WORD.test(next)) return null;
  if (next !== from && list.some((w) => w !== from && w.toLowerCase() === next.toLowerCase())) return null;
  return list.map((w) => (w === from ? next : w));
}

/** Words containing the search text, ignoring capitals, in alphabetical order. */
export function searchWords(list: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  return list.filter((w) => !q || w.toLowerCase().includes(q)).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** The list as a file to keep or move to another device: one word a line. */
export const exportWordList = (list: string[]) => `# KaiWriter personal dictionary, ${list.length} words\n${[...list].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).join('\n')}\n`;
