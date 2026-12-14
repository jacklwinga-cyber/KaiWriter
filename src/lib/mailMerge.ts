/**
 * Mail merge helpers for the Mailings tab. Everything here runs on this device:
 * recipient lists stay in memory and no email is ever sent.
 */
import { mergeRecipient } from './documentTools';

export type Recipient = Record<string, string>;

const NAME_COLUMN = /^(title|salutation|first ?name|given ?name|forename|middle ?name|last ?name|surname|family ?name|full ?name|name|contact ?name)$/i;
const ADDRESS_COLUMN = /^(company|organi[sz]ation|business|job ?title|department|address.*|street.*|house.*|line ?\d+|address ?line ?\d+|locality|town|city|county|state|province|region|post ?code|postal ?code|zip.*|country)$/i;

/** The columns that make up a postal address, in the list's order: name parts first, then the rest. Falls back to every column. */
export function addressColumns(columns: string[]): { name: string[]; lines: string[] } {
  const name = columns.filter((c) => NAME_COLUMN.test(c.trim()));
  const lines = columns.filter((c) => ADDRESS_COLUMN.test(c.trim()));
  if (!name.length && !lines.length) return { name: [], lines: columns };
  // A "Name" column already holds the whole name; prefer it over separate parts.
  const whole = name.find((c) => /^(full ?name|name|contact ?name)$/i.test(c.trim()));
  return { name: whole ? [whole] : name, lines };
}

/** A recipient's postal address as separate lines (values with line breaks are split too). */
export function addressLines(recipient: Recipient, columns: string[]): string[] {
  const { name, lines } = addressColumns(columns);
  const out: string[] = [];
  const who = name.map((c) => (recipient[c] ?? '').trim()).filter(Boolean).join(' ');
  if (who) out.push(who);
  for (const c of lines) for (const part of (recipient[c] ?? '').split(/\r?\n/)) if (part.trim()) out.push(part.trim());
  return out;
}

/** The merge-field lines Word's Address Block stands for, e.g. ["{{First name}} {{Last name}}", "{{Address}}", "{{Postcode}}"]. */
export function addressBlockFields(columns: string[]): string[] {
  const { name, lines } = addressColumns(columns);
  const out: string[] = [];
  if (name.length) out.push(name.map((c) => `{{${c}}}`).join(' '));
  for (const c of lines) out.push(`{{${c}}}`);
  return out;
}

/** Word's Greeting Line: "Dear {{First name}}," using the best name column there is. */
export function greetingLine(columns: string[], opening = 'Dear'): string {
  const pick = columns.find((c) => /^(first ?name|given ?name|forename)$/i.test(c.trim()))
    ?? columns.find((c) => /^(full ?name|name|contact ?name)$/i.test(c.trim()));
  return pick ? `${opening} {{${pick}}},` : `${opening} Sir or Madam,`;
}

/** Every letter in one document: each recipient's copy of the template, with a page break between letters. */
export function mergeIntoOneDocument(template: string, recipients: Recipient[]): string {
  const doc = JSON.parse(template);
  const children: unknown[] = [];
  recipients.forEach((r, i) => {
    if (i > 0) children.push({ type: 'pagebreak', version: 1 });
    children.push(...JSON.parse(mergeRecipient(template, r)).root.children);
  });
  doc.root.children = children;
  return JSON.stringify(doc);
}

/** Envelope sizes in millimetres, landscape, with where the delivery address starts. */
export const ENVELOPES = {
  DL: { label: 'DL (220 × 110 mm)', width: 220, height: 110, addressLeft: 95, addressTop: 50 },
  C5: { label: 'C5 (229 × 162 mm)', width: 229, height: 162, addressLeft: 100, addressTop: 75 },
  C6: { label: 'C6 (162 × 114 mm)', width: 162, height: 114, addressLeft: 70, addressTop: 50 },
} as const;
export type EnvelopeSize = keyof typeof ENVELOPES;

/** Standard A4 label sheets (sizes in millimetres). */
export const LABEL_SHEETS = {
  L7160: { label: '21 per sheet, 63.5 × 38.1 mm (L7160 size)', across: 3, down: 7, width: 63.5, height: 38.1, top: 15.15, side: 7.21, gap: 2.54 },
  L7163: { label: '14 per sheet, 99.1 × 38.1 mm (L7163 size)', across: 2, down: 7, width: 99.1, height: 38.1, top: 15.15, side: 4.65, gap: 2.5 },
} as const;
export type LabelSheet = keyof typeof LABEL_SHEETS;

export const mmToTwips = (mm: number) => Math.round((mm / 25.4) * 1440);
