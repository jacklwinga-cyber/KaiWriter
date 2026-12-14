/**
 * KaiProofread: the offline writing engine shared by KaiWriter, KaiNotes
 * and KaiKeys. Pure TypeScript with no dependencies: it runs in a browser,
 * a web worker, Node or a serverless function, and never sends text
 * anywhere.
 *
 *   import { proofread } from '@kainoter/kaiproofread';
 *   const { findings, readability, tone } = proofread(text, { language: 'en-GB', tone: 'formal' });
 */
import { englishGrammarFindings, type GrammarFinding } from './grammar.js';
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
export { englishGrammarFindings } from './grammar.js';
export { vocabularyFindings } from './vocabulary.js';
export { clarityFindings, toneFindings, toneProfile, TONE_GOALS, matchCase } from './clarityTone.js';
export { analyzeReadability, countSyllables } from './readability.js';
export { englishVariantFor, findVariantSpellings } from './englishVariants.js';

import { ENGINE_VERSION } from './version.js';
export { ENGINE_VERSION } from './version.js';
export { rulesData, type RulesData } from './rulesData.js';

export interface ProofreadOptions {
  /** BCP 47 code. The rules are English; other languages get readability only. Default en-GB. */
  language?: string;
  /** Which groups of checks to run. All on by default. */
  checks?: Partial<Record<'grammar' | 'spelling' | 'punctuation' | 'clarity' | 'tone', boolean>>;
  /** Tone goal for tone suggestions. Default neutral (tone checks only flag shouting). */
  tone?: ToneGoal;
  /** Writing style for clarity suggestions, e.g. 'academic' or 'business'. */
  style?: string;
  /** At most this many findings (default 200). */
  limit?: number;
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
  const english = language.toLowerCase().startsWith('en');
  const found: Finding[] = [];
  const take = (f: Finding) => { if (found.length < limit && !found.some((g) => overlaps(f, g))) found.push(f); };
  const wanted = (kind: WritingIssueKind) =>
    kind === 'grammar' ? on('grammar') : kind === 'spelling' ? on('spelling') : kind === 'punctuation' ? on('punctuation') : kind === 'tone' ? on('tone') : on('clarity');

  if (english) {
    const grammar: GrammarFinding[] = englishGrammarFindings(text);
    for (const f of grammar) if (wanted(f.kind)) take(f);
    if (on('grammar')) for (const f of vocabularyFindings(text).filter((v) => v.rule === 'repeated-word')) take(f);
    const variant = englishVariantFor(language);
    if (variant && on('spelling')) {
      for (const m of findVariantSpellings(text, variant)) {
        take({ rule: 'variant-spelling', kind: 'spelling', offset: m.offset, length: m.original.length, original: m.original, suggestions: [m.replacement],
          message: variant === 'en-GB' ? 'US spelling. In UK English this is spelled differently.' : 'UK spelling. In US English this is spelled differently.' });
      }
    }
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
