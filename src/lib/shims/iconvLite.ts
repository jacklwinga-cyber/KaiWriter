/**
 * Browser replacement for `iconv-lite`, used only by the Outlook .msg reader. iconv-lite needs
 * Node's Buffer; KaiWriter decodes older (non-Unicode) Outlook text with the browser's TextDecoder.
 */
const ALIASES: Record<string, string> = { cp1252: 'windows-1252', latin1: 'windows-1252', ascii: 'windows-1252', utf16le: 'utf-16le', ucs2: 'utf-16le' };
export function decode(bytes: Uint8Array, encoding: string): string {
  const label = ALIASES[encoding.toLowerCase().replace(/[^a-z0-9]/g, '')] ?? encoding;
  try { return new TextDecoder(label).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
export function encode(): never { throw new Error('Writing Outlook messages is not supported.'); }
export default { decode, encode };
