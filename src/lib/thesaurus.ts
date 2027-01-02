/** KaiWriter's offline thesaurus uses the shared KaiProofread lookup. */
import { createThesaurus, type ThesaurusShard, type ThesaurusEntry } from '../../packages/kaiproofread/src/lexicon';
import { rankThesaurusAlternatives } from '../../packages/kaiproofread/src/thesaurusContext';
import { createLegacySemanticLexicon, partOfSpeechFromContext } from '../../packages/kaiproofread/src/semanticLexicon';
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
export async function lookUpWithContext(word: string, context = '', at?: number): Promise<{ entry: ThesaurusEntry | null; contextMatch: boolean; contextEvidence?: string[]; usedAs?: { pos: 'n' | 'v'; cue: string } }> {
  const found = await lookUp(word);
  if (!found || !context) return { entry: found, contextMatch: false };
  const cue = at === undefined ? null : partOfSpeechFromContext(context, at);
  const usedAs = cue && found.senses.some((s) => s.pos === cue.pos) && found.senses.some((s) => s.pos !== cue.pos) ? cue : undefined;
  const entry = usedAs ? { word: found.word, senses: [...found.senses.filter((s) => s.pos === usedAs.pos), ...found.senses.filter((s) => s.pos !== usedAs.pos)] } : found;
  const semantic = createLegacySemanticLexicon({lookUp: async form => form === entry.word ? entry : null});
  const ranked = await semantic.lookup(entry.word, {context, limit:30, partOfSpeech: usedAs?.pos});
  if (ranked?.selection !== 'context-supported') return { entry:rankThesaurusAlternatives(entry,word,context,at), contextMatch: false, usedAs };
  const chosen = ranked.senses.map(s => ({
    pos:s.pos, gloss:s.definitions[0], synonyms:s.synonyms, antonyms:s.antonyms,
    broader:s.related.hypernym?.items.flatMap(x=>x.words) ?? [],
  }));
  const rest = usedAs ? entry.senses.filter((s) => s.pos !== usedAs.pos) : [];
  return { entry: rankThesaurusAlternatives({ word: entry.word, senses: [...chosen, ...rest] },word,context,at), contextMatch: true, contextEvidence: [...ranked.senses[0].relevance.evidence], usedAs };
}

/** Match a replacement's capitals to the word it replaces ("Happy" → "Glad", "HAPPY" → "GLAD"). */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}
