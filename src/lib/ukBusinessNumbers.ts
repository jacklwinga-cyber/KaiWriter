/**
 * Format checks for the UK business numbers printed on invoices and letterheads. They only look
 * at the shape of the number (a VAT number's check digits are not tested), and say nothing when
 * the box is empty or holds a number from another country.
 */

/** What is wrong with a UK VAT number, or null when it looks right. */
export function ukVatProblem(raw: string): string | null {
  const v = raw.trim().toUpperCase().replace(/[\s.-]/g, '');
  if (!v) return null;
  if (/^[A-Z]{2}/.test(v) && !v.startsWith('GB') && !v.startsWith('XI')) return null; // another country's VAT number
  const digits = v.replace(/^(GB|XI)/, '');
  if (/^(GD|HA)\d{3}$/.test(digits)) return null; // government departments and health authorities
  if (!/^\d+$/.test(digits)) return 'A UK VAT number is GB followed by 9 digits, for example GB 123 4567 89.';
  if (digits.length === 9 || digits.length === 12) return null;
  return `A UK VAT number has 9 digits after GB. This one has ${digits.length}: check for a missing or extra digit.`;
}

/** What is wrong with a Companies House registration number, or null when it looks right. */
export function companyNumberProblem(raw: string): string | null {
  const v = raw.trim().toUpperCase().replace(/\s/g, '');
  if (!v) return null;
  // 8 characters: 8 digits (England and Wales), or two letters such as SC, NI, OC, SO, NC, LP, SL then 6 digits.
  if (/^\d{8}$/.test(v) || /^[A-Z]{2}\d{6}$/.test(v)) return null;
  if (/^\d{1,7}$/.test(v)) return `Company numbers have 8 characters. If yours is shorter, add zeros at the start: ${v.padStart(8, '0')}.`;
  return 'A Companies House number has 8 characters: 8 digits, or two letters (such as SC or NI) and 6 digits.';
}
