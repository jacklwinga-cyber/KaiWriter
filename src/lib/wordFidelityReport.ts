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
  if (charts) notes.push(`${plural(charts, 'chart')}: KaiWriter keeps the numbers saved in the file as a column, bar, line or pie chart. Chart styling, axes and 3-D effects are not kept, and a chart without saved numbers is left out.`);
  const smartArt = count(xml, /<a:graphicData\b[^>]*uri="[^"]*\/diagram"/g);
  if (smartArt) notes.push(`${plural(smartArt, 'SmartArt graphic')} ${smartArt === 1 ? 'is' : 'are'} not kept. Insert ▸ SmartArt can re-create ${smartArt === 1 ? 'it' : 'them'}.`);
  const groups = count(xml, /<wpg:wgp\b/g) + count(xml, /<wpc:wpc\b/g);
  const boxes = count(xml, /<wps:txbx\b/g);
  const oldBoxes = boxes ? 0 : count(xml, /<v:textbox\b/g);
  if (boxes) notes.push(`${plural(boxes, 'text box', 'text boxes')} ${boxes === 1 ? 'is kept as a KaiWriter text box' : 'are kept as KaiWriter text boxes'} with ${boxes === 1 ? 'its' : 'their'} text, fill and outline. Mixed fonts or colours inside a box become one look, and a box's position on the page is approximate.`);
  if (oldBoxes) notes.push(`${plural(oldBoxes, 'text box', 'text boxes')} from an older Word version: the text is kept as ordinary paragraphs, but not the box, its border or its position.`);
  const shapes = count(xml, /<wps:wsp\b/g) - boxes;
  if (shapes > 0) notes.push(`${plural(shapes, 'drawn shape')} (lines, arrows or boxes without text) ${shapes === 1 ? 'is' : 'are'} kept as KaiWriter shapes. Shapes KaiWriter doesn't have become rectangles, and gradients and effects are not kept.`);
  if (groups) notes.push(`${plural(groups, 'group of shapes', 'groups of shapes')} or drawing canvases ${groups === 1 ? 'is' : 'are'} not kept; any text in ${groups === 1 ? 'it' : 'them'} is kept as ordinary paragraphs.`);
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
  const explained = /^Image of type .* is unlikely to display|OLEObject|(?:\}|\bw:)(?:wsp|txbx|chart|relIds|checkbox)\b/;
  // Word's own housekeeping (proofing marks, smart tags, revision ids): nothing a reader would miss.
  const housekeeping = /^(?:tblPrEx|smartTag|smartTagPr|proofErr|lastRenderedPageBreak|bookmarkStart|bookmarkEnd|permStart|permEnd|customXml|customXmlPr|noBreakHyphen|softHyphen|ptab|rsid\w*)$/;
  const ignored = new Set<string>();
  const styles = new Set<string>();
  const out: string[] = [];
  for (const m of messages) {
    if (explained.test(m)) continue;
    const element = m.match(/^An unrecognised element was ignored: (?:\{[^}]*\}|\w+:)?(.+)$/);
    if (element) { if (!housekeeping.test(element[1])) ignored.add(element[1]); continue; }
    const style = m.match(/^Unrecognised (?:paragraph|run|table) style: '([^']+)'/);
    if (style) { styles.add(style[1]); continue; }
    out.push(m);
  }
  if (styles.size) out.push(`These Word styles have no match in KaiWriter, so their text opened as normal text: ${[...styles].slice(0, 8).join(', ')}.`);
  if (ignored.size) out.push(`Some Word-only formatting was left out (${[...ignored].slice(0, 8).join(', ')}). The text is kept.`);
  return out;
}
