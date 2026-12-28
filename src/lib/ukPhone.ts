/**
 * A light check for UK phone numbers on business cards and letterheads: a number with a digit
 * missing or one too many can't be put right once it is printed. Numbers from other countries,
 * and text that isn't only a number, are left alone.
 */

/** What is wrong with a UK phone number, or null when it looks right or isn't a UK number. */
export function ukPhoneProblem(raw: string): string | null {
  const typed = raw.trim();
  if (!typed || /[^\d\s+().-]/.test(typed)) return null; // words, extensions, several numbers: leave alone
  let digits = typed.replace(/\(0\)/g, '').replace(/[\s().-]/g, '');
  if (/^(\+44|0044)/.test(digits)) digits = `0${digits.replace(/^(\+44|0044)/, '')}`;
  else if (digits.startsWith('+') || digits.startsWith('00')) return null; // another country
  if (/\+/.test(digits)) return 'A phone number has only one “+”, at the start.';
  if (digits.length < 6) return null; // too short to be a full number; probably still being typed
  if (!digits.startsWith('0')) {
    return digits.length === 10 && /^[1237]/.test(digits)
      ? 'UK phone numbers start with 0 (or +44). This one looks like it is missing the 0 at the start.'
      : null;
  }
  const n = digits.length;
  // Freephone 0800 and 0500, and a few rural area codes such as 016977, also have 10-digit numbers.
  const tenAllowed = /^(0800|0500|016977)/.test(digits);
  if (n === 11 || (n === 10 && tenAllowed)) return null;
  return `UK phone numbers have 11 digits, starting with 0. This one has ${n}: check for a missing or extra digit.`;
}
