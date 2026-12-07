/**
 * Page ranges as people type them in a print dialog: "1-3, 5, 8-" (an open
 * end runs to the last page). Pages are 1-based, in document order, once each.
 */
export type PageRangeResult = { pages: number[] } | { error: string };

export function parsePageRange(input: string, total: number): PageRangeResult {
  const text = input.trim();
  if (!text) return { error: 'Type the pages to print, for example 1-3, 5.' };
  const pages = new Set<number>();
  for (const raw of text.split(/[,;]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)?\s*(?:([-–])\s*(\d+)?)?$/.exec(part);
    if (!m || (!m[1] && !m[3])) return { error: `“${part}” isn’t a page or a range of pages.` };
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : total) : from;
    if (from < 1 || to < from) return { error: `“${part}” isn’t a range of pages.` };
    if (from > total) return { error: `The document has ${total} page${total === 1 ? '' : 's'}.` };
    for (let p = from; p <= Math.min(to, total); p++) pages.add(p);
  }
  if (!pages.size) return { error: 'Type the pages to print, for example 1-3, 5.' };
  return { pages: [...pages].sort((a, b) => a - b) };
}

/** "1–3, 5" for a list of pages. */
export function describePages(pages: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    parts.push(j > i ? `${pages[i]}–${pages[j]}` : String(pages[i]));
    i = j;
  }
  return parts.join(', ');
}
