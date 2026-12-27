/**
 * Parts of a document still waiting for the person's words: "[Client Name]", "[Add your payment
 * terms]". Templates and proposals made from a quotation use them where KaiWriter has no real
 * information, so they must be filled in before a document is sent. References such as "[1]" are
 * not placeholders: one must start with a capital letter.
 */
const PLACEHOLDER = /\[[A-Z][^[\]\n]{2,118}\]/g;

/** The distinct placeholders in the text, in order of first appearance, and how many there are in all. */
export function unfilledPlaceholders(text: string): { distinct: string[]; total: number } {
  const all = text.match(PLACEHOLDER) ?? [];
  return { distinct: [...new Set(all)], total: all.length };
}
