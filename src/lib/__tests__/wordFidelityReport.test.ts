/**
 * Word files with features KaiWriter cannot keep still open, and the import report says
 * exactly what was kept and what was not.
 */
import { expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { importDocumentFile } from '../importDocument';
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
const W = 'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const para = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
const parts = {
  textbox: `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor><wp:extent cx="100" cy="100"/><wp:docPr id="1" name="T"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:txbx><w:txbxContent>${para('TEXTBOXWORDS')}</w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox><w:txbxContent>${para('FALLBACKBOXWORDS')}</w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>`,
  chart: `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="100" cy="100"/><wp:docPr id="2" name="Chart 1"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rIdC"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
  sdt: `<w:sdt><w:sdtPr><w:alias w:val="Client"/></w:sdtPr><w:sdtContent>${para('CONTROLWORDS')}</w:sdtContent></w:sdt>`,
  check: `<w:p><w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="1"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☒</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t xml:space="preserve"> CHECKLABEL</w:t></w:r></w:p>`,
  legacy: `<w:p><w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:checkBox><w:default w:val="1"/></w:checkBox></w:ffData></w:fldChar></w:r><w:r><w:instrText> FORMCHECKBOX </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t xml:space="preserve"> LEGACYLABEL</w:t></w:r></w:p>`,
  object: `<w:p><w:r><w:object><v:shape id="o1" style="width:100pt;height:50pt"><v:imagedata r:id="rIdImg" o:title=""/></v:shape><o:OLEObject Type="Embed" ProgID="Excel.Sheet.12" r:id="rIdObj"/></w:object></w:r><w:r><w:t>AFTEROBJECT</w:t></w:r></w:p>`,
};
it('opens a Word file with macros, objects, charts, text boxes and controls, and reports what was not kept', async () => {
  const zip = await JSZip.loadAsync(readFileSync(path.resolve(__dirname, 'fixtures/docx/01-styles.docx')));
  let xml = await zip.file('word/document.xml')!.async('string');
  const have = (xml.match(/<w:document[^>]*>/)?.[0] ?? '');
  const extra = W.split(' ').filter((d) => !have.includes(d.split('=')[0] + '=')).join(' ');
  xml = xml.replace('<w:document ', `<w:document ${extra} `).replace(/<w:body>/, '<w:body>' + Object.values(parts).join(''));
  if (!/xmlns:r=/.test(xml)) xml = xml.replace('<w:document ', '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
  zip.file('word/document.xml', xml);
  let rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
  rels = rels.replace('</Relationships>', '<Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/obj1.emf"/><Relationship Id="rIdObj" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="embeddings/oleObject1.bin"/><Relationship Id="rIdC" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', rels);
  zip.file('word/media/obj1.emf', 'emf');
  zip.file('word/vbaProject.bin', 'macro');
  zip.file('word/embeddings/oleObject1.bin', 'ole');
  zip.file('word/charts/chart1.xml', '<c:chartSpace/>');
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const out = await importDocumentFile(new NodeFile([bytes], 'probe.docx') as unknown as File);
  // Text that survives: the text box (now a KaiWriter text box, without Word's fallback copy), content controls,
  // both tick boxes and the text after the object.
  expect(out.content).toContain('"shape":"textbox"');
  expect(out.content).not.toContain('FALLBACKBOXWORDS');
  for (const k of ['TEXTBOXWORDS', 'CONTROLWORDS', 'CHECKLABEL', '☒', 'LEGACYLABEL', 'AFTEROBJECT']) expect(out.content).toContain(k);
  expect(out.warnings).toEqual(expect.arrayContaining([
    'This file contains macros. KaiWriter never runs macros, and they are not kept.',
    '1 embedded object (such as an Excel sheet) is not kept. Copy it from the original file if you need it.',
    '1 chart: KaiWriter keeps the numbers saved in the file as a column, bar, line or pie chart. Chart styling, axes and 3-D effects are not kept, and a chart without saved numbers is left out.',
    '1 text box is kept as a KaiWriter text box with its text, fill and outline. Mixed fonts or colours inside a box become one look, and a box\'s position on the page is approximate.',
    '2 content controls are kept as plain text. Drop-down lists and date pickers keep the value shown.',
    '2 tick boxes are kept as ☒ or ☐ characters.',
    '1 picture is in a format browsers cannot show (such as EMF or WMF). Save it as PNG in Word to keep it.',
  ]));
  // The converter's technical messages are replaced by the plain notes above.
  expect(out.warnings.some((w) => /unrecognised element|Image of type/.test(w))).toBe(false);
});

it('turns the converter\'s technical messages into plain notes', async () => {
  const { remainingConverterMessages } = await import('../wordFidelityReport');
  expect(remainingConverterMessages([
    'An unrecognised element was ignored: w:tblPrEx',
    'An unrecognised element was ignored: w:smartTagPr',
    'An unrecognised element was ignored: {http://schemas.microsoft.com/office/word/2010/wordml}glow',
    "Unrecognised paragraph style: 'List Paragraph' (Style ID: ListParagraph)",
    "Unrecognised run style: 'Internet Link' (Style ID: InternetLink)",
  ])).toEqual([
    'These Word styles have no match in KaiWriter, so their text opened as normal text: List Paragraph, Internet Link.',
    'Some Word-only formatting was left out (glow). The text is kept.',
  ]);
});
