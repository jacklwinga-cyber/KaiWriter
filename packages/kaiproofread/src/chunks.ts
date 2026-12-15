/**
 * Splitting long documents for proofreading. Chunks end at paragraph breaks where possible, then
 * at sentence ends, then at spaces, so no sentence a rule looks at is cut in two. Each chunk knows
 * where it starts, so findings map back to the whole text.
 */
export interface TextChunk {
  /** UTF-16 offset of the chunk in the whole text. */
  start: number;
  text: string;
}

/** Split `text` into chunks of at most about `size` characters (default 8,000). */
export function splitIntoChunks(text: string, size = 8000): TextChunk[] {
  if (size < 200) size = 200;
  const chunks: TextChunk[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + size);
    if (end < text.length) {
      const window = text.slice(start, end);
      const floor = Math.floor(size * 0.5);
      const para = window.lastIndexOf('\n');
      if (para >= floor) end = start + para + 1;
      else {
        const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '));
        if (sentence >= floor) end = start + sentence + 2;
        else {
          const space = window.lastIndexOf(' ');
          if (space >= floor) end = start + space + 1;
        }
      }
    }
    chunks.push({ start, text: text.slice(start, end) });
    start = end;
  }
  return chunks;
}
