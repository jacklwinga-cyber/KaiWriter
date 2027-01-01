import { SPELLING_FREQUENCY_TIERS } from './spellingFrequencyData.js';
import { BIGRAM_MIN_TIER, SPELLING_BIGRAM_TIERS } from './spellingBigramData.js';

// Lazy, immutable-by-convention lookup maps; no text from a document is stored here.
let words: Map<string, number> | undefined;
let pairs: Map<string, number> | undefined;
function parse(text: string, separator: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const line of text.trim().split('\n')) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const tier = Number(line.slice(0, tab));
    for (const word of line.slice(tab + 1).split(separator)) result.set(word, tier);
  }
  return result;
}

/** A bounded preference for common words. Missing entries are unknown, not bad words.
 * Only dictionary-produced candidates use this signal; it cannot accept new vocabulary. */
export function frequencyBoost(word: string): number {
  if (!/^[a-z]{2,32}$/.test(word)) return 0;
  words ??= parse(SPELLING_FREQUENCY_TIERS, ' ');
  const tier = words.get(word);
  return tier === undefined ? 0 : Math.max(0, Math.min(0.60, (tier - 55) * 0.025));
}

/** Evidence above the lowest retained bigram tier. No evidence is not a negative vote. */
export function bigramEvidence(left: string, right: string): number {
  if (!/^[a-z]{1,32}$/.test(left) || !/^[a-z]{1,32}$/.test(right)) return 0;
  pairs ??= parse(SPELLING_BIGRAM_TIERS, '|');
  const tier = pairs.get(left + ' ' + right);
  return tier === undefined ? 0 : Math.max(0, tier - BIGRAM_MIN_TIER);
}
