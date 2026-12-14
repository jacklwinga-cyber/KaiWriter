import { it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { File as NodeFile } from 'node:buffer';
import { importDocumentFile } from '../importDocument';
import { chartDrawing, DRAWING_PLACEHOLDER } from '../docxDrawingImport';
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

const NS = 'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:v="urn:schemas-microsoft-com:vml"';
const anchor = (inner: string, cx = 1905000, cy = 952500) => `<wp:anchor behindDoc="0"><wp:positionH relativeFrom="column"><wp:align>right</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="7" name="Shape"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${inner}</a:graphicData></a:graphic></wp:anchor>`;
const textBox = `<w:p><w:r><w:t xml:space="preserve">Before </w:t></w:r><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${anchor(
  '<wps:wsp><wps:spPr><a:prstGeom prst="rect"/><a:solidFill><a:srgbClr val="FFF2CC"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="BF9000"/></a:solidFill></a:ln></wps:spPr>'
  + '<wps:txbx><w:txbxContent><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="7F6000"/><w:sz w:val="28"/></w:rPr><w:t>Key point</w:t></w:r></w:p><w:p><w:r><w:t>Second line</w:t></w:r></w:p></w:txbxContent></wps:txbx></wps:wsp>',
)}</w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox><w:txbxContent><w:p><w:r><w:t>FALLBACK</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r><w:r><w:t xml:space="preserve"> after.</w:t></w:r></w:p>`;
const oval = `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="952500" cy="476250"/><wp:docPr id="8" name="Oval"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:spPr><a:prstGeom prst="ellipse"/></wps:spPr><wps:style/><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
const chartRun = `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="4572000" cy="2743200"/><wp:docPr id="9" name="Chart 1"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rIdChart1"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
const ser = (name: string, vals: number[]) => `<c:ser><c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>${name}</c:v></c:pt></c:strCache></c:strRef></c:tx><c:cat><c:strRef><c:strCache><c:ptCount val="3"/><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="1"><c:v>Q2</c:v></c:pt><c:pt idx="2"><c:v>Q3</c:v></c:pt></c:strCache></c:strRef></c:cat><c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>${vals[0]}</c:v></c:pt><c:pt idx="1"><c:v>${vals[1]}</c:v></c:pt><c:pt idx="2"><c:v>${vals[2]}</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser>`;
const chartXml = `<?xml version="1.0"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>Sales by quarter</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:barDir val="bar"/>${ser('North', [10, 20, 30])}${ser('South', [5, 15, 25])}</c:barChart></c:plotArea></c:chart></c:chartSpace>`;

async function wordFile(body: string): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(readFileSync(path.resolve(__dirname, 'fixtures/docx/01-styles.docx')));
  let xml = await zip.file('word/document.xml')!.async('string');
  const have = xml.match(/<w:document[^>]*>/)?.[0] ?? '';
  const extra = NS.split(' ').filter((d) => !have.includes(d.split('=')[0] + '=')).join(' ');
  xml = xml.replace('<w:document ', `<w:document ${extra} `).replace(/<w:body>/, '<w:body>' + body);
  if (!/xmlns:r=/.test(xml)) xml = xml.replace('<w:document ', '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
  zip.file('word/document.xml', xml);
  const rels = (await zip.file('word/_rels/document.xml.rels')!.async('string')).replace('</Relationships>', '<Relationship Id="rIdChart1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', rels);
  zip.file('word/charts/chart1.xml', chartXml);
  return zip.generateAsync({ type: 'uint8array' });
}

type Img = { type: string; drawing?: Record<string, unknown>; width?: number; height?: number; layout?: Record<string, unknown>; src?: string };
const images = (content: string): Img[] => {
  const out: Img[] = [];
  const walk = (n: { type: string; children?: unknown[] }) => { if (n.type === 'image') out.push(n as Img); (n.children as typeof n[] | undefined)?.forEach(walk); };
  walk(JSON.parse(content).root);
  return out;
};

it('opens Word text boxes, shapes and charts as editable KaiWriter drawings', async () => {
  const out = await importDocumentFile(new NodeFile([await wordFile(textBox + oval + chartRun)], 'drawings.docx') as unknown as File);
  const [box, shape, chart] = images(out.content).filter((i) => i.drawing);
  expect(box.drawing).toMatchObject({ kind: 'shape', shape: 'textbox', fill: '#FFF2CC', stroke: '#BF9000', strokeWidth: 2, text: 'Key point\nSecond line', textColor: '#7F6000', fontSize: 19, bold: true, align: 'center' });
  expect(box).toMatchObject({ width: 200, height: 100, layout: { wrap: 'square', align: 'right' } });
  // The text around it stays in its paragraph, and Word's fallback copy isn't added.
  expect(out.content).toMatch(/Before /);
  expect(out.content).toMatch(/ after\./);
  expect(out.content).not.toContain('FALLBACK');
  // Theme-styled shapes are drawn as Word draws them by default.
  expect(shape.drawing).toMatchObject({ kind: 'shape', shape: 'ellipse', fill: '#4472C4', stroke: '#2F528F' });
  expect(shape).toMatchObject({ width: 100, height: 50, layout: { wrap: 'inline' } });
  expect(chart.drawing).toEqual({ kind: 'chart', chart: 'bar', title: 'Sales by quarter', categories: ['Q1', 'Q2', 'Q3'], series: [{ name: 'North', values: [10, 20, 30] }, { name: 'South', values: [5, 15, 25] }] });
  expect(chart).toMatchObject({ width: 480, height: 288 });
  // jsdom can't draw: the placeholder stays, and the editor draws it when the document opens.
  expect(box.src).toBe(DRAWING_PLACEHOLDER);
  expect(out.content).toContain('Key point');
});

it('reads chart types and leaves out charts without saved numbers', () => {
  expect(chartDrawing(chartXml.replace('<c:barDir val="bar"/>', '<c:barDir val="col"/>'))).toMatchObject({ chart: 'column' });
  expect(chartDrawing(chartXml.replace(/barChart/g, 'pieChart'))).toMatchObject({ chart: 'pie', series: [{ name: 'North' }] });
  expect(chartDrawing(chartXml.replace(/barChart/g, 'lineChart'))).toMatchObject({ chart: 'line' });
  expect(chartDrawing('<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"/>')).toBeNull();
  expect(chartDrawing('<!DOCTYPE x [<!ENTITY a "b">]><x/>')).toBeNull();
});
