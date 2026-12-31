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
    const independent = await pdfjs.getDocument({ data: new Uint8Array(flatBytes) }).promise;
    const text = (await (await independent.getPage(1)).getTextContent()).items.map(item => item.str ?? '').join(' ');
    assert.match(text, /Prowire Ltd/); await independent.destroy();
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
