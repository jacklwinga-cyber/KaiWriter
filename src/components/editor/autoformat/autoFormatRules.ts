/**
 * AutoFormat As You Type and AutoCorrect, as in Word. Pure rules: given the
 * paragraph text up to the caret (ending with the character just typed),
 * return the one edit to make, or null.
 */
import { TYPO_CORRECTIONS } from '../../../lib/writingPreferences';

/** A lower-case replacement takes the typed word's capitals ("Teh" → "The", "TEH" → "THE"). */
export function matchCaseOf(found: string, replacement: string): string {
  if (!replacement || replacement !== replacement.toLowerCase()) return replacement;
  const letters = found.replace(/[^\p{L}]/gu, '');
  if (!letters) return replacement;
  if (letters.length > 1 && letters === letters.toUpperCase()) return replacement.toUpperCase();
  const first = letters[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) return replacement.replace(/\p{L}/u, (c) => c.toUpperCase());
  return replacement;
}

export interface AutoFormatOptions {
  /** "straight" quotes → “smart” quotes */
  smartQuotes: boolean;
  /** -- → —, word - word → word – word */
  dashes: boolean;
  /** (c) © (r) ® (tm) ™, ... …, --> →, <-- ←, ==> ⇒, 1/2 ½ */
  symbols: boolean;
  /** Capitalise the first letter of sentences. */
  capitalizeSentences: boolean;
  /** i → I */
  capitalizeI: boolean;
  /** Correct common typing mistakes (teh → the). */
  autoCorrect: boolean;
  /** # heading, - bullets, 1. numbering, > quote, **bold**, *italic*, `code` */
  markdown: boolean;
  /** 1st, 2nd … with the letters raised (superscript). */
  ordinals: boolean;
  /** --- (or ***, ___, ===) then Enter → a horizontal line. */
  borderLines: boolean;
}

export const DEFAULT_AUTOFORMAT: AutoFormatOptions = {
  smartQuotes: true,
  dashes: true,
  symbols: true,
  capitalizeSentences: true,
  capitalizeI: true,
  autoCorrect: true,
  markdown: true,
  ordinals: true,
  borderLines: true,
};

export const AUTOFORMAT_LABELS: Record<keyof AutoFormatOptions, string> = {
  smartQuotes: '"Straight quotes" with “smart quotes”',
  dashes: 'Hyphens (--) with dashes (—)',
  symbols: 'Symbols: (c) ©, (tm) ™, ... …, --> →, 1/2 ½',
  capitalizeSentences: 'Capitalise first letter of sentences',
  capitalizeI: 'Capitalise “i” on its own',
  autoCorrect: 'Correct common misspellings as you type',
  markdown: 'Automatic lists, headings and bold/italic (- , 1. , # , **bold**)',
  ordinals: 'Ordinals (1st) with superscript',
  borderLines: 'Border lines (--- then Enter)',
};

/** Common typing mistakes (a subset of Word's AutoCorrect list). */
export const AUTOCORRECT_ENTRIES: Record<string, string> = {
  ...TYPO_CORRECTIONS,
  teh: 'the', adn: 'and', taht: 'that', hte: 'the', thier: 'their', recieve: 'receive', recieved: 'received',
  beleive: 'believe', acheive: 'achieve', seperate: 'separate', definately: 'definitely', occured: 'occurred',
  occurence: 'occurrence', untill: 'until', wich: 'which', alot: 'a lot', becuase: 'because', beacuse: 'because',
  goverment: 'government', enviroment: 'environment', existance: 'existence', independant: 'independent',
  neccessary: 'necessary', accomodate: 'accommodate', tommorow: 'tomorrow', tomorow: 'tomorrow', wierd: 'weird',
  freind: 'friend', calender: 'calendar', concensus: 'consensus', publically: 'publicly', reccomend: 'recommend',
  recomend: 'recommend', succesful: 'successful', truely: 'truly', wether: 'whether', youre: "you're",
  doesnt: "doesn't", didnt: "didn't", isnt: "isn't", wasnt: "wasn't", couldnt: "couldn't", wouldnt: "wouldn't",
  shouldnt: "shouldn't", im: "I'm", ive: "I've", "i'm": "I'm", "i've": "I've", "i'll": "I'll", "i'd": "I'd",
};

/** Words ending in "." that don't end a sentence. */
const ABBREVIATIONS = new Set([
  'e.g', 'i.e', 'etc', 'vs', 'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'no', 'approx', 'cf', 'fig', 'vol', 'p', 'pp',
  'jr', 'sr', 'inc', 'ltd', 'co', 'dept', 'est', 'ca', 'al', 'mt', 'ft', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul',
  'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'a.m', 'p.m', 'u.s', 'u.k',
]);

export interface AutoFormatEdit {
  /** Range in the text passed in. */
  start: number;
  end: number;
  text: string;
  /** Raise the new text (ordinal suffixes). */
  superscript?: boolean;
}

/** What else the rules need: the correction list in use, and words the user has said are right. */
export interface AutoCorrectContext {
  /** Lower-case typed word → replacement. Defaults to the built-in list. */
  entries?: Record<string, string>;
  /** A word in the personal dictionary is never "corrected". */
  isKnownWord?: (word: string) => boolean;
}

/** The ordinal suffix a number takes in English. */
export function ordinalSuffix(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return 'th';
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
}

/** A paragraph that becomes a horizontal line on Enter (Word's border lines). */
export function isBorderLineText(text: string): boolean {
  return /^(-{3,}|\*{3,}|_{3,}|={3,}|~{3,}|#{3,})$/.test(text.trim());
}

const OPENS_QUOTE = /[\s([{<\u2014\u2013\u201C\u2018-]/;
const WORD_END = /[\s.,;:!?)\]}"'\u201D\u2019]/;

export function autoFormatEdit(before: string, options: AutoFormatOptions, context: AutoCorrectContext = {}): AutoFormatEdit | null {
  const n = before.length;
  if (!n) return null;
  const typed = before[n - 1];
  const prev = before[n - 2];

  if (options.smartQuotes && (typed === '"' || typed === "'")) {
    const open = n === 1 || OPENS_QUOTE.test(prev);
    const text = typed === '"' ? (open ? '\u201C' : '\u201D') : open ? '\u2018' : '\u2019';
    return { start: n - 1, end: n, text };
  }

  if (options.symbols) {
    const sym = symbolEdit(before);
    if (sym) return sym;
  }

  if (options.dashes) {
    // word--x → word—x (on the character after the hyphens)
    if (typed !== '-' && /\S--$/.test(before.slice(0, -1)) && !/^\s*-+$/.test(before.slice(0, -1))) return { start: n - 3, end: n - 1, text: '\u2014' };
    // word - word␣ → word – word␣
    const m = /\S( - )[^\s-][^\s]*\s$/.exec(before);
    if (m && typed === ' ') {
      const at = m.index + 1;
      return { start: at, end: at + 3, text: ' \u2013 ' };
    }
  }

  if (WORD_END.test(typed) && typed !== "'" && options.ordinals) {
    const om = /(?:^|[^\p{L}\p{N}])(\d+)(st|nd|rd|th)$/iu.exec(before.slice(0, -1));
    if (om && om[2].toLowerCase() === ordinalSuffix(Number(om[1]))) {
      const end = n - 1;
      return { start: end - 2, end, text: om[2], superscript: true };
    }
  }

  if (WORD_END.test(typed)) {
    const head = before.slice(0, -1);
    const wm = /(\p{L}[\p{L}'\u2019]*)$/u.exec(head);
    if (wm) {
      const word = wm[1];
      const start = head.length - word.length;
      const charBefore = head[start - 1];
      // Not part of an address, path or number (example.com, C:\teh, 3teh).
      const standalone = !charBefore || /[\s([{"'\u201C\u2018\u2014\u2013]/.test(charBefore);
      if (standalone) {
        const key = word.toLowerCase().replace(/\u2019/g, "'");
        let replacement: string | null = null;
        const entries = context.entries ?? AUTOCORRECT_ENTRIES;
        const known = context.isKnownWord?.(word) ?? false;
        if (options.autoCorrect && !known && Object.prototype.hasOwnProperty.call(entries, key)) {
          replacement = matchCaseOf(word, entries[key]);
          if (/^i['\u2019]/.test(key) || key === 'im' || key === 'ive') replacement = entries[key];
          if (options.smartQuotes || word.includes('\u2019')) replacement = replacement.replace(/'/g, '\u2019');
        } else if (options.capitalizeI && word === 'i') {
          replacement = 'I';
        }
        // Never touch the start of an address: http:, https:, ftp:, mailto:, www.
        if (/^(https?|ftp|mailto|www)$/i.test(word) && (typed === ':' || typed === '.')) return null;
        if (options.capitalizeSentences && /^\p{Ll}/u.test(replacement ?? word) && startsSentence(head.slice(0, start))) {
          const w = replacement ?? word;
          replacement = w[0].toUpperCase() + w.slice(1);
        }
        if (replacement !== null && replacement !== word) return { start, end: start + word.length, text: replacement };
      }
    }
  }
  return null;
}

/** Is the text before a word the end of a sentence (or the paragraph start)? */
export function startsSentence(textBefore: string): boolean {
  if (!textBefore.trim()) return true;
  const m = /(\S+?)([.!?])["'\u201D\u2019)\]]*\s+$/u.exec(textBefore);
  if (!m) return false;
  if (m[2] !== '.') return true;
  const last = m[1].toLowerCase().replace(/^["'(\u201C\u2018]+/, '');
  if (ABBREVIATIONS.has(last)) return false;
  // Initials and numbers: "J. Smith", "3. item", "U.S."
  if (/^\p{L}$/u.test(last) || /^\d+$/.test(last) || /^(\p{L}\.)+\p{L}$/u.test(last)) return false;
  return true;
}

const FRACTIONS: Record<string, string> = { '1/2': '\u00BD', '1/4': '\u00BC', '3/4': '\u00BE' };

function symbolEdit(before: string): AutoFormatEdit | null {
  const n = before.length;
  const typed = before[n - 1];
  if (typed === ')') {
    const m = /\((c|r|tm)\)$/i.exec(before);
    if (m) return { start: n - m[0].length, end: n, text: { c: '\u00A9', r: '\u00AE', tm: '\u2122' }[m[1].toLowerCase() as 'c' | 'r' | 'tm'] };
  }
  if (typed === '.' && /(^|[^.])\.\.\.$/.test(before)) return { start: n - 3, end: n, text: '\u2026' };
  if (typed === '>') {
    if (before.endsWith('-->')) return { start: n - 3, end: n, text: '\u2192' };
    if (before.endsWith('==>')) return { start: n - 3, end: n, text: '\u21D2' };
  }
  if (typed === '-' && before.endsWith('<--')) return { start: n - 3, end: n, text: '\u2190' };
  if (/[\s.,;:!?)]/.test(typed)) {
    const m = /(^|\s)(1\/2|1\/4|3\/4)$/.exec(before.slice(0, -1));
    if (m) {
      const start = n - 1 - m[2].length;
      return { start, end: n - 1, text: FRACTIONS[m[2]] };
    }
  }
  return null;
}
