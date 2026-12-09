/** Find & Replace matching (no editor dependencies). */

export interface FindOptions {
  query: string;
  matchCase: boolean;
  wholeWord: boolean;
  /** Treat the query as a regular expression. */
  regex: boolean;
}

export const DEFAULT_FIND_OPTIONS: Omit<FindOptions, 'query'> = { matchCase: false, wholeWord: false, regex: false };

export type Matcher = { ok: true; re: RegExp } | { ok: false; error: string };

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A global regular expression for the search, or why it can't be used. */
export function buildMatcher(options: FindOptions): Matcher | null {
  if (!options.query) return null;
  let source = options.regex ? options.query : escapeRegExp(options.query);
  // Word characters in any language, not just A–Z.
  if (options.wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  try {
    return { ok: true, re: new RegExp(source, `gu${options.matchCase ? '' : 'i'}`) };
  } catch (e) {
    // "Invalid regular expression: /…/giu: Unterminated group" → "Unterminated group"
    const message = e instanceof Error ? e.message : '';
    return { ok: false, error: message.slice(message.lastIndexOf(': ') + 2) || 'Invalid pattern' };
  }
}

export interface TextMatch {
  start: number;
  end: number;
  /** What this match becomes on Replace ($1, $& … in regex mode). */
  groups: RegExpExecArray;
}

/** Non-empty matches in `text`, in order. */
export function findInText(text: string, re: RegExp, limit = 10000): TextMatch[] {
  const out: TextMatch[] = [];
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) && out.length < limit) {
    if (m[0].length === 0) {
      g.lastIndex += 1; // a pattern like "a*" can match nothing: skip ahead
      continue;
    }
    out.push({ start: m.index, end: m.index + m[0].length, groups: m });
  }
  return out;
}

/**
 * Like Word with Match case off: a lower-case replacement takes the found
 * text's capitalisation ("Colour" → "Color", "COLOUR" → "COLOR").
 */
export function matchCaseOf(found: string, replacement: string): string {
  if (!replacement || replacement !== replacement.toLowerCase()) return replacement;
  const letters = found.replace(/[^\p{L}]/gu, '');
  if (!letters) return replacement;
  if (letters.length > 1 && letters === letters.toUpperCase()) return replacement.toUpperCase();
  const first = letters[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement.replace(/\p{L}/u, (c) => c.toUpperCase());
  }
  return replacement;
}

/**
 * The replacement text for one match; in regex mode $1, $<name>, $& and $$
 * work as in JavaScript. With `adjustCase`, plain replacements follow the
 * found text's capitalisation.
 */
export function replacementFor(match: TextMatch, replacement: string, regex: boolean, adjustCase = false): string {
  if (!regex) return adjustCase ? matchCaseOf(match.groups[0], replacement) : replacement;
  const m = match.groups;
  return replacement.replace(/\$(\$|&|\d{1,2}|<([^>]+)>)/g, (all, token: string, name: string | undefined) => {
    if (token === '$') return '$';
    if (token === '&') return m[0];
    if (name !== undefined) return m.groups?.[name] ?? '';
    const n = Number(token);
    return n > 0 && n < m.length ? m[n] ?? '' : all;
  });
}
