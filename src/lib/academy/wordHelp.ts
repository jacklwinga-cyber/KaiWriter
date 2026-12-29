/**
 * Ask Kai word help (KaiProofread Phase 15.4): spelling, meanings, other words and British or
 * American spellings, answered on this device from KaiProofread's dictionary, the WordNet
 * thesaurus and KaiProofread's UK/US spelling list. No AI service and no internet connection
 * are needed, and only the one word asked about is looked up.
 */
import type { WritingIssue } from '../writingAssist';
import type { ThesaurusEntry } from '../thesaurus';
import { POS_LABELS } from '../thesaurus';
import { VARIANT_PAIRS } from '../../../packages/kaiproofread/src/englishVariants';

export type WordQuestion =
  | { kind: 'spell'; word: string }
  | { kind: 'meaning'; word: string }
  | { kind: 'synonyms'; word: string }
  | { kind: 'variant'; word: string; want: 'en-GB' | 'en-US' };

const W = String.raw`["“‘']?([\p{L}][\p{L}'’-]{0,40}?)["”’']?`;
const PATTERNS: [RegExp, (m: RegExpExecArray) => WordQuestion][] = [
  [new RegExp(String.raw`\b(british|uk|english|american|us)\s+(?:english\s+)?(?:spelling|way to spell|word)\s+(?:of|for)\s+${W}(?=[\s?.!]|$)`, 'iu'), (m) => ({ kind: 'variant', word: m[2], want: /american|us/i.test(m[1]) ? 'en-US' : 'en-GB' })],
  [new RegExp(String.raw`\bhow (?:do (?:you|i|we) |to |does one )spell\s+${W}(?=[\s?.!]|$)`, 'iu'), (m) => ({ kind: 'spell', word: m[1] })],
  [new RegExp(String.raw`\bis\s+${W}\s+(?:spelt|spelled|a (?:real )?word|correct|right)\b`, 'iu'), (m) => ({ kind: 'spell', word: m[1] })],
  [new RegExp(String.raw`\b(?:what does|what's the meaning of|meaning of|define|definition of)\s+${W}(?:\s+mean)?(?=[\s?.!]|$)`, 'iu'), (m) => ({ kind: 'meaning', word: m[1] })],
  [new RegExp(String.raw`\b(?:another|other|different|better|similar) words? (?:for|to|than)\s+${W}(?=[\s?.!]|$)|\bsynonyms? (?:for|of)\s+${W}(?=[\s?.!]|$)`, 'iu'), (m) => ({ kind: 'synonyms', word: m[1] ?? m[2] })],
];

/** Recognises a question about one word, or returns null. */
export function parseWordQuestion(question: string): WordQuestion | null {
  const q = question.trim().slice(0, 300);
  for (const [re, make] of PATTERNS) { const m = re.exec(q); if (m) return make(m); }
  return null;
}

export interface WordHelp { question: WordQuestion; lines: string[]; words: string[]; source: string }
export interface WordHelpTools {
  /** Checks a short text on this device (KaiProofread). */
  check: (text: string, language: string) => Promise<WritingIssue[]>;
  /** Looks a word up in the thesaurus on this device. */
  lookUp: (word: string) => Promise<ThesaurusEntry | null>;
  language: string;
}

const LANGUAGE_NAME = (l: string) => (l.startsWith('en-US') ? 'American English' : 'British English');

export async function answerWord(q: WordQuestion, tools: WordHelpTools): Promise<WordHelp> {
  const word = q.word;
  if (q.kind === 'variant') {
    const lower = word.toLowerCase();
    const pair = VARIANT_PAIRS.find(([us, uk]) => us === lower || uk === lower);
    if (!pair) return { question: q, lines: [`KaiWriter’s list of British and American spellings has no other spelling for “${word}”. It may be spelt the same in both.`], words: [], source: 'KaiProofread’s UK and US spelling list' };
    const [us, uk] = pair;
    const wanted = q.want === 'en-GB' ? uk : us;
    return { question: q, lines: [`${q.want === 'en-GB' ? 'British' : 'American'} English: “${wanted}”.`, `British “${uk}”, American “${us}”.`], words: [wanted], source: 'KaiProofread’s UK and US spelling list' };
  }
  if (q.kind === 'spell') {
    const issues = (await tools.check(word, tools.language)).filter((i) => i.original.toLowerCase() === word.toLowerCase());
    const name = LANGUAGE_NAME(tools.language);
    if (!issues.length) return { question: q, lines: [`“${word}” is spelt correctly in ${name}.`], words: [word], source: 'KaiProofread’s dictionary on this device' };
    const variant = issues.find((i) => i.rule === 'variant-spelling');
    if (variant) return { question: q, lines: [`“${word}” is the ${tools.language.startsWith('en-US') ? 'British' : 'American'} spelling. In ${name} it is “${variant.suggestions[0]}”.`], words: variant.suggestions.slice(0, 1), source: 'KaiProofread’s UK and US spelling list' };
    const ideas = issues[0].suggestions.slice(0, 4);
    return { question: q, lines: [`“${word}” is not in KaiWriter’s ${name} dictionary.`, ideas.length ? `Did you mean: ${ideas.join(', ')}?` : 'KaiWriter has no suggestion for it. If it is a name or trade word, add it to your personal dictionary.'], words: ideas, source: 'KaiProofread’s dictionary on this device' };
  }
  const entry = await tools.lookUp(word);
  if (!entry || !entry.senses.length) return { question: q, lines: [`The thesaurus on this device has no entry for “${word}”. Check the spelling, or try the word without -s, -ed or -ing.`], words: [], source: 'WordNet thesaurus on this device' };
  const senses = entry.senses.slice(0, 4);
  if (q.kind === 'meaning') {
    return { question: q, lines: senses.map((s) => `${POS_LABELS[s.pos]}: ${s.gloss}`), words: [], source: 'WordNet thesaurus on this device (Princeton University licence)' };
  }
  const groups = senses.filter((s) => s.synonyms.length).map((s) => `As a ${POS_LABELS[s.pos]} (${s.gloss}): ${s.synonyms.slice(0, 6).join(', ')}`);
  const words = [...new Set(senses.flatMap((s) => s.synonyms))].slice(0, 12);
  return { question: q, lines: groups.length ? groups : [`The thesaurus knows “${entry.word}” but lists no other words for it.`], words, source: 'WordNet thesaurus on this device (Princeton University licence)' };
}
