/**
 * Dictionary spelling for KaiProofread. The engine stays dependency-free: the caller passes any
 * dictionary that can say whether a word is correct and suggest replacements (KaiWriter uses
 * Hunspell dictionaries through nspell). This module decides which words to check, caches
 * repeated words and ranks suggestions.
 */
import type { Finding } from './index.js';
import { protectedSpans, maskLiterals } from './literalSpans.js';
import { phraseContextFollowers } from './contextPrediction.js';
import { frequencyBoost, bigramEvidence, frequencyVocabulary, adjacentContext, twoSidedCorpusCandidates } from './spellingFrequency.js';
import { phoneticKeys, soundCandidates, silentLetterCandidates, longSuffixCandidates, shortSoundCandidates } from './phonetic.js';
import { pronunciationCandidates } from './pronunciation.js';
import { isModernWord, modernCandidates, modernLocale, type ModernLocale } from './modernVocabulary.js';
import { framedCandidates } from './spellingFrames.js';

export interface SpellDictionary {
  correct(word: string): boolean;
  suggest(word: string): string[];
}

/** Explicitly selected review corrections; not an acceptance list or autocorrect. */
export interface RememberedCorrection { typo: string; word: string; last: number }

export interface SpellingOptions {
  /** Enable the source-verified modern supplement for a supported locale. */
  language?: string;
  /** Explicit enabled specialist pack words; each must also be accepted. */
  specialist?: Iterable<string>;
  /** Local review choices supplied by the caller; ranked only after rejection. */
  rememberedCorrections?: readonly RememberedCorrection[];
  /** Words the person has accepted (personal dictionary, add-ons). Compared without case. */
  accepted?: Iterable<string>;
  /** Explicit user-approved personal vocabulary; candidates must also be in accepted. */
  personal?: Iterable<string>;
  /** At most this many findings (default 1,000). */
  limit?: number;
  /** At most this many suggestions per word (default 4). */
  suggestions?: number;
  /**
   * Optional ranking: a smaller number is a more common word. Suggestions are ordered by edit
   * distance first, then by this rank, so the likeliest common word comes first.
   */
  rank?: (word: string) => number | undefined;
  /**
   * The whole document when `text` is one part of it. Names are recognised across the whole
   * document, so a name used on page 1 and page 9 counts as used twice.
   */
  document?: string;
  /** A cache shared between calls (for example across the chunks of one document). */
  cache?: Map<string, string[] | null>;
}

/** Spans that are not prose: links (also mistyped ones, "http//:www.…"), e-mail addresses, @handles, #tags, file paths and `code`. */
const NOT_PROSE = /\b(?:https?:\/\/|www\.)[^\s<>"]+|\b(?:h?tt?ps?(?:[:;]?\/{1,3}:?|:\\{1,2})|w{2,}\.)(?=[\w-]+\.[a-z]{2,})[^\s<>"]+|[\w.+-]+@[\w-]+(?:[.,][\w-]+)+|(?:^|\s)[@#][\w-]+|`[^`\n]*`|\b[\w-]+(?:[\\/][\w.-]+){2,}/giu;

const WORD = /[\p{L}]+(?:['’][\p{L}]+)*/gu;

/** Blank out spans that are not prose, keeping every offset where it was. */
export function maskNonProse(text: string): string {
  // Find links, addresses and paths in the original text: once code is blanked out, a mistyped
  // link ("http//:www.…") would no longer look like one.
  const literal = maskLiterals(text, protectedSpans(text));
  let out = '', at = 0;
  for (const m of text.matchAll(NOT_PROSE)) {
    out += literal.slice(at, m.index) + m[0].replace(/\S/g, '\uFFFC');
    at = m.index! + m[0].length;
  }
  return out + literal.slice(at);
}

/** True when a finding touches only prose, keeping the original UTF-16 offsets. */
export function isProseRange(text: string, masked: string, offset: number, length: number): boolean {
  return text.slice(offset, offset + length) === masked.slice(offset, offset + length);
}

/** Whether a word should be left alone: acronyms, names with inner capitals, and words beside digits. */
function skip(word: string, text: string, at: number): boolean {
  if (word.length < 2 || word.length > 40) return true;
  if (word === word.toUpperCase()) return true; // NASA, IBM
  if (/\p{Lu}/u.test(word.slice(1)) && !/^\p{Lu}+$/u.test(word)) return true; // KaiWriter, iPhone
  const before = text[at - 1] ?? '', after = text[at + word.length] ?? '';
  if (/[\d_]/.test(before) || /[\d_]/.test(after)) return true; // 3rd, x86, var_name
  return false;
}

/**
 * Edit distance where swapping two neighbouring letters counts as one edit ("teh" → "the"),
 * as typing mistakes usually are. Ignores case.
 */
export function editDistance(a: string, b: string): number {
  a = a.toLowerCase(); b = b.toLowerCase();
  if (a === b) return 0;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
    }
    before = prev; prev = cur;
  }
  return prev[b.length];
}

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KEY_AT = new Map<string, [number, number]>(KEY_ROWS.flatMap((row, r) => [...row].map((k, c) => [k, [r, c + r * 0.5]] as [string, [number, number]])));
/** Whether two letters sit next to each other on a QWERTY keyboard. */
function nextKeys(a: string, b: string): boolean {
  const p = KEY_AT.get(a), q = KEY_AT.get(b);
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
}
const VOWEL = /[aeiouy]/;

/**
 * Edit distance weighted by how people actually mistype (`typed` → `intended`): a neighbouring
 * key, a mixed-up vowel, a swapped pair, a doubled or undoubled letter and a missed letter cost
 * less than an arbitrary change. Used to rank suggestions, not to find them.
 */
export function typingDistance(typed: string, intended: string): number {
  const a = typed.toLowerCase(), b = intended.toLowerCase();
  if (a === b) return 0;
  const sub = (x: string, y: string) => (x === y ? 0 : nextKeys(x, y) ? 0.75 : VOWEL.test(x) && VOWEL.test(y) ? 0.75 : 1);
  // A letter in `intended` that the typist missed; cheaper when it doubles its neighbour ("adress").
  const missed = (j: number) => (b[j - 1] === b[j - 2] || b[j - 1] === b[j] ? 0.45 : 0.6);
  // An extra letter the typist added; cheaper when it repeats or sits next to its neighbour.
  const extra = (i: number) => (a[i - 1] === a[i - 2] || a[i - 1] === a[i] ? 0.5 : (i > 1 && nextKeys(a[i - 1], a[i - 2])) || (i < a.length && nextKeys(a[i - 1], a[i])) ? 0.75 : 0.9);
  let before: number[] = [];
  let prev: number[] = [0];
  for (let j = 1; j <= b.length; j += 1) prev[j] = prev[j - 1] + missed(j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [prev[0] + extra(i)];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + extra(i), cur[j - 1] + missed(j), prev[j - 1] + sub(a[i - 1], b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 0.6);
    }
    before = prev; prev = cur;
  }
  return prev[b.length];
}

/** Whether `a` and `b` (both lower case) are at most `k` edits apart; gives up as soon as they cannot be. */
function withinEdits(a: string, b: string, k: number): boolean {
  if (Math.abs(a.length - b.length) > k) return false;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
      if (cur[j] < best) best = cur[j];
    }
    if (best > k) return false;
    before = prev; prev = cur;
  }
  return prev[b.length] <= k;
}

/** How many letters of `a` are missing from `b`, counting repeats: a cheap lower bound on their distance. */
const COUNTS = new Int16Array(128);
function lettersMissing(a: string, b: string): number {
  for (let i = 0; i < b.length; i += 1) COUNTS[b.charCodeAt(i) & 127] += 1;
  let missing = 0;
  for (let i = 0; i < a.length; i += 1) { const k = a.charCodeAt(i) & 127; if (COUNTS[k] > 0) COUNTS[k] -= 1; else missing += 1; }
  for (let i = 0; i < b.length; i += 1) COUNTS[b.charCodeAt(i) & 127] = 0;
  return missing;
}

const letters = (w: string) => [...w.toLowerCase()].sort().join('');
/** Whether `s` is `word` with letters added only (a missed letter: "wich" → "which", "adress" → "address"). */
function missedLetters(word: string, s: string): boolean {
  const w = word.toLowerCase(), t = s.toLowerCase();
  if (t.length <= w.length) return false;
  let i = 0;
  for (const ch of t) if (ch === w[i]) i += 1;
  return i === w.length;
}

/**
 * The most frequent English words, most frequent first. Among equally close suggestions these
 * come before rarer look-alikes, so "wich" offers "which" before "rich" and "wick".
 */
export const FREQUENT_WORDS = ('the of and to a in is it you that he was for on are with as I his they be at one have this from or had by not word but what some we can out other were all there when up use your how said an each she which do their time if will way about many then them write would like so these her long make thing see him two has look more day could go come did number sound no most people my over know water than call first who may down side been now find any new work part take get place made live where after back little only round man year came show every good me give our under name very through just form sentence great think say help low line differ turn cause much mean before move right boy old too same tell does set three want air well also play small end put home read hand port large spell add even land here must big high such follow act why ask men change went light kind off need house picture try us again animal point mother world near build self earth father head stand own page should country found answer school grow study still learn plant cover food sun four between state keep eye never last let thought city tree cross farm hard start might story saw far sea draw left late run while press close night real life few north open seem together next white children begin got walk example ease paper group always music those both mark often letter until mile river car feet care second book carry took science eat room friend began idea fish mountain stop once base hear horse cut sure watch colour color face wood main enough plain girl usual young ready above ever red list though feel talk bird soon body dog family direct pose leave song measure door product black short numeral class wind question happen complete ship area half rock order fire south problem piece told knew pass since top whole king space heard best hour better true during hundred five remember step early hold west ground interest reach fast verb sing listen six table travel less morning ten simple several vowel toward war lay against pattern slow centre center love person money serve appear road map rain rule govern pull cold notice voice unit power town fine certain fly fall lead cry dark machine note wait plan figure star box noun field rest correct able pound done beauty drive stood contain front teach week final gave green oh quick develop ocean warm free minute strong special mind behind clear tail produce fact street inch multiply nothing course stay wheel full force blue object decide surface deep moon island foot system busy test record boat common gold possible plane stead dry wonder laugh thousand ago ran check game shape equate hot miss brought heat snow tire bring yes distant fill east paint language among').split(' ');
const FREQUENT = new Map(FREQUENT_WORDS.map((w, i) => [w.toLowerCase(), i] as const));

/**
 * Order suggestions. For an ordinary lower-case word: the likeliest intended word first, by how
 * people mistype (typingDistance) and how common the word is, so a near-miss on a common word
 * ("featurd" → "featured") beats a rarer word that differs by the same number of letters. A
 * capitalised word (often a name): fewest letters changed first. Then a word with the same
 * letters, one that only adds a missed letter, one of the most frequent words, the more common
 * word, and the dictionary's own order.
 */
export function rankSuggestions(word: string, suggestions: string[], rank?: (w: string) => number | undefined, byLetterCount = false): string[] {
  const same = letters(word);
  // Capitalised words are often names, so frequent-word and missed-letter preferences apply to
  // ordinary lower-case words only.
  const everyday = !/^\p{Lu}/u.test(word);
  // A known missing apostrophe or a familiar missing space already has explicit
  // evidence. Preserve its existing ordering: corpus counts may prefer 'him' to "I'm".
  const typedWord = word.toLowerCase();
  const hasExactSpecial = suggestions.some(s => {
    const lower = s.toLowerCase();
    return (CONTRACTION.test(lower) && lower.replace(/['’]/g, '') === typedWord) ||
      (RUN_TOGETHER.has(lower) && lower.replace(/ /g, '') === typedWord);
  });
  const keyed = suggestions.map((s, i) => {
    const f = everyday ? FREQUENT.get(s.toLowerCase()) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    const r = rank?.(s.toLowerCase()) ?? rank?.(s) ?? 99;
    // How likely the word is to be meant: a very frequent word costs nothing, a rare one a little.
    const commonness = f < 300 ? -0.15 : r <= 35 ? 0 : r <= 40 ? 0.1 : r <= 50 ? 0.2 : r <= 60 ? 0.3 : 0.4;
    const lower = s.toLowerCase(), typed = word.toLowerCase();
    // A contraction that only lacks its apostrophe ("im" → "I'm", "thats" → "that's"; not a
    // possessive: "potatos" means "potatoes" more often than "potato's"), or a phrase that people often type as
    // one word ("alot" → "a lot"), is a small slip.
    const w = CONTRACTION.test(lower) && lower.replace(/['’]/g, '') === typed ? 0.3
      : RUN_TOGETHER.has(lower) && lower.replace(/ /g, '') === typed ? 0.3
        : typingDistance(word, s) + (everyday ? commonness - (hasExactSpecial ? 0 : frequencyBoost(s)) : 0);
    return { s, i, d: editDistance(word, s), w, a: letters(s) === same ? 0 : 1, m: everyday && missedLetters(word, s) ? 0 : 1, f, r };
  });
  // A capitalised word (often a name), or `byLetterCount`, puts the fewest letters changed first:
  // names keep the dictionary's order, and the name checks in spellingFindings decide as before.
  keyed.sort(byLetterCount || !everyday ? (a, b) => a.d - b.d || a.a - b.a || a.m - b.m || a.f - b.f || a.r - b.r || a.i - b.i
    : (a, b) => a.w - b.w || a.d - b.d || a.a - b.a || a.m - b.m || a.f - b.f || a.r - b.r || a.i - b.i);
  return keyed.map((k) => k.s);
}

/**
 * Break a close spelling tie with an explicit, locally authored phrase continuation.
 * Never invent a candidate, cross a punctuation/newline boundary, or alter the name checks.
 * This runs per occurrence, after the context-independent candidate cache is consulted.
 */
export function rankInPhrase(word: string, suggestions: string[], before: string): string[] {
  if (!/^[a-z]{3,40}$/.test(word) || suggestions.length < 2) return suggestions;
  if (!/^[a-z]+$/.test(suggestions[0])) return suggestions; // preserve contractions, splits and names
  const prefix = /(?:^|[^\p{L}\p{N}'’-])([a-z]+(?:['-][a-z]+)*(?:[ \t]+[a-z]+(?:['-][a-z]+)*){1,3})[ \t]+$/iu.exec(before)?.[1];
  if (!prefix) return suggestions;
  const { candidates } = phraseContextFollowers(prefix.replace(/[ \t]+/g, ' '));
  const matches = suggestions.filter(s => /^[a-z]+$/.test(s) && candidates.includes(s));
  // An ambiguous phrase is not evidence for one correction over another.
  if (matches.length !== 1 || matches[0] === suggestions[0]) return suggestions;
  const preferred = matches[0];
  if (editDistance(word, preferred) > 2 || typingDistance(word, preferred) > typingDistance(word, suggestions[0]) + 0.25) return suggestions;
  return [preferred, ...suggestions.filter(s => s !== preferred)];
}

/**
 * Use the adjacent words on both sides of a typo when the licensed local bigram
 * statistics give one close dictionary candidate clearly stronger support.
 * No evidence crosses punctuation, line breaks, compounds or masked literals.
 * The missing tail of the frequency table is unknown, never an invalid word.
 */
export function rankInContext(word: string, suggestions: string[], before: string, after: string): string[] {
  const authored = rankInPhrase(word, suggestions, before);
  if (authored !== suggestions) return authored;
  if (!/^[a-z]{2,32}$/.test(word) || suggestions.length < 2 ||
      !/^[a-z]+$/.test(suggestions[0])) return suggestions;
  const left = /(?:^|[^\p{L}\p{N}'’-])([a-z]{1,32})[ \t]+$/iu.exec(before)?.[1].toLowerCase();
  const right = /^[ \t]+([a-z]{1,32})(?=$|[^\p{L}\p{N}'’-])/iu.exec(after)?.[1].toLowerCase();
  if (!left && !right) return suggestions;
  const keyed = suggestions.filter(s => /^[a-z]{2,32}$/.test(s)).map((s, i) => ({
    s, i, evidence: (left ? bigramEvidence(left, s) : 0) + (right ? bigramEvidence(s, right) : 0),
  })).sort((a, b) => b.evidence - a.evidence || a.i - b.i);
  const best = keyed[0];
  if (!best || best.s === suggestions[0] || best.evidence < 10 ||
      best.evidence - (keyed[1]?.evidence ?? 0) < 10 ||
      editDistance(word, best.s) > 2 || typingDistance(word, best.s) > typingDistance(word, suggestions[0]) + 0.5) return suggestions;
  return [best.s, ...suggestions.filter(s => s !== best.s)];
}

/** A two-sided professional collocation can rank a close alternative or
 * recover a sound-spelling candidate the bounded dictionary search missed.
 * A broader vowel fold is allowed ONLY inside a matched two-sided frame.
 * Never override literal splits, names, accepted words, or a competing frame. */
function framePreference(word:string, suggestions:string[], before:string, after:string, dictionary:SpellDictionary):string|null {
  if(!/^[a-z]{4,24}$/.test(word) || suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word)) return null;
  const keys=phoneticKeys(word);
  if(!keys)return null;
  const frameSound=(strict:string)=>strict.replace(/ow(?=[^aeiouy]|$)/g,'o').replace(/ch/g,'k').replace(/[aeiouy]+/g,'#');
  const candidates=framedCandidates(before,after).filter(candidate=>{
    if(candidate===word || !dictionary.correct(candidate))return false;
    const distance=editDistance(word,candidate);
    if(suggestions.includes(candidate)&&distance<=2)return true;
    const sound=phoneticKeys(candidate);
    return !!sound && distance<=6 && Math.abs(candidate.length-word.length)<=4 &&
      (keys.strict===sound.strict || frameSound(keys.strict)===frameSound(sound.strict));
  });
  return candidates.length===1?candidates[0]:null;
}

/** Independent two-sided corpus support can rescue a plausible word not in
 * the dictionary's suggestion list. Neither absence from the corpus nor a
 * common phrase is itself a reason to reject a correctly spelled word. */
function rankTwoSidedCorpus(word:string,suggestions:string[],before:string,after:string,dictionary:SpellDictionary):string[] {
  if(!/^[a-z]{4,24}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  // Preserve an already close orthographic candidate, including exact swaps.
  if(suggestions[0]&&editDistance(word,suggestions[0])<=1)return suggestions;
  const neighbours=adjacentContext(before,after);
  if(!neighbours)return suggestions;
  const {left,right}=neighbours;
  const score=(s:string)=>bigramEvidence(left,s)+bigramEvidence(s,right);
  const candidates=twoSidedCorpusCandidates(left,right).filter(s=>s!==word&&Math.abs(word.length-s.length)<=2&&
    editDistance(word,s)<=2&&dictionary.correct(s))
    .map(s=>({s,evidence:score(s),distance:typingDistance(word,s)}))
    .sort((a,b)=>b.evidence-a.evidence||a.distance-b.distance);
  const best=candidates[0], first=suggestions[0];
  if(!best||best.s===first||best.evidence<18||best.evidence-(candidates[1]?.evidence??0)<10||
      (first&&(best.evidence-score(first)<10||best.distance>typingDistance(word,first)+1)))return suggestions;
  // A one-sided candidate in the original list can also have stronger support.
  if(suggestions.some(s=>s!==best.s&&score(s)>best.evidence-10))return suggestions;
  return [best.s,...suggestions.filter(s=>s!==best.s)];
}

let frequencyByLength:Map<number,string[]>|undefined;
function frequencyLengthIndex():Map<number,string[]> {
  if(!frequencyByLength){
    frequencyByLength=new Map();
    for(const [word] of frequencyVocabulary()){
      if(!/^[a-z]{3,26}$/.test(word))continue;
      const list=frequencyByLength.get(word.length)??[];
      list.push(word);frequencyByLength.set(word.length,list);
    }
  }
  return frequencyByLength;
}

/** General edit candidate fallback from the licensed local frequency index.
 * Only for rejected words, after explicit phrase, corpus and sound evidence.
 * Fill unused review slots or rescue a distinctly closer edit; preserve a
 * complete close list. The selected locale still verifies every word. */
function recoverFrequencyEdits(word:string,suggestions:string[],dictionary:SpellDictionary,rank?: (s:string)=>number|undefined):string[] {
  if(!/^[a-z]{5,24}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const first=suggestions[0];
  const firstEdit=first?editDistance(word,first):Infinity;
  // Fill unused review slots, especially for standalone nspell dictionaries
  // returning only a handful of guesses. Do not perturb a complete close list.
  if(suggestions.length>=4&&firstEdit<=2)return suggestions;
  const found=nearWords(word,frequencyLengthIndex(),s=>dictionary.correct(s),8,2,true)
    .filter(s=>s!==word&&!suggestions.includes(s));
  if(!found.length)return suggestions;
  const alternatives=rankSuggestions(word,found,rank);
  if(!first)return alternatives;
  // Only a distinctly closer edit may lead when the existing best is very
  // far away; otherwise keep all existing suggestions and fill vacant slots.
  const best=alternatives[0];
  if(firstEdit>=3&&editDistance(word,best)===1&&typingDistance(word,best)+0.5<=typingDistance(word,first)){
    return [best,...suggestions,...alternatives.slice(1)];
  }
  return suggestions.length>=4?suggestions:[...suggestions,...alternatives];
}

/** Recover sound-alike suggestions for rejected lowercase tokens only.
 * Frequency evidence is a search index, not spelling approval. Leave existing
 * exact contractions and word splits untouched, and require a distinctive
 * sound-spelling match or strong surrounding evidence before promoting. */
function rankPhonetic(word:string, suggestions:string[], before:string, after:string, dictionary:SpellDictionary):string[] {
  if(!/^[a-z]{4,24}$/.test(word) || suggestions.some(s => /[ '’]/.test(s) && s.replace(/[ '’]/g,'')===word)) return suggestions;
  const left=/(?:^|[^\p{L}\p{N}'’-])([a-z]{1,32})[ \t]+$/iu.exec(before)?.[1].toLowerCase();
  const right=/^[ \t]+([a-z]{1,32})(?=$|[^\p{L}\p{N}'’-])/iu.exec(after)?.[1].toLowerCase();
  const context=(s:string)=>(left?bigramEvidence(left,s):0)+(right?bigramEvidence(s,right):0);
  const maxEdits=Math.min(5,Math.max(2,Math.floor(word.length*0.5)));
  const candidates=soundCandidates(word).filter(c=>Math.abs(c.word.length-word.length)<=maxEdits&&
      editDistance(word,c.word)<=maxEdits&&dictionary.correct(c.word))
    .map(c=>({...c,d:editDistance(word,c.word),evidence:context(c.word)}));
  if(!candidates.length)return suggestions;
  const strict=candidates.filter(c=>c.strength==='strict'&&c.distinctive);
  const pool=strict.length?strict:candidates.filter(c=>c.strength==='relaxed'&&word.length>=5);
  if(!pool.length)return suggestions;
  // Evidence tier, rather than vocabulary membership, resolves compatible
  // sound matches. Ambiguous pools abstain instead of forcing a new leader.
  pool.sort((a,b)=>b.evidence-a.evidence||b.tier-a.tier||a.d-b.d||(a.word<b.word?-1:a.word>b.word?1:0));
  const best=pool[0];
  if(!best||best.word===suggestions[0])return suggestions;
  const runner=pool[1], existing=suggestions[0];
  const contextWins=best.evidence>=15 && best.evidence-context(existing??'')>=10 && best.evidence-(runner?.evidence??0)>=10;
  const unambiguous=!runner || (best.evidence>=runner.evidence && best.tier-runner.tier>=10 && best.d<=runner.d);
  const closeExisting=existing!==undefined&&editDistance(word,existing)<=1;
  // Never displace a one-edit solution which already has compatible sound
  // structure. The orthographic and sound signals agree; a similarly
  // sounding competitor (even a frequent one) should not take priority.
  const typedKey=phoneticKeys(word), existingKey=existing?phoneticKeys(existing):null;
  if(closeExisting && typedKey && existingKey && typedKey.relaxed===existingKey.relaxed) return suggestions;
  const strictWins=best.strength==='strict'&&best.distinctive&&unambiguous&&(!closeExisting || best.d<=2);
  const relaxedWins=best.strength==='relaxed'&&unambiguous&&!closeExisting&&word.length>=6&&(!existing||best.d<=editDistance(word,existing)+1);
  if(!contextWins&&!strictWins&&!relaxedWins) return suggestions;
  return [best.word,...suggestions.filter(s=>s!==best.word)];
}

/** Consider a narrow silent-letter match only when the active dictionary
 * verifies it. Existing context wins, exact splits and contractions stay
 * intact. Ambiguous sound-alikes can fill a single review slot but do not
 * displace a close leader without stronger surrounding evidence. */
function recoverSilentLetters(word:string,suggestions:string[],before:string,after:string,dictionary:SpellDictionary):string[]{
  if(!/^[a-z]{4,24}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const left=/(?:^|[^\p{L}\p{N}'’-])([a-z]{1,32})[ \t]+$/iu.exec(before)?.[1].toLowerCase();
  const right=/^[ \t]+([a-z]{1,32})(?=$|[^\p{L}\p{N}'’-])/iu.exec(after)?.[1].toLowerCase();
  const evidence=(s:string)=>(left?bigramEvidence(left,s):0)+(right?bigramEvidence(s,right):0);
  const pool=silentLetterCandidates(word).filter(c=>editDistance(word,c.word)<=3&&dictionary.correct(c.word))
    .map(c=>({...c,d:editDistance(word,c.word),e:evidence(c.word)}))
    .sort((a,b)=>b.e-a.e||a.d-b.d||b.tier-a.tier||a.word.localeCompare(b.word,'en'));
  const best=pool[0],runner=pool[1],first=suggestions[0];
  if(!best||best.word===first)return suggestions;
  // Require evidence for a context-based promotion. Without it, promote
  // only an unambiguous, equally close match (and never replace a compatible
  // existing sound or stronger context).
  const sameSound=first&&phoneticKeys(first)?.strict===phoneticKeys(word)?.strict;
  const contextWins=best.e>=15&&best.e-evidence(first??'')>=10&&best.e-(runner?.e??0)>=10;
  const clear=!runner&&best.d<=(first?editDistance(word,first):3)&&!sameSound&&best.e>=evidence(first??'');
  if(contextWins||clear)return [best.word,...suggestions.filter(s=>s!==best.word)];
  // Keep an existing shortlist unless its review slots would otherwise all
  // be filled with orthographically plausible but sound-mismatched guesses.
  if(suggestions.slice(0,4).includes(best.word)||runner&&runner.e===best.e&&runner.d===best.d)return suggestions;
  return [...suggestions.slice(0,3),best.word,...suggestions.slice(3).filter(s=>s!==best.word)];
}

/** A short pronounced j/shur often differs from conventional spelling by
 * several letters. Only rejected tokens enter this stage. Preserve phrase
 * winners, exact splits, and remembered choices. A relaxed sound match
 * needs real evidence on BOTH sides; a unique strict match can rescue the
 * unusual final grapheme when none of the current shortlist share it. */
function recoverShortSounds(word:string,suggestions:string[],before:string,after:string,dictionary:SpellDictionary):string[]{
  if(!/^[a-z]{3,8}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const context=adjacentContext(before,after);
  const pair=(s:string)=>context?[bigramEvidence(context.left,s),bigramEvidence(s,context.right)]:[0,0];
  const evidence=(s:string)=>pair(s).reduce((a,b)=>a+b,0);
  const pool=shortSoundCandidates(word).filter(c=>c.tier>=55&&Math.abs(c.word.length-word.length)<=4&&
    editDistance(word,c.word)<=6&&dictionary.correct(c.word))
    .map(c=>({...c,pair:pair(c.word),e:evidence(c.word),d:editDistance(word,c.word)}));
  const first=suggestions[0];
  const ranked=pool.filter(c=>c.pair.every(n=>n>=5)&&c.e>=15)
    .sort((a,b)=>b.e-a.e||Number(b.strict)-Number(a.strict)||a.d-b.d||b.tier-a.tier);
  const best=ranked[0];
  if(best&&best.word!==first&&best.e-(ranked[1]?.e??0)>=8&&
      suggestions.every(s=>s===best.word||best.e-evidence(s)>=8))
    return [best.word,...suggestions.filter(s=>s!==best.word)];
  const strict=pool.filter(c=>c.strict);
  if(strict.length!==1)return suggestions;
  const candidate=strict[0];
  if(candidate.word===first||suggestions.some(s=>pool.some(c=>c.word===s&&c.strict)))return suggestions;
  // A distinctive exact sound match can lead only where the original
  // shortlist has no comparable sound and no stronger local context.
  // A short token followed by j is rare in standard English; do not
  // generalise this rule to arbitrary vowel-group similarities.
  if(candidate.d<=3&&suggestions.every(s=>evidence(s)<=candidate.e)&&
    (/j(?:s)?$/.test(word)||!first))return [candidate.word,...suggestions];
  if(!first&&candidate.e>=5)return [candidate.word];
  return suggestions;
}

/** Pronunciation evidence fills review alternatives for rejected words only.
 * A new leader needs two independent contextual anchors, or an empty
 * shortlist and one unambiguous exact pronounced match. Never overwrite
 * a reliable one-edit solution or an earlier contextual winner. */
function recoverPronunciation(word:string,suggestions:string[],before:string,after:string,dictionary:SpellDictionary):string[]{
  if(!/^[a-z]{4,24}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const pool=pronunciationCandidates(word).filter(c=>Math.abs(c.word.length-word.length)<=4&&
    editDistance(word,c.word)<=6&&dictionary.correct(c.word));
  if(!pool.length)return suggestions;
  const first=suggestions[0];
  if(first&&editDistance(word,first)<=1)return suggestions;
  const neighbours=adjacentContext(before,after);
  const pair=(s:string)=>neighbours?[bigramEvidence(neighbours.left,s),bigramEvidence(s,neighbours.right)]:[0,0];
  const score=(s:string)=>pair(s).reduce((a,b)=>a+b,0);
  const ranked=pool.filter(c=>pair(c.word).every(n=>n>=5)&&score(c.word)>=18)
    .sort((a,b)=>score(b.word)-score(a.word));
  const best=ranked[0];
  if(best&&best.word!==first&&score(best.word)-(ranked[1]?score(ranked[1].word):0)>=10&&
    suggestions.every(s=>s===best.word||score(best.word)-score(s)>=10)&&
    (!first||editDistance(word,first)>1))return [best.word,...suggestions.filter(s=>s!==best.word)];
  const strict=pool.filter(c=>c.strict);
  // Unique coarse evidence is a useful last resort when the ordinary
  // engine has no answer. Do not promote it above an existing candidate.
  const candidate=strict.length===1?strict[0]:pool.length===1?pool[0]:undefined;
  if(!candidate||word.length<5)return suggestions;
  const choice=candidate.word, distance=editDistance(word,choice);
  if(suggestions.slice(0,4).includes(choice))return suggestions;
  if(!first&&word.length>=6&&distance<=6)return [choice];
  // An additional candidate must provide genuinely different sound
  // evidence. Retain the first three and never displace a close leader.
  if(distance<=6&&(candidate.strict||pool.length===1)&&
    !suggestions.some(s=>pool.some(c=>c.word===s))&&
    (suggestions.length<4||first&&editDistance(word,first)>1))
    return [...suggestions.slice(0,3),choice,...suggestions.slice(3)];
  return suggestions;
}

/** A direct adjacent swap with strong independent evidence on each side
 * may outrank a different edit, but not a prior explicit context winner.
 * This is review ranking only; accepted words and automatic edits stay
 * untouched. */
function recoverContextSwap(word:string,suggestions:string[],before:string,after:string,dictionary:SpellDictionary):string[]{
  if(!/^[a-z]{4,12}$/.test(word)||!suggestions.length||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const neighbours=adjacentContext(before,after);
  if(!neighbours)return suggestions;
  const {left,right}=neighbours;
  const score=(s:string)=>bigramEvidence(left,s)+bigramEvidence(s,right);
  const choices=new Set<string>();
  for(let i=0;i<word.length-1;i++){
    if(word[i]===word[i+1])continue;
    const w=word.slice(0,i)+word[i+1]+word[i]+word.slice(i+2);
    if(bigramEvidence(left,w)>=7&&bigramEvidence(w,right)>=7&&score(w)>=24&&dictionary.correct(w))choices.add(w);
  }
  if(choices.size!==1)return suggestions;
  const best=[...choices][0];
  if(suggestions.some(s=>s!==best&&score(best)-score(s)<12))return suggestions;
  return [best,...suggestions.filter(s=>s!==best)];
}

function rememberedFirst(word:string,suggestions:string[],choices:Map<string,RememberedCorrection[]>,dictionary:SpellDictionary,personal:Set<string>):string[]{
  if(!/^[a-z]{3,40}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  for(const choice of choices.get(word)??[]){
    if(!dictionary.correct(choice.word)&&!personal.has(choice.word))continue;
    // A deliberately chosen sound-spelling correction can be farther away
    // than an ordinary typing slip. Bound it, and require the same initial
    // for four-edit recovery of a longer word.
    const bound=word.length>=4&&choice.word.length>=6&&word[0]===choice.word[0]?4:word.length>=7?3:2;
    if(editDistance(word,choice.word)>bound)continue;
    return [choice.word,...suggestions.filter(s=>s.toLowerCase()!==choice.word)];
  }
  return suggestions;
}

/** Source-backed contemporary terms are explicit review suggestions only.
 * A unique one-edit candidate may lead a list with no close alternative;
 * never override an established context winner or explicit remembered word. */
function recoverModernWord(word:string,suggestions:string[],locale:ModernLocale|null,allowLead:boolean,specialists:ReadonlyMap<string,string[]>):string[]{
  if(!/^[a-z]{5,30}$/.test(word)||suggestions.some(s=>/[ '’]/.test(s)&&s.replace(/[ '’]/g,'')===word))return suggestions;
  const pool=[...new Set([...(locale?modernCandidates(word,locale):[]),...(specialists.get(word.slice(0,2))??[])])].filter(w=>editDistance(word,w)===1);
  if(pool.length!==1||suggestions.slice(0,4).includes(pool[0]))return suggestions;
  const choice=pool[0];
  if(!suggestions.length)return [choice];
  const first=suggestions[0];
  if(allowLead&&editDistance(word,first)>1)return [choice,...suggestions.filter(s=>s!==choice)];
  // Keep the existing leader and two alternatives; a new word is useful
  // when a slot is missing or it is at least as close as the last result.
  if(suggestions.length<4||editDistance(word,suggestions[3])>1)
    return [...suggestions.slice(0,3),choice,...suggestions.slice(3)];
  return suggestions;
}

/** Approved personal words can be recovered as review-only spelling suggestions
 * even if not in Hunspell. We never invent inflections or suggest arbitrary accepted
 * add-on terms. Keep a confident dictionary candidate first; otherwise a unique
 * one-edit approved word can lead. The candidate cache remains dictionary-only. */
function withPersonalCandidates(word: string, suggestions: string[], personal: Map<string, string[]>): string[] {
  if (!personal.size || !/^[a-z]{5,40}$/.test(word)) return suggestions;
  const nearby = (personal.get(word.slice(0, 2)) ?? []).filter(w =>
    w !== word && Math.abs(w.length - word.length) <= 1 && editDistance(word, w) === 1);
  if (nearby.length !== 1 || suggestions.some(s => s.toLowerCase() === nearby[0])) return suggestions;
  const candidate = nearby[0];
  return suggestions[0] && editDistance(word, suggestions[0]) <= 1
    ? [suggestions[0], candidate, ...suggestions.slice(1)]
    : [candidate, ...suggestions];
}

/**
 * Words from a list of common words within two edits of `word`: used when the dictionary's own
 * suggestions are missing or poor ("matierals" gets only "laterals"; "maintainance" gets none).
 * `byLength` holds the common words grouped by length; `isWord` confirms each candidate.
 */
export function nearWords(word: string, byLength: Map<number, string[]>, isWord: (w: string) => boolean, max = 6, maxEdits = 2, includeSuffix = false): string[] {
  const w = word.toLowerCase(), out: string[] = [];
  if (w.length < 4 || w.length > 24) return out;
  const index = letterIndex(byLength);
  for (let len = w.length - maxEdits; len <= w.length + maxEdits; len += 1) {
    // Typists rarely get the first letter wrong: only words sharing the first or the second
    // letter are compared, which keeps the search quick.
    const first = index.get(`${len}:0:${w[0]}`) ?? [], second = index.get(`${len}:1:${w[1]}`) ?? [];
    const consider = (c: string) => {
      if (lettersMissing(w, c) <= maxEdits && lettersMissing(c, w) <= maxEdits && withinEdits(w, c, maxEdits) && isWord(c)) out.push(c);
    };
    for (const c of first) consider(c);
    for (const c of second) if (c[0] !== w[0]) consider(c);
    if(includeSuffix&&w.length>=5)for(const c of suffixIndex(byLength).get(`${len}:${w.slice(-2)}`)??[]){
      if(c[0]!==w[0]&&c[1]!==w[1])consider(c);
    }
  }
  // The fast first/second-letter filter misses an initial swap or a dropped/
  // extra initial character. Recover only exact one-edit shapes from the same
  // common-word index, not an expensive wider search or new acceptance rule.
  if (maxEdits >= 1 && word === w && /^[a-z]+$/.test(w)) {
    const add = (candidate: string) => {
      if (!out.includes(candidate) && isWord(candidate)) out.push(candidate);
    };
    const swapped = w[1] + w[0] + w.slice(2);
    if (swapped !== w && index.get(`${w.length}:0:${w[1]}`)?.includes(swapped)) add(swapped);
    const shorter = w.slice(1);
    if (index.get(`${shorter.length}:0:${shorter[0]}`)?.includes(shorter)) add(shorter);
    for (const candidate of index.get(`${w.length + 1}:1:${w[0]}`) ?? []) {
      if (candidate.slice(1) === w) add(candidate);
    }
  }
  return rankSuggestions(w, out).slice(0, max);
}

const letterIndexes = new WeakMap<Map<number, string[]>, Map<string, string[]>>();
/** The common words grouped by length and first letter, and by length and second letter. */
function letterIndex(byLength: Map<number, string[]>): Map<string, string[]> {
  let index = letterIndexes.get(byLength);
  if (!index) {
    index = new Map();
    for (const [len, list] of byLength) for (const c of list) {
      for (const k of [`${len}:0:${c[0]}`, `${len}:1:${c[1]}`]) { const l = index.get(k); if (l) l.push(c); else index.set(k, [c]); }
    }
    letterIndexes.set(byLength, index);
  }
  return index;
}

const suffixIndexes=new WeakMap<Map<number,string[]>,Map<string,string[]>>();
function suffixIndex(byLength:Map<number,string[]>):Map<string,string[]> {
  let index=suffixIndexes.get(byLength);
  if(!index){
    index=new Map();
    for(const [len,list] of byLength)for(const word of list){
      const key=`${len}:${word.slice(-2)}`;
      const bucket=index.get(key)??[];
      bucket.push(word);index.set(key,bucket);
    }
    suffixIndexes.set(byLength,index);
  }
  return index;
}

/**
 * Phrases people often type as one word ("alot", "infact", "aswell"). Only these count as a missed
 * space when ranking; any other split ("delay is" for "delayis") is weighed like any other change.
 */
const RUN_TOGETHER = new Set(['a lot', 'a bit', 'a little', 'a while', 'all right', 'as well', 'as soon', 'as though', 'at all', 'at least', 'at last',
  'at once', 'each other', 'even though', 'every time', 'every day', 'in fact', 'in case', 'in front', 'in order', 'in between', 'in time',
  'no one', 'of course', 'on time', 'thank you', 'thanks you', 'up to', 'any more', 'any time', 'per cent', 'right now', 'so far', 'as far', 'next door',
  'in touch', 'in charge', 'look forward', 'kind regards', 'best regards', 'set up', 'log in', 'sign up', 'check in', 'follow up', 'back up',
  'in the', 'of the', 'to the', 'on the', 'at the', 'and the', 'for the', 'from the', 'with the', 'is the', 'by the']);
/** Contractions ("I'm", "don't", "we've", "that's"); a possessive "'s" is not one. */
const CONTRACTION = /(?:n['’]t|['’](?:m|ve|ll|re|d)|^(?:that|what|there|here|who|where|it|he|she|let|everyone|nobody)['’]s)$/;

/** The phrases in RUN_TOGETHER that `word` is, typed without its space ("infact" → "in fact"). */
export function missingSpace(word: string): string[] {
  const w = word.toLowerCase();
  if (w.length < 4 || !/^[a-z]+$/.test(w)) return [];
  const out: string[] = [];
  for (let i = 1; i < w.length; i += 1) { const pair = `${w.slice(0, i)} ${w.slice(i)}`; if (RUN_TOGETHER.has(pair)) out.push(pair); }
  return out;
}

/** A missed space outside the original curated list. Only an already-rejected
 * lowercase token whose two parts are accepted by the selected dictionary can
 * qualify. Strong, unique local corpus evidence is needed; nothing is inserted
 * automatically. Existing exact contractions and curated splits stay first.
 */
function recoverCorpusSplit(word: string, suggestions: string[], dictionary: SpellDictionary): string[] {
  if (!/^[a-z]{5,32}$/.test(word) || suggestions.some(s => {
    const lower = s.toLowerCase();
    return (CONTRACTION.test(lower) && lower.replace(/['’]/g, '') === word) ||
      (RUN_TOGETHER.has(lower) && lower.replace(/ /g, '') === word);
  })) return suggestions;
  const choices: { phrase: string; evidence: number }[] = [];
  for (let i = 2; i <= word.length - 2; i++) {
    const left = word.slice(0, i), right = word.slice(i);
    const evidence = bigramEvidence(left, right);
    // At least 31x the minimum retained frequency tier; don't ask the dictionary
    // about hundreds of arbitrary boundaries.
    if (evidence >= 15 && dictionary.correct(left) && dictionary.correct(right)) choices.push({ phrase: left + ' ' + right, evidence });
  }
  // A missing space can join three words, too. Try a bounded three-part
  // split only if no two-part split qualifies and no one-edit dictionary
  // candidate is available. Each adjacent pair needs strong independent
  // evidence; a common pair alone cannot justify an arbitrary third word.
  if (!choices.length && word.length >= 7 && !suggestions.some(s => editDistance(word, s) <= 1)) {
    for (let i = 2; i <= word.length - 4; i++) {
      const left = word.slice(0, i);
      for (let j = i + 2; j <= word.length - 2; j++) {
        const middle = word.slice(i, j), right = word.slice(j);
        const evidence = Math.min(bigramEvidence(left, middle), bigramEvidence(middle, right));
        if (evidence >= 15 && dictionary.correct(left) && dictionary.correct(middle) && dictionary.correct(right)) {
          choices.push({ phrase: left + ' ' + middle + ' ' + right, evidence });
        }
      }
    }
  }
  choices.sort((a, b) => b.evidence - a.evidence);
  if (!choices.length || (choices.length > 1 && choices[0].evidence - choices[1].evidence < 10)) return suggestions;
  const phrase = choices[0].phrase;
  return [phrase, ...suggestions.filter(s => s !== phrase)];
}

/** Exact phrase continuations can confirm a two-word split even when the
 * frequency table has no retained pair. Require both words and the next two
 * prose words to match the existing authored four-word frame. */
function recoverPhraseSplit(word: string, after: string, dictionary: SpellDictionary): string | undefined {
  if (!/^[a-z]{5,32}$/.test(word)) return undefined;
  const right = /^[ \t]+([a-z]{1,32})[ \t]+([a-z]{1,32})(?![\p{L}\p{N}_'-])/u.exec(after);
  if (!right) return undefined;
  const candidates: string[] = [];
  for (let i = 2; i <= word.length - 2; i++) {
    const left = word.slice(0, i), second = word.slice(i);
    const frame = left + ' ' + second + ' ' + right[1];
    const evidence = phraseContextFollowers(frame);
    if (evidence.matchedContext === frame && evidence.candidates.includes(right[2]) &&
        dictionary.correct(left) && dictionary.correct(second)) candidates.push(left + ' ' + second);
  }
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** Keep the case of the word being corrected: "Recieve" → "Receive", "RECIEVE" → "RECEIVE". */
function caseLike(word: string, s: string): string {
  if (word === word.toUpperCase() && word.length > 1) return s.toUpperCase();
  if (/^\p{Lu}/u.test(word) && /^\p{Ll}/u.test(s)) return s[0].toUpperCase() + s.slice(1);
  return s;
}

/**
 * Company and business abbreviations the English dictionaries leave out ("Acme plc", "Smith & Co
 * LLP"). They are always accepted, in any case, so letters and invoices aren't flagged.
 */
/** Whether the word starts a sentence (or a heading, list item or quotation). */
function sentenceStart(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 4), at).replace(/[\s"“‘'([]+$/u, '');
  return before === '' || /[.!?:;\n•–—-]$/u.test(before) || /\n\s*$/u.test(text.slice(Math.max(0, at - 4), at));
}

let lastEvidence: { text: string; evidence: NameEvidence } | null = null;
interface NameEvidence { midSentence: Set<string>; repeated: Set<string> }
/**
 * Capitalised words that appear mid-sentence somewhere in the text. A word seen as a name
 * there ("… the Qing dynasty") is treated as a name at the start of a sentence too.
 */
function nameEvidence(text: string): NameEvidence {
  if (lastEvidence?.text === text) return lastEvidence.evidence; // the chunks of one document share it
  const midSentence = new Set<string>(), count = new Map<string, number>();
  for (const m of text.matchAll(/\p{Lu}\p{Ll}+/gu)) {
    count.set(m[0], (count.get(m[0]) ?? 0) + 1);
    if (!sentenceStart(text, m.index ?? 0)) midSentence.add(m[0]);
  }
  // A name written the same way twice or more, and never in lower case, is probably intended:
  // writers repeat the names they write about.
  const lower = new Set(text.match(/\p{Ll}+/gu) ?? []);
  const repeated = new Set([...count].filter(([w, n]) => n >= 2 && !lower.has(w.toLowerCase())).map(([w]) => w));
  const evidence = { midSentence, repeated };
  lastEvidence = { text, evidence };
  return evidence;
}

/** The word without a possessive ending: "Rona's" → "Rona". */
const base = (w: string) => w.replace(/['’]s$/u, '');

/** Whether two words differ only by one pair of neighbouring letters swapped: "unlce" and "uncle". */
function swapped(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff.push(i);
  return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
}

/**
 * Whether an unknown capitalised word is probably a slip rather than a name: its closest
 * suggestion is one edit away (a swapped pair counts as one). A name it resembles must
 * keep the first letter ("Huston" → "Houston", not "Qing" → "King"). At the start of a
 * sentence an everyday word counts too ("Becuase" → "Because").
 */
function looksLikeSlip(word: string, suggestions: string[], atStart: boolean, partOfName: boolean, repeated: boolean, rank?: (w: string) => number | undefined, everyday?: (w: string) => boolean): boolean {
  const close = (s: string) => !/[\s-]/.test(s) && (editDistance(word, s) <= 1 || (editDistance(word, s) === 2 && word.length >= 9));
  const veryCommon = (s: string) => { const r = rank?.(s.toLowerCase()); return !rank || (r !== undefined && r <= 40); };
  // The dictionary offers a capitalised word capitalised suggestions ("Casa" → "Case"); they are
  // weighed like names, which keeps the checks below cautious.
  // A capitalised suggestion that is an everyday word in lower case ("Fallen" for "Fallon",
  // "Sire" for "Siri") is not a name the dictionary knows: it is weighed as an everyday word.
  const isName = (s: string) => /^\p{Lu}/u.test(s) && !everyday?.(s.toLowerCase());
  const firstEveryday = suggestions.find((s) => !isName(s));
  // A repeated name stays unless it is one slip from a very common everyday word ("Arial" for "aerial").
  if (repeated) return suggestions.slice(0, 3).some((s) => !/^\p{Lu}/u.test(s) && close(s) && veryCommon(s));
  for (const s of suggestions.slice(0, 3)) {
    if (!close(s) || (!isName(s) && s !== firstEveryday)) continue;
    const r = rank?.(s.toLowerCase());
    if (isName(s)) {
      // One slip from a name the dictionary knows, keeping the first letter ("Hoston" → "Houston").
      // Inside a longer name ("Sigur Rós", "Roma Tre") only a very common word counts
      // ("Portugese Jewish" → "Portuguese", "the Carribbean Sea" → "Caribbean").
      if (s[0] === word[0] && (!partOfName || (r !== undefined && r <= 40))) return true;
      continue;
    }
    // An everyday word suggested for a capitalised one: a slip at the start of a sentence
    // ("Rcommended", "Becuase"), a long word, or a common word mid-sentence ("Unlce" → "uncle").
    // A short, rarer lookalike is more likely a name's ("Isner" → "inner").
    // Without a commonness list every word counts as common.
    const common = (max: number) => !rank || (r !== undefined && r <= max);
    if (atStart) { if (word.length >= 7 || common(50)) return true; continue; }
    // Mid-sentence, a capital letter is strong evidence of a name ("Fallon", "Reddit"): only two
    // swapped letters ("Unlce" → "uncle") or a long, common word ("Accomodation") counts as a slip.
    const w = word.toLowerCase(), c = s.toLowerCase();
    // A first letter typed twice ("Sstaff" → "staff") is a slip: names do not start that way.
    const doubledStart = w.length === c.length + 1 && w[0] === w[1] && w.slice(1) === c;
    if (doubledStart || (swapped(w, c) && word.length >= 5) || (word.length >= 7 && common(35))) return true;
  }
  return false;
}

/** Whether the word sits beside another capitalised word, as in "Sigur Rós" or "Roma Tre University". */
function inLongerName(text: string, at: number, length: number): boolean {
  if (/^(?:['’]s)?[ \t-]+\p{Lu}\p{Ll}/u.test(text.slice(at + length, at + length + 30))) return true;
  const prev = /(\p{Lu}[\p{L}'’.]*)[ \t-]+$/u.exec(text.slice(Math.max(0, at - 30), at));
  // The word before counts only if it is capitalised as a name, not because it starts the sentence.
  return prev !== null && !sentenceStart(text, at - prev[0].length);
}

/** Words that are only words inside a set phrase: "per capita", "coup de grâce", "et al.", "wi-fi". */
const PHRASES = ['per capita', 'coup de grâce', 'coup de grace', 'de facto', 'de jure', 'de rigueur', 'de luxe', 'en route', 'en masse', 'en suite', 'et al', 'ad hoc', 'ad infinitum', 'in situ', 'in vitro', 'in vivo', 'vice versa', 'wi-fi', 'hi-fi', 'sci-fi', 'lo-fi'];
const PHRASE_WORDS = new Set(PHRASES.flatMap((p) => p.split(/[ -]/)));
function inKnownPhrase(word: string, text: string, at: number): boolean {
  const lower = word.toLowerCase();
  if (!PHRASE_WORDS.has(lower)) return false;
  const around = text.slice(Math.max(0, at - 20), at + word.length + 20).toLowerCase();
  return PHRASES.some((p) => around.includes(p) && p.split(/[ -]/).includes(lower));
}

/** Forms that begin compound names: "Indo-European", "Anglo-Saxon", "Sino-Japanese". */
const COMBINING_FORMS = new Set(['indo', 'anglo', 'afro', 'euro', 'sino', 'franco', 'greco', 'graeco', 'austro', 'judeo', 'russo', 'italo', 'hispano', 'luso', 'nippo', 'serbo', 'balto', 'finno', 'proto']);

/** Small words that belong to names in other languages: "Ponce de León", "Gabriel García del Castillo", "et al." */
const NAME_PARTICLES = new Set(['de', 'del', 'della', 'da', 'das', 'do', 'dos', 'du', 'des', 'di', 'la', 'las', 'le', 'les', 'los', 'van', 'von', 'der', 'den', 'ter', 'ten', 'al', 'el', 'bin', 'ibn', 'bint', 'y', 'e', 'zu', 'af', 'av', 'och', 'und']);
function isNameParticle(word: string, text: string, at: number): boolean {
  const lower = word.toLowerCase();
  if (lower === 'al' && /\bet\s*$/i.test(text.slice(Math.max(0, at - 4), at))) return true;
  if (!NAME_PARTICLES.has(lower)) return false;
  const before = text.slice(Math.max(0, at - 40), at), after = text.slice(at + word.length, at + word.length + 40);
  return /\p{Lu}\p{L}*[\s-]+$/u.test(before) || /^[\s-]+\p{Lu}/u.test(after);
}

/** A word that is part of a hyphenated compound the dictionary knows ("wi-fi", "co-written"). */
function hyphenatedWordKnown(text: string, at: number, length: number, dictionary: SpellDictionary): boolean {
  let start = at, end = at + length;
  while (start > 0 && /[\p{L}-]/u.test(text[start - 1])) start -= 1;
  while (end < text.length && /[\p{L}-]/u.test(text[end])) end += 1;
  const whole = text.slice(start, end).replace(/^-+|-+$/g, '');
  if (!whole.includes('-')) return false;
  return [whole, whole.toLowerCase(), whole.replace(/-/g, ''), whole.toLowerCase().replace(/-/g, '')].some((w) => dictionary.correct(w));
}

const BUSINESS_ABBREVIATIONS = new Set(['plc', 'ltd', 'llp', 'llc', 'lp', 'inc', 'gmbh', 'pty', 'cic', 'vat', 'ein', 'ebitda', 'kpi', 'kpis', 'roi', 'faq', 'faqs', 'eta', 'asap', 'hr', 'ceo', 'cfo', 'coo', 'cto']);

// The dictionary's own suggestion list for each word, kept beside the caller's cache: a search
// takes tens of milliseconds, and the name checks need the same list in a different order.
const UNRANKED = new WeakMap<Map<string, string[] | null>, Map<string, string[]>>();

/** Dictionary spelling findings for `text`, with UTF-16 offsets. */
export function spellingFindings(text: string, dictionary: SpellDictionary, options: SpellingOptions = {}): Finding[] {
  const locale=modernLocale(options.language);
  if(locale){
    const baseDictionary=dictionary;
    dictionary={correct:w=>baseDictionary.correct(w)||isModernWord(w,locale),suggest:w=>baseDictionary.suggest(w)};
  }
  const accepted = new Set([...(options.accepted ?? [])].map((w) => w.toLowerCase()));
  const specialists=new Map<string,string[]>();
  for(const w of [...new Set(options.specialist??[])].slice(0,1000)){
    if(!/^[a-z]{5,30}$/.test(w)||!accepted.has(w))continue;
    const key=w.slice(0,2),items=specialists.get(key)??[];
    items.push(w);specialists.set(key,items);
  }
  const personal = new Map<string, string[]>();
  const approved=new Set<string>();
  const choices=new Map<string,RememberedCorrection[]>();
  for(const c of (options.rememberedCorrections??[]).slice(0,500)){
    if(!c||typeof c.typo!=='string'||typeof c.word!=='string'||!Number.isFinite(c.last)||
        !/^[a-z]{3,40}$/.test(c.typo)||!/^[a-z]{3,40}$/.test(c.word)||c.typo===c.word)continue;
    const group=choices.get(c.typo)??[];group.push(c);choices.set(c.typo,group);
  }
  for(const group of choices.values())group.sort((a,b)=>b.last-a.last);
  for (const w of [...new Set(options.personal ?? [])].slice(0, 2000)) {
    if (!/^[a-z]{5,40}$/.test(w) || !accepted.has(w)) continue;
    approved.add(w);
    const key = w.slice(0, 2), group = personal.get(key) ?? [];
    group.push(w); personal.set(key, group);
  }
  const limit = options.limit ?? 1000, per = options.suggestions ?? 4;
  if (limit <= 0) return [];
  const cache = options.cache ?? new Map<string, string[] | null>();
  if (!UNRANKED.has(cache)) UNRANKED.set(cache, new Map());
  const unranked = UNRANKED.get(cache)!;
  const suggest = (w: string) => { let found = unranked.get(w); if (!found) { found = dictionary.suggest(w); unranked.set(w, found); } return found; };
  const prose = maskNonProse(text);
  const recoveredCache=new Map<string,string[]>();
  const out: Finding[] = [];
  const names = nameEvidence(options.document === undefined ? prose : maskNonProse(options.document));
  for (const m of prose.matchAll(WORD)) {
    const word = m[0], at = m.index ?? 0;
    if (skip(word, prose, at) || accepted.has(word.toLowerCase()) || BUSINESS_ABBREVIATIONS.has(word.toLowerCase())) continue;
    if (isNameParticle(word, prose, at) || inKnownPhrase(word, prose, at)) continue;
    if (COMBINING_FORMS.has(word.toLowerCase()) && prose[at + word.length] === '-') continue;
    // Try the word as written, then without a possessive or curly apostrophe.
    const plain = word.replace(/’/g, "'");
    // Compound recognition is occurrence-specific. Never cache its result
    // under the bare token: a valid compound can precede an invalid
    // standalone token (or vice versa) in the same document.
    if ((prose[at - 1] === '-' || prose[at + word.length] === '-') &&
        hyphenatedWordKnown(prose, at, word.length, dictionary)) continue;
    let raw = cache.get(plain);
    if (raw === undefined) {
      const ok = dictionary.correct(plain) || dictionary.correct(plain.toLowerCase()) || (/'s$/i.test(plain) && dictionary.correct(plain.slice(0, -2)));
      raw = ok ? null : recoverCorpusSplit(plain, rankSuggestions(plain, suggest(plain), options.rank), dictionary);
      cache.set(plain, raw);
    }
    if (!raw) continue;
    // A sentence-initial joined phrase used to be suppressed by the name
    // guard (e.g. "Inthe morning"). Require an independent, dictionary-
    // confirmed split, an ordinary following word, and no name evidence.
    // This is an explicit suggestion only, never an autocorrection.
    if (/^[A-Z][a-z]{4,31}$/.test(plain) && sentenceStart(prose, at) &&
        !names.midSentence.has(plain) && !names.repeated.has(plain) &&
        !/\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|St|[A-Z])\.[ \t]+$/u.test(prose.slice(Math.max(0, at - 20), at)) &&
        /^[ \t]+[a-z]{2,}(?![\p{L}\p{N}_'-])/u.test(prose.slice(at + word.length, at + word.length + 40))) {
      const lower = plain.toLowerCase();
      const curated = missingSpace(lower).filter(phrase => phrase.split(' ').every(part => dictionary.correct(part)));
      const split = curated.length === 1 ? curated[0] :
        curated.length === 0 ? (recoverCorpusSplit(lower, [], dictionary)[0] ?? recoverPhraseSplit(lower, prose.slice(at + word.length, at + word.length + 80), dictionary)) : undefined;
      if (split && !raw.some(s => !/[ \t]/.test(s) && editDistance(plain, s) <= 1)) {
        const candidates = [caseLike(plain, split), ...raw.map(s => caseLike(plain, s))];
        out.push({ rule: 'spelling', kind: 'spelling', offset: at, length: word.length, original: word,
          suggestions: [...new Set(candidates)].slice(0, per),
          message: 'Possible spelling error. Choose a replacement or add this word to your dictionary.' });
        if (out.length >= limit) break;
        continue;
      }
    }
    // A capitalised word the dictionary doesn't know is far more often a name ("Qing", "Kesha")
    // than a typo. Leave it alone unless it is one slip away from a word the dictionary knows
    // as a name or an everyday word ("Febuary", "Huston", "Unlce").
    if (/^\p{Lu}\p{Ll}/u.test(plain)) {
      const stem = base(plain);
      // Letters such as é, ü or ñ are almost never typed by mistake: an unknown capitalised
      // word that has them is a name written correctly ("González", "Rhône").
      if (/[^\p{ASCII}]/u.test(stem)) continue;
      // The name checks see the dictionary's own list in the order they were tuned with.
      const suggestions = rankSuggestions(stem, suggest(stem), options.rank, true);
      if (!looksLikeSlip(stem, suggestions, sentenceStart(prose, at) && !names.midSentence.has(stem), inLongerName(prose, at, word.length), names.repeated.has(stem), options.rank, (w) => dictionary.correct(w))) continue;
    }
    if (/^[a-z]{5,32}$/.test(plain) && !raw.some(s => editDistance(plain, s) <= 1) &&
        !raw.some(s => s.replace(/[ '’]/g, '') === plain)) {
      const split = recoverPhraseSplit(plain, prose.slice(at + word.length, at + word.length + 80), dictionary);
      if (split) raw = [split, ...raw.filter(s => s !== split)];
    }
    const before=prose.slice(Math.max(0,at-120),at), after=prose.slice(at+word.length,at+word.length+120);
    const frame=framePreference(plain,raw,before,after,dictionary);
    const framed=frame&&frame!==raw[0]?[frame,...raw.filter(s=>s!==frame)]:raw;
    const ranked=framed===raw?rankInContext(plain,raw,before,after):framed;
    // Existing explicit phrase / statistical context wins are not overridden
    // by the approximate phonetic index.
    const corpus=ranked[0]===raw[0]?rankTwoSidedCorpus(plain,ranked,before,after,dictionary):ranked;
    const swapped=corpus[0]===raw[0]?recoverContextSwap(plain,corpus,before,after,dictionary):corpus;
    const phonetic=swapped===corpus&&swapped[0]===raw[0]?rankPhonetic(plain,swapped,before,after,dictionary):swapped;
    let recovered=phonetic;
    if(phonetic===raw){
      recovered=recoveredCache.get(plain)??recoverFrequencyEdits(plain,phonetic,dictionary,options.rank);
      recoveredCache.set(plain,recovered);
    }
    if(recovered[0]===raw[0]) recovered=recoverSilentLetters(plain,recovered,before,after,dictionary);
    // A narrow long-suffix rescue fills an empty review list only. No
    // already-ranked suggestion or personal choice can be displaced.
    if(!recovered.length){
      const suffix=longSuffixCandidates(plain).filter(c=>Math.abs(c.word.length-plain.length)<=4&&
        editDistance(plain,c.word)<=6&&dictionary.correct(c.word));
      if(suffix.length===1)recovered=[suffix[0].word];
    }
    if(recovered[0]===raw[0])recovered=recoverShortSounds(plain,recovered,before,after,dictionary);
    const pronounced=recoverPronunciation(plain,recovered,before,after,dictionary);
    if(recovered[0]===raw[0]||pronounced[0]===recovered[0])recovered=pronounced;
    recovered=recoverModernWord(plain,recovered,locale,recovered[0]===raw[0],specialists);
    const contextualFirst=!!frame&&frame===recovered[0];
    const personalCandidates=withPersonalCandidates(plain,recovered,personal);
    const candidates=contextualFirst?[frame!,...personalCandidates.filter(s=>s!==frame)]:rememberedFirst(plain,personalCandidates,choices,dictionary,approved);
    out.push({ rule: 'spelling', kind: 'spelling', offset: at, length: word.length, original: word, suggestions: candidates.slice(0, per).map((s) => caseLike(plain, s)),
      ...(contextualFirst?{contextualFirst:true as const}:{}),
      message: 'Possible spelling error. Choose a replacement or add this word to your dictionary.' });
    if (out.length >= limit) break;
  }
  return out;
}
