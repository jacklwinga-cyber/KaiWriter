/**
 * Tidies the UK postcode at the end of an address: capitals, one space before the last three
 * characters, and a zero where the letter O was typed as the first of the last three
 * characters (BS1 4DB, not bs14db or BS1 ODB). It only looks at the end of the address, and never guesses a missing character.
 */

const STRICT = /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/;
// A postcode-like ending, written any old way: area letters, district, optional space, sector and unit.
const TAIL = /(^|[\s,])([A-Za-z]{1,2}[0-9Oo][A-Za-z0-9]?)[ \t]*([0-9Oo][A-Za-z]{2})([\s.,]*)$/;

/** The postcode written the standard way, or null when the text does not end in one. */
function standardPostcode(outward: string, inward: string): string | null {
  const out = outward.toUpperCase();
  // The last three characters always start with a number, so an O there can only be a zero. An O in
  // the district (LSO) is left for the owner: it could be LS0, LS1O or LS10.
  const inn = inward.toUpperCase().replace(/^O/, '0');
  const pc = `${out} ${inn}`;
  return STRICT.test(pc) ? pc : null;
}

export interface PostcodeFix { postcode: string; address: string }

/** The address with its postcode tidied, or null when the postcode is fine or there isn't one. */
export function fixUkPostcode(address: string): PostcodeFix | null {
  const m = TAIL.exec(address);
  if (!m) return null;
  const [, , outward, inward, trail] = m;
  if (!/\d/.test(outward + inward)) return null; // a plain word (BOLTON, HOVE…), not a postcode
  const postcode = standardPostcode(outward, inward);
  const typed = address.slice(m.index + m[1].length, address.length - trail.length);
  if (!postcode || typed === postcode) return null;
  return { postcode, address: address.slice(0, address.length - trail.length - typed.length) + postcode + trail };
}
