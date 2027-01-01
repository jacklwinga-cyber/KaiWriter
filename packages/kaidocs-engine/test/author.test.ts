import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFDict, PDFNumber, PDFArray, PDFRawStream, degrees } from 'pdf-lib';
import { applyFormAuthor, discoverAuthoringSource, discoverFormFields, applyFormFill, validateAuthoringDocument } from '../src';
import type { AuthoringDocument, AuthoringField } from '../src';
import { AUTHOR_MODEL_VERSION } from '../src/forms/limits';

async function source(mutator?: (doc: PDFDocument) => void) {
  const doc = await PDFDocument.create();
  const p = doc.addPage([600,800]); p.drawText('Original page content');
  const crop = doc.addPage([700,900]); crop.setCropBox(25,35,600,800); crop.drawText('Second page',{x:50,y:700});
  mutator?.(doc);
  return doc.save({ useObjectStreams: true });
}
const widget = { pageIndex: 0, x: 0.1, y: 0.8, width: 0.25, height: 0.035 };
function field(type: AuthoringField['type'], patch: Partial<AuthoringField> = {}): AuthoringField {
  return { editorId: type, name: type, type, widgets: [widget], required: false, readOnly: false, tabOrder: 0, value: null, ...patch };
}
const design = (...fields: AuthoringField[]): AuthoringDocument => ({ modelVersion: AUTHOR_MODEL_VERSION, pageCount: 2, fields: fields.map((f,i) => ({ ...f, tabOrder: i })) });

describe('KaiDocs new form authoring', () => {
  it('creates all five field types and round-trips initial values, flags, options, tooltips, order, crop geometry; source bytes unchanged', async () => {
    const bytes = await source(), snapshot = bytes.slice();
    const plan = design(
      field('text',{ value: 'Jackson', required: true, maxLength: 20, alignment: 'center', tooltip: 'Your name' }),
      field('checkbox',{ value: true, widgets: [{ ...widget, y: 0.7, width: 0.05 }]}),
      field('radio',{ value: 'No', widgets: [{...widget, y: 0.6, width: 0.05, exportValue: 'Yes'}, {...widget, pageIndex: 1, y: 0.5, width: 0.05, exportValue: 'No'}]}),
      field('dropdown',{ options: ['A','B'], value: 'B', widgets: [{...widget, y: 0.4}]}),
      field('option_list',{ options: ['One','Two','Three'], value: ['Two','One'], multiSelect: true, readOnly: true, widgets: [{...widget, pageIndex: 1, y: 0.3, height: 0.15}]})
    );
    const out = await applyFormAuthor(bytes, plan);
    expect(out.fieldCount).toBe(5); expect(out.widgetCount).toBe(6);
    expect(bytes).toEqual(snapshot);
    const read = await discoverFormFields(out.bytes);
    expect(read.ok).toBe(true);
    if (!read.ok) throw new Error(read.message);
    expect(read.fields.map(f=>f.name)).toEqual(plan.fields.map(f=>f.name));
    expect(read.fields[0]).toMatchObject({ value:'Jackson', required:true, tooltip:'Your name', alignment:'center', maxLength:20 });
    const filled = await applyFormFill(out.bytes, { changes:[{ name:'text', type:'text', value:'Changed' }], flatten:false, requireComplete:false });
    expect(filled.summary.changed_field_count).toBe(1);
    const original = await PDFDocument.load(bytes), result = await PDFDocument.load(out.bytes);
    expect(result.getPage(1).getCropBox()).toEqual(original.getPage(1).getCropBox());
    // pdf-lib wraps the original streams in q/Q graphics-state streams when adding annotations.
    for (let i = 0; i < 2; i++) {
      const before = original.getPage(i).node.Contents() as PDFArray;
      const after = result.getPage(i).node.Contents() as PDFArray;
      for (const ref of before.asArray()) {
        expect(after.asArray().some(r => r.toString() === ref.toString())).toBe(true);
        expect(result.context.lookup(ref, PDFRawStream).getContents()).toEqual(original.context.lookup(ref, PDFRawStream).getContents());
      }
    }
  });
  it('independent PDF.js sees original page text and the new interactive widget', async () => {
    const out = await applyFormAuthor(await source(), design(field('text',{value:'Prowire',widgets:[{...widget,pageIndex:1}]})));
    const runtime = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = runtime.getDocument({data:out.bytes.slice(),useSystemFonts:true});
    const pdf = await task.promise;
    try {
      const page = await pdf.getPage(2);
      const text = (await page.getTextContent()).items.map(item=>'str' in item?item.str:'').join(' ');
      expect(text).toContain('Second page');
      expect(await page.getAnnotations()).toContainEqual(expect.objectContaining({fieldName:'text',fieldValue:'Prowire',fieldType:'Tx'}));
      expect(pdf.numPages).toBe(2);
    } finally { await task.destroy(); }
  });
  it('creates multiline, comb and blank fields', async () => {
    const out = await applyFormAuthor(await source(), design(field('text',{name:'notes', editorId:'1', multiline:true, value:'Line 1\nLine 2'}),field('text',{name:'code',editorId:'2', comb:true,maxLength:6}),field('dropdown',{options:['A']}),field('option_list',{options:['A'],value:[]})));
    expect(out.fieldCount).toBe(4);
  });
  it('rejects existing compressed AcroForms even if plan claims a new document', async () => {
    const bytes = await source(doc=>doc.getForm().createTextField('existing').addToPage(doc.getPage(0)));
    const snapshot = bytes.slice();
    expect(await discoverAuthoringSource(bytes)).toMatchObject({ok:false,message:expect.stringContaining('already has form fields')});
    await expect(applyFormAuthor(bytes,design(field('text')))).rejects.toThrow('already has form fields');
    expect(bytes).toEqual(snapshot);
  });
  it.each([
    ['empty AcroForm', (d: PDFDocument)=>{ d.getForm(); }],
    ['orphan widget', (d: PDFDocument)=>{ const obj=d.context.obj({Subtype:'Widget'}); d.context.register(obj); }],
    ['XFA', (d: PDFDocument)=>{ d.catalog.set(PDFName.of('XFA'),d.context.obj([])); }],
    ['JavaScript', (d: PDFDocument)=>{ const dict=d.context.obj({S:'JavaScript'}); d.context.register(dict); }],
    ['signature', (d: PDFDocument)=>{ const obj=d.context.obj({Type:'Sig',ByteRange:[0,10,20,30]}); d.context.register(obj); }],
    ['nondefault UserUnit', (d: PDFDocument)=>{ d.getPage(0).node.set(PDFName.of('UserUnit'),PDFNumber.of(2)); }],
    ['rotation', (d: PDFDocument)=>{ d.getPage(0).setRotation(degrees(90)); }],
    ['out-of-media crop', (d: PDFDocument)=>{ d.getPage(0).setCropBox(-50,0,600,800); }],
    ['attachment', (d: PDFDocument)=>{ const obj=d.context.obj({EF:{}}) as PDFDict; d.context.register(obj); }],
  ] as const)('blocks %s', async (_name, mutate) => {
    expect(await discoverAuthoringSource(await source(mutate))).toMatchObject({ok:false});
  });
  it.each([
    field('text',{value:true}), field('text',{name:'bad.name'}), field('text',{name:' x'}), field('text',{name:'x\0'}),
    field('text',{required:true,readOnly:true}), field('text',{maxLength:1.5}), field('text',{comb:true}), field('text',{value:'🙂'}),
    field('text',{widgets:[{...widget,x:0.9}]}), field('text',{widgets:[{...widget,x:NaN}]}),
    field('radio',{widgets:[{...widget,exportValue:'a'},{...widget,exportValue:'A'}]}),
    field('dropdown',{options:[' A','B']}), field('dropdown',{options:['A'],value:true}),
    field('option_list',{options:['A'],value:'A'}), field('checkbox',{value:null}),
    field('checkbox',{value:false, widgets:[{...widget,exportValue:'custom'}]}),
  ])('rejects invalid field %#', invalid => { expect(validateAuthoringDocument(design(invalid)).ok).toBe(false); });
  it('blocks duplicate names, ids and stale page counts', async () => {
    expect(validateAuthoringDocument(design(field('text'),field('checkbox',{name:'TEXT',value:false}))).ok).toBe(false);
    expect(validateAuthoringDocument(design(field('text'),field('checkbox',{editorId:'text',value:false}))).ok).toBe(false);
    await expect(applyFormAuthor(await source(),{...design(field('text')),pageCount:3})).rejects.toThrow('Page count changed');
  });
});
