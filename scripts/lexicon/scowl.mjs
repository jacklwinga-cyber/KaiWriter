// One ESDB line: `<level> [sources…] …: [variant tags:] word <pos>[: form, form, …]`, optionally
// followed by a {sense} note or a # comment. Variant tags (A = American, B = British, Z = -ize,
// C = Canadian, D = Australian, lower-case v = variant) and notes used to make the whole line
// unreadable, which dropped common words such as centre, center, license and story; a form written
// as `(was | @: wast)` (an archaic alternative after `@:`) dropped "was" and "has".
export function parseScowlLine(line) {
  const text = line.replace(/\s#.*$/, '').replace(/\s\{[^}]*\}/g, '').trim();
  const m = /^(\d+)\s[^:]*?:\s(?:[A-Za-z]+(?:\s[A-Za-z]+)*:\s)?(\S+)\s<[^>]*>(?::\s(.*))?$/.exec(text);
  if (!m) return null;
  const forms = (m[3] ?? '').split(',').map((form) => form.trim().replace(/^\(|\)$/g, '').split('|')[0].trim().replace(/-$/, ''))
    .filter((form) => form && !form.startsWith('@'));
  return { level: Number(m[1]), words: [m[2], ...forms] };
}
