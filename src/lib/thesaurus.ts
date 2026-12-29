/** KaiWriter's offline thesaurus uses the shared KaiProofread lookup. */
import { createThesaurus, type ThesaurusShard, type ThesaurusEntry } from '../../packages/kaiproofread/src/lexicon';
import { createLegacySemanticLexicon } from '../../packages/kaiproofread/src/semanticLexicon';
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
 * No document context is sent to the shard loader or any provider.
 */
export async function lookUpWithContext(word: string, context = ''): Promise<{ entry: ThesaurusEntry | null; contextMatch: boolean; contextEvidence?: string[] }> {
  const entry = await lookUp(word);
  if (!entry || !context) return { entry, contextMatch: false };
  const semantic = createLegacySemanticLexicon({lookUp: async form => form === entry.word ? entry : null});
  const ranked = await semantic.lookup(entry.word, {context, limit:30});
  if (ranked?.selection !== 'context-supported') return { entry, contextMatch: false };
  return { entry: { word: entry.word, senses: ranked.senses.map(s => ({
    pos:s.pos, gloss:s.definitions[0], synonyms:s.synonyms, antonyms:s.antonyms,
    broader:s.related.hypernym?.items.flatMap(x=>x.words) ?? [],
  })) }, contextMatch: true, contextEvidence: [...ranked.senses[0].relevance.evidence] };
}

/** Match a replacement's capitals to the word it replaces ("Happy" → "Glad", "HAPPY" → "GLAD"). */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}
