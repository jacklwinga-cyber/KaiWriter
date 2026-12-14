/** Word Count: Word's statistics for a piece of text (see WordCountPlugin). */
import { analyzeReadability, type ReadabilityStats } from './readability';

export interface CountStats { scope: 'document' | 'selection'; pages: number | null; characters: number; charactersNoSpaces: number; readability: ReadabilityStats }

/** Counts for a piece of text, as Word counts them (paragraph breaks are not characters). */
export function countText(text: string): Omit<CountStats, 'scope' | 'pages'> {
  const plain = text.replace(/\r/g, '');
  return {
    characters: Array.from(plain.replace(/\n/g, '')).length,
    charactersNoSpaces: Array.from(plain.replace(/\s/g, '')).length,
    readability: analyzeReadability(plain),
  };
}
