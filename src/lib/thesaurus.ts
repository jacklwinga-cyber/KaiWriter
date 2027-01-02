/** KaiWriter's offline thesaurus uses the shared KaiProofread lookup. */
import { createThesaurus, type ThesaurusShard, type ThesaurusEntry } from '../../packages/kaiproofread/src/lexicon';
import { contextualThesaurus, type ContextualThesaurusResult } from '../../packages/kaiproofread/src/contextualThesaurus';
import { reviewInflectedAlternatives, type InflectedAlternatives } from '../../packages/kaiproofread/src/thesaurusInflections';
import { knownVocabularyForm } from './wordSuggestions';
import type { CatalogLanguage } from '../../packages/kaiproofread/src/catalog';
export { baseForms, POS_LABELS, type PartOfSpeech, type ThesaurusSense, type ThesaurusEntry } from '../../packages/kaiproofread/src/lexicon';

let thesaurus = createThesaurus(async (key) => {
  const response = await fetch('/lexicon/thesaurus/' + key + '.json');
  if (!response.ok) throw new Error('The thesaurus could not be loaded.');
  return response.json() as Promise<ThesaurusShard>;
});

/** Tests replace the network loader and its cache. */
export function setThesaurusLoader(load: (key: string) => Promise<ThesaurusShard>): void {
  thesaurus = createThesaurus(load);
}

export const lookUp = (word: string) => thesaurus.lookUp(word);

/** Rank existing local meanings only when nearby text gives sufficient evidence.
 * `at` is where the word starts in `context`: the word before it says whether it is used as a
 * noun or a verb ("an estimate", "we estimate"), and senses of that kind come first.
 * No document context is sent to the shard loader or any provider.
 */
export async function lookUpWithContext(word: string, context = '', at?: number, language?: CatalogLanguage): Promise<Omit<ContextualThesaurusResult,'entry'> & {entry:ThesaurusEntry|null; inflectedAlternatives?:InflectedAlternatives[] }> {
  const found = await lookUp(word);
  if (!found) return {entry:null,contextMatch:false};
  const result = context ? await contextualThesaurus(found,word,context,at) : {entry:found,contextMatch:false};
  const inflectedAlternatives = language ? await reviewInflectedAlternatives(result.entry,word,w=>knownVocabularyForm(w,language)) : undefined;
  return {...result,inflectedAlternatives};
}

/** Match a replacement's capitals to the word it replaces ("Happy" → "Glad", "HAPPY" → "GLAD"). */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}
