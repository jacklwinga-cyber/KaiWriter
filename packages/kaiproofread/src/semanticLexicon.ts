import { baseForms, comparativeForms, type PartOfSpeech, type ThesaurusEntry } from './lexicon.js';
import { maskNonProse } from './spelling.js';

/** A local reference source, never an automatic spellcheck acceptance list. */
export interface SemanticSource {
  id: string;
  name: string;
  edition: string;
  licence: string;
  url: string;
}
export interface SemanticRelation {
  id: string | null;
  words: string[];
}
export interface SemanticSense {
  senseId: string | null;
  synsetId: string | null;
  lemma: string;
  pos: PartOfSpeech;
  definitions: string[];
  examples: string[];
  synonyms: string[];
  antonyms: string[];
  related: Record<string, { total: number; items: SemanticRelation[] }>;
}
export interface SemanticOptions {
  context?: string;
  partOfSpeech?: PartOfSpeech;
  limit?: number;
}
export interface RankedSense extends SemanticSense {
  relevance: { score: number; evidence: string[] };
}
export interface SemanticLookup {
  query: string;
  matchedForm: string;
  match: 'exact' | 'inflected';
  source: SemanticSource;
  senses: RankedSense[];
  totalSenses: number;
  selection: 'context-supported' | 'ambiguous' | 'no-context' | 'single-sense';
  suggestedSenseId: string | null;
}

const STOP = new Set('a an the and or of in at on from to for with as by about is are was were be been being it its this that these those i me my we our you your he his she her they their them has have had do does did will would can could should may might not no but if then very more most all some any one two use used using'.split(' '));
/** Exact lookup supports conservative multiword phrases, apostrophes and hyphens. */
export function normaliseSemanticWord(value: string): string | null {
  if (value.length > 80) return null;
  const clean = value.trim().normalize('NFC').replace(/[’]/g, "'").replace(/ +/g, ' ').toLowerCase();
  return clean.length <= 80 && /^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*){0,4}$/.test(clean) ? clean : null;
}

const words = (value: string) => [...new Set((value.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [])
  .filter(w => w.length >= 3 && !STOP.has(w)))];
const terms = (items: string[]) => new Set(items.flatMap(words));
// Only inflection-like alternatives count as shared evidence. Derivational
// guesses such as 'closer' -> 'close' cannot become two independent signals.
const expand = (word: string) => [word, ...(/(?:s|ed|ing)$/.test(word) ? baseForms(word).slice(1).filter(w => w.length >= 3) : [])];
const distinctFrom = (evidence:string[], other:string[]) => {
  const shared=new Set(other.flatMap(expand));
  return evidence.filter(word=>!expand(word).some(form=>shared.has(form)));
};
function relevance(sense: SemanticSense, context: string[], omitted: Set<string>) {
  const definitions = terms(sense.definitions);
  const examples = terms(sense.examples);
  const synonyms = terms(sense.synonyms);
  const related = terms(Object.entries(sense.related).filter(([k]) => ['hypernym', 'hyponym', 'similar', 'derivation'].includes(k)).flatMap(([, v]) => v.items.flatMap(item => item.words)));
  const evidence: string[] = [];
  let score = 0;
  const seenEvidence = new Set<string>();
  for (const word of context) {
    if (omitted.has(word)) continue;
    const variants = expand(word);
    if (variants.some(form=>seenEvidence.has(form)||omitted.has(form))) continue;
    const weight = variants.some(x => definitions.has(x)) ? 4 : variants.some(x => examples.has(x)) ? 3 :
      variants.some(x => synonyms.has(x)) ? 3 : variants.some(x => related.has(x)) ? 1 : 0;
    if (weight) { score += weight; evidence.push(word); variants.forEach(form=>seenEvidence.add(form)); }
  }
  return { score, evidence };
}

/** The source loader is injected. No network, writes, correction, or global caching here. */
export function createSemanticLexicon(source: SemanticSource, load: (form: string) => Promise<SemanticSense[] | null>) {
  async function lookup(word: string, options: SemanticOptions = {}): Promise<SemanticLookup | null> {
    const query = normaliseSemanticWord(word);
    if (!query || (options.partOfSpeech && !['n', 'v', 'a', 'r'].includes(options.partOfSpeech))) return null;
    // Exact entries always win. The fallback is an explicitly labelled candidate, not
    // a new spelling assertion. Don't stem multiword phrases or derivational suffixes.
    const candidates = query.includes(' ') ? [query] : baseForms(query).filter((f, i) => i === 0 ||
      /(?:s|ed|ing)$/.test(query) && f.length >= 3);
    let matchedForm = query;
    let senses: SemanticSense[] = [];
    for (const form of candidates) {
      const result = await load(form);
      if (result?.length) { matchedForm = form; senses = result; break; }
    }
    // Exact entries are authoritative. Only an otherwise unresolved
    // comparative/superlative may use a verified adjective/adverb lemma.
    if(!senses.length&&!query.includes(' ')&&(!options.partOfSpeech||options.partOfSpeech==='a'||options.partOfSpeech==='r')){
      for(const form of comparativeForms(query)){
        const result=(await load(form))?.filter(s=>(s.pos==='a'||s.pos==='r')&&(!options.partOfSpeech||s.pos===options.partOfSpeech));
        if(result?.length){matchedForm=form;senses=result;break;}
      }
    }
    if (options.partOfSpeech) senses = senses.filter(s => s.pos === options.partOfSpeech);
    if (!senses.length) return null;
    const contextText=maskNonProse((options.context ?? '').slice(0, 512));
    const context = words(contextText).slice(0, 64);
    // Lexical overlap cannot resolve scope or contrast reliably. Abstain rather
    // than claim a meaning for a negated or explicitly contrasted passage.
    const contrast = /\b(?:not|never|no|without|rather than|instead of)\b|n['’]t\b/i.test(contextText);
    const omitted = new Set([...words(query), ...words(matchedForm), ...baseForms(query)]);
    const ranked = senses.map(sense => ({
      ...sense, definitions:[...sense.definitions], examples:[...sense.examples],
      synonyms:[...sense.synonyms], antonyms:[...sense.antonyms],
      related:Object.fromEntries(Object.entries(sense.related).map(([k,v])=>[k,{
        total:v.total,items:v.items.map(item=>({id:item.id,words:[...item.words]})),
      }])),
      relevance: relevance(sense, context, omitted),
    }))
      .sort((a, b) => b.relevance.score - a.relevance.score);
    const top = ranked[0];
    const runner = ranked[1];
    const selected = ranked.length === 1 ? 'single-sense' : !context.length ? 'no-context' :
      !contrast && top.relevance.evidence.length >= 2 && top.relevance.score >= 5 &&
      ranked.slice(1).every(candidate=>distinctFrom(top.relevance.evidence,candidate.relevance.evidence).length>=2) &&
      top.relevance.score - (runner?.relevance.score ?? 0) >= 2 ? 'context-supported' : 'ambiguous';
    const limit = Number.isInteger(options.limit) ? Math.min(30, Math.max(1, options.limit!)) : 12;
    return {
      query, matchedForm, match: query === matchedForm ? 'exact' : 'inflected',
      source: { ...source }, totalSenses: ranked.length, senses: ranked.slice(0, limit),
      selection: selected, suggestedSenseId: selected === 'context-supported' || selected === 'single-sense' ? top.senseId : null,
    };
  }
  return { lookup };
}

export const PRINCETON_SEMANTIC_SOURCE: SemanticSource = {
  id: 'princeton-wordnet-3.1', name: 'Princeton WordNet (existing KaiLexicon thesaurus)', edition: '3.1',
  licence: 'WordNet licence; original notice required', url: 'https://wordnet.princeton.edu/',
};

/** Existing compact shards remain the fallback; never invent upstream synset identifiers. */
export function createLegacySemanticLexicon(thesaurus: { lookUp(word: string): Promise<ThesaurusEntry | null> }) {
  return createSemanticLexicon(PRINCETON_SEMANTIC_SOURCE, async form => {
    if (form.includes(' ')) return null;
    const entry = await thesaurus.lookUp(form);
    if (!entry || entry.word !== form) return null;
    return entry.senses.map(s => ({
      senseId: null, synsetId: null, lemma: entry.word, pos: s.pos, definitions: [s.gloss], examples: [],
      synonyms: s.synonyms, antonyms: s.antonyms,
      related: { hypernym: { total: s.broader.length, items: s.broader.map(w => ({ id: null, words: [w] })) } },
    }));
  });
}

const NOUN_CUE = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'every', 'each', 'no', 'any', 'some', 'another', 'per', 'of', 'whose', 'first', 'last', 'next']);
const VERB_CUE = new Set(['to', 'will', 'would', 'can', 'could', 'should', 'must', 'may', 'might', 'shall', 'please', 'we', 'they',
  'i', 'you', 'he', 'she', "don't", "didn't", "doesn't", "won't", "can't", "couldn't", "wouldn't", "shouldn't", "let's", 'not']);

/**
 * Whether the word at `at` in `text` is used as a noun or a verb, from the word before it:
 * "an estimate", "the report" → noun; "we estimate", "will report", "to contract" → verb.
 * A determiner two words back counts too ("a quick check"). Returns null when the words around
 * it do not settle it ("pipes contract as they cool"), so the thesaurus keeps its usual order.
 */
export function partOfSpeechFromContext(text: string, at: number): { pos: 'n' | 'v'; cue: string } | null {
  if (!(at >= 0 && at <= text.length)) return null;
  const before = text.slice(Math.max(0, at - 60), at).replace(/[’]/g, "'");
  if (/[.!?;:()"“”]\s*$/.test(before) || !before.trim()) return null; // sentence start: no cue
  const prior = before.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
  const prev = prior.at(-1), prev2 = prior.at(-2);
  if (!prev || /[,]\s*$/.test(before)) return null;
  if (/'s$/.test(prev)) return { pos: 'n', cue: prev };
  if (VERB_CUE.has(prev)) return { pos: 'v', cue: prev };
  if (NOUN_CUE.has(prev)) return { pos: 'n', cue: prev };
  if (prev2 && NOUN_CUE.has(prev2) && prev2 !== 'of' && !/(?:ly|ing|ed)$/.test(prev)) return { pos: 'n', cue: `${prev2} ${prev}` };
  return null;
}
