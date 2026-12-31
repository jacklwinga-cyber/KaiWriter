// Focused real-browser gate for the first KaiDocs consolidation slice.
// Run after npm run build: node --test e2e/kaidocs-forms.e2e.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');
const port = Number(process.env.KW_DOCS_E2E_PORT ?? 4329);
const base = `http://localhost:${port}`;
const temp = mkdtempSync(join(tmpdir(), 'kw-kaidocs-e2e-'));
let server, browser;
before(async () => {
  server = spawn(join(process.cwd(), 'node_modules', '.bin', 'vite'), ['preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  let ready = false;
  for (let n = 0; n < 80; n++) { try { ready = (await fetch(base)).ok; } catch { /* wait */ } if (ready) break; await new Promise(resolve => setTimeout(resolve, 500)); }
  assert.ok(ready, 'preview server must be ready');
  browser = await chromium.launch({ ...(process.env.KW_CHROMIUM_PATH ? { executablePath: process.env.KW_CHROMIUM_PATH } : {}), args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
});
after(async () => { await browser?.close(); server?.kill(); rmSync(temp, { recursive: true, force: true }); });
async function fixture() {
  const pdf = await PDFDocument.create(); const page = pdf.addPage([400, 500]);
  page.drawText('Business inspection form', { x: 25, y: 460 });
  const form = pdf.getForm(); const field = form.createTextField('Company'); field.enableRequired(); field.addToPage(page, { x: 30, y: 350, width: 260, height: 28 });
  const agree = form.createCheckBox('Confirmed'); agree.addToPage(page, { x: 30, y: 280, width: 24, height: 24 });
  const bytes = await pdf.save({ useObjectStreams: true });
  const path = join(temp, `inspection-${Math.random().toString(36).slice(2)}.pdf`); writeFileSync(path, bytes);
  return { path, bytes };
}
async function openForm(page, path) {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await picker.setFiles(path);
  await page.getByRole('button', { name: 'Fill PDF form…' }).click({ timeout: 30_000 });
  const dialog = page.getByRole('dialog', { name: 'KaiDocs PDF form editor' });
  await dialog.getByLabel('Company (required)').waitFor({ timeout: 30_000 });
  return dialog;
}

test('KaiDocs form fill exports independent editable and flattened copies, with no external requests', async () => {
  const { path, bytes } = await fixture();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const outside = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin !== base && !route.request().url().startsWith('blob:')) { outside.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  try {
    const dialog = await openForm(page, path);
    await dialog.getByRole('button', { name: 'Save flattened copy' }).click();
    await dialog.getByRole('alert').filter({ hasText: 'Required supported fields' }).waitFor();
    await dialog.getByLabel('Company (required)').fill('Prowire Ltd');
    await dialog.getByLabel('Confirmed', { exact: true }).check();
    const [editable] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), dialog.getByRole('button', { name: 'Save editable copy' }).click()]);
    const savedPath = join(temp, 'editable.pdf'); await editable.saveAs(savedPath);
    const out = await PDFDocument.load(readFileSync(savedPath));
    assert.equal(out.getForm().getTextField('Company').getText(), 'Prowire Ltd');
    assert.equal(out.getForm().getCheckBox('Confirmed').isChecked(), true);
    await dialog.getByRole('button', { name: 'Save flattened copy' }).waitFor();
    const [flat] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), dialog.getByRole('button', { name: 'Save flattened copy' }).click()]);
    const flatPath = join(temp, 'flat.pdf'); await flat.saveAs(flatPath);
    const flatBytes = readFileSync(flatPath);
    assert.equal((await PDFDocument.load(flatBytes)).getForm().getFields().length, 0);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadTask = pdfjs.getDocument({ data: new Uint8Array(flatBytes) });
    const independent = await loadTask.promise;
    const text = (await (await independent.getPage(1)).getTextContent()).items.map(item => item.str ?? '').join(' ');
    assert.match(text, /Prowire Ltd/); await loadTask.destroy();
    assert.deepEqual(readFileSync(path), Buffer.from(bytes));
    assert.deepEqual(outside, []); assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('KaiDocs mobile form dialog permits input, stays within viewport, and guards unsaved changes', async () => {
  const { path } = await fixture();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    const dialog = await openForm(page, path);
    await dialog.getByLabel('Company (required)').fill('Unsaved draft');
    const box = await dialog.boundingBox(); assert.ok(box.width <= 391);
    const width = await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1); assert.ok(width);
    let prompted = false; page.once('dialog', async modal => { prompted = true; await modal.dismiss(); });
    await dialog.getByRole('button', { name: 'Close form' }).click();
    assert.ok(prompted); assert.equal(await dialog.getByLabel('Company (required)').inputValue(), 'Unsaved draft');
    page.once('dialog', modal => modal.accept());
    await dialog.getByRole('button', { name: 'Close form' }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('dialog', { name: 'Local file reader' }).isVisible(), true);
  } finally { await context.close(); }
});

test('KaiDocs designer creates an interactive copy on a cropped multipage PDF (real canvas, local worker, download)', async () => {
  const source = await PDFDocument.create();
  source.addPage([400,500]).drawText('Original document', {x:25,y:460});
  const cropped = source.addPage([500,600]); cropped.setCropBox(25,35,400,500);
  cropped.drawText('Second original page', {x:40,y:500});
  const bytes = await source.save({useObjectStreams:true});
  const path = join(temp,'blank-design.pdf');writeFileSync(path,bytes);
  const context = await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  const outside=[]; await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==base&&!route.request().url().startsWith('blob:')){outside.push(route.request().url());return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();
  try {
    await page.goto(`${base}/app`,{waitUntil:'networkidle'});
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Open',exact:true}).first().click()]);
    await picker.setFiles(path);
    await page.getByRole('button',{name:'Design PDF form…'}).click({timeout:30_000});
    const dialog=page.getByRole('dialog',{name:'KaiDocs PDF form designer'});
    await dialog.getByRole('button',{name:'Add',exact:true}).click({timeout:30_000});
    await dialog.getByLabel('Field name').fill('Customer');
    await dialog.getByLabel('Initial text').fill('Prowire');
    await dialog.getByLabel('Required',{exact:true}).check();
    await dialog.getByLabel('Field page',{exact:true}).selectOption({label:'2'});
    assert.equal(await dialog.getByLabel('Field page',{exact:true}).inputValue(),'1');
    assert.equal(await dialog.getByLabel('Preview page',{exact:true}).inputValue(),'2');
    await dialog.getByLabel('Left (%)').fill('25');
    await dialog.getByRole('button',{name:'Select Customer widget 1'}).waitFor({timeout:30_000});
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:30_000}),dialog.getByRole('button',{name:'Save fillable PDF copy'}).click({timeout:30_000})]);
    const saved=join(temp,'designed.pdf');await download.saveAs(saved);
    const outBytes=readFileSync(saved);
    const out=await PDFDocument.load(outBytes);
    assert.equal(out.getPageCount(),2);
    const field=out.getForm().getTextField('Customer');
    assert.equal(field.getText(),'Prowire');assert.equal(field.isRequired(),true);
    const widget=field.acroField.getWidgets()[0];
    assert.equal(widget.P().toString(),out.getPage(1).ref.toString());
    assert.ok(Math.abs(widget.getRectangle().x-125)<0.001);
    const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadTask=pdfjs.getDocument({data:new Uint8Array(outBytes)});
    const independent=await loadTask.promise;
    try {
      const second=await independent.getPage(2);
      const text=(await second.getTextContent()).items.map(item=>item.str??'').join(' ');
      assert.match(text,/Second original page/);
      assert.ok((await second.getAnnotations()).some(a=>a.fieldName==='Customer'&&a.fieldValue==='Prowire'));
    } finally {await loadTask.destroy();}
    assert.deepEqual(readFileSync(path),Buffer.from(bytes));assert.deepEqual(outside,[]);
  } finally {await context.close();}
});

test('KaiDocs page setup saves a composed PDF locally with crop, paper fit, blank sheets and visible text',async()=>{
  const source=await PDFDocument.create();
  source.addPage([400,550]).drawText('Original customer document',{x:40,y:420});
  const bytes=await source.save({useObjectStreams:true});
  const path=join(temp,'page-setup-source.pdf');writeFileSync(path,bytes);
  const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  const outside=[];await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==base&&!route.request().url().startsWith('blob:')){outside.push(route.request().url());return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();
  try{
    await page.goto(`${base}/app`,{waitUntil:'networkidle'});
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Open',exact:true}).first().click()]);
    await picker.setFiles(path);
    await page.getByRole('button',{name:'Organise pages…'}).click({timeout:30_000});
    const dialog=page.getByRole('dialog',{name:'Organise pages',exact:true});
    await dialog.getByRole('button',{name:'Insert blank A4'}).click();
    await dialog.getByRole('button',{name:'Page 2, blank A4'}).waitFor();
    await dialog.getByRole('button',{name:/Page setup/}).click();
    await dialog.getByLabel('Crop margins').check();
    await dialog.getByLabel('Top (mm)',{exact:true}).fill('5');
    await dialog.getByLabel('Fit to paper').check();
    await dialog.getByLabel('Text watermark').check();
    await dialog.getByLabel('Watermark text').fill('DRAFT');
    await dialog.getByLabel('Header text').fill('Prowire');
    await dialog.getByLabel('Page numbers').check();
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:30_000}),dialog.getByRole('button',{name:'Save as new PDF'}).click({timeout:30_000})]);
    const saved=join(temp,'page-setup-output.pdf');await download.saveAs(saved);
    const output=readFileSync(saved),out=await PDFDocument.load(output);
    assert.equal(out.getPageCount(),2);
    assert.ok(out.getPages().every(p=>Math.abs(p.getWidth()-595.28)<0.001&&Math.abs(p.getHeight()-841.89)<0.001));
    const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task=pdfjs.getDocument({data:new Uint8Array(output)}),independent=await task.promise;
    try{
      const extract=async n=>(await(await independent.getPage(n)).getTextContent()).items.map(i=>i.str??'').join(' ');
      assert.match(await extract(1),/Original customer document/);
      for(const n of [1,2]){const text=await extract(n);assert.match(text,/DRAFT/);assert.match(text,/Prowire/);assert.match(text,new RegExp(`Page ${n} of 2`));}
    }finally{await task.destroy();}
    assert.deepEqual(readFileSync(path),Buffer.from(bytes));assert.deepEqual(outside,[]);
  }finally{await context.close();}
});
