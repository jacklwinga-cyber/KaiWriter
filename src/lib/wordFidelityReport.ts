/**
 * What a Word file contains that KaiWriter cannot keep, in plain words, for the import report.
 * Based on what the importer does with each feature (see wordFidelityReport.test.ts).
 */
const count = (xml: string, re: RegExp) => (xml.match(re) ?? []).length;
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function wordFidelityNotes(partNames: string[], documentXml: string, converterMessages: string[] = []): string[] {
  const notes: string[] = [];
  const xml = documentXml;
  if (partNames.some((n) => /(^|\/)vbaProject\.bin$/i.test(n)))
    notes.push('This file contains macros. KaiWriter never runs macros, and they are not kept.');
  const objects = Math.max(count(xml, /<o:OLEObject\b/g), partNames.filter((n) => /^word\/embeddings\/[^/]+$/i.test(n)).length);
  if (objects) notes.push(`${plural(objects, 'embedded object')} (such as an Excel sheet) ${objects === 1 ? 'is' : 'are'} not kept. Copy ${objects === 1 ? 'it' : 'them'} from the original file if you need ${objects === 1 ? 'it' : 'them'}.`);
  const charts = count(xml, /<a:graphicData\b[^>]*uri="[^"]*\/chart"/g);
  if (charts) notes.push(`${plural(charts, 'chart')} ${charts === 1 ? 'is' : 'are'} not kept. Re-create ${charts === 1 ? 'it' : 'them'} with Insert ▸ Chart.`);
  const smartArt = count(xml, /<a:graphicData\b[^>]*uri="[^"]*\/diagram"/g);
  if (smartArt) notes.push(`${plural(smartArt, 'SmartArt graphic')} ${smartArt === 1 ? 'is' : 'are'} not kept. Insert ▸ SmartArt can re-create ${smartArt === 1 ? 'it' : 'them'}.`);
  const boxes = count(xml, /<wps:txbx\b/g) || count(xml, /<v:textbox\b/g);
  if (boxes) notes.push(`${plural(boxes, 'text box', 'text boxes')}: the text is kept as ordinary paragraphs, but not the box, its border or its position.`);
  const shapes = count(xml, /<wps:wsp\b/g) - count(xml, /<wps:txbx\b/g);
  if (shapes > 0) notes.push(`${plural(shapes, 'drawn shape')} (lines, arrows or boxes without text) ${shapes === 1 ? 'is' : 'are'} not kept.`);
  const controls = count(xml, /<w:sdt>|<w:sdt\s/g) - count(xml, /<w:docPartGallery\b/g);
  if (controls > 0) notes.push(`${plural(controls, 'content control')} ${controls === 1 ? 'is' : 'are'} kept as plain text. Drop-down lists and date pickers keep the value shown.`);
  const ticks = count(xml, /<w14:checkbox\b/g) + count(xml, /\bFORMCHECKBOX\b/g);
  if (ticks) notes.push(`${plural(ticks, 'tick box', 'tick boxes')} ${ticks === 1 ? 'is' : 'are'} kept as ☒ or ☐ characters.`);
  if (/\bFORM(?:TEXT|DROPDOWN)\b/.test(xml)) notes.push('Form fields are kept as the text they show; they are no longer fill-in fields.');
  if (/<w14:(?:glow|shadow|reflection|textOutline|textFill)\b/.test(xml)) notes.push('Text effects such as glow, shadow, reflection and outline are not kept.');
  if (partNames.some((n) => /^word\/fonts\/.+\.odttf$/i.test(n))) notes.push('Fonts embedded in the file are not used. KaiWriter uses the same font where it has it, or a close match.');
  const oddImages = converterMessages.filter((m) => /^Image of type .* is unlikely to display/.test(m)).length;
  if (oddImages) notes.push(`${plural(oddImages, 'picture')} ${oddImages === 1 ? 'is' : 'are'} in a format browsers cannot show (such as EMF or WMF). Save ${oddImages === 1 ? 'it' : 'them'} as PNG in Word to keep ${oddImages === 1 ? 'it' : 'them'}.`);
  return notes;
}

/** The converter's own messages, minus the ones the report above already explains in plain words. */
export function remainingConverterMessages(messages: string[]): string[] {
  const explained = /^Image of type .* is unlikely to display|OLEObject|\}(?:wsp|txbx|chart|relIds|checkbox)\b/;
  const ignored = new Set<string>();
  const out: string[] = [];
  for (const m of messages) {
    if (explained.test(m)) continue;
    const element = m.match(/^An unrecognised element was ignored: \{[^}]*\}(.+)$/);
    if (element) { ignored.add(element[1]); continue; }
    out.push(m);
  }
  if (ignored.size) out.push(`Word-only formatting that was left out: ${[...ignored].slice(0, 8).join(', ')}.`);
  return out;
}
