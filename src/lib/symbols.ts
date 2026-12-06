/**
 * Insert ▸ Symbol: named characters to search, Word's special characters,
 * a set of emoji, and the recently used ones (kept on this device).
 */

export interface SymbolItem { char: string; name: string; group: string; shortcut?: string }

const G = (group: string, list: Array<[string, string]>): SymbolItem[] => list.map(([char, name]) => ({ char, name, group }));

export const SYMBOLS: SymbolItem[] = [
  ...G('Common', [
    ['©', 'copyright sign'], ['®', 'registered sign'], ['™', 'trade mark sign'], ['§', 'section sign'], ['¶', 'pilcrow paragraph sign'],
    ['†', 'dagger'], ['‡', 'double dagger'], ['•', 'bullet'], ['…', 'horizontal ellipsis'], ['°', 'degree sign'], ['′', 'prime minutes feet'],
    ['″', 'double prime seconds inches'], ['‰', 'per mille sign'], ['№', 'numero sign'], ['✓', 'check mark tick'], ['✗', 'ballot x cross'],
    ['★', 'black star'], ['☆', 'white star'], ['♥', 'heart suit'], ['☐', 'ballot box'], ['☑', 'ballot box with check'], ['☎', 'telephone'], ['✉', 'envelope'],
  ]),
  ...G('Currency', [
    ['€', 'euro sign'], ['£', 'pound sign'], ['¥', 'yen sign'], ['¢', 'cent sign'], ['₹', 'indian rupee sign'], ['₩', 'won sign'], ['₽', 'ruble sign'],
    ['₺', 'turkish lira sign'], ['₦', 'naira sign'], ['₱', 'peso sign'], ['฿', 'thai baht'], ['₿', 'bitcoin sign'], ['¤', 'currency sign'],
  ]),
  ...G('Math', [
    ['±', 'plus minus sign'], ['×', 'multiplication sign times'], ['÷', 'division sign'], ['≠', 'not equal to'], ['≈', 'almost equal to approximately'],
    ['≡', 'identical to'], ['≤', 'less than or equal to'], ['≥', 'greater than or equal to'], ['∞', 'infinity'], ['√', 'square root'], ['∛', 'cube root'],
    ['∑', 'n-ary summation sum'], ['∏', 'n-ary product'], ['∫', 'integral'], ['∂', 'partial differential'], ['∆', 'increment delta'], ['∇', 'nabla'],
    ['∈', 'element of'], ['∉', 'not an element of'], ['⊂', 'subset of'], ['⊃', 'superset of'], ['∪', 'union'], ['∩', 'intersection'], ['∅', 'empty set'],
    ['∀', 'for all'], ['∃', 'there exists'], ['¬', 'not sign'], ['∧', 'logical and'], ['∨', 'logical or'], ['∝', 'proportional to'], ['∠', 'angle'],
    ['⊥', 'perpendicular'], ['∥', 'parallel to'], ['·', 'middle dot'], ['∘', 'ring operator'], ['½', 'vulgar fraction one half'], ['⅓', 'fraction one third'],
    ['¼', 'fraction one quarter'], ['¾', 'fraction three quarters'], ['⅛', 'fraction one eighth'], ['²', 'superscript two squared'], ['³', 'superscript three cubed'],
    ['¹', 'superscript one'], ['⁰', 'superscript zero'], ['ⁿ', 'superscript n'], ['₀', 'subscript zero'], ['₁', 'subscript one'], ['₂', 'subscript two'],
  ]),
  ...G('Greek', [
    ['α', 'greek small alpha'], ['β', 'greek small beta'], ['γ', 'greek small gamma'], ['δ', 'greek small delta'], ['ε', 'greek small epsilon'],
    ['ζ', 'greek small zeta'], ['η', 'greek small eta'], ['θ', 'greek small theta'], ['ι', 'greek small iota'], ['κ', 'greek small kappa'],
    ['λ', 'greek small lambda'], ['μ', 'greek small mu micro'], ['ν', 'greek small nu'], ['ξ', 'greek small xi'], ['π', 'greek small pi'],
    ['ρ', 'greek small rho'], ['σ', 'greek small sigma'], ['τ', 'greek small tau'], ['υ', 'greek small upsilon'], ['φ', 'greek small phi'],
    ['χ', 'greek small chi'], ['ψ', 'greek small psi'], ['ω', 'greek small omega'], ['Γ', 'greek capital gamma'], ['Δ', 'greek capital delta'],
    ['Θ', 'greek capital theta'], ['Λ', 'greek capital lambda'], ['Ξ', 'greek capital xi'], ['Π', 'greek capital pi'], ['Σ', 'greek capital sigma'],
    ['Φ', 'greek capital phi'], ['Ψ', 'greek capital psi'], ['Ω', 'greek capital omega ohm'],
  ]),
  ...G('Arrows', [
    ['←', 'leftwards arrow'], ['→', 'rightwards arrow'], ['↑', 'upwards arrow'], ['↓', 'downwards arrow'], ['↔', 'left right arrow'],
    ['↕', 'up down arrow'], ['⇐', 'leftwards double arrow'], ['⇒', 'rightwards double arrow implies'], ['⇔', 'left right double arrow if and only if'],
    ['↗', 'north east arrow'], ['↘', 'south east arrow'], ['↙', 'south west arrow'], ['↖', 'north west arrow'], ['↺', 'anticlockwise arrow'],
    ['↻', 'clockwise arrow'], ['➔', 'heavy wide-headed rightwards arrow'], ['▶', 'black right-pointing triangle'], ['◀', 'black left-pointing triangle'],
  ]),
  ...G('Punctuation', [
    ['«', 'left double angle quotation mark guillemet'], ['»', 'right double angle quotation mark guillemet'], ['‹', 'single left angle quotation'],
    ['›', 'single right angle quotation'], ['“', 'left double quotation mark'], ['”', 'right double quotation mark'], ['‘', 'left single quotation mark'],
    ['’', 'right single quotation mark apostrophe'], ['„', 'double low quotation mark'], ['¡', 'inverted exclamation mark'], ['¿', 'inverted question mark'],
    ['‽', 'interrobang'], ['※', 'reference mark'], ['⁂', 'asterism'], ['〃', 'ditto mark'],
  ]),
  ...G('Letters', [
    ['á', 'a acute'], ['à', 'a grave'], ['â', 'a circumflex'], ['ä', 'a diaeresis umlaut'], ['ã', 'a tilde'], ['å', 'a ring'], ['æ', 'ae ligature'],
    ['ç', 'c cedilla'], ['é', 'e acute'], ['è', 'e grave'], ['ê', 'e circumflex'], ['ë', 'e diaeresis'], ['í', 'i acute'], ['ï', 'i diaeresis'],
    ['ñ', 'n tilde'], ['ó', 'o acute'], ['ô', 'o circumflex'], ['ö', 'o diaeresis umlaut'], ['ø', 'o stroke'], ['œ', 'oe ligature'], ['ß', 'sharp s eszett'],
    ['ú', 'u acute'], ['ü', 'u diaeresis umlaut'], ['ý', 'y acute'], ['ÿ', 'y diaeresis'], ['Á', 'capital a acute'], ['É', 'capital e acute'],
    ['Ñ', 'capital n tilde'], ['Ö', 'capital o diaeresis'], ['Ü', 'capital u diaeresis'], ['Ç', 'capital c cedilla'], ['Ø', 'capital o stroke'], ['Å', 'capital a ring'],
  ]),
];

/** Word's Special Characters tab. */
export const SPECIAL_CHARACTERS: SymbolItem[] = [
  { char: '—', name: 'Em Dash', group: 'Special', shortcut: 'Alt+Ctrl+Num -' },
  { char: '–', name: 'En Dash', group: 'Special', shortcut: 'Ctrl+Num -' },
  { char: '\u2011', name: 'Nonbreaking Hyphen', group: 'Special', shortcut: 'Ctrl+Shift+_' },
  { char: '\u00AD', name: 'Optional Hyphen', group: 'Special', shortcut: 'Ctrl+-' },
  { char: '\u2003', name: 'Em Space', group: 'Special' },
  { char: '\u2002', name: 'En Space', group: 'Special' },
  { char: '\u2005', name: '1/4 Em Space', group: 'Special' },
  { char: '\u00A0', name: 'Nonbreaking Space', group: 'Special', shortcut: 'Ctrl+Shift+Space' },
  { char: '©', name: 'Copyright', group: 'Special', shortcut: 'Alt+Ctrl+C' },
  { char: '®', name: 'Registered', group: 'Special', shortcut: 'Alt+Ctrl+R' },
  { char: '™', name: 'Trademark', group: 'Special', shortcut: 'Alt+Ctrl+T' },
  { char: '§', name: 'Section', group: 'Special' },
  { char: '¶', name: 'Paragraph', group: 'Special' },
  { char: '…', name: 'Ellipsis', group: 'Special', shortcut: 'Alt+Ctrl+.' },
  { char: '‘', name: 'Single Opening Quote', group: 'Special' },
  { char: '’', name: 'Single Closing Quote', group: 'Special' },
  { char: '“', name: 'Double Opening Quote', group: 'Special' },
  { char: '”', name: 'Double Closing Quote', group: 'Special' },
  { char: '\u200B', name: 'No-Width Optional Break', group: 'Special' },
  { char: '\u200D', name: 'No-Width Non Break', group: 'Special' },
];

export const EMOJI_GROUPS: Array<{ group: string; items: Array<[string, string]> }> = [
  { group: 'Smileys', items: [
    ['😀', 'grinning face'], ['😃', 'smiling face big eyes'], ['😄', 'smiling face smiling eyes'], ['😁', 'beaming face'], ['😆', 'grinning squinting'],
    ['😅', 'grinning sweat'], ['😂', 'tears of joy laughing'], ['🙂', 'slightly smiling'], ['😉', 'winking'], ['😊', 'smiling blush'], ['😍', 'heart eyes love'],
    ['😘', 'blowing a kiss'], ['😎', 'sunglasses cool'], ['🤔', 'thinking'], ['😐', 'neutral'], ['😴', 'sleeping'], ['😢', 'crying sad'], ['😭', 'loudly crying'],
    ['😡', 'angry pouting'], ['😱', 'screaming fear'], ['🤯', 'exploding head mind blown'], ['🥳', 'party face celebrate'], ['😇', 'halo angel'], ['🙃', 'upside down'],
  ] },
  { group: 'People', items: [
    ['👍', 'thumbs up like yes'], ['👎', 'thumbs down no'], ['👏', 'clapping applause'], ['🙌', 'raising hands celebrate'], ['🙏', 'folded hands please thanks'],
    ['👋', 'waving hand hello'], ['✌️', 'victory peace'], ['👌', 'ok hand'], ['💪', 'flexed biceps strong'], ['🤝', 'handshake deal'], ['✍️', 'writing hand'],
    ['👀', 'eyes look'], ['🧠', 'brain'], ['👤', 'person silhouette'], ['👥', 'people team'],
  ] },
  { group: 'Nature', items: [
    ['🌞', 'sun'], ['🌙', 'moon night'], ['⭐', 'star'], ['🌈', 'rainbow'], ['☁️', 'cloud'], ['⚡', 'lightning'], ['❄️', 'snowflake'], ['🔥', 'fire hot'],
    ['🌊', 'water wave'], ['🌱', 'seedling growth'], ['🌳', 'tree'], ['🌸', 'blossom flower'], ['🍀', 'four leaf clover luck'], ['🐶', 'dog'], ['🐱', 'cat'], ['🦋', 'butterfly'],
  ] },
  { group: 'Objects', items: [
    ['📄', 'page document'], ['📝', 'memo note'], ['📌', 'pushpin'], ['📎', 'paperclip attachment'], ['📅', 'calendar date'], ['⏰', 'alarm clock time'],
    ['💡', 'light bulb idea'], ['🔑', 'key'], ['🔒', 'locked'], ['📧', 'email'], ['📞', 'telephone'], ['💻', 'laptop computer'], ['📱', 'mobile phone'],
    ['📊', 'bar chart'], ['📈', 'chart increasing up'], ['📉', 'chart decreasing down'], ['💰', 'money bag'], ['🎉', 'party popper'], ['🎁', 'gift'], ['🏆', 'trophy winner'],
    ['🚀', 'rocket launch'], ['🎯', 'target goal'], ['📚', 'books'], ['✏️', 'pencil'],
  ] },
  { group: 'Symbols', items: [
    ['✅', 'check mark done'], ['❌', 'cross mark wrong'], ['⚠️', 'warning'], ['❗', 'exclamation'], ['❓', 'question'], ['❤️', 'red heart love'],
    ['💯', 'hundred points'], ['➕', 'plus'], ['➖', 'minus'], ['🔴', 'red circle'], ['🟢', 'green circle'], ['🔵', 'blue circle'], ['🟡', 'yellow circle'],
    ['▶️', 'play'], ['⏸️', 'pause'], ['🔁', 'repeat'], ['ℹ️', 'information'], ['🆕', 'new'], ['🆗', 'ok button'], ['🚫', 'prohibited no'],
  ] },
];

export const EMOJI: SymbolItem[] = EMOJI_GROUPS.flatMap(({ group, items }) => items.map(([char, name]) => ({ char, name, group: `Emoji: ${group}` })));

/** Symbols whose name, group or character matches every word of the query. */
export function searchSymbols(query: string, items: SymbolItem[] = [...SYMBOLS, ...SPECIAL_CHARACTERS, ...EMOJI]): SymbolItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((s) => {
    const hay = `${s.name} ${s.group}`.toLowerCase();
    return words.every((w) => hay.includes(w) || s.char === w);
  });
}

/** The character's code as Word shows it (U+00A9). */
export function charCode(char: string): string {
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
}

const RECENT_KEY = 'kaiwriter.recentSymbols';
const DEFAULT_RECENT = ['€', '£', '¥', '©', '®', '™', '±', '≠', '≤', '≥', '÷', '×', '∞', 'µ', 'α', 'β', 'π', 'Ω', '∑', '☺'];

/** Recently used symbols (most recent first), with Word's defaults until some are used. */
export function recentSymbols(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list)) {
      const used = list.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 8);
      return [...used, ...DEFAULT_RECENT.filter((c) => !used.includes(c))].slice(0, 20);
    }
  } catch {
    // storage unavailable: defaults
  }
  return DEFAULT_RECENT;
}

export function rememberSymbol(char: string): void {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    const prev = Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string') : [];
    localStorage.setItem(RECENT_KEY, JSON.stringify([char, ...prev.filter((c) => c !== char)].slice(0, 20)));
  } catch {
    // storage unavailable: not remembered
  }
}

/**
 * The special character a key press types, as in Word: Ctrl+Shift+Space (non-breaking space),
 * Ctrl+Shift+_ (non-breaking hyphen), Alt+Ctrl+C/R/T (©, ®, ™), Alt+Ctrl+. (…),
 * Ctrl+numpad minus (en dash), Alt+Ctrl+numpad minus (em dash). ⌘ works for Ctrl.
 */
export function specialCharacterFor(e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; key: string; code: string }): string | null {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return null;
  if (e.code === 'NumpadSubtract' && !e.shiftKey) return e.altKey ? '—' : '–';
  if (e.shiftKey && !e.altKey) {
    if (e.code === 'Space' || e.key === ' ') return ' ';
    if (e.key === '_' || e.code === 'Minus') return '‑';
    return null;
  }
  if (e.altKey && !e.shiftKey) {
    if (e.code === 'KeyC') return '©';
    if (e.code === 'KeyR') return '®';
    if (e.code === 'KeyT') return '™';
    if (e.code === 'Period') return '…';
  }
  return null;
}
