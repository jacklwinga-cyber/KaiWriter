import { proofread, type Finding, type ProofreadOptions } from './index.js';
import { maskNonProse, isProseRange } from './spelling.js';

/** Review-only, hand-curated misspellings. Never infer corrections to real words. */
const TYPOS: Readonly<Record<string, string>> = Object.freeze({
  teh:'the', adn:'and', recieve:'receive', recieved:'received', recieving:'receiving',
  seperate:'separate', definately:'definitely', becuase:'because', tommorow:'tomorrow',
  thier:'their', acheive:'achieve', accomodate:'accommodate', accomodation:'accommodation',
  occured:'occurred', untill:'until', wich:'which', adress:'address', embarass:'embarrass',
  enviroment:'environment', neccessary:'necessary', sucessful:'successful',
});
export interface SafeCorrection {
  offset: number;
  length: number;
  original: string;
  replacement: string;
  reason: 'dictionary-confirmed-known-typo';
}
export interface CorrectionPreview {
  engine: string;
  language: string;
  /** A preview only. Host apps must check the source revision before applying. */
  previewText: string;
  edits: SafeCorrection[];
  reviewFindings: Finding[];
  mode: 'preview-only';
}
const overlap = (a: {offset:number;length:number}, b: {offset:number;length:number}) =>
  a.offset < b.offset + b.length && b.offset < a.offset + a.length;

/**
 * Generate a conservative spelling-only plan: lowercase curated typo, actually
 * rejected by the supplied dictionary, whose exact replacement is accepted.
 * Never rewrite names, correct real-word confusions, or change protected text.
 */
export function previewSafeCorrections(text: string, options: ProofreadOptions = {}): CorrectionPreview {
  const accepted = new Set(Array.from(options.accepted ?? [], w => w.toLowerCase()));
  const { engine, language, findings } = proofread(text, { ...options, accepted });
  const masked = maskNonProse(text);
  const edits: SafeCorrection[] = [];
  const dictionary = options.dictionary;
  const limit = Math.min(options.limit ?? 200, 200);
  if (dictionary && /^en(?:-|$)/i.test(language) && options.checks?.spelling !== false) {
    for (const m of text.matchAll(/(?<![\p{L}\p{N}_'’@#$.:/\\-])([a-z]+)(?![\p{L}\p{N}_'’@#$:/\\-]|\.[\p{L}\p{N}])/gu)) {
      if (edits.length >= limit) break;
      const original = m[1], offset = m.index!, length = original.length;
      if (!Object.hasOwn(TYPOS, original) || accepted.has(original) || !isProseRange(text, masked, offset, length)) continue;
      const replacement = TYPOS[original];
      if (dictionary.correct(original) || !dictionary.correct(replacement)) continue;
      edits.push({offset, length, original, replacement, reason:'dictionary-confirmed-known-typo'});
    }
  }
  // Apply only to a temporary preview, from the end to preserve UTF-16 offsets.
  let previewText = text;
  for (const edit of [...edits].reverse()) {
    previewText = previewText.slice(0, edit.offset) + edit.replacement + previewText.slice(edit.offset + edit.length);
  }
  return {engine, language, mode:'preview-only', previewText, edits,
    reviewFindings:findings.filter(f=>!edits.some(e=>overlap(e,f)))};
}
