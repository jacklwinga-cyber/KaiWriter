/** Design text keeps single line breaks; the rewrite engine works in paragraphs separated by blank lines. */
export const toRewriteText = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean).join('\n\n');
export const fromRewriteText = (s: string) => s.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).join('\n');
