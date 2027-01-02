/**
 * The offline proofreading pipeline as pure functions. Everything the checks need from the
 * person's settings travels in a ProofContext, so the same code runs in the editor and in the
 * background language worker (which cannot read browser storage).
 */
import type { WritingIssue } from './writingAssist';
import { maskNonProse, isProseRange } from '../../packages/kaiproofread/src/spelling';
import { REPEAT_OK } from '../../packages/kaiproofread/src/vocabulary';
import { ADDRESS_RULES } from '../../packages/kaiproofread/src/grammar';
export { ADDRESS_RULES };
import type { WritingIssueKind } from '../../packages/kaiproofread/src/types';
import { advancedGrammarIssues } from './advancedGrammar';
import { loadAdvancedPreferences, activeDictionaryAddons, type AdvancedPreferences, type DictionaryAddon } from './advancedWriting';
import { TYPO_CORRECTIONS, loadWritingPreferences } from './writingPreferences';
import { clarityFindings, toneFindings } from './clarityTone';
import type { SpellingMatch } from './spellingEngine';

export interface ProofContext {
  language: string;
  prefs: AdvancedPreferences;
  /** Enabled dictionary add-ons for this language. */
  addons: DictionaryAddon[];
  /** Personal dictionary and add-on words, which are never reported as misspelt. */
  accepted: string[];
  /** Explicit personal words, a subset of accepted; only these can become custom suggestions. */
  personalWords?: string[];
  /** Clarity, style and tone suggestions as well as corrections. */
  includeSuggestions: boolean;
  /** Chunked document checks handle consistency once across all chunks. */
  consistency?: boolean;
}

/** The context from the person's saved settings (main thread only). */
export function loadProofContext(language = 'en-GB', includeSuggestions = true): ProofContext {
  const addons = activeDictionaryAddons(language);
  const personalWords = loadWritingPreferences().words;
  return {
    language,
    prefs: loadAdvancedPreferences(),
    addons,
    accepted: [...personalWords, ...addons.flatMap((a) => a.words)],
    personalWords,
    includeSuggestions,
  };
}

export function snippet(text: string, offset: number, length: number): string {
  const pad = 28;
  const start = Math.max(0, offset - pad);
  const end = Math.min(text.length, offset + length + pad);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

export function dedupeIssues(issues: WritingIssue[]): WritingIssue[] {
  const seen = new Set<string>();
  const result: WritingIssue[] = [];
  for (const issue of issues.sort((a, b) => a.offset - b.offset || b.suggestions.length - a.suggestions.length)) {
    const key = `${issue.offset}:${issue.length}:${issue.message.slice(0, 40)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(issue);
  }
  return result;
}

/** Drop accepted words and the kinds of check the person has switched off. */
export function filterIssues(issues: WritingIssue[], ctx: Pick<ProofContext, 'prefs' | 'accepted'>): WritingIssue[] {
  const accepted = new Set(ctx.accepted.map((w) => w.toLowerCase()));
  const p = ctx.prefs;
  return dedupeIssues(issues)
    .filter((i) => !(i.kind === 'spelling' && accepted.has(i.original.toLowerCase())))
    .filter((i) => i.kind === 'spelling' || (i.kind === 'grammar' && p.grammar) || (i.kind === 'punctuation' && p.punctuation)
      || (['style', 'clarity'].includes(i.kind) && p.clarity) || i.kind === 'tone');
}

/** Offline clarity, style and tone suggestions, as set in the proofreading settings. */
export function styleIssues(text: string, language = 'en-GB', prefs: AdvancedPreferences = loadAdvancedPreferences()): WritingIssue[] {
  if (!language.startsWith('en')) return [];
  const found = [
    ...(prefs.clarity ? clarityFindings(text, { style: prefs.style, strict: prefs.strict, language }) : []),
    ...toneFindings(text, prefs.tone),
  ];
  const masked = maskNonProse(text);
  return found.filter((f) => isProseRange(text, masked, f.offset, f.length)).map((f, i) => ({
    id: `local-${f.kind}-${f.offset}-${i}`,
    kind: f.kind,
    message: f.message,
    context: snippet(text, f.offset, f.length),
    offset: f.offset,
    length: f.length,
    original: f.original,
    suggestions: f.suggestions,
    source: 'local' as const,
    rule: f.kind,
  }));
}

/** Common typos, repeated words and repeated punctuation. */
export function localGrammarIssues(text: string, language = 'en-GB', acceptedWords?: string[]): WritingIssue[] {
  const issues: WritingIssue[] = [];
  const add = (offset: number, original: string, suggestion: string, message: string, kind: WritingIssueKind = 'spelling', rule = 'spelling') =>
    issues.push({ id: `offline-${offset}-${issues.length}`, offset, length: original.length, original, suggestions: [suggestion], message, kind, context: snippet(text, offset, original.length), source: 'local', rule });
  const accepted = new Set((acceptedWords ?? loadProofContext(language).accepted).map((w) => w.toLowerCase()));
  for (const match of text.matchAll(/\b[A-Za-z]+\b/g)) {
    const word = match[0].toLowerCase();
    const fixed = Object.hasOwn(TYPO_CORRECTIONS, word) && !accepted.has(word) ? TYPO_CORRECTIONS[word] : null;
    if (fixed) add(match.index!, match[0], /^[A-Z]/.test(match[0]) ? fixed[0].toUpperCase() + fixed.slice(1) : fixed, 'Possible spelling error.');
  }
  for (const match of text.matchAll(/\b([A-Za-z]{2,})([ \t]+)\1\b/gi)) {
    const second = match[0].slice(match[1].length + match[2].length);
    if (/^[A-Z]/.test(second)) continue; // a title or name: "Really Really Love You", "Duran Duran"
    if (/^(?:had|that)$/i.test(match[1]) || REPEAT_OK.has(match[1].toLowerCase())) continue; // "We had had the keys": good English
    add(match.index!, match[0], match[1], 'Repeated word.', 'grammar', 'repeated-word');
  }
  for (const match of text.matchAll(/([,;:!?])\1+/g)) add(match.index!, match[0], match[1], 'Repeated punctuation.', 'punctuation', 'doubled-punctuation');
  const masked = maskNonProse(text);
  return issues.filter((f) => ADDRESS_RULES.has(f.rule ?? '') || isProseRange(text, masked, f.offset, f.length));
}

/** Every offline check on one passage, given its dictionary spelling results. */
export function offlineIssues(text: string, ctx: ProofContext, spelling: SpellingMatch[]): WritingIssue[] {
  const basic = localGrammarIssues(text, ctx.language, ctx.accepted);
  const rules = [...basic, ...advancedGrammarIssues(text, ctx.language, ctx).filter((i) => !basic.some((b) => i.offset < b.offset + b.length && i.offset + i.length > b.offset))];
  const dictionary = spelling
    .filter((m) => !rules.some((r) => r.offset === m.offset && (r.kind === 'spelling' || (r.length === m.original.length && /^(?:context-contraction-|context-spell-)/.test(r.rule ?? '')))))
    .map((m) => ({
      id: `dictionary-${m.offset}`, offset: m.offset, length: m.original.length, original: m.original, suggestions: m.suggestions,
      message: 'Possible spelling error. Choose a replacement or add this word to your dictionary.',
      kind: 'spelling' as const, context: snippet(text, m.offset, m.original.length), source: 'local' as const, rule: 'spelling', ...(m.contextualFirst?{contextualFirst:true as const}:{}),
    }));
  return filterIssues([...rules, ...dictionary, ...(ctx.includeSuggestions ? styleIssues(text, ctx.language, ctx.prefs) : [])], ctx);
}
