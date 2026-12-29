import { maskNonProse } from './spelling.js';
/**
 * Offline UK/US English spelling consistency.
 *
 * PAIRS lists unambiguous pairs: words where one spelling is simply the other variety's form.
 * Pairs that depend on meaning (licence/license, practice/practise, programme/program,
 * metre/meter) are checked only in a context that settles the meaning (see USAGE below), and
 * -ize/-ise is never changed: both are correct in UK (Oxford) spelling.
 */

export type EnglishVariant = 'en-GB' | 'en-US';

/** [US, UK] */
const PAIRS: Array<[string, string]> = [
  ['color', 'colour'], ['colors', 'colours'], ['colored', 'coloured'], ['colorful', 'colourful'], ['coloring', 'colouring'],
  ['favorite', 'favourite'], ['favorites', 'favourites'], ['favor', 'favour'], ['favors', 'favours'], ['favorable', 'favourable'],
  ['behavior', 'behaviour'], ['behaviors', 'behaviours'], ['behavioral', 'behavioural'],
  ['honor', 'honour'], ['honored', 'honoured'], ['labor', 'labour'], ['neighbor', 'neighbour'], ['neighbors', 'neighbours'],
  ['neighborhood', 'neighbourhood'], ['flavor', 'flavour'], ['flavors', 'flavours'], ['humor', 'humour'], ['rumor', 'rumour'],
  ['harbor', 'harbour'], ['endeavor', 'endeavour'], ['savior', 'saviour'], ['vapor', 'vapour'],
  ['center', 'centre'], ['centers', 'centres'], ['centered', 'centred'], ['theater', 'theatre'], ['theaters', 'theatres'],
  ['liter', 'litre'], ['liters', 'litres'], ['fiber', 'fibre'], ['caliber', 'calibre'], ['somber', 'sombre'],
  ['gray', 'grey'], ['analyze', 'analyse'], ['analyzed', 'analysed'], ['analyzing', 'analysing'], ['paralyze', 'paralyse'],
  ['catalog', 'catalogue'], ['catalogs', 'catalogues'], ['defense', 'defence'], ['offense', 'offence'], ['pretense', 'pretence'],
  ['traveled', 'travelled'], ['traveling', 'travelling'], ['traveler', 'traveller'], ['travelers', 'travellers'],
  ['canceled', 'cancelled'], ['canceling', 'cancelling'], ['modeling', 'modelling'], ['modeled', 'modelled'],
  ['labeled', 'labelled'], ['labeling', 'labelling'], ['fueled', 'fuelled'], ['fueling', 'fuelling'], ['counselor', 'counsellor'],
  ['jewelry', 'jewellery'], ['mold', 'mould'], ['plow', 'plough'], ['aluminum', 'aluminium'], ['cozy', 'cosy'],
  ['pajamas', 'pyjamas'], ['mustache', 'moustache'], ['maneuver', 'manoeuvre'], ['aging', 'ageing'],
  ['enrollment', 'enrolment'], ['fulfill', 'fulfil'], ['skillful', 'skilful'], ['willful', 'wilful'], ['installment', 'instalment'],
  ['artifact', 'artefact'], ['donut', 'doughnut'], ['estrogen', 'oestrogen'], ['esophagus', 'oesophagus'],
];

/** The [US, UK] pairs, for apps that load the word lists as data (see rulesData). */
export const VARIANT_PAIRS: ReadonlyArray<readonly [string, string]> = PAIRS;

const US_TO_UK = new Map(PAIRS);
const UK_TO_US = new Map(PAIRS.map(([us, uk]) => [uk, us]));

export interface VariantMatch {
  offset: number;
  length: number;
  original: string;
  replacement: string;
  /** Set for the meaning-dependent pairs, which need their own explanation. */
  message?: string;
}

const DET = String.raw`(?:a|an|the|your|my|his|her|our|their|its|this|that|no|any)`;
const SUBJECT_OR_MODAL = String.raw`(?:to|will|would|must|can|could|should|may|might|shall|we|they|you|I)`;
const OBJECT = String.raw`(?:the|a|an|this|that|these|those|it|them|our|your|their|his|her|its|all|every|each|any)`;
interface UsageRule { pattern: RegExp; fix: string; message: string }
/**
 * British usage: in UK English the noun is "licence" and "practice", the verb "license" and
 * "practise"; a unit of length is a "metre" (a "meter" measures something); a plan or broadcast
 * is a "programme" (software is a "program" in both). Each pattern names its context; group 1 is
 * the word. Only clear contexts are listed, so a sentence that could be read either way is left
 * alone.
 */
const UK_USAGE: UsageRule[] = [
  { pattern: new RegExp(String.raw`\b(?:${DET}|driving|valid|full|provisional|premises|personal|alcohol|software|television|TV|fishing|marriage)[ \t]+(license)(?![ \t]+plates?\b)\b(?![-'’])`, 'dgiu'), fix: 'licence', message: 'In UK English the noun is spelled “licence”; “license” is the verb.' },
  { pattern: new RegExp(String.raw`\b${SUBJECT_OR_MODAL}[ \t]+(licence)[ \t]+(?=${OBJECT}\b)`, 'dgiu'), fix: 'license', message: 'In UK English the verb is spelled “license”; “licence” is the noun.' },
  { pattern: new RegExp(String.raw`\b(?:${DET}|good|best|bad|common|standard|normal|usual|general|medical|dental|legal|private|in|into)[ \t]+(practise)\b(?![-'’])`, 'dgiu'), fix: 'practice', message: 'In UK English the noun is spelled “practice”; “practise” is the verb.' },
  { pattern: new RegExp(String.raw`\b${SUBJECT_OR_MODAL}[ \t]+(practice)[ \t]+(?=(?:${OBJECT}|law|medicine|dentistry|safe|safely|regularly|daily)\b)`, 'dgiu'), fix: 'practise', message: 'In UK English the verb is spelled “practise”; “practice” is the noun.' },
  { pattern: new RegExp(String.raw`\b(?:he|she|it|who|which|that)[ \t]+(practices)[ \t]+(?=(?:law|medicine|dentistry|safe|regularly|daily|${OBJECT})\b)`, 'dgiu'), fix: 'practises', message: 'In UK English the verb is spelled “practises”; “practices” is the noun.' },
  { pattern: /\b(practiced|practicing)\b/dgiu, fix: '', message: 'US spelling. In UK English the verb is spelled with an “s”: “practised”, “practising”.' },
  { pattern: /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?[ \t]*(?:square[ \t]+|cubic[ \t]+|linear[ \t]+)?(meters?)\b/dgiu, fix: '', message: 'In UK English a unit of length is a “metre”; a “meter” measures something.' },
  { pattern: /\b(?:TV|television|radio|training|maintenance|works|building|refurbishment|degree|exchange|apprenticeship|work|research|development|vaccination|investment)[ \t]+(programs?)\b(?![-'’])/dgiu, fix: '', message: 'In UK English a plan, course or broadcast is a “programme”; software is a “program”.' },
];
const UK_FIX: Record<string, string> = { practiced: 'practised', practicing: 'practising', meter: 'metre', meters: 'metres', program: 'programme', programs: 'programmes' };
/** In US English these spellings are only ever the UK form, whatever they mean. */
const US_ONLY: Record<string, string> = {
  licence: 'license', licences: 'licenses', licenced: 'licensed', licencing: 'licensing',
  practise: 'practice', practises: 'practices', practised: 'practiced', practising: 'practicing',
  programme: 'program', programmes: 'programs', metre: 'meter', metres: 'meters',
};

function usageMatches(masked: string, variant: EnglishVariant): VariantMatch[] {
  const out: VariantMatch[] = [];
  if (variant === 'en-GB') {
    for (const rule of UK_USAGE) {
      for (const m of masked.matchAll(rule.pattern)) {
        const word = m[1];
        const offset = m.indices?.[1]?.[0] ?? 0;
        const fix = rule.fix || UK_FIX[word.toLowerCase()];
        if (fix) out.push({ offset, length: word.length, original: word, replacement: matchCase(fix, word), message: rule.message });
      }
    }
  } else {
    for (const m of masked.matchAll(/(?<![\p{L}\p{N}_])[A-Za-z]+(?![\p{L}\p{N}_])/gu)) {
      const fix = US_ONLY[m[0].toLowerCase()];
      // A capital letter mid-sentence is usually a name ("the World Food Programme"): leave it.
      const start = m.index ?? 0;
      if (fix && /^\p{Lu}/u.test(m[0]) && !/(?:^|[.!?:]\s*|\n\s*)$/u.test(masked.slice(Math.max(0, start - 3), start))) continue;
      if (fix) out.push({ offset: m.index ?? 0, length: m[0].length, original: m[0], replacement: matchCase(fix, m[0]), message: 'UK spelling. In US English this is spelled differently.' });
    }
  }
  return out;
}

/** Copy the capitalisation of `like` onto `word` (all caps, Capitalised or lower). */
function matchCase(word: string, like: string): string {
  if (like.length > 1 && like === like.toUpperCase()) return word.toUpperCase();
  if (like[0] === like[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1);
  return word;
}

/** Map a proofing locale to the spelling variety it uses, if it's one we check. */
export function englishVariantFor(languageCode: string | undefined): EnglishVariant | null {
  const code = (languageCode ?? '').toLowerCase();
  if (code === 'en-us') return 'en-US';
  if (code === 'en-gb' || code === 'en-au' || code === 'en-nz' || code === 'en-za' || code === 'en-ie') return 'en-GB';
  return null; // en-CA mixes conventions; other languages aren't English
}

/** Words spelled the other variety's way. */
export function findVariantSpellings(text: string, variant: EnglishVariant): VariantMatch[] {
  const lookup = variant === 'en-GB' ? US_TO_UK : UK_TO_US;
  const masked = maskNonProse(text);
  const matches: VariantMatch[] = usageMatches(masked, variant);
  for (const match of masked.matchAll(/(?<![\p{L}\p{N}_])[A-Za-z]+(?![\p{L}\p{N}_])/gu)) {
    const word = match[0];
    const replacement = lookup.get(word.toLowerCase());
    if (!replacement || matches.some((m) => m.offset === match.index)) continue;
    matches.push({ offset: match.index ?? 0, length: word.length, original: word, replacement: matchCase(replacement, word) });
  }
  return matches.sort((a, b) => a.offset - b.offset);
}

/**
 * Words spelt -ise in every variety of English: their -ize form is a misspelling, not Oxford
 * spelling ("advize", "surprize", "exercize").
 */
const ALWAYS_ISE = new Set(['advise', 'arise', 'chastise', 'circumcise', 'comprise', 'compromise', 'concise', 'demise', 'despise', 'devise', 'disguise', 'enterprise', 'excise', 'exercise', 'expertise', 'franchise', 'improvise', 'incise', 'merchandise', 'premise', 'precise', 'promise', 'raise', 'praise', 'revise', 'rise', 'supervise', 'surmise', 'surprise', 'televise', 'treatise', 'wise', 'likewise', 'otherwise', 'clockwise', 'noise', 'poise', 'cruise', 'bruise', 'guise', 'paradise', 'reprise', 'braise', 'mortise', 'anise', 'valise', 'apprise', 'prise', 'size', 'seize', 'baize', 'maize']);
/** Prefixes that keep an always -ise word always -ise ("re-advise", "unwise", "oversupervise"). */
const ISE_PREFIXES = ['re', 'un', 'mis', 'pre', 'dis', 'over', 'under', 'self-', 'counter', 'co'];
const IZE_ENDINGS = /^(.{3,})iz(e|es|ed|ing|er|ers|ation|ations|ational|able)$/;

/**
 * The -ise form of an Oxford -ize word ("organize" → "organise", "realizations" →
 * "realisations"), or null. British English accepts both spellings, so a UK dictionary that only
 * lists -ise must not mark the -ize form as a mistake. The caller checks that the -ise form is
 * a real word; words that are always -ise are excluded here.
 */
export function oxfordIseForm(word: string): string | null {
  const lower = word.toLowerCase();
  const m = IZE_ENDINGS.exec(lower);
  if (!m) return null;
  const stem = m[1];
  const base = `${stem}ise`;
  if (ALWAYS_ISE.has(base) || ISE_PREFIXES.some((p) => base.startsWith(p) && ALWAYS_ISE.has(base.slice(p.length)))) return null;
  const ise = `${stem}is${m[2]}`;
  return word === lower ? ise : word[0] + ise.slice(1);
}
