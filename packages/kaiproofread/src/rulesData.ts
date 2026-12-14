/**
 * The engine's word lists as plain data, for apps that can't run this
 * TypeScript (the KaiKeys iOS keyboard, in Swift). `npm run rules` in
 * packages/kaiproofread writes them to rules/kaiproofread-rules.json.
 * The pattern rules stay in code; only the lists are shared.
 */
import { VARIANT_PAIRS } from './englishVariants.js';
import { MISHEARD_PHRASES, REPEAT_OK } from './vocabulary.js';
import { ENGINE_VERSION } from './version.js';

export interface RulesData {
  format: 'kaiproofread-rules';
  version: 1;
  engine: string;
  /** Replace the phrase (whole words, any case) with the fix. */
  misheardPhrases: Array<{ wrong: string; right: string }>;
  /** Unambiguous UK/US spelling pairs. */
  spellingVariants: Array<{ us: string; uk: string }>;
  /** Words that may be repeated ("that that", "very very"). */
  allowedRepeats: string[];
}

export function rulesData(): RulesData {
  return {
    format: 'kaiproofread-rules',
    version: 1,
    engine: ENGINE_VERSION,
    misheardPhrases: MISHEARD_PHRASES.map(([wrong, right]) => ({ wrong, right })),
    spellingVariants: VARIANT_PAIRS.map(([us, uk]) => ({ us, uk })),
    allowedRepeats: [...REPEAT_OK].sort(),
  };
}
