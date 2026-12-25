/**
 * Sentence-level grammar: rules that look at the words around a word, not just the word.
 *
 * A small tagger gives each token a rough word class from closed-class word lists (pronouns,
 * determiners, modals, prepositions…), irregular verb forms and word endings. The rules then
 * match short patterns of classes and words. As with the other offline rules, each pattern is
 * narrow on purpose: it should almost never fire on correct writing, even if that means missing
 * some errors.
 */
import type { GrammarFinding } from './grammar.js';

// ---------------------------------------------------------------- tokens and word classes

export type Tag = 'PRON_SUBJ' | 'PRON_OBJ' | 'DET' | 'POSS' | 'MODAL' | 'AUX' | 'PREP' | 'CONJ' | 'SUBORD' | 'VERB_PAST' | 'VERB_PART' | 'VERB_BASE' | 'VERB_S' | 'VERB_ING' | 'ADJ_CMP' | 'ADJ_SUP' | 'NUM' | 'WORD' | 'PUNCT';
export interface Token { text: string; lower: string; start: number; end: number; tag: Tag }

const SUBJECT = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);
const OBJECT = new Set(['me', 'him', 'her', 'us', 'them']);
const DETERMINERS = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'some', 'any', 'each', 'every', 'no', 'many', 'much', 'few', 'several', 'all', 'both']);
const POSSESSIVES = new Set(['my', 'your', 'his', 'its', 'our', 'their']);
const MODALS = new Set(['can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must']);
const AUX = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did']);
const PREPOSITIONS = new Set(['about', 'above', 'across', 'after', 'against', 'along', 'among', 'around', 'at', 'before', 'behind', 'below', 'beside', 'between', 'by', 'during', 'for', 'from', 'in', 'inside', 'into', 'near', 'of', 'off', 'on', 'onto', 'out', 'over', 'through', 'to', 'toward', 'towards', 'under', 'until', 'up', 'upon', 'with', 'within', 'without']);
const CONJUNCTIONS = new Set(['and', 'but', 'or', 'nor', 'so', 'yet', 'for']);
const SUBORDINATORS = new Set(['if', 'when', 'whenever', 'while', 'although', 'though', 'because', 'since', 'unless', 'after', 'before', 'as', 'once', 'until', 'whereas', 'whether', 'where', 'wherever']);

/** Irregular verbs: base, past, past participle (only where past and participle differ, or are often confused). */
const IRREGULAR: [string, string, string][] = [
  ['be', 'was', 'been'], ['begin', 'began', 'begun'], ['break', 'broke', 'broken'], ['choose', 'chose', 'chosen'],
  ['come', 'came', 'come'], ['do', 'did', 'done'], ['draw', 'drew', 'drawn'], ['drink', 'drank', 'drunk'],
  ['drive', 'drove', 'driven'], ['eat', 'ate', 'eaten'], ['fall', 'fell', 'fallen'], ['fly', 'flew', 'flown'],
  ['forget', 'forgot', 'forgotten'], ['give', 'gave', 'given'], ['go', 'went', 'gone'], ['grow', 'grew', 'grown'],
  ['hide', 'hid', 'hidden'], ['know', 'knew', 'known'], ['ride', 'rode', 'ridden'], ['ring', 'rang', 'rung'],
  ['rise', 'rose', 'risen'], ['run', 'ran', 'run'], ['see', 'saw', 'seen'], ['shake', 'shook', 'shaken'],
  ['sing', 'sang', 'sung'], ['sink', 'sank', 'sunk'], ['speak', 'spoke', 'spoken'], ['steal', 'stole', 'stolen'],
  ['swim', 'swam', 'swum'], ['take', 'took', 'taken'], ['tear', 'tore', 'torn'], ['throw', 'threw', 'thrown'],
  ['wake', 'woke', 'woken'], ['wear', 'wore', 'worn'], ['write', 'wrote', 'written'], ['freeze', 'froze', 'frozen'],
  ['bite', 'bit', 'bitten'], ['hit', 'hit', 'hit'], ['put', 'put', 'put'], ['make', 'made', 'made'], ['get', 'got', 'got'],
  ['have', 'had', 'had'], ['say', 'said', 'said'], ['tell', 'told', 'told'], ['think', 'thought', 'thought'],
  ['buy', 'bought', 'bought'], ['bring', 'brought', 'brought'], ['find', 'found', 'found'], ['leave', 'left', 'left'],
  ['feel', 'felt', 'felt'], ['keep', 'kept', 'kept'], ['meet', 'met', 'met'], ['pay', 'paid', 'paid'], ['send', 'sent', 'sent'],
  ['sit', 'sat', 'sat'], ['stand', 'stood', 'stood'], ['teach', 'taught', 'taught'], ['understand', 'understood', 'understood'],
  ['win', 'won', 'won'], ['lose', 'lost', 'lost'], ['hold', 'held', 'held'], ['build', 'built', 'built'], ['spend', 'spent', 'spent'],
  ['sell', 'sold', 'sold'], ['hear', 'heard', 'heard'], ['read', 'read', 'read'], ['lead', 'led', 'led'], ['catch', 'caught', 'caught'],
];
export const PAST = new Map<string, string>(); // past → base
export const PARTICIPLE = new Map<string, string>(); // participle → base
export const BASE = new Map<string, [string, string]>(); // base → [past, participle]
for (const [base, past, part] of IRREGULAR) { PAST.set(past, base); PARTICIPLE.set(part, base); BASE.set(base, [past, part]); }

/** Common verbs in their base form (for "he go", "can sings", "did went"). */
export const COMMON_VERBS = new Set([
  ...IRREGULAR.map(([b]) => b), 'work', 'live', 'play', 'walk', 'like', 'want', 'need', 'look', 'use', 'try', 'ask', 'call',
  'help', 'start', 'talk', 'turn', 'move', 'believe', 'seem', 'show', 'mean', 'become', 'let', 'love', 'hate', 'open', 'close',
  'agree', 'arrive', 'cook', 'dance', 'learn', 'listen', 'travel', 'study', 'watch', 'wait', 'stay', 'visit', 'finish', 'enjoy',
  'answer', 'change', 'decide', 'happen', 'hope', 'join', 'laugh', 'plan', 'remember', 'report', 'return', 'smile', 'want', 'wish', 'worry',
]);
/** -s forms of common verbs ("goes", "sings", "watches"). */
export function thirdPerson(base: string): string {
  if (base === 'have') return 'has';
  if (base === 'be') return 'is';
  if (base === 'do' || base === 'go') return `${base}es`;
  if (/(?:s|sh|ch|x|z)$/.test(base)) return `${base}es`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}
const VERB_S = new Map<string, string>(); // -s form → base
for (const v of COMMON_VERBS) VERB_S.set(thirdPerson(v), v);

function tagOf(lower: string): Tag {
  if (/^\d/.test(lower)) return 'NUM';
  if (SUBJECT.has(lower)) return 'PRON_SUBJ';
  if (OBJECT.has(lower)) return 'PRON_OBJ';
  if (POSSESSIVES.has(lower)) return 'POSS';
  if (DETERMINERS.has(lower)) return 'DET';
  if (MODALS.has(lower)) return 'MODAL';
  if (AUX.has(lower)) return 'AUX';
  if (PREPOSITIONS.has(lower)) return 'PREP';
  if (CONJUNCTIONS.has(lower)) return 'CONJ';
  if (SUBORDINATORS.has(lower)) return 'SUBORD';
  if (PAST.has(lower) && !PARTICIPLE.has(lower)) return 'VERB_PAST';
  if (PARTICIPLE.has(lower) && !PAST.has(lower)) return 'VERB_PART';
  if (VERB_S.has(lower)) return 'VERB_S';
  if (COMMON_VERBS.has(lower)) return 'VERB_BASE';
  if (lower.length > 4 && lower.endsWith('ing')) return 'VERB_ING';
  return 'WORD';
}

/** Words and punctuation of one sentence, with offsets into the whole text. */
export function tokenize(text: string, offset = 0): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*|[^\s\p{L}\p{N}]/gu)) {
    const raw = m[0];
    const lower = raw.toLowerCase().replace(/’/g, "'");
    const start = offset + (m.index ?? 0);
    out.push({ text: raw, lower, start, end: start + raw.length, tag: /^[\p{L}\p{N}]/u.test(raw) ? tagOf(lower) : 'PUNCT' });
  }
  return out;
}

/** Sentences of a text, as [start, end) ranges. Line breaks end a sentence too. */
export function sentences(text: string): [number, number][] {
  const out: [number, number][] = [];
  let start = 0;
  const re = /[.!?]+(?=\s+|$)|\n/g;
  for (const m of text.matchAll(re)) {
    const end = (m.index ?? 0) + m[0].length;
    if (text.slice(start, end).trim()) out.push([start, end]);
    start = end;
  }
  if (text.slice(start).trim()) out.push([start, text.length]);
  return out;
}

// ---------------------------------------------------------------- the rules

type Rule = (t: Token[], add: (from: Token, to: Token, suggestion: string, message: string, rule: string) => void) => void;

const cap = (like: string, word: string) => (/^\p{Lu}/u.test(like) ? word.charAt(0).toUpperCase() + word.slice(1) : word);
const isWord = (t: Token | undefined) => !!t && t.tag !== 'PUNCT';
const at = (t: Token[], i: number) => t[i] as Token | undefined;
const lowerAt = (t: Token[], i: number) => at(t, i)?.lower ?? '';
const endOrPunct = (t: Token[], i: number) => !at(t, i) || at(t, i)!.tag === 'PUNCT';
/** Plural nouns, roughly: ends in s but not ss/us/is, and is not a verb or pronoun we know. */
const looksPlural = (tok: Token | undefined) => !!tok && tok.tag === 'WORD' && /[^su'’]s$/.test(tok.lower) && !/(?:ss|us|is|ics|news|series|species)$/.test(tok.lower) && tok.lower.length > 3;
const PLURAL_IRREGULAR = new Set(['people', 'children', 'men', 'women', 'mice', 'feet', 'teeth', 'geese', 'data', 'criteria', 'phenomena']);
const plural = (tok: Token | undefined) => looksPlural(tok) || (!!tok && PLURAL_IRREGULAR.has(tok.lower));

const RULES: Rule[] = [
  // "I seen it" → "I saw it"; "I done it" → "I did it".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const p = t[i], v = t[i + 1];
      if (p.tag !== 'PRON_SUBJ' || !['seen', 'done', 'gone', 'came'].includes(v.lower) || v.lower === 'came') continue;
      if (i > 0 && (t[i - 1].tag === 'AUX' || t[i - 1].tag === 'MODAL')) continue; // "have you seen", "had I done"
      if (!isWord(at(t, i + 2)) && v.lower !== 'seen') continue; // "I done." is too unclear
      const base = PARTICIPLE.get(v.lower)!;
      add(v, v, BASE.get(base)![0], `After “${p.text}”, use the past tense “${BASE.get(base)![0]}” (or “have ${v.text}”).`, 'verb-past-participle');
    }
  },
  // "has wrote" → "has written"; "have went" → "have gone".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const a = t[i], v = t[i + 1];
      if (!['has', 'have', 'had', "hasn't", "haven't", "hadn't"].includes(a.lower) || v.tag !== 'VERB_PAST') continue;
      if (lowerAt(t, i - 1) === 'to' || (a.lower === 'had' && isWord(at(t, i + 2)) && false)) continue;
      const base = PAST.get(v.lower)!;
      const part = BASE.get(base)![1];
      add(v, v, part, `After “${a.text}”, use the past participle “${part}”.`, 'perfect-participle');
    }
  },
  // "did went" → "did go"; "didn't came" → "didn't come".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const d = t[i];
      // "did went", or a question with the subject between: "Did you went?"
      const v = t[i + 1].tag === 'PRON_SUBJ' && t[i + 2] ? t[i + 2] : t[i + 1];
      if (!['did', "didn't", 'does', "doesn't", 'do', "don't"].includes(d.lower) || v.tag !== 'VERB_PAST') continue;
      const base = PAST.get(v.lower)!;
      if (base === v.lower) continue;
      add(v, v, base, `After “${d.text}”, use the base form “${base}”.`, 'do-base-form');
    }
  },
  // "might of forgotten" → "might have forgotten" (a past participle must follow, unlike "the might of").
  (t, add) => {
    for (let i = 1; i + 2 < t.length; i += 1) {
      const m = t[i], o = t[i + 1], v = t[i + 2];
      if (!['might', 'may'].includes(m.lower) || o.lower !== 'of' || !['PRON_SUBJ', 'WORD'].includes(t[i - 1].tag)) continue;
      if (!(v.tag === 'VERB_PART' || PARTICIPLE.has(v.lower) || /(?:ed|en)$/.test(v.lower) || v.lower === 'been')) continue;
      add(o, o, 'have', `After “${m.text}”, write “have”, not “of”.`, 'modal-of');
    }
  },
  // "can sings" → "can sing"; "to goes" → "to go".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const m = t[i], v = t[i + 1];
      if (m.tag !== 'MODAL' || v.tag !== 'VERB_S') continue;
      if (isWord(at(t, i - 1)) && t[i - 1].tag === 'DET') continue; // "the will goes"? unlikely, but "the can opens"
      add(v, v, VERB_S.get(v.lower)!, `After “${m.text}”, use the base form “${VERB_S.get(v.lower)}”.`, 'modal-base-form');
    }
  },
  // "He go to work" → "He goes"; "She like it" → "She likes". Only he/she, and only at the start of a clause.
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const p = t[i], v = t[i + 1];
      if (!['he', 'she'].includes(p.lower) || v.tag !== 'VERB_BASE' || ['be', 'let'].includes(v.lower)) continue;
      if (BASE.get(v.lower)?.[0] === v.lower) continue; // "he read", "she put": the past tense looks the same
      const before = at(t, i - 1);
      if (before && before.tag !== 'PUNCT' && before.tag !== 'CONJ' && before.tag !== 'SUBORD' && !['that', 'which', 'who'].includes(before.lower)) continue;
      if (before && ['if', 'unless', 'lest', 'that'].includes(before.lower)) continue; // subjunctive: "insist that he go"
      const next = at(t, i + 2);
      if (next && next.tag === 'PRON_SUBJ') continue; // "He let it"…
      add(v, v, thirdPerson(v.lower), `With “${p.text}”, use “${thirdPerson(v.lower)}”.`, 'third-person-s');
    }
  },
  // "The results is clear" / "There is many reasons" / "Each of the students have" / "Neither of them are".
  (t, add) => {
    for (let i = 0; i + 2 < t.length; i += 1) {
      // determiner + plural noun + is/was at the start of a sentence
      if (i === 0 && ['the', 'these', 'those', 'my', 'our', 'your', 'their', 'his', 'her'].includes(t[0].lower) && plural(t[1]) && ['is', 'was'].includes(t[2].lower) && !(t[1].lower === 'data')) {
        add(t[2], t[2], cap(t[2].text, t[2].lower === 'is' ? 'are' : 'were'), `“${t[1].text}” is plural: use “${t[2].lower === 'is' ? 'are' : 'were'}”.`, 'plural-subject');
      }
    }
    for (let i = 0; i + 2 < t.length; i += 1) {
      if (t[i].lower === 'there' && ['is', 'was', "there's"].includes(t[i + 1].lower) && ['many', 'several', 'few', 'two', 'three', 'four', 'five', 'numerous', 'various', 'lots'].includes(t[i + 2].lower)) {
        add(t[i + 1], t[i + 1], t[i + 1].lower === 'is' ? 'are' : 'were', `“${t[i + 2].text}” makes the subject plural: use “${t[i + 1].lower === 'is' ? 'are' : 'were'}”.`, 'there-is-plural');
      }
    }
    for (let i = 0; i + 4 < t.length; i += 1) {
      if (!['each', 'neither', 'either', 'every', 'one'].includes(t[i].lower) || t[i + 1].lower !== 'of') continue;
      // skip "of the/them" + noun to the verb
      let j = i + 2;
      if (['the', 'my', 'our', 'your', 'their', 'these', 'those'].includes(t[j].lower)) j += 2;
      else if (['them', 'us', 'you'].includes(t[j].lower)) j += 1;
      else continue;
      const v = at(t, j);
      if (!v) continue;
      const fix: Record<string, string> = { have: 'has', are: 'is', were: 'was', do: 'does', "don't": "doesn't" };
      if (fix[v.lower]) add(v, v, fix[v.lower], `“${t[i].text} of …” takes a singular verb: “${fix[v.lower]}”.`, 'each-of-singular');
    }
  },
  // "it's" as a possessive after a verb or preposition: "changed it's name" → "its".
  (t, add) => {
    for (let i = 1; i + 1 < t.length; i += 1) {
      const w = t[i];
      if (w.lower !== "it's") continue;
      const before = t[i - 1], after = t[i + 1];
      const verbLike = before.tag === 'VERB_PAST' || before.tag === 'PREP' || /ed$/.test(before.lower) || ['lost', 'made', 'found', 'kept', 'got', 'take', 'change', 'lose', 'keep', 'make', 'find', 'reached', 'raise', 'lower'].includes(before.lower);
      if (!verbLike || before.lower === 'to' || before.lower === 'that') continue;
      if (!isWord(after) || after.tag !== 'WORD' || /ly$/.test(after.lower) || after.lower === 'not' || after.lower === 'been' || after.lower === 'going') continue;
      add(w, w, cap(w.text, 'its'), '“It’s” means “it is”. For belonging, use “its”.', 'its-possessive');
    }
  },
  // "Your welcome" / "your right" / "Your going" → "You're".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const w = t[i];
      if (w.lower !== 'your') continue;
      const n = t[i + 1].lower;
      const afterNext = at(t, i + 2);
      const adjectiveFollows = ['welcome', 'right', 'wrong', 'sure', 'not', 'being', 'going', 'so', 'very', 'too', 'always', 'never', 'probably', 'definitely'].includes(n);
      if (!adjectiveFollows) continue;
      if (['welcome', 'right'].includes(n) && afterNext && afterNext.tag === 'WORD' && !['to', 'about', 'that'].includes(afterNext.lower)) continue; // "your right arm", "your welcome pack"
      add(w, w, cap(w.text, "you're"), '“Your” means belonging to you. For “you are”, use “you’re”.', 'your-youre');
    }
  },
  // "Their going" → "They're going"; "over their." → "there"; "They're house is" → "Their house is".
  (t, add) => {
    for (let i = 0; i < t.length; i += 1) {
      const w = t[i];
      if (w.lower === 'their') {
        const n = at(t, i + 1);
        const after = lowerAt(t, i + 2);
        // "Their going to …", but not "their going rate" or "their opening hours".
        const moving = ['going', 'coming', 'leaving'].includes(n?.lower ?? '') && (endOrPunct(t, i + 2) || ['to', 'on', 'out', 'away', 'home', 'back', 'now', 'there', 'soon', 'tomorrow', 'today', 'tonight', 'later'].includes(after));
        if (n && (moving || ['not', 'being', 'always', 'never'].includes(n.lower))) add(w, w, cap(w.text, "they're"), '“Their” means belonging to them. For “they are”, use “they’re”.', 'their-theyre');
        // "Their is a problem" / "their are two" → "There": "their" is never followed directly by these verbs.
        else if (n && ['is', 'are', 'was', 'were', "isn't", "aren't", "wasn't", "weren't"].includes(n.lower)) add(w, w, cap(w.text, 'there'), '“Their” means belonging to them. For “there is” or “there are”, use “there”.', 'their-there-is');
        else if (endOrPunct(t, i + 1) && ['over', 'in', 'out', 'from', 'up', 'down', 'here', 'and'].includes(lowerAt(t, i - 1))) add(w, w, 'there', 'For a place, use “there”.', 'their-there');
      } else if (w.lower === "they're") {
        const n = at(t, i + 1), v = at(t, i + 2);
        if (n && n.tag === 'WORD' && !/(?:ly|ed|ing)$/.test(n.lower) && v && ['is', 'was', 'has', 'looks', 'seems'].includes(v.lower)) add(w, w, cap(w.text, 'their'), '“They’re” means “they are”. For belonging, use “their”.', 'theyre-their');
      }
    }
  },
  // "taller then" / "rather … then" → "than".
  (t, add) => {
    for (let i = 1; i < t.length; i += 1) {
      const w = t[i];
      if (w.lower !== 'then') continue;
      const before = t[i - 1];
      const comparative = /[^e]er$/.test(before.lower) && before.lower.length > 3 && !['after', 'over', 'under', 'never', 'ever', 'other', 'together', 'whether', 'either', 'neither', 'rather', 'later', 'order', 'number', 'water', 'paper', 'matter', 'answer', 'remember', 'wonder', 'consider', 'offer', 'enter', 'suffer', 'deliver', 'gather', 'power', 'member', 'manager', 'customer', 'computer', 'letter', 'chapter', 'minister', 'winter', 'summer', 'quarter', 'register'].includes(before.lower);
      const more = ['more', 'less', 'fewer', 'better', 'worse', 'rather', 'other', 'sooner', 'faster', 'larger', 'smaller'].includes(before.lower);
      const rather = t.slice(0, i).some((x) => x.lower === 'rather') && i >= 2 && t[i - 1].tag === 'VERB_BASE';
      if (!(comparative || more || rather)) continue;
      if (endOrPunct(t, i + 1) || lowerAt(t, i + 1) === 'than') continue; // "… it got better then.", "better then than now"
      if (/^(?:better|worse|more|less|\p{L}{3,}er)$/u.test(lowerAt(t, i + 1))) continue; // "worse then better", "higher then lower"
      add(w, w, 'than', 'For comparisons, use “than”.', 'than-then');
    }
  },
  // Confused words in context.
  (t, add) => {
    for (let i = 0; i < t.length; i += 1) {
      const w = t[i], before = lowerAt(t, i - 1), next = at(t, i + 1);
      if (w.lower === 'whose' && next && (['going', 'coming', 'there', 'that', 'this', 'not'].includes(next.lower) || next.tag === 'VERB_ING' || ['is', 'was', 'been'].includes(next.lower))) {
        if (next.lower === 'is' || next.lower === 'was') { if (i !== 0) continue; }
        add(w, w, cap(w.text, "who's"), '“Whose” means belonging to whom. For “who is”, use “who’s”.', 'whose-whos');
      }
      if (w.lower === 'off' && next?.lower === 'of' && !/ing$/.test(before)) add(w, next, cap(w.text, 'off'), '“Off of” is informal: “off” is enough.', 'off-of');
      if (w.lower === 'everyday' && (endOrPunct(t, i + 1) || ['at', 'in', 'on', 'for', 'from', 'and', 'or', 'before', 'after', 'since', 'until'].includes(next?.lower ?? '')) && i > 0) {
        add(w, w, cap(w.text, 'every day'), '“Everyday” is an adjective (“everyday tasks”). For “each day”, write “every day”.', 'everyday');
      }
      if (w.lower === 'advice' && ['to', 'please', 'can', 'could', 'would', 'will', 'should', 'i', 'we', 'they', 'you'].includes(before) && next && ['me', 'him', 'her', 'us', 'them', 'you'].includes(next.lower)) {
        add(w, w, 'advise', '“Advice” is the noun. The verb is “advise”.', 'advice-advise');
      }
      if (w.lower === 'principle' && next && ['reason', 'cause', 'aim', 'goal', 'concern', 'source', 'investor', 'author', 'objective', 'purpose', 'role'].includes(next.lower)) {
        add(w, w, cap(w.text, 'principal'), '“Principle” is a rule or belief. For “main”, use “principal”.', 'principle-principal');
      }
      if (w.lower === 'borrow' && next && ['me', 'him', 'her', 'us', 'them'].includes(next.lower)) {
        add(w, w, cap(w.text, 'lend'), 'You borrow from someone and lend to someone: “lend me”.', 'borrow-lend');
      }
      if (['discuss', 'discussed', 'discusses', 'discussing'].includes(w.lower) && next?.lower === 'about') {
        add(w, next, w.text, '“Discuss” already means “talk about”: leave out “about”.', 'discuss-about');
      }
      if (['suggest', 'suggested', 'suggests', 'recommend', 'recommended'].includes(w.lower) && next && ['me', 'him', 'her', 'us', 'them'].includes(next.lower) && lowerAt(t, i + 2) === 'to') {
        const subj: Record<string, string> = { me: 'I', him: 'he', her: 'she', us: 'we', them: 'they' };
        add(w, at(t, i + 2)!, `${w.text} that ${subj[next.lower]}`, `“${w.text} someone to” is not standard: write “${w.text} that ${subj[next.lower]} …”.`, 'suggest-that');
      }
      if (w.lower === 'lets' && i === 0 && next && (next.tag === 'VERB_BASE' || ['us', 'see', 'go', 'get', 'try', 'start', 'talk', 'make', 'meet', 'move', 'begin', 'hope', 'keep', 'take', 'look', 'discuss', 'review', 'focus', 'not'].includes(next.lower))) {
        add(w, w, cap(w.text, "let's"), 'For “let us”, write “let’s”.', 'lets-apostrophe');
      }
    }
  },
  // "more taller" / "most best" → "taller" / "best".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const w = t[i], a = t[i + 1];
      if (w.lower === 'more' && (['better', 'worse'].includes(a.lower) || (/[^e]er$/.test(a.lower) && a.lower.length > 4 && ['taller', 'bigger', 'smaller', 'faster', 'slower', 'easier', 'harder', 'cheaper', 'higher', 'lower', 'older', 'younger', 'stronger', 'longer', 'shorter', 'happier', 'larger', 'greater', 'nicer', 'safer', 'simpler', 'quicker', 'richer', 'warmer', 'colder', 'louder', 'brighter', 'cleaner', 'clearer', 'closer', 'wider', 'deeper'].includes(a.lower)))) {
        add(w, a, a.text, `“${a.text}” is already a comparative: leave out “more”.`, 'double-comparative');
      } else if (w.lower === 'most' && (['best', 'worst'].includes(a.lower) || /[^e]est$/.test(a.lower) && ['tallest', 'biggest', 'smallest', 'fastest', 'easiest', 'hardest', 'cheapest', 'highest', 'oldest', 'youngest', 'strongest', 'longest', 'happiest', 'largest', 'greatest', 'nicest', 'safest', 'simplest', 'quickest', 'richest'].includes(a.lower))) {
        add(w, a, a.text, `“${a.text}” is already a superlative: leave out “most”.`, 'double-superlative');
      }
    }
  },
  // "am agree" → "agree"; "If I would have known" → "If I had known".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      if (['am', 'is', 'are'].includes(t[i].lower) && t[i + 1].lower === 'agree') add(t[i], t[i + 1], 'agree', '“Agree” is a verb: “I agree”, not “I am agree”.', 'be-agree');
    }
    for (let i = 0; i + 4 < t.length; i += 1) {
      if (t[i].lower === 'if' && t[i + 1].tag === 'PRON_SUBJ' && t[i + 2].lower === 'would' && t[i + 3].lower === 'have' && (t[i + 4].tag === 'VERB_PART' || /ed$/.test(t[i + 4].lower) || PARTICIPLE.has(t[i + 4].lower))) {
        add(t[i + 2], t[i + 4], `had ${t[i + 4].text}`, 'After “if”, use “had” for an unreal past: “If I had known”.', 'conditional-had');
      }
    }
  },
  // Pronoun case: "Me and him went" → "He and I went"; "between you and I" → "between you and me".
  (t, add) => {
    if (t.length > 3 && t[0].lower === 'me' && t[1].lower === 'and' && (t[2].tag === 'PRON_OBJ' || t[2].tag === 'WORD') && (t[3].tag === 'VERB_PAST' || t[3].tag === 'VERB_BASE' || /ed$/.test(t[3].lower) || ['are', 'were', 'have', 'had'].includes(t[3].lower))) {
      const subj: Record<string, string> = { him: 'he', her: 'she', them: 'they', us: 'we' };
      const other = subj[t[2].lower] ?? t[2].text;
      add(t[0], t[2], `${cap(t[0].text, other)} and I`, 'As the subject, use “I” (and “he”, “she”, “they”), and put yourself last.', 'pronoun-subject');
    }
    for (let i = 0; i + 3 < t.length; i += 1) {
      if (['between', 'for', 'with', 'to', 'from', 'like'].includes(t[i].lower) && t[i + 2].lower === 'and' && t[i + 3].lower === 'i' && ['you', 'him', 'her', 'them', 'us'].includes(t[i + 1].lower)) {
        add(t[i + 3], t[i + 3], 'me', `After “${t[i].text}”, use “me”: “${t[i].text} ${t[i + 1].text} and me”.`, 'pronoun-object');
      }
    }
  },
  // "Peoples are" / "informations" / "is the women".
  (t, add) => {
    const UNCOUNTABLE: Record<string, string> = { informations: 'information', advices: 'advice', furnitures: 'furniture', equipments: 'equipment', luggages: 'luggage', knowledges: 'knowledge', homeworks: 'homework', evidences: 'evidence', feedbacks: 'feedback' };
    for (let i = 0; i < t.length; i += 1) {
      const w = t[i];
      if (UNCOUNTABLE[w.lower]) add(w, w, cap(w.text, UNCOUNTABLE[w.lower]), `“${UNCOUNTABLE[w.lower]}” has no plural. Write “${UNCOUNTABLE[w.lower]}” or “pieces of ${UNCOUNTABLE[w.lower]}”.`, 'uncountable-plural');
      if (w.lower === 'peoples' && i === 0 && ['are', 'were', 'have'].includes(lowerAt(t, 1))) add(w, w, cap(w.text, 'people'), '“People” is already plural. “Peoples” means nations or ethnic groups.', 'peoples');
      if (['women', 'men', 'children'].includes(w.lower) && i >= 2 && ['a', 'the'].includes(t[i - 1].lower) && ['is', 'was'].includes(t[i - 2].lower) && t[i - 2] && (i < 3 || ['he', 'she', 'it'].includes(t[i - 3].lower))) {
        const one: Record<string, string> = { women: 'woman', men: 'man', children: 'child' };
        add(w, w, one[w.lower], `One person: “${one[w.lower]}”.`, 'singular-noun');
      }
    }
  },
  // "end.the next" → "end. The next" (a missing space after a full stop).
  (t, add) => {
    for (let i = 0; i + 2 < t.length; i += 1) {
      const a = t[i], dot = t[i + 1], b = t[i + 2];
      if (dot.text !== '.' || a.end !== dot.start || dot.end !== b.start || a.tag === 'PUNCT' || b.tag === 'PUNCT') continue;
      if (!/^[a-z]{2,}$/.test(a.text) || !['the', 'this', 'that', 'it', 'we', 'they', 'he', 'she', 'there', 'then', 'but', 'and', 'so', 'our', 'my', 'you', 'in', 'a', 'an'].includes(b.text)) continue;
      const after = at(t, i + 3);
      if (after && after.text === '.' && after.start === b.end) continue; // a.b.c (an address)
      add(a, b, `${a.text}. ${b.text.charAt(0).toUpperCase()}${b.text.slice(1)}`, 'Add a space after the full stop and start the new sentence with a capital.', 'space-after-stop');
    }
  },
  // Comma splice: "…a clear trend, it is rising." Two main clauses joined by only a comma.
  (t, add) => {
    if (!t.length || t[0].tag === 'SUBORD' || ['when', 'while', 'if', 'as', 'after', 'before', 'since', 'once', 'because', 'although', 'though'].includes(t[0].lower)) return;
    if (t.some((x) => x.tag === 'SUBORD' && x !== t[0])) return;
    const firstVerb = t.findIndex((x) => x.tag === 'VERB_S' || x.tag === 'VERB_PAST' || ['is', 'are', 'was', 'were', 'has', 'have'].includes(x.lower) || /[^s]s$/.test(x.lower) && x.tag === 'WORD' && false);
    for (let i = 2; i + 2 < t.length; i += 1) {
      if (t[i].text !== ',' || firstVerb < 0 || firstVerb > i) continue;
      // The clause before the comma must have its own verb (not one before a colon or a quote),
      // and the comma must not close an aside ("and, ultimately, he has …").
      const clauseStart = t.slice(0, i).map((x, k) => ([':', ';', '“', '"', '(', '—', '–'].includes(x.text) ? k : -1)).reduce((a, b) => Math.max(a, b), -1);
      if (firstVerb < clauseStart) continue;
      const prev = t[i - 1];
      if (/ly$/.test(prev.lower) || prev.tag === 'CONJ' || t.slice(clauseStart + 1, i).some((x) => x.text === ',' || x.tag === 'CONJ')) continue;
      const p = t[i + 1], v = t[i + 2];
      if (!['it', 'this', 'that', 'they', 'he', 'she', 'we', 'i'].includes(p.lower)) continue;
      if (!['is', 'was', 'are', 'were', 'has', 'have', 'will', 'can', 'shows', 'seems', 'looks', 'means', 'makes'].includes(v.lower)) continue;
      if (t.slice(i + 3).some((x) => x.text === ',')) continue; // lists and asides: leave alone
      add(t[i], t[i], ';', 'Two complete sentences are joined by only a comma. Use a full stop, a semicolon or a joining word (“and”, “but”).', 'comma-splice-pronoun');
    }
  },
];

/** Sentence-level grammar findings, with offsets into `text`. */
export function sentenceGrammarFindings(text: string): GrammarFinding[] {
  const out: GrammarFinding[] = [];
  for (const [start, end] of sentences(text)) {
    const tokens = tokenize(text.slice(start, end), start);
    if (tokens.length < 2 || tokens.length > 120) continue;
    for (const rule of RULES) {
      rule(tokens, (from, to, suggestion, message, name) => {
        out.push({ rule: name, kind: name.startsWith('comma-splice') ? 'punctuation' : 'grammar', message, offset: from.start, length: to.end - from.start, original: text.slice(from.start, to.end), suggestions: [suggestion] });
      });
    }
  }
  return out;
}
