/**
 * One-tap corrections (Fix All, Fix Grammar, Fix Spelling): which findings are safe to apply
 * without asking, and which stay for the person to review.
 *
 * A rule is eligible only if, on the benchmark's practice data, it never fired on the 1,000
 * correct news sentences and its first suggestion gave exactly the right sentence every time
 * it fired on the grammar practice cases (docs/KAIPROOFREAD_FIX_ALL.md has the figures).
 * Shared by KaiWriter's Fix All and the local API's /v1/correct.
 * Dictionary spelling, clarity, style and UK/US variants all raise false alarms on correct
 * text, so they are never applied here. Rules that restructure a sentence (comma splices,
 * run-ons, fragments) are left for review because they change more than a word.
 *
 * Each eligible change is also skipped, and left for review, if it would touch a number,
 * an amount, a date, an address, an e-mail or web address, quoted text, or a capitalised
 * name in the middle of a sentence, or if it overlaps another change.
 */
/** The parts of a finding a fix plan needs: the app's WritingIssue and the engine's findings both fit. */
export interface FixableFinding { offset: number; length: number; original: string; suggestions: string[]; rule?: string }

export type FixMode = 'all' | 'grammar' | 'spelling';

const GRAMMAR = new Set([
  'advice-advise', 'agreement', 'agreement-compound', 'agreement-of-phrase', 'agreement-singular-subject',
  'apostrophe-plural', 'article', 'article-role', 'article-uncountable', 'be-agree', 'borrow-lend',
  'capital-language', 'conditional-had', 'conditional-were', 'conditional-will', 'confused-breathe',
  'confused-lose', 'confused-word', 'discuss-about', 'do-base-form', 'double-comparative', 'double-negative',
  'double-negative-hardly', 'double-superlative', 'each-of-singular', 'everyday', 'homophone-hear',
  'homophone-its', 'homophone-passed', 'homophone-write', 'its-possessive', 'lets-apostrophe',
  'modal-base-form', 'modal-of', 'modal-to', 'off-of', 'passive-participle', 'peoples', 'perfect-participle',
  'plural-after-number', 'plural-subject', 'possessive-apostrophe', 'preposition-collocation',
  'progressive-ing', 'pronoun-i', 'pronoun-object', 'pronoun-subject', 'pronoun-their', 'question-mark',
  'repeated-word', 'singular-noun', 'space-after-stop', 'space-before-punctuation', 'suggest-that',
  'tense-past-time', 'than-then', 'their-there', 'their-theyre', 'there-is-plural', 'theyre-their',
  'third-person-s', 'verb-past-participle', 'whose-whos', 'your-youre',
]);
/** Known misspellings of real words ("alot", "untill"), not the dictionary's guesses. */
const SPELLING = new Set(['nonword-form', 'alot']);
/** Rules that may change the capital of a word, so the name check below does not apply. */
const CAPITALS = new Set(['capital-language', 'pronoun-i']);

export const isEligibleRule = (rule: string | undefined, mode: FixMode) =>
  !!rule && ((mode !== 'spelling' && GRAMMAR.has(rule)) || (mode !== 'grammar' && SPELLING.has(rule)));

const PROTECTED = /[\p{N}£$€¥%@/\\#&]|https?:|www\./u;
const QUOTES: [string, string][] = [['“', '”'], ['"', '"'], ['‘', '’']];

/** True when `at` sits between an opening and a closing quotation mark on the same line. */
function insideQuote(text: string, at: number): boolean {
  const start = Math.max(text.lastIndexOf('\n', at - 1) + 1, 0);
  const endLine = text.indexOf('\n', at);
  const line = text.slice(start, endLine < 0 ? text.length : endLine), i = at - start;
  for (const [open, close] of QUOTES) {
    if (open === close) {
      const before = line.slice(0, i).split(open).length - 1;
      if (before % 2 === 1 && line.indexOf(close, i) >= 0) return true;
    } else {
      // ‘ is also an apostrophe; only count it when it opens a quotation (after a space or line start).
      const opens = open === '‘' ? [...line.slice(0, i).matchAll(/(^|\s)‘/g)].length : line.slice(0, i).split(open).length - 1;
      const closes = open === '‘' ? [...line.slice(0, i).matchAll(/’(?=\s|[.,;:!?]|$)/g)].length : line.slice(0, i).split(close).length - 1;
      if (opens > closes) return true;
    }
  }
  return false;
}

function sentenceStart(text: string, at: number): boolean {
  const before = text.slice(0, at).trimEnd();
  return before === '' || /[.!?:\n]["”’)]?$/.test(before);
}

export interface Fix { offset: number; length: number; original: string; replacement: string; rule: string }
export interface FixPlan { fixes: Fix[]; held: number; reasons: Record<string, number> }

/**
 * Splits `issues` found in `text` into changes to apply now and a count of those left for review.
 * `held` counts every finding not applied (low confidence or protected), so it matches what the
 * person will still see underlined.
 */
export function planFixes(text: string, issues: readonly FixableFinding[], mode: FixMode): FixPlan {
  const fixes: Fix[] = [];
  const reasons: Record<string, number> = {};
  const hold = (why: string) => { reasons[why] = (reasons[why] ?? 0) + 1; };
  const sorted = [...issues].sort((a, b) => a.offset - b.offset || a.length - b.length);
  for (const issue of sorted) {
    const replacement = issue.suggestions[0];
    if (!isEligibleRule(issue.rule, mode)) { hold('needs review'); continue; }
    if (replacement === undefined) { hold('no single fix'); continue; }
    const original = text.slice(issue.offset, issue.offset + issue.length);
    if (original !== issue.original) { hold('text changed'); continue; }
    if (PROTECTED.test(original) || PROTECTED.test(replacement)) { hold('numbers, amounts or addresses'); continue; }
    if (insideQuote(text, issue.offset)) { hold('quoted text'); continue; }
    // A capitalised word in the middle of a sentence is probably a name: leave it alone.
    if (!CAPITALS.has(issue.rule ?? '') && /\p{Lu}/u.test(original) && !sentenceStart(text, issue.offset) && original !== 'I') { hold('names'); continue; }
    const last = fixes[fixes.length - 1];
    if (last && issue.offset < last.offset + last.length) { hold('overlaps another fix'); continue; }
    fixes.push({ offset: issue.offset, length: issue.length, original, replacement, rule: issue.rule ?? '' });
  }
  const held = Object.values(reasons).reduce((a, b) => a + b, 0);
  return { fixes, held, reasons };
}

/** The text with every planned fix applied (used by tests and to check a plan before applying it). */
export function applyPlan(text: string, fixes: Fix[]): string {
  let out = text;
  for (const f of [...fixes].sort((a, b) => b.offset - a.offset)) out = out.slice(0, f.offset) + f.replacement + out.slice(f.offset + f.length);
  return out;
}
