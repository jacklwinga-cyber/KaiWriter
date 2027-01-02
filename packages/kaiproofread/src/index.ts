/**
 * KaiProofread: the offline writing engine shared by KaiWriter, KaiNotes
 * and KaiKeys. Pure TypeScript with no dependencies: it runs in a browser,
 * a web worker, Node or a serverless function, and never sends text
 * anywhere.
 *
 *   import { proofread } from '@kainoter/kaiproofread';
 *   const { findings, readability, tone } = proofread(text, { language: 'en-GB', tone: 'formal' });
 */
import { englishGrammarFindings, documentConsistencyFindings, type GrammarFinding } from './grammar.js';
import { vocabularyFindings } from './vocabulary.js';
import { clarityFindings, toneFindings, toneProfile, type ToneGoal, type ToneProfile } from './clarityTone.js';
import { analyzeReadability, type ReadabilityStats } from './readability.js';
import { englishVariantFor, findVariantSpellings } from './englishVariants.js';
import type { WritingIssueKind } from './types.js';

export type { WritingIssueKind } from './types.js';
export type { GrammarFinding } from './grammar.js';
export type { ToneGoal, ToneProfile, StyleFinding, StyleKind } from './clarityTone.js';
export type { ReadabilityStats } from './readability.js';
export type { EnglishVariant, VariantMatch } from './englishVariants.js';
export { englishGrammarFindings, documentConsistencyFindings, ADDRESS_RULES, webAddressFindings, fixWebAddresses, emailAddressFindings, fixEmailAddresses } from './grammar.js';
export { sentenceGrammarFindings, tokenize, sentences, type Token, type Tag } from './sentence.js';
export { contextGrammarFindings } from './context.js';
export { vocabularyFindings } from './vocabulary.js';
export { clarityFindings, toneFindings, toneProfile, TONE_GOALS, matchCase } from './clarityTone.js';
export { analyzeReadability, countSyllables } from './readability.js';
export { englishVariantFor, findVariantSpellings } from './englishVariants.js';
export { guardCorrection, factChanges, type GuardResult } from './correctionGuard.js';
export { detectLanguage, type DetectedLanguage, type LanguageGuess } from './languageDetect.js';
export { planFixes, applyPlan, isEligibleRule, type Fix, type FixPlan, type FixMode, type FixableFinding } from './fixPlan.js';

import { ENGINE_VERSION } from './version.js';
export { ENGINE_VERSION } from './version.js';
export { localRewrite, LOCAL_REWRITE_STYLES, LOCAL_REWRITE_MAX_CHARS, type LocalRewriteStyle, type LocalRewriteResult } from './localRewrite.js';
export { rulesData, type RulesData } from './rulesData.js';
export { spellingFindings, rankSuggestions, editDistance, typingDistance, missingSpace, nearWords, FREQUENT_WORDS, maskNonProse, isProseRange, type SpellDictionary, type SpellingOptions, type RememberedCorrection } from './spelling.js';
export { contextualWordReviewFindings, type WordReviewFinding } from './realWordReview.js';
export { rankThesaurusAlternatives } from './thesaurusContext.js';
export { contextualThesaurus, type ContextualThesaurusResult } from './contextualThesaurus.js';
export { reviewInflectedAlternatives, type ReviewInflection, type InflectedAlternatives } from './thesaurusInflections.js';
export { baseForms, createThesaurus, POS_LABELS, type ThesaurusEntry, type ThesaurusSense, type ThesaurusShard, type PartOfSpeech } from './lexicon.js';
export { MODERN_VOCABULARY_COUNTS, isModernWord, modernVocabularyEntries } from './modernVocabulary.js';
export { createVocabularyCatalog, CATALOG_SOURCES, type CatalogEntry, type CatalogLanguage, type CatalogSource, type CompletionOptions } from './catalog.js';
export { splitIntoChunks, type TextChunk } from './chunks.js';
import { contextualWordReviewFindings } from './realWordReview.js';
import { spellingFindings, maskNonProse, isProseRange, type SpellDictionary, type RememberedCorrection } from './spelling.js';
import { splitIntoChunks } from './chunks.js';

export interface ProofreadOptions {
  /** BCP 47 code. The rules are English; other languages get readability only. Default en-GB. */
  language?: string;
  /** Which groups of checks to run. All on by default. */
  checks?: Partial<Record<'grammar' | 'spelling' | 'punctuation' | 'clarity' | 'tone', boolean>>;
  /** Include consistency suggestions (when clarity checks are enabled). Default true. */
  consistency?: boolean;
  /** Tone goal for tone suggestions. Default neutral (tone checks only flag shouting). */
  tone?: ToneGoal;
  /** Writing style for clarity suggestions, e.g. 'academic' or 'business'. */
  style?: string;
  /** At most this many findings (default 200). */
  limit?: number;
  /** A dictionary for spelling. Without one, spelling covers UK/US variants only. */
  dictionary?: SpellDictionary;
  /** Words the person has accepted; never reported as misspelt. */
  accepted?: Iterable<string>;
  /** Explicit personal vocabulary candidates; must also appear in accepted. */
  personal?: Iterable<string>;
  /** Explicit, local correction choices for review ranking. */
  rememberedCorrections?: readonly RememberedCorrection[];
  /** Commonness rank for ordering spelling suggestions (smaller is more common). */
  rank?: (word: string) => number | undefined;
  /** Spelling results kept between calls, so repeated words are looked up once. */
  spellCache?: Map<string, string[] | null>;
  /** Explicit opt-in to experimental two-sided word choice review. */
  contextualWordReview?: boolean;
}

export interface Finding {
  /** Stable rule id, e.g. 'article', 'misheard-phrase', 'passive-voice'. */
  rule: string;
  kind: WritingIssueKind;
  message: string;
  /** UTF-16 offset and length in the input text. */
  offset: number;
  length: number;
  original: string;
  suggestions: string[];
  /** Strong, locale-verified contextual spelling leader; preserve its rank over remembered alternatives. */
  contextualFirst?: true;
}

export interface ProofreadResult {
  engine: string;
  language: string;
  findings: Finding[];
  readability: ReadabilityStats;
  tone: ToneProfile | null;
}

const overlaps = (a: Finding, b: Finding) => a.offset < b.offset + b.length && b.offset < a.offset + a.length;

/** Check `text` and return findings in document order, with readability and a tone summary. */
export function proofread(text: string, options: ProofreadOptions = {}): ProofreadResult {
  const language = options.language ?? 'en-GB';
  const on = (k: keyof NonNullable<ProofreadOptions['checks']>) => options.checks?.[k] !== false;
  const limit = options.limit ?? 200;
  const english = /^en(?:-|$)/i.test(language);
  const masked = maskNonProse(text);
  const accepted = new Set(Array.from(options.accepted ?? [], (w) => w.toLowerCase()));
  const found: Finding[] = [];
  const take = (f: Finding) => { if (found.length < limit && isProseRange(text, masked, f.offset, f.length) && !(f.kind === 'spelling' && accepted.has(f.original.toLowerCase())) && !found.some((g) => overlaps(f, g))) found.push(f); };
  const wanted = (kind: WritingIssueKind) =>
    kind === 'grammar' ? on('grammar') : kind === 'spelling' ? on('spelling') : kind === 'punctuation' ? on('punctuation') : kind === 'tone' ? on('tone') : on('clarity');

  if (english) {
    const grammar: GrammarFinding[] = englishGrammarFindings(text, { consistency: options.consistency, language });
    for (const f of grammar) if (wanted(f.kind)) take(f);
    if (on('grammar')) for (const f of vocabularyFindings(text).filter((v) => v.rule === 'repeated-word')) take(f);
    if (options.dictionary && on('spelling')) {
      for (const f of spellingFindings(text, options.dictionary, { language, accepted, personal: options.personal, rememberedCorrections: options.rememberedCorrections, rank: options.rank, limit, cache: options.spellCache })) take(f);
    }
    const variant = englishVariantFor(language);
    if (variant && on('spelling')) {
      for (const m of findVariantSpellings(text, variant)) {
        take({ rule: 'variant-spelling', kind: 'spelling', offset: m.offset, length: m.original.length, original: m.original, suggestions: [m.replacement],
          message: m.message ?? (variant === 'en-GB' ? 'US spelling. In UK English this is spelled differently.' : 'UK spelling. In US English this is spelled differently.') });
      }
    }
    if (options.contextualWordReview && options.dictionary && on('grammar') && found.length < limit) for (const f of contextualWordReviewFindings(text,options.dictionary,{language,accepted,limit:Math.min(200,limit)})) take(f);
    if (on('clarity')) for (const f of clarityFindings(text, { style: options.style, language })) take({ ...f, rule: f.kind });
    if (on('tone')) for (const f of toneFindings(text, options.tone ?? 'neutral')) take({ ...f, rule: 'tone' });
  }
  found.sort((a, b) => a.offset - b.offset || a.length - b.length);
  return {
    engine: `kaiproofread@${ENGINE_VERSION}`,
    language,
    findings: found,
    readability: analyzeReadability(text),
    tone: english ? toneProfile(text, options.tone ?? 'neutral') : null,
  };
}

export interface DocumentProgress {
  /** Chunks checked so far, and in all. */
  done: number;
  total: number;
  /** The new findings from this chunk, with offsets in the whole text. */
  findings: Finding[];
}

/**
 * Proofread a whole document of any length, a chunk at a time. Yields after each chunk so a
 * worker can report progress or stop early; findings carry offsets in the whole text. The
 * dictionary's word cache is shared across chunks.
 */
export function* proofreadDocument(text: string, options: ProofreadOptions & { chunkSize?: number } = {}): Generator<DocumentProgress, void, void> {
  const chunks = splitIntoChunks(text, options.chunkSize);
  const spellCache = options.spellCache ?? new Map<string, string[] | null>();
  const accepted = [...(options.accepted ?? [])];
  const personal = [...(options.personal ?? [])];
  const masked = maskNonProse(text);
  const global = chunks.length > 1 && options.consistency !== false && options.checks?.clarity !== false && /^en(?:-|$)/i.test(options.language ?? 'en-GB')
    ? documentConsistencyFindings(text) : [];
  let left = options.limit ?? 5000;
  for (let i = 0; i < chunks.length; i += 1) {
    const { start, text: part } = chunks[i];
    const found = left > 0 ? proofread(masked.slice(start, start + part.length), { ...options, accepted, personal, spellCache, limit: left, consistency: chunks.length === 1 ? options.consistency : false }).findings
      .map(f => ({ ...f, offset: f.offset + start }))
      .filter(f => isProseRange(text, masked, f.offset, f.length)) : [];
    // Report global consistency once and avoid competing with corrections.
    // A cross-boundary phrase is emitted only if contained in this chunk.
    for (const f of global) {
      if (found.length >= left) break;
      if (f.offset >= start && f.offset + f.length <= start + part.length && !found.some(g => overlaps(f, g))) found.push(f);
    }
    found.sort((a, b) => a.offset - b.offset);
    left -= found.length;
    yield { done: i + 1, total: chunks.length, findings: found };
  }
}

export { protectedSpans, touchesLiteral, makeLiteralSlicer, type LiteralSpan } from './literalSpans.js';
export { countFormPreference, completionContextSupport } from './adaptiveVocabulary.js';
export { contextFollowers, phraseContextFollowers, type PhraseContext } from './contextPrediction.js';
export { previewSafeCorrections, type CorrectionPreview, type SafeCorrection } from './autocorrect.js';
export { createSemanticLexicon, createLegacySemanticLexicon, normaliseSemanticWord, PRINCETON_SEMANTIC_SOURCE,
  type SemanticSource, type SemanticSense, type SemanticRelation, type SemanticLookup, type SemanticOptions, type RankedSense } from './semanticLexicon.js';
export { listProfessionalPacks, professionalInfo, lookupProfessional, searchProfessional, findProfessionalTerms, contextualProfessional, exportProfessionalPack, PROFESSIONAL_PACK_ENGINE_VERSION,
  type ProfessionalContextResult, type ProfessionalEntry, type ProfessionalEvidence, type ProfessionalMatch, type ProfessionalPackId, type ProfessionalOptions } from './professional.js';

export { GLOSSARY_LIMITS, listDictionarySources, parseDictionaryGlossary, validateDictionaryGlossaries, glossarySummary, lookupGlossaries, createDictionaryConnect,
  type DictionarySourceDescriptor, type DictionaryGlossary, type GlossaryEntry, type GlossarySummary, type GlossaryReference, type DictionaryLookup, type DictionaryConnectOptions } from "./dictionaryConnect.js";

export { contextualGrammarFindings, type ContextFinding, type ContextCategory } from './contextualGrammar.js';
