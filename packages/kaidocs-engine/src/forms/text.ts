/** WinAnsi validation extracted from KaiDocs Pro page-production/text.ts. */
const WIN_ANSI_EXTRA =
  "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ ¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ";

const ALLOWED = new Set<number>();
for (let i = 0x20; i <= 0x7e; i += 1) ALLOWED.add(i);
for (const ch of WIN_ANSI_EXTRA) ALLOWED.add(ch.codePointAt(0)!);

export function assertWinAnsiText(
  value: string,
  label: string,
  maxLength: number,
): { ok: true; text: string } | { ok: false; message: string } {
  const text = value.normalize("NFC");
  if (text.length > maxLength) {
    return { ok: false, message: `${label} must be at most ${maxLength} characters.` };
  }
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20 && cp !== 0x09) {
      return {
        ok: false,
        message: `${label} contains control characters that are not allowed.`,
      };
    }
    if (!ALLOWED.has(cp)) {
      return {
        ok: false,
        message: `${label} contains characters that cannot be drawn with the built-in PDF fonts. Use basic Latin / Western European text, or leave the field empty.`,
      };
    }
  }
  return { ok: true, text };
}
