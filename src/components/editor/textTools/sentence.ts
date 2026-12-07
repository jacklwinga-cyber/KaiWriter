const ABBREVIATIONS = new Set([
  'e.g', 'i.e', 'etc', 'vs', 'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'no', 'approx', 'cf', 'fig', 'vol', 'p', 'pp',
  'jr', 'sr', 'inc', 'ltd', 'co', 'dept', 'est', 'ca', 'al', 'mt', 'ft', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul',
  'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'a.m', 'p.m', 'u.s', 'u.k',
]);

/** Is the text before a word the end of a sentence (or the paragraph start)? */
export function startsSentence(textBefore: string): boolean {
  if (!textBefore.trim()) return true;
  const m = /(\S+?)([.!?])["'”’)\]]*\s+$/u.exec(textBefore);
  if (!m) return false;
  if (m[2] !== '.') return true;
  const last = m[1].toLowerCase().replace(/^["'(“‘]+/, '');
  if (ABBREVIATIONS.has(last)) return false;
  // Initials and numbers: "J. Smith", "3. item", "U.S."
  if (/^\p{L}$/u.test(last) || /^\d+$/.test(last) || /^(\p{L}\.)+\p{L}$/u.test(last)) return false;
  return true;
}
