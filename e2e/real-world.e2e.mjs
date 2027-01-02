// Real-world acceptance tests: drive the built app in Chromium the way a person would, then
// open the files it produces. Run with `npm run test:e2e` (builds and serves the app itself).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const JSZip = require('jszip');

const PORT = Number(process.env.KW_E2E_PORT ?? 4317);
const BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'kw-e2e-'));
let server, browser;

before(async () => {
  server = spawn(join(process.cwd(), 'node_modules', '.bin', 'vite'), ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 500));
  }
  // A UTF-8 locale, as on people's own computers: without one, Chromium on Linux saves any download
  // whose name has a non-ASCII character (Café, –, ’) as "download".
  browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  // Real photographs are large: make four 4000 × 3000 camera-sized JPEGs plus PNG, WebP and GIF files.
  const page = await browser.newPage();
  await page.goto(BASE);
  const files = await page.evaluate(async () => {
    const encode = async (blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
    const draw = (w, h, hue) => {
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, `hsl(${hue} 60% 45%)`); grd.addColorStop(1, `hsl(${hue + 40} 70% 85%)`);
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      const img = g.getImageData(0, 0, w, h); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 50; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
      g.putImageData(img, 0, 0); return c;
    };
    const out = {};
    for (let k = 0; k < 4; k++) out[`photo${k + 1}.jpg`] = await encode(await draw(4000, 3000, k * 80).convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
    out['diagram.png'] = await encode(await draw(1200, 800, 200).convertToBlob({ type: 'image/png' }));
    out['web.webp'] = await encode(await draw(1600, 1200, 300).convertToBlob({ type: 'image/webp', quality: 0.85 }));
    return out;
  });
  for (const [name, b64] of Object.entries(files)) writeFileSync(join(dir, name), Buffer.from(b64, 'base64'));
  // A camera RAW file: a DNG (TIFF structure) carrying its full-size JPEG preview, as phones and cameras write them.
  writeFileSync(join(dir, 'IMG_4127.DNG'), dngWithPreview(readFileSync(join(dir, 'photo3.jpg')), 4000, 3000));
  // A small GIF (1 × 1, red) and a file that claims to be a JPEG but is not.
  writeFileSync(join(dir, 'tiny.gif'), Buffer.from('R0lGODlhAQABAIABAP8AAP///ywAAAAAAQABAAACAkQBADs=', 'base64'));
  writeFileSync(join(dir, 'broken.jpg'), Buffer.from('this is not a picture at all'.repeat(40)));
  await page.close();
});
after(async () => { await browser?.close(); server?.kill(); rmSync(dir, { recursive: true, force: true }); });

const f = (name) => join(dir, name);

/** A minimal little-endian DNG/TIFF whose IFD 0 is a JPEG preview (NewSubfileType 1, compression 7). */
function dngWithPreview(jpeg, width, height) {
  const entries = [[254, 4, 1], [256, 4, width], [257, 4, height], [259, 3, 7], [274, 3, 1], [513, 4, 0], [514, 4, jpeg.length]];
  const ifdSize = 2 + entries.length * 12 + 4, jpegAt = 8 + ifdSize;
  const out = Buffer.alloc(jpegAt + jpeg.length);
  out.write('II', 0, 'latin1'); out.writeUInt16LE(42, 2); out.writeUInt32LE(8, 4);
  out.writeUInt16LE(entries.length, 8);
  entries.forEach(([tag, type, value], i) => {
    const at = 10 + i * 12;
    out.writeUInt16LE(tag, at); out.writeUInt16LE(type, at + 2); out.writeUInt32LE(1, at + 4);
    const v = tag === 513 ? jpegAt : value;
    if (type === 3) out.writeUInt16LE(v, at + 8); else out.writeUInt32LE(v, at + 8);
  });
  out.writeUInt32LE(0, 10 + entries.length * 12);
  jpeg.copy(out, jpegAt);
  return out;
}
const editor = (page) => page.locator('[contenteditable="true"]').first();
/** Put the caret at the end of the document, as a person clicking below the last line would. */
async function toEnd(page) { await editor(page).focus(); await page.keyboard.press('Control+End'); }

async function openNewDocument(context, name) {
  const page = await context.newPage();
  const id = `e2e-${name}-${Date.now()}`;
  await page.goto(`${BASE}/doc/${id}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  return { page, id };
}
async function insertTab(page) { await page.getByRole('button', { name: 'Insert', exact: true }).first().click(); }
async function addPictures(page, names, layout = 'Two per row') {
  await insertTab(page);
  await page.locator('input[type=file][accept*="dng"]').first().setInputFiles(names.map(f));
  if (names.length > 1) await page.getByRole('dialog').getByText(layout, { exact: true }).click();
}
async function waitForPictures(page, n) {
  try {
    await page.waitForFunction(([count]) => document.querySelectorAll('[contenteditable="true"] img').length >= count, [n], { timeout: 60_000 });
  } catch (error) {
    const shot = join(process.env.KW_E2E_SHOTS ?? dir, `fail-${Date.now()}.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    const seen = await page.locator('[contenteditable="true"] img').count();
    throw new Error(`expected ${n} pictures, saw ${seen} (screenshot ${shot})`, { cause: error });
  }
}
async function insertTable(page, rows, cols) {
  await insertTab(page);
  await page.getByTitle('Insert a table').click();
  await page.getByRole('menu', { name: 'Insert table' }).getByRole('button', { name: `${cols} by ${rows} table`, exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[contenteditable="true"] table'));
}
const count = (page, selector) => page.locator(`[contenteditable="true"] ${selector}`).count();
async function waitSaved(page) { await page.waitForTimeout(1500); }

async function prepareFiles(page, { pdf = true, docx = true } = {}) {
  await page.getByRole('button', { name: 'Send and export' }).click();
  const centre = page.getByRole('dialog', { name: /Send/ });
  const box = (label) => centre.locator('label', { hasText: label }).locator('input[type=checkbox]');
  if ((await box('Document as PDF').isChecked()) !== pdf) await box('Document as PDF').click();
  if ((await box('Document as Word').isChecked()) !== docx) await box('Document as Word').click();
  await centre.getByRole('button', { name: /Prepare files|Prepare again/ }).click();
  await centre.getByRole('list', { name: 'Prepared files' }).waitFor({ timeout: 120_000 });
  return centre;
}
async function downloadAll(page, centre) {
  const want = await centre.getByRole('list', { name: 'Prepared files' }).locator('li').count();
  const downloads = [];
  page.on('download', d => downloads.push(d));
  await centre.getByRole('button', { name: /^Download( all)?$/ }).click();
  for (let i = 0; i < 100 && downloads.length < want; i++) await page.waitForTimeout(200);
  const out = {};
  for (const d of downloads) { const p = join(dir, `${Date.now()}-${d.suggestedFilename()}`); await d.saveAs(p); out[d.suggestedFilename()] = readFileSync(p); }
  return out;
}
const byExt = (files, ext) => Object.entries(files).find(([n]) => n.toLowerCase().endsWith(ext))?.[1];

async function docxParts(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const main = zip.file('word/document.xml');
  if (!main) throw new Error(`not a Word package; parts: ${Object.keys(zip.files).slice(0, 12).join(', ')}`);
  const xml = await main.async('string');
  const media = Object.keys(zip.files).filter(n => n.startsWith('word/media/') && !zip.files[n].dir);
  const sizes = await Promise.all(media.map(async n => (await zip.file(n).async('uint8array')).length));
  return { xml, media, sizes, tables: (xml.match(/<w:tbl>/g) ?? []).length, drawings: (xml.match(/<w:drawing>/g) ?? []).length };
}
/** Opens the PDF the way a reader would: its pages and its selectable text. */
async function pdfRead(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map(item => item.str).join(' ') + '\n';
  return { pages: doc.numPages, text };
}
function pdfFacts(buffer) {
  const s = buffer.toString('latin1');
  return { isPdf: s.startsWith('%PDF-'), pages: (s.match(/\/Type\s*\/Page[^s]/g) ?? []).length, images: (s.match(/\/Subtype\s*\/Image/g) ?? []).length, eof: s.trimEnd().endsWith('%%EOF') };
}

// ── KaiWriter acceptance ─────────────────────────────────────────────────────

test('insert several real photographs, in every supported web format', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
  const { page } = await openNewDocument(context, 'photos');
  await addPictures(page, ['photo1.jpg', 'photo2.jpg', 'photo3.jpg', 'photo4.jpg']);
  await waitForPictures(page, 4);
  await toEnd(page);
  for (const name of ['diagram.png', 'web.webp', 'tiny.gif', 'IMG_4127.DNG']) await addPictures(page, [name]);
  await waitForPictures(page, 8);
  assert.equal(await count(page, 'img'), 8);
  // The DNG went in as its full-size preview, converted to a JPEG every browser, Word and PDF can show.
  const all = await page.locator('[contenteditable="true"] img').evaluateAll(imgs => imgs.map(i => ({ type: i.currentSrc.slice(5, i.currentSrc.indexOf(';')), w: i.naturalWidth })));
  assert.ok(all.every(i => i.w > 0), `every picture displays: ${JSON.stringify(all)}`);
  assert.equal(all.filter(i => i.type === 'image/jpeg' && i.w >= 2000).length, 5, `four photos plus the DNG as a full-size JPEG: ${JSON.stringify(all)}`);
  // Large camera photos are resized for the document, not embedded at 4000 px.
  const widths = await page.locator('[contenteditable="true"] img').evaluateAll(imgs => imgs.map(i => i.naturalWidth));
  assert.ok(widths.slice(0, 4).every(w => w > 0 && w <= 2400), `photo widths ${widths}`);
  await context.close();
});

test('a picture that cannot be read is reported and the rest still go in', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const { page } = await openNewDocument(context, 'broken');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await addPictures(page, ['photo1.jpg', 'broken.jpg', 'photo2.jpg']);
  await waitForPictures(page, 2);
  await page.waitForTimeout(1500);
  assert.equal(await count(page, 'img'), 2);
  const text = await page.locator('body').innerText();
  assert.match(text, /broken\.jpg/, 'the failed file is named to the person');
  assert.deepEqual(errors, [], 'no uncaught errors');
  // The editor still works afterwards.
  await toEnd(page); await page.keyboard.type('Still typing after a failed picture.');
  assert.match(await editor(page).innerText(), /Still typing after a failed picture\./);
  await context.close();
});

test('drag a table past the bottom of the window: the page scrolls, it moves, and it is shown where it went', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const { page } = await openNewDocument(context, 'table-move');
  for (const label of ['AAA', 'BBB', 'CCC', 'DDD']) {
    await toEnd(page);
    await insertTable(page, 5, 9);
    await page.keyboard.type(label);
  }
  const order = () => page.evaluate(() => [...document.querySelectorAll('[contenteditable="true"] table')].map((t) => t.querySelector('td,th').innerText.trim()).join(','));
  assert.equal(await order(), 'AAA,BBB,CCC,DDD');
  await page.setViewportSize({ width: 1400, height: 640 });
  const first = page.locator('[contenteditable="true"] table').first();
  await first.scrollIntoViewIfNeeded();
  await first.locator('td').nth(3).click();
  const handle = await page.getByRole('button', { name: 'Select the table (drag to move it)' }).boundingBox();
  const bottomOfDDD = () => page.evaluate(() => [...document.querySelectorAll('[contenteditable="true"] table')].find((t) => t.querySelector('td,th').innerText.trim() === 'DDD').getBoundingClientRect().bottom);
  assert.ok(await bottomOfDDD() > 640, 'the last table starts below the window');
  await page.mouse.move(handle.x + 4, handle.y + 4);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(handle.x + 4, handle.y + (625 - handle.y) * i / 10);
  // Holding the pointer at the bottom edge scrolls the page.
  for (let i = 0; i < 100 && await bottomOfDDD() > 560; i++) { await page.mouse.move(handle.x + 4, 625 + (i % 2)); await page.waitForTimeout(40); }
  await page.mouse.move(handle.x + 4, (await bottomOfDDD()) + 10);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('table.kw-table-moved'));
  assert.equal(await order(), 'BBB,CCC,DDD,AAA', 'the table moved to the end');
  const box = await page.locator('table.kw-table-moved').boundingBox();
  assert.ok(box.y >= 0 && box.y < 640, 'the moved table is on screen');
  await context.close();
});

test('photos in a table; select and delete the whole table; Undo brings it back', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const { page } = await openNewDocument(context, 'tables');
  await toEnd(page); await page.keyboard.type('Before the table.'); await page.keyboard.press('Enter');
  await insertTable(page, 2, 2);
  await page.locator('[contenteditable="true"] table td').first().click();
  await addPictures(page, ['photo1.jpg']);
  await page.locator('[contenteditable="true"] table td').nth(1).click();
  await addPictures(page, ['photo2.jpg']);
  await waitForPictures(page, 2);
  assert.equal(await page.locator('[contenteditable="true"] table img').count(), 2, 'both photos are inside the table');
  // Select the table with its handle, then delete it.
  await page.locator('[contenteditable="true"] table td').first().hover();
  await page.getByRole('button', { name: 'Select the table (drag to move it)' }).click();
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => !document.querySelector('[contenteditable="true"] table'));
  assert.equal(await count(page, 'table'), 0);
  assert.equal(await count(page, 'img'), 0);
  assert.match(await editor(page).innerText(), /Before the table\./, 'surrounding text is kept');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => document.querySelector('[contenteditable="true"] table'));
  assert.equal(await count(page, 'table'), 1);
  assert.equal(await page.locator('[contenteditable="true"] table img').count(), 2, 'Undo restores the photos with the table');
  await context.close();
});

test('a complex document survives closing and reopening', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const { page, id } = await openNewDocument(context, 'reopen');
  await toEnd(page); await page.keyboard.type('Site report for Canal Wharf.'); await page.keyboard.press('Enter');
  await insertTable(page, 3, 3);
  await page.locator('[contenteditable="true"] table td').first().click(); await page.keyboard.type('Room');
  await toEnd(page);
  await addPictures(page, ['photo1.jpg', 'photo2.jpg', 'photo3.jpg']);
  await waitForPictures(page, 3);
  await waitSaved(page);
  await page.close();
  const again = await context.newPage();
  await again.goto(`${BASE}/doc/${id}`, { waitUntil: 'networkidle' });
  await editor(again).waitFor();
  await waitForPictures(again, 3);
  assert.match(await editor(again).innerText(), /Site report for Canal Wharf\./);
  assert.equal(await count(again, 'table'), 1);
  assert.match(await again.locator('[contenteditable="true"] table td').first().innerText(), /Room/);
  assert.equal(await count(again, 'img'), 3);
  await context.close();
});

test('export with photos and tables: the PDF and Word files really contain them, ready to attach', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
  const { page } = await openNewDocument(context, 'export');
  await toEnd(page); await page.keyboard.type('Inspection photos and readings.'); await page.keyboard.press('Enter');
  await insertTable(page, 2, 3);
  await page.locator('[contenteditable="true"] table td').first().click(); await page.keyboard.type('Circuit 1');
  await toEnd(page);
  await addPictures(page, ['photo1.jpg', 'photo2.jpg', 'diagram.png']);
  await waitForPictures(page, 3);
  const centre = await prepareFiles(page);
  const files = await downloadAll(page, centre);
  const docx = byExt(files, '.docx'), pdf = byExt(files, '.pdf');
  if (process.env.KW_E2E_SHOTS) { writeFileSync(join(process.env.KW_E2E_SHOTS, 'export.pdf'), pdf); writeFileSync(join(process.env.KW_E2E_SHOTS, 'export.docx'), docx); }
  assert.ok(docx && pdf, `downloads: ${Object.keys(files)}`);
  const d = await docxParts(docx);
  assert.equal(d.tables, 1, 'one table in the Word file');
  assert.equal(d.drawings, 3, 'three pictures placed in the Word file');
  assert.equal(d.media.length, 3);
  assert.ok(d.sizes.every(s => s > 1000), 'each embedded picture has real image data');
  assert.match(d.xml, /Inspection photos and readings\./); assert.match(d.xml, /Circuit 1/);
  const p = pdfFacts(pdf);
  assert.ok(p.isPdf && p.eof, 'a complete PDF');
  // KaiWriter draws each PDF page as one picture (so it looks exactly like the screen) with the text
  // selectable on top: one image per page, and the document's words readable in the file.
  assert.ok(p.images >= p.pages && p.pages >= 1, `PDF has ${p.pages} page(s) and ${p.images} image(s)`);
  const read = await pdfRead(pdf);
  assert.match(read.text, /Inspection photos and readings\./); assert.match(read.text, /Circuit 1/);
  // Attachment-sized: an email with both files stays well under the 20–25 MB limits of common mail services.
  assert.ok(docx.length + pdf.length < 20 * 1024 * 1024, `attachments total ${docx.length + pdf.length} bytes`);
  await context.close();
});

test('share sheet: the files handed to the device are real, named and of the right type', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  // This browser has no share sheet; stand in for the device's, capturing exactly what KaiWriter gives it.
  await context.addInitScript(() => {
    window.__shared = [];
    navigator.canShare = (data) => Array.isArray(data?.files) && data.files.every(file => file instanceof File);
    navigator.share = async (data) => {
      for (const file of data.files) { const head = new Uint8Array(await file.slice(0, 5).arrayBuffer()); window.__shared.push({ name: file.name, type: file.type, size: file.size, head: String.fromCharCode(...head) }); }
    };
  });
  const { page } = await openNewDocument(context, 'share');
  await toEnd(page); await page.keyboard.type('Quote for kitchen rewiring.'); await page.keyboard.press('Enter');
  await addPictures(page, ['photo1.jpg', 'photo2.jpg']);
  await waitForPictures(page, 2);
  const centre = await prepareFiles(page);
  await centre.getByRole('button', { name: /^Share/ }).click();
  await page.waitForFunction(() => window.__shared.length >= 2);
  const shared = await page.evaluate(() => window.__shared);
  const pdf = shared.find(s => s.name.endsWith('.pdf')), docx = shared.find(s => s.name.endsWith('.docx'));
  assert.ok(pdf && docx, JSON.stringify(shared));
  assert.equal(pdf.type, 'application/pdf'); assert.equal(pdf.head, '%PDF-');
  assert.equal(docx.type, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); assert.equal(docx.head.slice(0, 2), 'PK');
  assert.ok(shared.every(s => s.size > 1000 && !/[\\/:*?"<>|]/.test(s.name)), 'non-empty files with names every mail app accepts');
  await context.close();
});

test('an interrupted export can be cancelled and prepared again', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
  const { page } = await openNewDocument(context, 'interrupt');
  await addPictures(page, ['photo1.jpg', 'photo2.jpg', 'photo3.jpg', 'photo4.jpg']);
  await waitForPictures(page, 4);
  await page.getByRole('button', { name: 'Send and export' }).click();
  const centre = page.getByRole('dialog', { name: /Send/ });
  await centre.getByRole('button', { name: 'Prepare files' }).click();
  const cancel = centre.getByRole('button', { name: 'Cancel' });
  // Cancel part-way, as a person would if it took too long or they changed their mind.
  await cancel.waitFor({ timeout: 10_000 });
  await cancel.click();
  await assert.rejects(centre.getByRole('list', { name: 'Prepared files' }).waitFor({ timeout: 1500 }), 'nothing is offered after cancelling');
  await centre.getByRole('button', { name: /Prepare files|Prepare again|Try again/ }).first().waitFor();
  await centre.getByRole('button', { name: /Prepare files|Prepare again|Try again/ }).first().click();
  await centre.getByRole('list', { name: 'Prepared files' }).waitFor({ timeout: 120_000 });
  const files = await downloadAll(page, centre);
  assert.ok(pdfFacts(byExt(files, '.pdf')).isPdf, 'a full PDF after the retry');
  await context.close();
});

test('works offline: edit, add a photo, save and export with no network', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
  const { page, id } = await openNewDocument(context, 'offline');
  // As in real use, the app has been opened online once, so its offline copy is installed.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await toEnd(page); await page.keyboard.type('Written with no connection.');
  await page.keyboard.press('Enter');
  await addPictures(page, ['photo1.jpg']);
  await waitForPictures(page, 1);
  await waitSaved(page);
  const centre = await prepareFiles(page, { pdf: true, docx: true });
  const files = await downloadAll(page, centre);
  const d = await docxParts(byExt(files, '.docx'));
  assert.match(d.xml, /Written with no connection\./);
  assert.equal(d.media.length, 1);
  assert.ok(pdfFacts(byExt(files, '.pdf')).isPdf);
  // Reopen while still offline: the document is stored on the device.
  await page.close();
  const again = await context.newPage();
  await again.goto(`${BASE}/doc/${id}`).catch(() => {});
  const reopened = await editor(again).innerText({ timeout: 15_000 }).catch(() => null);
  await context.setOffline(false);
  assert.match(reopened ?? '(the app did not open offline)', /Written with no connection\./, 'the document reopens with no connection');
  await context.close();
});

test('KaiProofread independence: with the network cut, outside addresses blocked and the page reloaded, spelling, grammar, a fix with undo, definitions and the thesaurus all work on the device', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const { page, id } = await openNewDocument(context, 'independent');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // No AI key is saved in a fresh browser. Block every address that is not this app, and record
  // what was asked for, so "offline" is measured rather than assumed.
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => /key|token/i.test(k) && localStorage.getItem(k)).length), 0, 'no saved AI keys');
  // While connected, the person saves the thesaurus and dictionary for offline use (Shift+F7).
  await editor(page).focus();
  await page.keyboard.press('Shift+F7');
  const offline = page.getByRole('complementary', { name: 'Thesaurus' }).getByRole('group', { name: 'Thesaurus and dictionary offline' });
  await offline.getByRole('button', { name: /Save for offline use \(\d+ MB\)/ }).click();
  await offline.getByText('Saved. The thesaurus and dictionary now work with no connection.').waitFor({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Close thesaurus' }).click();
  const outside = [], failed = [];
  await context.route((url) => !url.href.startsWith(BASE), (route) => { outside.push(route.request().url()); return route.abort('blockedbyclient'); });
  // Requests the page made (the offline copy's own network-first attempts are expected to fail).
  context.on('requestfailed', (r) => { if (r.url().startsWith(BASE) && !r.serviceWorker()) failed.push(r.url()); });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await editor(page).waitFor({ timeout: 20_000 });
  await toEnd(page);
  await page.keyboard.type('Thank you for the quick responce. Their is a problem with the the invoice.');
  const marks = (name) => page.evaluate((n) => [...(CSS.highlights.get(n) ?? [])].map((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset)), name);
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0 && (CSS.highlights.get('kw-live-style')?.size ?? 0) > 1, null, { timeout: 20_000 });
  assert.deepEqual(await marks('kw-live-error'), ['responce'], 'spelling found with no network');
  assert.deepEqual((await marks('kw-live-style')).sort(), ['Their', 'the the'], 'grammar found with no network');
  // A one-click fix, then undo puts the writer's words back.
  const at = await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[contenteditable="true"]'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.textContent.indexOf('Their'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 2); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + 1, y: b.y + b.height / 2 }; } } return null; });
  await page.mouse.click(at.x, at.y);
  await page.getByRole('dialog', { name: 'Spelling and grammar suggestion' }).getByRole('button', { name: 'There', exact: true }).click();
  assert.match(await editor(page).innerText(), /There is a problem/);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => /Their is a problem/.test(document.querySelector('[contenteditable="true"]').innerText), null, { timeout: 5000 });
  // Definitions and similar words come from KaiLexicon on the device.
  await editor(page).focus();
  await page.keyboard.press('Shift+F7');
  const pane = page.getByRole('complementary', { name: 'Thesaurus' });
  await pane.getByLabel('Word or professional term to look up').fill('problem');
  await pane.getByRole('button', { name: 'Look up', exact: true }).click();
  await pane.getByText(/Similar/).first().waitFor({ timeout: 15_000 });
  const text = await pane.innerText();
  assert.match(text, /noun/i, 'a definition with its word class');
  assert.match(text, /\b(?:trouble|difficulty|issue)\b/i, 'similar words');
  assert.match(text, /Saved on this device/, 'the pane says the word data is on this device');
  await context.setOffline(false);
  assert.deepEqual(outside, [], 'nothing was asked of any outside address');
  assert.deepEqual(failed.filter((u) => !/\/(?:api|_vercel)\//.test(u)), [], 'every file the language features needed came from the offline copy');
  await page.goto(`${BASE}/doc/${id}`).catch(() => {});
  await context.close();
});

test('the File menu opens on top of everything and its items can be clicked, on a laptop and a phone', async () => {
  const { devices } = require('playwright');
  for (const options of [{ viewport: { width: 1366, height: 860 } }, devices['iPhone 13']]) {
    const context = await browser.newContext({ ...options, acceptDownloads: true });
    const { page } = await openNewDocument(context, 'file-menu');
    await toEnd(page); await page.keyboard.type('Quote for kitchen rewiring');
    await page.getByRole('button', { name: 'File', exact: true }).first().click();
    const menu = page.locator('[aria-label="File actions"]');
    await menu.waitFor();
    // Every item the menu shows on screen must be the thing a tap lands on, not the ribbon or page behind it.
    const covered = await menu.evaluate((d) => [...d.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect();
      if (r.height < 10 || r.bottom > d.getBoundingClientRect().bottom || r.bottom > innerHeight) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit === b || b.contains(hit));
    }).map((b) => b.innerText.trim()));
    assert.deepEqual(covered, [], 'File menu items hidden behind something');
    // A real click on an item does its job: Export Word downloads a Word file with the text in it.
    const download = page.waitForEvent('download');
    await menu.getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
    const d = await docxParts(readFileSync(await (await download).path()));
    assert.match(d.xml, /Quote for kitchen rewiring/);
    await context.close();
  }
});

test('spelling and grammar mistakes are underlined as you type, and clicking one fixes it', async () => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const { page } = await openNewDocument(context, 'live-proofread');
  await toEnd(page);
  await page.keyboard.type('Thank you for the quick responce. Their is a problem with the the invoice.');
  const underlined = () => page.evaluate(() => Object.fromEntries(['kw-live-error', 'kw-live-style'].map((n) => [n, [...(CSS.highlights.get(n) ?? [])].map((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset))])));
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0, null, { timeout: 15_000 });
  const marks = await underlined();
  assert.deepEqual(marks['kw-live-error'], ['responce'], 'spelling in red');
  assert.deepEqual(marks['kw-live-style'].sort(), ['Their', 'the the'], 'grammar in blue');
  const at = await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[contenteditable="true"]'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.textContent.indexOf('Their'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 2); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + 1, y: b.y + b.height / 2 }; } } return null; });
  await page.mouse.click(at.x, at.y);
  await page.getByRole('dialog', { name: 'Spelling and grammar suggestion' }).getByRole('button', { name: 'There', exact: true }).click();
  assert.match(await editor(page).innerText(), /There is a problem/);
  await context.close();
});

test('a table running onto the next page breaks cleanly, and the rows by the break can still be resized', async () => {
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-ledger-${Date.now()}?template=expenses-ledger&populate=sample`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await page.waitForTimeout(2000);
  // The ledger is the table with the most rows.
  const big = await page.evaluate(() => { const ts = [...document.querySelectorAll('[contenteditable="true"] table')]; return ts.reduce((bi, t, i) => (t.rows.length > ts[bi].rows.length ? i : bi), 0); });
  const ledger = page.locator('[contenteditable="true"] table').nth(big);
  await ledger.locator('tr').nth(3).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await ledger.locator('tr').nth(3).locator('td').first().click();
  await page.getByText('Table Layout', { exact: true }).first().click();
  for (let n = 0; n < 14; n++) await page.getByRole('button', { name: 'Insert row below' }).first().click();
  await page.waitForTimeout(2500);
  // The row that starts page 2, and how page view moved it there.
  const split = await ledger.evaluate((t) => [...t.rows].findIndex((tr) => {
    const cs = getComputedStyle(tr.firstElementChild);
    return parseFloat(cs.paddingTop) > 10 || parseFloat(cs.borderTopWidth) > 10;
  }));
  assert.ok(split > 0, 'the ledger runs onto page 2');
  const cell = ledger.locator('tr').nth(split).locator('td').first();
  // The room page view adds above that row is cut out of the table, so no lines run down the page.
  assert.match(await ledger.evaluate((t) => getComputedStyle(t).clipPath), /evenodd/, 'the space between the pages is cut out of the table');
  // Dragging that row's bottom line up a little makes it a little shorter, not 150px tall.
  await cell.evaluate((c) => c.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const g = await cell.evaluate((c) => { const r = c.getBoundingClientRect(); return { x: r.left + 30, y: r.top + c.clientTop + c.clientHeight }; });
  await page.mouse.move(g.x, g.y);
  await page.mouse.down(); await page.mouse.move(g.x, g.y - 8, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(1500);
  const stored = parseFloat(await ledger.locator('tr').nth(split).evaluate((tr) => tr.style.height));
  assert.ok(stored > 0 && stored < 40, `row height after dragging its line up: ${stored}px`);
  await context.close();
});

test('on a phone a wide table scrolls on its own and keeps its columns; the page does not slide sideways', async () => {
  const { devices } = require('playwright');
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-phone-ledger-${Date.now()}?template=expenses-ledger&populate=sample`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await page.waitForTimeout(2500);
  const big = await page.evaluate(() => { const ts = [...document.querySelectorAll('[contenteditable="true"] table')]; return ts.reduce((bi, t, i) => (t.rows.length > ts[bi].rows.length ? i : bi), 0); });
  const ledger = page.locator('[contenteditable="true"] table').nth(big);
  const m = await ledger.evaluate((t) => ({ client: t.clientWidth, scroll: t.scrollWidth, purpose: t.rows[0].cells[4].getBoundingClientRect().width }));
  assert.ok(m.scroll > m.client + 100, `the ledger scrolls inside itself (${m.scroll} wide in ${m.client})`);
  assert.ok(m.purpose > 100, `columns stay readable, not one letter per line (Purpose is ${m.purpose}px)`);
  const others = await page.evaluate((bi) => [...document.querySelectorAll('[contenteditable="true"] table')].filter((t, i) => i !== bi && t.rows[0] && t.rows[0].cells.length < 4).map((t) => t.scrollWidth - t.clientWidth), big);
  assert.ok(others.length > 0 && others.every((d) => d <= 2), `smaller tables (address, totals) fit the screen without swiping (${others})`);
  // Swipe the table to its last column and type there: only the table moves.
  await ledger.evaluate((t) => { t.scrollIntoView({ block: 'center' }); t.scrollLeft = t.scrollWidth; });
  await page.waitForTimeout(300);
  const comment = ledger.locator('tr').nth(2).locator('td').last();
  await comment.tap();
  await page.keyboard.type(' checked');
  await page.waitForTimeout(600);
  assert.match(await comment.innerText(), /checked/);
  const pageLeft = await page.evaluate(() => [document.querySelector('[contenteditable="true"]').scrollLeft, document.scrollingElement.scrollLeft]);
  assert.deepEqual(pageLeft, [0, 0], 'the page itself did not slide sideways');
  await context.close();
});

test('a table copied and pasted with Keep Source Formatting keeps its colours, lines and column widths', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-paste-${Date.now()}?template=expenses-ledger&populate=sample`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await page.waitForTimeout(2000);
  const look = () => page.evaluate(() => [...document.querySelectorAll('[contenteditable="true"] table')].filter((t) => t.rows.length > 8).map((t) => ({
    head: getComputedStyle(t.rows[0].cells[0]).backgroundColor,
    line: getComputedStyle(t.rows[1].cells[0]).borderTopColor,
    widths: [...t.rows[0].cells].map((c) => Math.round(c.getBoundingClientRect().width)).join(','),
  })));
  const [original] = await look();
  // Copy the ledger with the table's own right-click menu.
  const big = await page.evaluate(() => { const ts = [...document.querySelectorAll('[contenteditable="true"] table')]; return ts.reduce((bi, t, i) => (t.rows.length > ts[bi].rows.length ? i : bi), 0); });
  const cell = ed.locator('table').nth(big).locator('tr').nth(2).locator('td').nth(4);
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await cell.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Copy table' }).click();
  await page.waitForTimeout(500);
  // Paste it on a new line at the end through the right-click menu, which offers the three choices.
  const foot = ed.locator('p', { hasText: 'HMRC expects' }).last();
  await foot.scrollIntoViewIfNeeded();
  const fb = await foot.boundingBox();
  await page.mouse.click(fb.x + fb.width - 2, fb.y + fb.height / 2);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.mouse.click(fb.x + 40, fb.y + fb.height + 12, { button: 'right' });
  for (const choice of [/Keep Source Formatting/, /Merge Formatting/, /Keep Text Only/]) assert.ok(await page.getByRole('menuitem', { name: choice }).count(), `${choice} is offered`);
  await page.getByRole('menuitem', { name: /Keep Source Formatting/ }).click();
  await page.waitForTimeout(1500);
  const tables = await look();
  assert.equal(tables.length, 2, 'the pasted ledger is in the document');
  assert.deepEqual(tables[1], original, 'the pasted ledger looks exactly like the one copied');
  await context.close();
});

test('a long table keeps its corner handle in view and grows evenly, breaking across pages like Word', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-corner-${Date.now()}?template=expenses-ledger`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await page.waitForTimeout(2000);
  const big = await page.evaluate(() => { const ts = [...document.querySelectorAll('[contenteditable="true"] table')]; return ts.reduce((bi, t, i) => (t.rows.length > ts[bi].rows.length ? i : bi), 0); });
  const table = ed.locator('table').nth(big);
  for (let round = 0; round < 2; round++) {
    const cell = table.locator('tr').last().locator('td').nth(3);
    await cell.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await cell.hover();
    await page.waitForTimeout(300);
    const handle = page.locator('[data-table-handle="resize"]');
    assert.equal(await handle.count(), 1, 'the corner handle shows although the top of the table is out of view');
    const hb = await handle.boundingBox();
    await page.mouse.move(hb.x + 3, hb.y + 3);
    await page.mouse.down();
    await page.mouse.move(hb.x + 3, hb.y + 253, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
  }
  const result = await page.evaluate((big) => {
    const t = [...document.querySelectorAll('[contenteditable="true"] table')][big];
    const ed = document.querySelector('[contenteditable="true"]');
    const scale = ed.getBoundingClientRect().width / ed.offsetWidth;
    const stride = Number(ed.dataset.kwPageStride);
    // The lines between rows, from the cells' own drawn lines (each row's visible box).
    const rows = [...t.rows].slice(1).map((r) => { const c = r.cells[0]; const cs = getComputedStyle(c); const rc = c.getBoundingClientRect(); const bt = parseFloat(cs.borderTopWidth); return { top: (rc.top - ed.getBoundingClientRect().top) / scale + (bt > 4 ? bt / 2 : 0), stored: parseFloat(r.style.height) }; });
    return { stored: [...new Set(rows.map((r) => Math.round(r.stored)))], pages: Number(ed.dataset.kwPages), stride };
  }, big);
  assert.equal(result.stored.length, 1, `every body row has the same height (${result.stored})`);
  assert.ok(result.pages >= 2, 'the grown table carries on to the next page');
  // The rows either side of the page break are as tall as the others: none is squashed.
  const heights = await page.evaluate((big) => {
    const t = [...document.querySelectorAll('[contenteditable="true"] table')][big];
    const sheets = [...document.querySelectorAll('style[data-kw-pages]')];
    const visible = [...t.rows].slice(1).map((r) => {
      const c = r.cells[0]; const cs = getComputedStyle(c); const bt = parseFloat(cs.borderTopWidth);
      return Math.round(c.getBoundingClientRect().height - (bt > 4 ? bt / 2 : 0));
    });
    void sheets;
    return visible;
  }, big);
  const typical = heights[1];
  // Allow for the half-gap split of collapsed borders on the row above the break.
  assert.ok(heights.every((h) => h >= typical - 2), `no row is squashed at the page break (${heights})`);
  await context.close();
});

test('a table with very tall rows breaks between rows instead of running through the page gap', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-tall-${Date.now()}?template=blank`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await ed.click();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await page.evaluate(() => {
    const rows = Array.from({ length: 3 }, () => `<tr>${'<td><br></td>'.repeat(10)}</tr>`).join('');
    const dt = new DataTransfer(); dt.setData('text/html', `<table>${rows}</table>`); dt.setData('text/plain', 'x');
    document.querySelector('[contenteditable="true"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(1500);
  const table = ed.locator('table').first();
  for (let round = 0; round < 4; round++) {
    const cell = table.locator('tr').last().locator('td').nth(3);
    // Scroll so the bottom of the table is in view and point at the cell just above it.
    await cell.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await page.mouse.move(640, 450);
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(400);
    const cb = await cell.boundingBox();
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height - 20);
    await page.waitForTimeout(400);
    const hb = await page.locator('[data-table-handle="resize"]').boundingBox();
    await page.mouse.move(hb.x + 3, hb.y + 3);
    await page.mouse.down();
    await page.mouse.move(hb.x + 3, hb.y + 503, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
  }
  const r = await page.evaluate(() => {
    const t = document.querySelector('[contenteditable="true"] table');
    const gaps = [...document.querySelectorAll('.kw-page-gap')].map((g) => g.getBoundingClientRect());
    // Each row's drawn part: a row starting a page gets the room between the pages as extra top
    // padding, which is cut out of the table, so its drawn part starts where that padding ends.
    const rows = [...t.rows].map((row) => {
      const c = row.cells[1]; const cs = getComputedStyle(c); const rc = c.getBoundingClientRect();
      const pt = parseFloat(cs.paddingTop);
      return { top: rc.top + (pt > 20 ? pt - 12 : 0), bottom: rc.bottom, height: parseFloat(row.style.height) };
    });
    return { rows, gaps: gaps.map((g) => ({ top: g.top, bottom: g.bottom })) };
  });
  const tall = r.rows[0].height;
  assert.ok(tall > 450, `the rows were made tall (${tall}px)`);
  for (const [i, row] of r.rows.entries()) {
    for (const g of r.gaps) assert.ok(row.bottom <= g.top + 2 || row.top >= g.bottom - 2, `row ${i + 1} does not run through the page gap`);
  }
  await context.close();
});

test('inserting a table opens Table Design, clicking back into text returns to the tab before, and no tab is cut off', async () => {
  const context = await browser.newContext({ viewport: { width: 1420, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-tabs-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await editor(page).click();
  await page.keyboard.type('Intro');
  await page.keyboard.press('Enter');
  const active = () => page.evaluate(() => document.querySelector('[data-kw-tab][class*="tabActive"]')?.getAttribute('data-kw-tab') ?? null);
  const cutOff = () => page.evaluate(() => {
    const strip = document.querySelector('[data-kw-tab]').closest('div[class*="ribbonTabs"]');
    const s = strip.getBoundingClientRect();
    return [...strip.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.left < s.left - 1 || r.right > s.right + 1); }).map((b) => b.textContent);
  });
  await insertTable(page, 3, 4);
  await page.waitForTimeout(400);
  assert.equal(await active(), 'Table Design', 'Insert ▸ Table opens Table Design');
  assert.deepEqual(await cutOff(), [], 'every tab is fully in view');
  await editor(page).locator('p', { hasText: 'Intro' }).click();
  await page.waitForTimeout(400);
  assert.equal(await active(), 'Insert', 'clicking back into text returns to the tab that was open');
  assert.equal(await page.locator('[data-kw-tab="Table Design"]').count(), 0, 'the table tabs go away outside the table');
  await editor(page).locator('table td').nth(5).click();
  await page.waitForTimeout(400);
  assert.equal(await active(), 'Table Design', 'clicking into the table opens Table Design again');
  assert.deepEqual(await cutOff(), [], 'every tab is fully in view');
  await context.close();
});

test('picking a border weight turns on the Border Painter; dragging along a line draws it, and Borders ▸ All Borders works on a selection', async () => {
  const context = await browser.newContext({ viewport: { width: 1420, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/e2e-pen-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await editor(page).click();
  await insertTable(page, 4, 6);
  await page.waitForTimeout(400);
  // Borders and the Border Painter are on screen, not pushed past the ribbon's edge.
  for (const title of ['Apply the line style, weight and pen colour to the selected cells', 'Draw borders by clicking cell edges with the pen']) {
    const box = await page.getByTitle(title).boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 1420, `${title} is in view`);
  }
  await page.getByTitle('Line weight').click();
  await page.getByRole('menuitemradio', { name: '6 pt' }).click();
  await page.waitForTimeout(300);
  const table = editor(page).locator('table');
  const cell = (r, c) => table.locator('tr').nth(r).locator('td,th').nth(c);
  const a = await cell(0, 0).boundingBox(); const b = await cell(0, 2).boundingBox();
  const y = a.y + a.height - 1;
  await page.mouse.move(a.x + 10, y); await page.mouse.down();
  await page.mouse.move(b.x + b.width - 10, y, { steps: 20 }); await page.mouse.up();
  await page.waitForTimeout(500);
  const widths = await table.evaluate((t) => [...t.rows[0].cells].map((c) => parseFloat(getComputedStyle(c).borderBottomWidth)));
  assert.deepEqual(widths.slice(0, 3).map((w) => w >= 7), [true, true, true], `the line under the first three cells is drawn (${widths})`);
  assert.ok(widths[3] < 3, 'the rest of the line is left alone');
  // Esc stops the painter; then select two cells and use Borders ▸ All Borders.
  await page.keyboard.press('Escape');
  await cell(2, 3).click();
  await page.keyboard.down('Shift'); await cell(3, 4).click(); await page.keyboard.up('Shift');
  await page.getByTitle('Apply the line style, weight and pen colour to the selected cells').click();
  await page.getByRole('menuitemcheckbox', { name: 'All Borders' }).click();
  await page.waitForTimeout(500);
  const all = await table.evaluate((t) => { const c = t.rows[3].cells[4]; const s = getComputedStyle(c); return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat); });
  assert.ok(all.every((w) => w >= 7), `All Borders draws every line of the selected cells (${all})`);
  await context.close();
});

test('KaiPresent: a blank presentation with text, a shape, a photo and notes survives closing and reopening; slides delete, undo and reorder', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /Standard 4:3/ }).click();
  await page.getByRole('button', { name: 'Create blank presentation' }).click();
  await page.waitForURL(/\/present\//);
  await page.getByRole('button', { name: 'Add a heading' }).first().waitFor();
  await page.getByRole('button', { name: 'Add a heading' }).first().click();
  await page.getByRole('button', { name: 'Rectangle' }).first().click();
  await page.locator('input[type=file]').first().setInputFiles(f('photo1.jpg'));
  await page.getByText('Added 1 picture.').waitFor();
  await page.getByPlaceholder(/Add notes for this slide/).fill('Welcome everyone');
  await page.getByRole('button', { name: '+ New slide' }).click();
  await page.getByRole('button', { name: 'Ellipse' }).first().click();
  await page.getByRole('button', { name: '+ New slide' }).click();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(2).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 3, 'all three slides came back');
  await page.locator('.kw-kp-pick').first().click();
  assert.match(await page.locator('.kw-ds-status span').first().innerText(), /Slide 1 of 3 · 6 objects/, 'the title slide’s three placeholders, plus the heading, rectangle and photo, came back');
  assert.equal(await page.getByPlaceholder(/Add notes/).inputValue(), 'Welcome everyone', 'speaker notes came back');
  // Delete a slide from the slide list with the Delete key, then Undo.
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.kw-kp-item').count(), 2);
  await page.keyboard.press('Control+z');
  assert.equal(await page.locator('.kw-kp-item').count(), 3, 'Undo brings the slide back');
  // Drag the last slide to the top.
  await page.locator('.kw-kp-item').nth(2).dragTo(page.locator('.kw-kp-item').nth(0), { targetPosition: { x: 40, y: 5 } });
  assert.match(await page.locator('.kw-kp-pick').first().getAttribute('aria-label'), /^Slide 1: Slide 3/);
  // Deleting an object on the canvas removes only that object, not the slide.
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.locator('.kw-kp-stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  assert.match(await page.locator('.kw-ds-status span').first().innerText(), /Slide 2 of 3 · 0 objects/);
  assert.equal(await page.locator('.kw-kp-item').count(), 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent: a template, nested bullets, a picture in its frame, a layout change, a theme and slide numbers all survive reopening', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 7);
  // Slide numbers and a footer on every slide but the title slide.
  await page.getByLabel('Footer text').fill('Example Builders · 14 Elm Road');
  await page.getByLabel('Slide numbers').check();
  // The "Recent work" slide: put a photo into its picture frame.
  await page.locator('.kw-kp-pick').nth(5).click();
  const frame = await page.locator('.kw-ds-canvas-wrap svg g[opacity="0.25"] rect').first().boundingBox();
  await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.getByText('Add picture…').waitFor();
  await page.locator('.kw-kp-props input[type=file]').setInputFiles(f('photo2.jpg'));
  await page.getByText('Added the picture, filling its frame.').waitFor();
  // A new slide from the layout menu; type a list with a nested line.
  await page.getByRole('button', { name: 'New slide from a layout' }).click();
  await page.getByRole('menuitem', { name: /Title and content/ }).click();
  const body = await page.locator('svg text', { hasText: 'Click twice to add text' }).first().boundingBox();
  await page.mouse.dblclick(body.x + 40, body.y + body.height / 2);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Survey'); await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); await page.keyboard.type('Measure every room'); await page.keyboard.press('Enter');
  await page.keyboard.type('Photograph services'); await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.type('Design');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // Change that slide to two columns: the typed list moves across.
  await page.getByLabel('Layout of this slide').selectOption('two-column');
  await page.getByRole('img', { name: /Preview of this slide as Two columns/ }).waitFor();
  await page.getByRole('button', { name: 'Change layout' }).click();
  // The dark theme on every slide.
  await page.getByRole('button', { name: /^Slate/ }).click();
  await page.getByRole('button', { name: 'Apply to all slides' }).last().click();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(7).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 8);
  await page.locator('.kw-kp-pick').nth(6).click();
  const texts = await page.locator('.kw-ds-canvas-wrap svg tspan').evaluateAll((els) => els.map((e) => [e.textContent, Number(e.getAttribute('x'))]));
  const at = (t) => texts.find(([s]) => s === t)?.[1];
  assert.ok(at('Survey') !== undefined && at('Measure every room') > at('Survey'), 'the nested line is indented further than its parent');
  assert.equal(at('Design'), at('Survey'), 'Shift+Tab brought the line back');
  assert.equal(texts.filter(([s]) => s === '•').length, 3, 'two typed top-level lines, plus the empty second column’s prompt');
  assert.equal(texts.filter(([s]) => s === '–').length, 2);
  assert.ok(texts.some(([s]) => s === '7'), 'the slide number follows its position');
  assert.ok(texts.some(([s]) => s === 'Example Builders · 14 Elm Road'), 'the footer is on the slide');
  assert.equal(await page.getByLabel('Layout of this slide').inputValue(), 'two-column');
  await page.locator('.kw-kp-pick').nth(5).click();
  assert.equal(await page.locator('.kw-ds-canvas-wrap svg image').count(), 1, 'the photo came back in its frame');
  await page.locator('.kw-kp-pick').first().click();
  assert.equal(await page.locator('.kw-ds-canvas-wrap svg tspan', { hasText: 'Example Builders' }).count(), 0, 'no footer on the title slide');
  const bg = await page.locator('.kw-ds-canvas-wrap svg rect').evaluateAll((els) => els.map((e) => e.getAttribute('fill')));
  assert.ok(bg.includes('#14202E'), 'the dark theme came back');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent slideshow: hidden slides are skipped, keys, black screen, presenter notes, the slide grid and the end', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.getByLabel('Hide in the slideshow').check();
  await page.locator('.kw-kp-pick').nth(2).click();
  await page.locator('.kw-kp-notes textarea').fill('Mention the underfloor heating.');
  await page.getByRole('button', { name: '▶ Play' }).click();
  const shown = page.locator('.kw-kp-show-slide');
  const slideLabel = () => shown.evaluate((el) => el.getAttribute('aria-label') ?? el.getAttribute('alt'));
  await shown.waitFor();
  assert.equal(await slideLabel(), 'Slide 1 of 6: Kitchen and bathroom renovation');
  await page.keyboard.press('ArrowRight');
  assert.equal(await slideLabel(), 'Slide 2 of 6: Scope of works', 'the hidden slide was skipped');
  await page.keyboard.press('b');
  assert.equal(await page.locator('.kw-kp-show-black').count(), 1);
  await page.keyboard.press('b');
  await page.keyboard.press('s');
  assert.equal(await page.locator('.kw-kp-pres-notes').innerText(), 'Mention the underfloor heating.');
  await page.locator('.kw-kp-pres-next[alt^="Next:"]').waitFor();
  await page.keyboard.press('s');
  await page.keyboard.press('g');
  await page.locator('.kw-kp-show-picker [role=option]').nth(4).click();
  assert.equal(await slideLabel(), 'Slide 5 of 6: Recent work');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await page.getByText('End of slideshow').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.kw-kp-show').waitFor({ state: 'detached' });
  assert.match(await page.locator('.kw-ds-status span').first().innerText(), /^Slide 7 of 7/, 'editing resumes on the last slide shown');
  assert.deepEqual(errors, []);
  await context.close();
});


test('KaiPresent tables and charts: type and paste data, survive reopening, and go to PowerPoint as native tables and charts', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Create blank presentation' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').first().waitFor();
  await page.getByRole('button', { name: '+ New slide' }).click();
  await page.getByRole('button', { name: 'Insert a table' }).click();
  const cell = (r, c) => page.getByLabel(`Row ${r}, column ${c}`, { exact: true });
  await cell(1, 1).fill('Room'); await cell(1, 2).fill('Days'); await cell(1, 3).fill('Cost');
  await cell(2, 1).focus();
  await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'Kitchen\t12\t£14,000\nBathroom\t8\t£9,500'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await page.getByLabel('Row 3, column 3', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Row 3, column 3', { exact: true }).inputValue(), '£9,500');
  // The empty body box gave the table its place.
  assert.equal(await page.locator('.kw-ds-canvas text, .kw-ds-canvas foreignObject').filter({ hasText: 'Click twice to add text' }).count(), 0);
  await page.getByRole('button', { name: '+ New slide' }).click();
  await page.getByRole('button', { name: 'Insert a column chart' }).click();
  await page.getByText('Paste or import data').click();
  await page.getByLabel('Paste rows from a spreadsheet or CSV').fill('\tQuoted\tActual\nKitchen\t14000\t13200\nBathroom\t9500\t9900');
  await page.getByRole('button', { name: 'Use pasted data' }).click();
  await page.getByLabel('Title').fill('Quoted and actual cost');
  await page.getByText('Saved on this device').waitFor({ timeout: 15000 });
  // Reopen: the exported file below is made from what was saved.
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(2).waitFor();
  await page.getByRole('button', { name: 'Export / share' }).click();
  await page.getByRole('radio', { name: /^PowerPoint/ }).first().check();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'kp-')); const to = join(dir, 'deck.pptx'); await d.saveAs(to);
  const zip = await JSZip.loadAsync(readFileSync(to));
  const slide2 = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.match(slide2, /<a:tbl>/); assert.match(slide2, /£14,000/);
  const charts = Object.keys(zip.files).filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f));
  assert.equal(charts.length, 1);
  const chart = await zip.file(charts[0]).async('string');
  assert.match(chart, /Quoted and actual cost/); assert.match(chart, /<c:v>13200<\/c:v>/);
  rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent files: open a PowerPoint file as a new presentation, then save it as PowerPoint, PDF and a .kaipresent file that opens again', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Open a KaiPresent or PowerPoint file').setInputFiles(new URL('../src/lib/__tests__/fixtures/pptx/powerpoint-template.pptx', import.meta.url).pathname);
  await page.getByRole('button', { name: 'Open it' }).waitFor({ timeout: 20000 });
  assert.match(await page.locator('.kw-kp-new .kw-kp-ok').innerText(), /4 slides[\s\S]*1 chart/);
  await page.getByRole('button', { name: 'Open it' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(3).waitFor();
  const dir = mkdtempSync(join(tmpdir(), 'kp-'));
  const save = async (format) => {
    await page.getByRole('button', { name: 'Export / share' }).click();
    await page.getByRole('radio', { name: new RegExp('^' + format) }).first().check();
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
    const to = join(dir, d.suggestedFilename()); await d.saveAs(to);
    await page.locator('.kw-kp-dialog [role=status]').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    return to;
  };
  const pptx = await JSZip.loadAsync(readFileSync(await save('PowerPoint')));
  assert.equal(Object.keys(pptx.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length, 4);
  assert.match(await pptx.file('ppt/slides/slide2.xml').async('string'), /Two new regions/);
  assert.match(await pptx.file('ppt/notesSlides/notesSlide2.xml').async('string'), /Pause for questions here/);
  const pdf = readFileSync(await save('PDF'));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const native = await save('KaiPresent');
  assert.match(native, /\.kaipresent$/);
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Open a KaiPresent or PowerPoint file').setInputFiles(native);
  await page.waitForURL(/\/present\//, { timeout: 20000 });
  await page.locator('.kw-kp-item').nth(3).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 4);
  rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent planning: an idea and a document become editable slides on this device, with nothing sent to an AI service', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const aiCalls = []; page.on('request', (r) => { if (/anthropic\.com|openai\.com/.test(r.url())) aiCalls.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'From an idea' }).click();
  await page.getByLabel('Describe the presentation').fill('An eight-slide client presentation for a bathroom renovation, showing the existing bathroom, proposed design, materials, scope of work, timeline and quotation.');
  await page.getByRole('button', { name: 'Plan the slides' }).click();
  const review = page.getByLabel('Review the plan');
  await review.waitFor();
  assert.equal(await review.locator('.kw-kp-outline-slide').count(), 8);
  assert.equal(await page.getByLabel('Slide 8 title').inputValue(), 'Next steps');
  // Change the plan before any slides are made.
  await page.getByLabel('Slide 2 title').fill('The bathroom today');
  await page.getByRole('button', { name: 'Remove slide 5' }).click();
  await page.getByRole('button', { name: 'Make 7 slides' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 7);
  // The review lists the placeholders still to fill in.
  await page.getByRole('tab', { name: 'Check' }).click();
  await page.locator('.kw-kp-issues li').first().waitFor();
  assert.ok(await page.locator('.kw-kp-issues li').filter({ hasText: 'Placeholder' }).count() >= 3);

  // From a document: a Markdown file with a heading, a list and a table.
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'From a document' }).click();
  await page.getByLabel('Choose a document file to convert').setInputFiles({ name: 'kitchen.md', mimeType: 'text/markdown', buffer: Buffer.from(
    '# Kitchen refit proposal\n\nA new kitchen for the Patel family.\n\n## Scope of works\n\n- Strip out the old units\n- Fit new units and worktops\n- Tile the splashback\n\n## Costs\n\n| Item | Cost |\n| --- | --- |\n| Units | £6,200 |\n| Worktops | £2,100 |\n\n## Programme\n\nWork starts in the first week of March and takes three weeks.\n') });
  await page.getByText('Using kitchen.md.').waitFor();
  await page.getByRole('button', { name: 'Plan the slides' }).click();
  await review.waitFor();
  const titles = await review.locator('.kw-kp-outline-head input').evaluateAll((els) => els.map((e) => e.value));
  assert.ok(titles.includes('Scope of works') && titles.includes('Costs'), titles.join(' | '));
  assert.match(await review.locator('textarea[aria-label$="table rows"]').first().inputValue(), /£6,200/);
  await review.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(2).waitFor();
  assert.deepEqual(aiCalls, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent check and assist: proofread a slide and apply a fix, speaker notes from the slide, then undo', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'From an idea' }).click();
  await page.getByLabel('Describe the presentation').fill('A three-slide talk about site safety covering ladders and dust');
  await page.getByRole('button', { name: 'Plan the slides' }).click();
  await page.getByLabel('Slide 2 title').fill('Ladders');
  await page.getByLabel('Slide 2 points').fill('Allways check the feet\nKeep three points of contact');
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(1).click();
  await page.getByRole('tab', { name: 'Check' }).click();
  await page.getByLabel('What to proofread').selectOption('slide');
  await page.getByRole('button', { name: 'Proofread' }).click();
  const fix = page.getByRole('button', { name: 'Change “Allways” to “Always”' });
  await fix.waitFor({ timeout: 30000 });
  await fix.click();
  await page.locator('.kw-ds-canvas').getByText('Always check the feet').first().waitFor();
  // Speaker notes made from the slide's own points, previewed first.
  await page.getByRole('tab', { name: 'Assist' }).click();
  await page.getByRole('button', { name: 'Speaker notes from this slide' }).click();
  await page.getByRole('region', { name: 'Preview' }).getByText('2. Keep three points of contact').waitFor();
  await page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Apply' }).click();
  await page.getByText(/Added the speaker notes/).waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.locator('.kw-ds-canvas').getByText('Allways check the feet').first().waitFor();
  // The AI layers are described honestly and nothing is sent without a key and consent.
  assert.ok(await page.getByText('Not available for KaiPresent yet.').isVisible());
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent animations and transitions: objects enter click by click, Back undoes a click, and the push transition draws both slides', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  // Slide 2: the title flies in on the first click, the list fades in on the second.
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.getByLabel('Transition to this slide').selectOption('push');
  await page.getByRole('tab', { name: 'Animate' }).click();
  const title = await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'What you asked for' }).last().boundingBox();
  await page.mouse.click(title.x + 10, title.y + title.height / 2);
  await page.getByLabel('Animation to add').selectOption('fly');
  await page.getByRole('button', { name: 'Add to selected' }).click();
  await page.getByText(/Added fly in to/).waitFor();
  const body = await page.locator('.kw-ds-canvas-wrap svg tspan').filter({ hasText: /kitchen/i }).first().boundingBox();
  await page.mouse.click(body.x + 10, body.y + body.height / 2);
  await page.getByLabel('Animation to add').selectOption('fade');
  await page.getByRole('button', { name: 'Add to selected' }).click();
  assert.equal(await page.locator('.kw-kp-anim').count(), 2);
  await page.getByText('2 clicks, about 1.1 s of animation.', { exact: false }).waitFor();
  // The preview plays them.
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.getByRole('dialog', { name: 'Animation preview' }).getByText('Finished.').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Close' }).click();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });

  // Reopen: the animations were saved with the slide.
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(6).waitFor();
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.getByRole('tab', { name: 'Animate' }).click();
  assert.equal(await page.locator('.kw-kp-anim').count(), 2);

  await page.getByRole('button', { name: '▶ Play' }).click();
  const shown = page.locator('.kw-kp-show-slide');
  await shown.waitFor();
  await page.keyboard.press('ArrowRight');
  // The push transition keeps the previous slide on screen while the new one slides in.
  await page.locator('.kw-kp-slidestage[data-transition=push] .kw-kp-slidestage-out').waitFor({ timeout: 3000 });
  await page.screenshot({ path: '/home/user/kaipresent-m4/m5-push-transition.png' });
  await page.locator('.kw-kp-slidestage[data-transition=none]').waitFor({ timeout: 3000 });
  assert.equal(await shown.getAttribute('aria-label'), 'Slide 2 of 7: What you asked for');
  await page.getByText('2 / 7 · 2 clicks left').waitFor();
  const layers = page.locator('.kw-kp-show-slide img.kw-kp-layer');
  await layers.nth(1).waitFor({ state: 'attached' });
  const opacities = () => layers.evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity)));
  // Before any click: the title and the list are hidden; the rest of the slide is there.
  await page.waitForTimeout(300);
  let o = await opacities();
  assert.ok(o.filter((x) => x === 0).length === 2, `two hidden layers before the clicks: ${o}`);
  await page.keyboard.press('ArrowRight');
  await page.getByText('2 / 7 · 1 click left').waitFor();
  await page.waitForTimeout(900);
  o = await opacities();
  assert.ok(o.filter((x) => x === 0).length === 1, `the title came in: ${o}`);
  await page.screenshot({ path: '/home/user/kaipresent-m4/m5-after-first-click.png' });
  await page.keyboard.press('ArrowRight');
  await page.getByText('2 / 7 · 0 clicks left').waitFor();
  await page.waitForTimeout(800);
  o = await opacities();
  assert.ok(o.every((x) => x === 1), `everything is shown: ${o}`);
  // Back undoes the last click, without leaving the slide.
  await page.keyboard.press('ArrowLeft');
  await page.getByText('2 / 7 · 1 click left').waitFor();
  await page.waitForTimeout(200);
  o = await opacities();
  assert.ok(o.filter((x) => x === 0).length === 1, `the list is hidden again: ${o}`);
  // The next arrow moves on to slide 3 only once every click has played.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await shown.getAttribute('aria-label'), 'Slide 3 of 7: Scope of works');
  // Going back to slide 2 shows it with all its animations played.
  await page.keyboard.press('ArrowLeft');
  await page.getByText('2 / 7 · 0 clicks left').waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Dashboard: the side panel moves to the right, top or bottom, stays there after a reload, and KaiPresent is near the top of it', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const labels = await page.locator('aside[aria-label="Side panel"] nav button').allInnerTexts();
  assert.ok(labels.findIndex((t) => t.includes('KaiPresent')) <= 3, `KaiPresent is among the first items: ${labels}`);
  const panel = page.locator('aside[aria-label="Side panel"]');
  const main = page.locator('main').first();
  for (const [side, check] of [
    ['Right', (p, m) => p.x > m.x],
    ['Top', (p, m) => p.y + p.height <= m.y + 1 && p.width > 1000],
    ['Bottom', (p, m) => p.y >= m.y + m.height - 1 && p.width > 1000],
    ['Left', (p, m) => p.x + p.width <= m.x + 1],
  ]) {
    await page.getByTitle('Move this panel to the left, right, top or bottom').click();
    await page.getByRole('group', { name: 'Panel position' }).getByRole('button', { name: side, exact: true }).click();
    assert.ok(check(await panel.boundingBox(), await main.boundingBox()), `the panel is on the ${side.toLowerCase()}`);
  }
  await page.getByTitle('Move this panel to the left, right, top or bottom').click();
  await page.getByRole('group', { name: 'Panel position' }).getByRole('button', { name: 'Bottom', exact: true }).click();
  await page.reload({ waitUntil: 'networkidle' });
  assert.ok((await panel.boundingBox()).y > 600, 'still at the bottom after a reload');
  await page.getByRole('button', { name: 'KaiPresent presentations' }).click();
  await page.getByRole('heading', { name: 'KaiPresent' }).first().waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Calendar: import an .ics file from another calendar, preview it, undo it, and import again without copies', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=calendar`, { waitUntil: 'networkidle' });
  const y = new Date().getFullYear(), m = String(new Date().getMonth() + 1).padStart(2, '0');
  const file = { name: 'work.ics', mimeType: 'text/calendar', buffer: Buffer.from([
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
    'BEGIN:VEVENT', `DTSTART:${y}${m}15T090000Z`, `DTEND:${y}${m}15T100000Z`, 'UID:visit@google.com', 'SUMMARY:Site visit\\, Patel kitchen', 'END:VEVENT',
    'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${y}${m}20`, `DTEND;VALUE=DATE:${y}${m}21`, 'UID:day@google.com', 'SUMMARY:Tile delivery', 'END:VEVENT',
    'END:VCALENDAR', ''].join('\r\n')) };
  await page.getByLabel('Import a calendar file (.ics or Google .zip)').setInputFiles(file);
  const dialog = page.getByRole('dialog', { name: 'Import calendar' });
  await dialog.getByText('has 2 events: 2 new').waitFor();
  await dialog.getByRole('button', { name: 'Import 2 events' }).click();
  await page.getByText('Imported 2 new events from work.ics.').waitFor();
  assert.equal(await page.locator('[class*="eventChip"]').filter({ hasText: 'Site visit, Patel kitchen' }).count(), 1);
  await page.getByRole('button', { name: 'Undo import' }).click();
  await page.getByText('Import undone.').waitFor();
  assert.equal(await page.locator('[class*="eventChip"]').filter({ hasText: 'Site visit' }).count(), 0);
  // Importing the same file twice updates the events instead of adding copies.
  for (const n of [1, 2]) {
    await page.getByLabel('Import a calendar file (.ics or Google .zip)').setInputFiles(file);
    await dialog.getByRole('button', { name: 'Import 2 events' }).click();
    await page.getByText(n === 1 ? 'Imported 2 new events' : 'Imported 0 new events and updated 2').waitFor();
  }
  assert.equal(await page.locator('[class*="eventChip"]').filter({ hasText: 'Site visit' }).count(), 1);
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('[class*="eventChip"]').filter({ hasText: 'Tile delivery' }).count(), 1);
  // And back out again as a file other calendars read.
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export .ics' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'ics-')); const to = join(dir, 'out.ics'); await d.saveAs(to);
  const out = readFileSync(to, 'utf8');
  assert.match(out, /SUMMARY:Site visit\\, Patel kitchen/); assert.match(out, /DTSTART;VALUE=DATE:\d{8}/);
  rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent diagrams: insert into the empty body box, type the items, change the layout, and they are saved', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  await page.getByRole('button', { name: 'New slide from a layout' }).click();
  await page.getByRole('menuitem', { name: /Title and content/ }).click();
  await page.locator('svg text', { hasText: 'Click twice to add text' }).first().waitFor();
  await page.getByRole('tab', { name: 'Insert' }).click();
  await page.getByRole('button', { name: 'Insert a process diagram' }).click();
  await page.getByText('Added a process diagram.', { exact: false }).waitFor();
  // It took the place of the empty body box.
  assert.equal(await page.locator('svg text', { hasText: 'Click twice to add text' }).count(), 0);
  await page.getByLabel('Diagram items, one per line').fill('Survey — measure every room\nQuote\nOrder\nFit');
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'Survey' }).first().waitFor();
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'Fit' }).first().waitFor();
  await page.getByLabel('Diagram layout').selectOption('cycle');
  await page.getByLabel('Diagram items, one per line').fill('Survey — measure every room\nQuote\nOrder\nFit');
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  // Reopen: the diagram's items and layout were saved.
  await page.reload({ waitUntil: 'networkidle' });
  // The new slide went in after the first one.
  await page.locator('.kw-kp-pick').nth(1).click();
  const text = await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'Order' }).last().boundingBox();
  await page.mouse.click(text.x + 4, text.y + text.height / 2);
  await page.getByRole('heading', { name: 'Diagram', exact: true }).waitFor();
  assert.equal(await page.getByLabel('Diagram layout').inputValue(), 'cycle');
  assert.match(await page.getByLabel('Diagram items, one per line').inputValue(), /^Survey — measure every room\nQuote\nOrder\nFit$/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent theme editor, a slide without the footer, and accessibility fixes in the Check tab', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(6).waitFor();
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.keyboard.press('Escape');
  // A custom theme: a hard-to-read colour is called out before anything changes.
  await page.getByText('Customise colours and fonts').click();
  await page.getByLabel('Theme colour: Text').fill('#E8E2D6');
  await page.getByText(/^Text is hard to read on the background/).waitFor();
  await page.getByLabel('Theme colour: Text').fill('#2B2B2B');
  assert.equal(await page.getByText(/^Text is hard to read on the background/).count(), 0);
  await page.getByLabel('Theme title font').selectOption('Caladea');
  await page.getByRole('img', { name: /Preview of this slide in Custom/ }).waitFor();
  await page.getByRole('region', { name: 'Theme' }).getByRole('button', { name: 'Apply to all slides' }).click();
  await page.getByText('Applied Custom to every slide.', { exact: false }).waitFor();
  // Footer and numbers on every slide, except this one.
  await page.getByLabel('Footer text').fill('JL Interiors');
  await page.getByLabel('Slide numbers').check();
  const footers = () => page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'JL Interiors' }).count();
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'JL Interiors' }).first().waitFor();
  await page.getByLabel('Leave them off this slide').check();
  await page.waitForTimeout(300);
  assert.equal(await footers(), 0);
  await page.locator('.kw-kp-pick').nth(2).click();
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'JL Interiors' }).first().waitFor();
  // A picture with no description: the Check tab asks for one and can mark it as decoration.
  await page.getByRole('tab', { name: 'Insert' }).click();
  await page.locator('input[type=file][accept^="image/png"]').setInputFiles(f('photo1.jpg'));
  await page.getByRole('tab', { name: 'Check' }).click();
  const issue = page.locator('.kw-kp-issues li', { hasText: 'Picture description' });
  await issue.waitFor();
  await issue.getByRole('button', { name: 'Mark as decoration' }).click();
  await page.getByText('Marked as decoration', { exact: false }).waitFor();
  assert.equal(await page.locator('.kw-kp-issues li', { hasText: 'Picture description' }).count(), 0);
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  // Reopen: the theme, the slide's choice and the decoration mark were saved.
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: /Theme · Custom/ }).waitFor();
  assert.equal(await page.getByLabel('Leave them off this slide').isChecked(), true);
  await page.getByRole('tab', { name: 'Check' }).click();
  assert.equal(await page.locator('.kw-kp-issues li', { hasText: 'Picture description' }).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent from KaiHub apps: a KaiInvoice quotation becomes slides with its exact figures, and a company template is saved and used', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const quote = {
    format: 'kaihub-quote', version: 1, createdAt: 1, createdBy: 'KaiInvoice', kind: 'estimate', reference: 'EST-0042',
    date: '2026-12-01', validUntil: '2026-12-31', currency: 'GBP', title: 'Bathroom renovation', description: 'Full refit of the family bathroom.', notes: '',
    company: { name: 'JL Interiors', address: '', phone: '07700 900123', email: '', website: '', vatNumber: '' },
    customer: { name: 'Mrs Smith', address: '', phone: '', email: '', website: '', vatNumber: '' },
    lines: [
      { description: 'Strip out', detail: '', category: 'labour', quantity: 1, unitPence: 45000, amountPence: 45000 },
      { description: 'Tiles', detail: '', category: 'parts', quantity: 12.5, unitPence: 2399, amountPence: 29988 },
    ],
    totals: { subtotalPence: 74988, vatRate: 20, vatPence: 14998, cisRate: null, cisPence: 0, totalPence: 89986, depositPence: 20000 },
  };
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'From KaiHub apps' }).click();
  await page.getByLabel('Open a KaiInvoice quotation file').setInputFiles({ name: 'Estimate-EST-0042.kaiquote.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quote)) });
  await page.getByRole('region', { name: 'Review the plan' }).or(page.getByLabel('Review the plan')).getByText('Planned from KaiInvoice estimate EST-0042', { exact: false }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').first().waitFor();
  const slides = await page.locator('.kw-kp-item').count();
  // Open the slide with the totals and check the exact figures are on it.
  let found = false;
  for (let i = 0; i < slides && !found; i++) {
    await page.locator('.kw-kp-pick').nth(i).click();
    const text = (await page.locator('.kw-ds-canvas-wrap svg').first().textContent()) ?? '';
    if (text.includes('Estimate total')) {
      for (const v of ['£749.88', '£149.98', '£899.86', '£200.00']) assert.ok(text.includes(v), `${v} on the total slide`);
      found = true;
    }
  }
  assert.ok(found, 'a total slide was made');
  // Save it as a company template from Slide settings, and make a new presentation from it.
  await page.locator('.kw-ds-canvas-wrap').click({ position: { x: 5, y: 5 } });
  await page.getByText('Save as a company template').click();
  await page.getByLabel('Template name').fill('JL bathroom proposal');
  await page.getByRole('button', { name: 'Save template' }).click();
  await page.getByText(/saved|Saved/).first().waitFor();
  await page.getByRole('link', { name: 'Back to presentations' }).click();
  const mine = page.getByRole('region', { name: 'Your templates' });
  await mine.getByRole('button', { name: 'Use your template JL bathroom proposal' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(slides - 1).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), slides);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent Story Studio: audience and aim, a storyboard reordered and checked, slides made, then the storyboard updates only unedited slides', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const aiCalls = []; page.on('request', (r) => { if (/anthropic\.com|openai\.com/.test(r.url())) aiCalls.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Audience', { exact: true }).selectOption('customers');
  await page.getByLabel('Subject or title').fill('A new kitchen for the Patel family');
  await page.getByLabel(/Key message/).fill('A kitchen that fits how your family cooks');
  await page.getByLabel('What should they do afterwards?').fill('Approve the design by Friday');
  await page.getByLabel(/Your evidence/).fill('Fitted 40 kitchens in Leeds since 2021');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  const board = page.getByRole('list', { name: 'Storyboard' });
  await board.waitFor();
  assert.equal(await board.locator(':scope > li').count(), 9);
  // The story check is on this device and lists the price section needing real figures.
  await page.getByRole('region', { name: 'Story check' }).waitFor();
  assert.match(await page.getByLabel('Story check for section 7').innerText(), /needs your real figures/);
  // Move "What you gain" before "How we would help", and fill the challenges.
  await page.getByRole('button', { name: 'Move section 5 earlier' }).click();
  assert.equal(await page.getByLabel('Title of section 4').inputValue(), 'What you gain');
  await page.getByLabel('Points of section 3').fill('Small room\nOld units');
  await page.getByRole('button', { name: 'Make 9 slides' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(8).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 9);
  assert.match(await page.getByLabel('Slide 4: What you gain').getAttribute('aria-label'), /What you gain/);
  // Change a slide by hand: slide 2's title.
  await page.locator('.kw-kp-pick').nth(1).click();
  const t = await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'What you need' }).last().boundingBox();
  await page.mouse.click(t.x + 10, t.y + t.height / 2);
  await page.mouse.dblclick(t.x + 10, t.y + t.height / 2);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('What the Patels need');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'What the Patels need' }).first().waitFor();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  // Open the storyboard, change sections 2 and 3, update the slides.
  await page.getByRole('button', { name: 'Storyboard' }).click();
  const dialog = page.getByRole('dialog', { name: 'Storyboard' });
  await dialog.getByLabel('Points of section 2').fill('Changed in the storyboard');
  await dialog.getByLabel('Points of section 3').fill('Small room\nOld units\nNo storage');
  await dialog.getByRole('button', { name: 'Update the slides' }).click();
  const report = await dialog.getByRole('status').innerText();
  assert.match(report, /Kept your own changes on 1 slide \(What the Patels need\)/);
  assert.match(report, /Updated 1 slide/);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.locator('.kw-kp-pick').nth(2).click();
  await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'No storage' }).first().waitFor();
  await page.locator('.kw-kp-pick').nth(1).click();
  assert.equal(await page.locator('.kw-ds-canvas-wrap svg text', { hasText: 'Changed in the storyboard' }).count(), 0);
  // The storyboard is saved with the presentation.
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Storyboard' }).click();
  assert.equal(await page.getByRole('dialog', { name: 'Storyboard' }).getByLabel('Points of section 3').inputValue(), 'Small room\nOld units\nNo storage');
  assert.deepEqual(aiCalls, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent template library: search in ordinary words, filter, preview, favourite, use a template and add a ready-made slide in its theme', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const external = []; page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  const lib = page.getByRole('region', { name: 'Template library' });
  const cards = lib.getByRole('list', { name: 'Templates' }).locator(':scope > li');
  assert.equal(await cards.count(), 12);
  await lib.getByRole('button', { name: /Show all \d+ templates/ }).click();
  assert.ok(await cards.count() >= 50);
  // Ordinary words, with other words for the same thing.
  await lib.getByLabel('Search templates').fill('who does what');
  assert.match(await cards.first().innerText(), /Responsibility matrix/);
  await lib.getByLabel('Search templates').fill('programme of work');
  assert.ok(await lib.getByRole('button', { name: /Use the Gantt chart template/ }).count());
  await lib.getByRole('button', { name: 'Clear' }).click();
  await lib.getByLabel('Filter templates by collection').selectOption('Personal and community');
  const n = await cards.count();
  assert.ok(n >= 6);
  assert.match(await lib.getByRole('status').innerText(), new RegExp(`${n} templates found`));
  await lib.getByLabel('Filter templates by collection').selectOption('');
  // Favourite one, and it survives a reload.
  await lib.getByRole('button', { name: 'Add Charity fundraiser to favourites' }).click();
  await page.reload({ waitUntil: 'networkidle' });
  await lib.getByLabel('Favourites only').check();
  assert.equal(await cards.count(), 1);
  assert.match(await cards.first().innerText(), /Charity fundraiser/);
  await lib.getByLabel('Favourites only').uncheck();
  // Preview all the slides, then use it.
  await lib.getByRole('button', { name: 'Preview the Gantt chart template' }).click();
  const dlg = page.getByRole('dialog', { name: 'Gantt chart' });
  assert.equal(await dlg.getByRole('list', { name: 'Slides in Gantt chart' }).locator('li').count(), 4);
  await dlg.getByRole('button', { name: 'Use this template' }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(3).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 4);
  // Change the theme, then add a ready-made slide: it comes in the new theme, after the current slide.
  await page.getByRole('button', { name: /^Slate/ }).first().click();
  await page.getByRole('region', { name: 'Theme' }).getByRole('button', { name: 'Apply to all slides' }).click();
  await page.getByRole('button', { name: 'New slide from a layout' }).click();
  await page.getByRole('menuitem', { name: /Ready-made slides/ }).click();
  await page.getByRole('dialog', { name: 'Ready-made slides' }).getByRole('button', { name: 'Add a KPI dashboard slide' }).click();
  await page.locator('.kw-kp-item').nth(4).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 5);
  assert.match(await page.locator('.kw-kp-item').nth(1).getAttribute('class'), /is-active/);
  assert.match(await page.getByRole('status').filter({ hasText: 'Added the slide' }).first().innerText(), /Ctrl\+Z/);
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  // Back on the start page it is listed under Recently used.
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  assert.match(await lib.getByRole('region', { name: 'Recently used templates' }).innerText(), /Gantt chart/);
  assert.deepEqual(external.filter((u) => /anthropic|openai|googleapis/.test(u)), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy: search in ordinary words, open a guide, answer the check, finish it, and see feature health', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'KaiAcademy' }).click();
  await page.getByRole('region', { name: 'Quick guides' }).waitFor();
  for (const q of ['delete table', 'remove table', 'get rid of table']) {
    await page.getByLabel('Search KaiAcademy').fill(q);
    await page.getByRole('region', { name: 'Search results' }).getByRole('button').first().getByText('Delete a table, rows, columns or cell text').waitFor();
  }
  await page.getByRole('region', { name: 'Search results' }).getByRole('button').first().click();
  await page.getByRole('heading', { name: 'Delete a table, rows, columns or cell text' }).waitFor();
  await page.getByText('Table Layout tab, then Delete', { exact: false }).waitFor();
  await page.getByLabel('Delete Table').check();
  await page.getByText('Not quite.', { exact: false }).waitFor();
  await page.getByLabel('Clear Cell Text').check();
  await page.getByText('Correct.', { exact: false }).waitFor();
  await page.getByRole('button', { name: /Mark as finished \(1 of 1 correct\)/ }).click();
  await page.getByText('Finished on this device.').waitFor();
  // Progress survives a reload.
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'KaiAcademy' }).click();
  await page.getByRole('button', { name: 'Delete a table, rows, columns or cell text (finished)' }).waitFor();
  await page.getByText(/^1 of \d+ guides finished on this device\.$/).waitFor();
  await page.getByRole('tab', { name: 'Feature health' }).click();
  await page.getByLabel('Filter features by status').selectOption('planned');
  const rows = page.getByRole('tabpanel', { name: 'Feature health' }).locator('tbody tr');
  // Only real-time collaboration on presentations is still planned.
  assert.equal(await rows.count(), 1);
  await page.getByRole('tab', { name: 'All courses' }).click();
  assert.equal(await page.getByRole('tabpanel', { name: 'All courses' }).locator('li.kw-ac-card').count(), 22);  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy guides only name controls that exist: every button, tab and File menu item a guide mentions is found in the app', async () => {
  const checks = JSON.parse(readFileSync(new URL('./academy-ui-checks.json', import.meta.url), 'utf8'));
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  const missing = [];
  const found = async (loc) => { try { await loc.first().waitFor({ state: 'attached', timeout: 4000 }); return true; } catch { return false; } };
  // Dashboard controls.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  for (const { id, ui } of checks) for (const c of ui.filter((x) => x.at === 'dashboard')) {
    // Dashboard cards are named by their heading and then a description, so a name may continue after the words the guide uses.
    const loc = c.button ? page.getByRole('button', { name: new RegExp(`^${c.button.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`) }) : page.getByTitle(c.title, { exact: true });
    if (!(await found(loc))) missing.push(`${id}: dashboard ${c.button ?? c.title}`);
  }
  // Document controls, in a practice-style document with a table.
  await page.goto(`${BASE}/doc/e2e-academy-ui-${Date.now()}?template=invoice&populate=sample`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await page.waitForTimeout(1500);
  for (const { id, ui } of checks) for (const c of ui.filter((x) => x.at === 'document')) {
    const want = c.title ? page.getByTitle(c.title, { exact: true }) : page.getByRole('button', { name: c.button ?? c.file, exact: true });
    let ok = false;
    if (c.file) {
      await page.getByRole('button', { name: 'File', exact: true }).first().click();
      ok = await found(want);
      await page.keyboard.press('Escape');
    } else if (c.context === 'table') {
      await ed.locator('table').first().locator('td').first().click();
      for (const tab of ['Table Design', 'Table Layout']) {
        await page.locator(`[data-kw-tab="${tab}"]`).first().click();
        if ((ok = await found(want))) break;
      }
    } else if (c.tab) {
      await ed.locator('p').first().click();
      await page.getByRole('button', { name: c.tab, exact: true }).first().click();
      ok = await found(want);
    } else {
      ok = await found(want); // the bar above the page (Save, Send…)
    }
    if (!ok) missing.push(`${id}: ${c.file ? `File ▸ ${c.file}` : `${c.context === 'table' ? 'table tabs' : c.tab ?? 'top bar'} ▸ ${c.title ?? c.button}`}`);
  }
  // KaiPresent controls: on the KaiPresent screen, then inside a new blank presentation.
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  const presentControl = (c) => c.region ? page.getByRole('region', { name: c.region, exact: true }) : c.tab ? page.getByRole('tab', { name: c.tab, exact: true }) : page.getByRole('button', { name: c.button, exact: true });
  for (const { id, ui } of checks) for (const c of ui.filter((x) => x.at === 'present-home')) {
    if (!(await found(presentControl(c)))) missing.push(`${id}: KaiPresent screen ▸ ${c.tab ?? c.button}`);
  }
  await page.getByRole('button', { name: 'Create blank presentation' }).click();
  await page.getByRole('toolbar', { name: 'Presentation' }).waitFor();
  for (const { id, ui } of checks) for (const c of ui.filter((x) => x.at === 'present')) {
    if (!(await found(presentControl(c)))) missing.push(`${id}: presentation ▸ ${c.region ?? c.tab ?? c.button}`);
  }
  // KaiStudio controls, in a new practice design with a rectangle selected.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'KaiStudio', exact: true }).click();
  const newDesign = page.getByLabel('New design', { exact: true });
  await newDesign.selectOption(await newDesign.evaluate((s) => [...s.options].find((o) => o.value && !/^(demo|cal):/.test(o.value)).value));
  await page.getByRole('radio', { name: 'Rectangle', exact: true }).click();
  const art = await page.getByLabel('Design canvas', { exact: true }).first().boundingBox();
  await page.mouse.move(art.x + art.width / 2 - 80, art.y + art.height / 2 - 60);
  await page.mouse.down();
  await page.mouse.move(art.x + art.width / 2 + 80, art.y + art.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('group', { name: 'Fill paint' }).waitFor();
  // Labels may continue after the guide's words: a unit ("X mm", "Stroke width pt") or the choices of a list.
  const startsWith = (t) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  const studioChecks = checks.flatMap(({ id, ui }) => ui.filter((x) => x.at === 'studio').map((c) => ({ id, c })));
  // Checks that need two shapes selected go last.
  studioChecks.sort((a, b) => Number(a.c.selected === 'two') - Number(b.c.selected === 'two'));
  for (const { id, c } of studioChecks) {
    if (c.selected === 'two' && !(await page.locator('.kw-ds-status').filter({ hasText: '2 objects' }).count())) {
      if (await page.getByRole('dialog', { name: 'Export design' }).isVisible()) { await page.getByRole('dialog', { name: 'Export design' }).getByRole('checkbox').first().focus(); await page.keyboard.press('Escape'); }
      await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur());
      await page.keyboard.press('Control+a'); await page.keyboard.press('Control+d'); await page.keyboard.press('Control+a');
      await page.locator('.kw-ds-status').filter({ hasText: '2 objects' }).first().waitFor();
    }
    let loc;
    if (c.tab) { loc = page.getByRole('tab', { name: c.tab, exact: true }); if (await found(loc)) await loc.first().click(); }
    else if (c.dialogLabel) {
      const dialog = page.getByRole('dialog', { name: 'Export design' });
      if (!(await dialog.isVisible())) {
        await page.getByRole('button', { name: 'Export…' }).click();
        await dialog.getByLabel('PNG', { exact: true }).setChecked(true); // picture options show once a picture format is ticked
      }
      loc = dialog.getByLabel(startsWith(c.dialogLabel));
    }
    else if (c.radio) loc = page.getByRole('group', { name: 'Fill paint' }).getByRole('radio', { name: c.radio, exact: true });
    else if (c.group) loc = page.getByRole('group', { name: c.group, exact: true });
    else if (c.title) loc = page.getByTitle(c.title, { exact: true });
    else if (c.label) loc = page.getByLabel(startsWith(c.label));
    else loc = page.getByRole('radio', { name: c.button, exact: true }).or(page.getByRole('button', { name: c.button, exact: true }));
    if (!(await found(loc))) missing.push(`${id}: KaiStudio ▸ ${c.tab ?? c.dialogLabel ?? c.radio ?? c.group ?? c.title ?? c.label ?? c.button}`);
  }
  if (await page.getByRole('dialog', { name: 'Export design' }).isVisible()) {
    await page.getByRole('dialog', { name: 'Export design' }).getByRole('checkbox').first().focus();
    await page.keyboard.press('Escape');
  }
  // Logo designer controls.
  await page.getByRole('button', { name: 'Logo designer', exact: true }).click();
  for (const { id, ui } of checks) for (const c of ui.filter((x) => x.at === 'logo')) {
    const loc = c.label ? page.getByLabel(c.label, { exact: true }) : page.getByRole('button', { name: c.button, exact: true });
    if (!(await found(loc))) missing.push(`${id}: Logo designer ▸ ${c.label ?? c.button}`);
  }
  assert.deepEqual(missing, [], 'controls named in guides but not found in the app');
  await context.close();
});

test('KaiAcademy practice: a guide opens its own practice document, the user’s documents are untouched, and Tell me opens the guide', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // One of the user's own documents, which the guide must not change.
  await page.goto(`${BASE}/doc/e2e-own-${Date.now()}`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await ed.click();
  await page.keyboard.type('My own important letter.');
  await page.waitForTimeout(1500);
  const own = page.url();
  // Tell me in the document offers the guide.
  // Typing straight after Alt+Q, as a quick typist would: every letter must go into Tell me, none into the document.
  await page.keyboard.press('Alt+q');
  await page.keyboard.type('learn formula');
  await page.getByRole('option', { name: 'Learn: Add up a column with a formula' }).click();
  await page.waitForURL(/view=academy&lesson=tbl-formula/);
  await page.getByRole('heading', { name: 'Add up a column with a formula' }).waitFor();
  // The practice document.
  await page.getByRole('button', { name: 'Open a practice document' }).click();
  await page.waitForURL(/\/doc\/practice-tbl-formula-/);
  const pe = page.locator('[contenteditable="true"]').first();
  await pe.waitFor();
  await page.waitForTimeout(1000);
  assert.ok(await pe.locator('table').count() > 0, 'the practice invoice has its table');
  assert.match(await page.locator('body').innerText(), /Practice: Add up a column with a formula/);
  const first = page.url();
  // Opening it again makes a fresh copy.
  await page.goto(`${BASE}/app?view=academy&lesson=tbl-formula`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open a practice document' }).click();
  await page.waitForURL(/\/doc\/practice-tbl-formula-/);
  assert.notEqual(page.url(), first, 'a second practice document is a new one');
  // The user's own document is unchanged.
  await page.goto(own, { waitUntil: 'networkidle' });
  await page.locator('[contenteditable="true"]').first().waitFor();
  await page.waitForTimeout(800);
  assert.equal((await page.locator('[contenteditable="true"]').first().innerText()).trim(), 'My own important letter.');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent Refresh Studio: a report by slide, a locked slide kept through a new design, a preview before applying, and a version restored', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const aiCalls = []; page.on('request', (r) => { if (/anthropic\.com|openai\.com/.test(r.url())) aiCalls.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('A new kitchen for the Patel family');
  await page.getByLabel(/Key message/).fill('A kitchen that fits how your family cooks');
  await page.getByLabel(/Your evidence/).fill('Fitted 40 kitchens in Leeds since 2021');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(8).waitFor();
  const slides = await page.locator('.kw-kp-item').count();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });

  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Refresh Studio' });
  await dialog.waitFor();
  // A report for every slide, made on this device.
  assert.equal(await dialog.locator('.kw-kp-refresh-slides > li').count(), slides);
  assert.match(await dialog.innerText(), new RegExp(`${slides} slides: \\d+ with suggestions, 0 locked`));
  // Lock slide 2 and give slide 3 a plan.
  await dialog.locator('.kw-kp-refresh-slides > li').nth(1).getByLabel('Locked').check();
  await dialog.getByLabel('Plan for slide 3').selectOption('redesign');
  assert.match(await dialog.innerText(), /1 locked/);
  assert.equal(await page.locator('.kw-kp-item .kw-kp-lock').count(), 1);

  // A new design direction: previewed first, applied to every slide but the locked one.
  await dialog.getByRole('tab', { name: 'Transform' }).click();
  await dialog.getByRole('button', { name: /^Technology/ }).click();
  const preview = dialog.getByRole('region', { name: 'Preview' });
  await preview.waitFor();
  assert.match(await preview.innerText(), new RegExp(`${slides - 1} slides would change\\. Before and after: 1 locked slide stays as it is\\.`));
  assert.ok(await preview.locator('.kw-kp-refresh-pair').count() >= 1);
  await preview.getByRole('button', { name: 'Apply this change' }).click();
  await dialog.getByText(`Applied “Technology” on ${slides - 1} slides. 1 locked slide was left unchanged.`).waitFor();
  await dialog.getByText('The slides as they were are kept under Versions.').waitFor();

  // Versions: the slides before the change come back.
  await dialog.getByRole('tab', { name: 'Versions' }).click();
  const v = dialog.locator('.kw-kp-refresh-versions li', { hasText: 'Before refresh: Technology' });
  await v.waitFor();
  await v.getByRole('button', { name: 'Restore…' }).click();
  await v.getByRole('button', { name: 'Restore', exact: true }).click();
  await dialog.getByText(/Restored the version “Before refresh: Technology”/).waitFor();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });

  // The lock and the plan were saved with the presentation.
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(slides - 1).waitFor();
  assert.equal(await page.locator('.kw-kp-item .kw-kp-lock').count(), 1);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  assert.equal(await dialog.getByLabel('Plan for slide 3').inputValue(), 'redesign');
  assert.equal(await dialog.locator('.kw-kp-refresh-slides > li').nth(1).getByLabel('Locked').isChecked(), true);
  assert.deepEqual(aiCalls, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent audience adaptation: a storytelling check for managers, the decision moved first with a preview, and notes never replaced', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const aiCalls = []; page.on('request', (r) => { if (/anthropic\.com|openai\.com/.test(r.url())) aiCalls.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('A new kitchen for the Patel family');
  await page.getByLabel(/Key message/).fill('A kitchen that fits how your family cooks');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(8).waitFor();
  const lastTitle = await page.locator('.kw-kp-pick').last().getAttribute('aria-label');
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Refresh Studio' });
  await dialog.getByRole('tab', { name: 'Audience' }).click();
  await dialog.getByRole('combobox', { name: 'Audience', exact: true }).selectOption('management');
  await dialog.getByLabel('Minutes you have').fill('5');
  const audience = dialog.getByRole('region', { name: 'Adapt for an audience' });
  assert.match(await audience.innerText(), /9 slides shown take about 9 minutes for management team; you have 5/);
  assert.match(await audience.innerText(), /more than the 5 you have/);
  assert.match(await audience.innerText(), /Management team expect the recommendation or decision near the start/);
  await dialog.getByRole('button', { name: 'Put the decision first…' }).click();
  const preview = dialog.getByRole('region', { name: 'Preview' });
  await preview.waitFor();
  await preview.getByRole('button', { name: 'Apply this change' }).click();
  await dialog.getByText(/^Moved “.+” to just after the title\.$/).waitFor();
  assert.equal(await page.locator('.kw-kp-pick').nth(1).getAttribute('aria-label'), lastTitle.replace(/^Slide 9/, 'Slide 2'));
  // Notes the storyboard wrote are kept: nothing is replaced.
  await dialog.getByRole('tab', { name: 'Audience' }).click();
  await dialog.getByRole('button', { name: 'Write speaker notes for slides without them…' }).click();
  assert.match(await preview.innerText(), /Every slide already has speaker notes \(they are never replaced\)/);
  assert.equal(await preview.getByRole('button', { name: 'Apply this change' }).isDisabled(), true);
  assert.deepEqual(aiCalls, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent rehearsal: a timed practice run, the report against the time you have, a shorter plan and questions to prepare for', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const aiCalls = []; page.on('request', (r) => { if (/anthropic\.com|openai\.com/.test(r.url())) aiCalls.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('A new kitchen for the Patel family');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-pick').nth(8).waitFor();
  await page.getByRole('button', { name: 'Rehearse', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Rehearse' });
  assert.match(await dialog.getByRole('region', { name: 'Timing' }).innerText(), /Not rehearsed yet\. Estimated speaking time: \d+:\d\d for 9 slides/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rh-before.png` });
  await dialog.getByRole('button', { name: 'Start rehearsing' }).click();
  const show = page.getByRole('dialog', { name: 'Slideshow' });
  await show.waitFor();
  await show.getByText(/^This slide 0:0\d$/).waitFor();
  await page.waitForTimeout(2200);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1200);
  for (let n = 0; n < 7; n++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await dialog.waitFor();
  const timing = dialog.getByRole('region', { name: 'Timing' });
  assert.match(await timing.innerText(), /Last run, .*: 0:0[3-9] for 9 slides/);
  assert.match(await timing.innerText(), /under your 10 minutes/);
  const firstRow = await dialog.locator('.kw-kp-rehearse-table tbody tr').first().innerText();
  assert.match(firstRow, /^1\. .*\t0:0[2-4]\t/);
  await dialog.getByRole('button', { name: '5 minutes', exact: true }).click();
  assert.match(await dialog.locator('.kw-kp-rehearse-table thead').innerText(), /Practice plan/);
  await dialog.getByRole('button', { name: 'Use the plan for automatic advance' }).click();
  await dialog.getByText(/^Used the 5-minute plan for automatic advance\./).waitFor();
  const questions = dialog.getByRole('region', { name: 'Questions to prepare for' });
  assert.match(await questions.innerText(), /not real audience feedback/);
  assert.match(await questions.innerText(), /usually want/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rh-after.png` });
  await dialog.getByRole('button', { name: 'Close' }).click();
  // The plan's time is now the slide's automatic advance, and Ctrl+Z takes it back.
  const advance = page.locator('select').filter({ has: page.locator('option', { hasText: 'On click' }) }).first();
  assert.match(await advance.locator('option:checked').innerText(), /^After \d+ seconds$/);
  await page.keyboard.press('Control+z');
  assert.equal(await advance.locator('option:checked').innerText(), 'On click');
  assert.deepEqual(aiCalls, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent comments: on a slide and on an object, replies, resolve, a count on the slide, shown as plain text', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const requests = []; page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('A new kitchen for the Patel family');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-pick').nth(1).click();
  await page.getByRole('tab', { name: 'Comments' }).click();
  const panel = page.getByRole('region', { name: 'Comments' });
  await panel.getByLabel('Your name').fill('Sam');
  await panel.getByLabel('Comment on slide 2').fill('Add the <b>oak</b> photo here <img src=x onerror=alert(1)>');
  await panel.getByRole('button', { name: 'Add comment' }).click();
  const thread = panel.getByRole('listitem', { name: 'Comment by Sam' }).filter({ hasText: 'oak' });
  assert.equal(await thread.locator('.kw-kp-comment-text').innerText(), 'Add the <b>oak</b> photo here <img src=x onerror=alert(1)>');
  assert.equal(await panel.locator('.kw-kp-comment-text img, .kw-kp-comment-text b').count(), 0);
  await page.getByRole('tab', { name: 'Comments (1)' }).waitFor();
  assert.match(await page.locator('.kw-kp-pick').nth(1).innerText(), /Comments 1/);
  // A comment on one object: click the title on the slide.
  await page.mouse.click(650, 297);
  await page.getByText(/^Slide 2 of 9 · 1 selected/).waitFor().catch(() => {});
  const onObject = panel.getByLabel(/^Comment on (?!slide)/);
  await onObject.fill('Make this bigger');
  await panel.getByRole('button', { name: 'Add comment' }).click();
  await page.getByRole('tab', { name: 'Comments (2)' }).waitFor();
  assert.match(await panel.innerText(), /Make this bigger/);
  await thread.getByRole('button', { name: 'Reply' }).click();
  await thread.getByLabel('Reply to Sam').fill('Photo added');
  await thread.getByRole('button', { name: 'Reply', exact: true }).click();
  assert.match(await thread.innerText(), /Photo added/);
  await thread.getByRole('button', { name: 'Resolve' }).click();
  await page.getByRole('tab', { name: 'Comments (1)' }).waitFor();
  assert.equal(await panel.getByRole('listitem', { name: 'Comment by Sam' }).count(), 1);
  assert.match(await panel.getByRole('listitem', { name: 'Comment by Sam' }).innerText(), /Make this bigger/);
  assert.match(await panel.getByRole('listitem', { name: 'Comment by Sam' }).innerText(), /on /);
  await panel.getByLabel('Show resolved').check();
  await panel.getByRole('listitem', { name: 'Comment by Sam, resolved' }).waitFor();
  // Undo brings back a deleted comment.
  await panel.getByRole('listitem', { name: 'Comment by Sam, resolved' }).getByRole('button', { name: 'Delete' }).click();
  assert.equal(await panel.getByRole('listitem', { name: 'Comment by Sam, resolved' }).count(), 0);
  await page.locator('.kw-kp-stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await panel.getByRole('listitem', { name: 'Comment by Sam, resolved' }).waitFor();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cm.png` });
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('after a pasted table there is always a line below to click into, so a second and third table can be pasted', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/doc/e2e-below-${Date.now()}`, { waitUntil: 'networkidle' });
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await ed.click();
  // Insert a table as the last thing in the document.
  await insertTable(page, 3, 3);
  for (let n = 2; n <= 3; n++) {
    const cell = ed.locator('table').first().locator('td').first();
    await cell.click();
    await cell.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Copy table' }).click();
    await page.waitForTimeout(400);
    // Click in the space just below the last table, then paste there.
    const last = await ed.locator('table').last().boundingBox();
    await page.mouse.click(last.x + 40, last.y + last.height + 10);
    await page.keyboard.type('x');
    assert.equal(await ed.locator('table').last().locator('xpath=following-sibling::*[1]').innerText(), 'x', 'the click put the cursor on the line below the table');
    await page.keyboard.press('Backspace');
    await page.mouse.click(last.x + 40, last.y + last.height + 10, { button: 'right' });
    await page.getByRole('menuitem', { name: /Keep Source Formatting/ }).click();
    await page.waitForTimeout(800);
    assert.equal(await ed.locator(':scope > table, :scope table').count() >= n, true, `table ${n} was pasted`);
  }
  assert.equal(await ed.locator('table').count(), 3);
  // And there is still a line after the third table.
  assert.equal(await ed.locator('table').last().evaluate((t) => { let el = t; while (el.parentElement && !el.parentElement.isContentEditable) el = el.parentElement; while (el && !el.nextElementSibling && el.parentElement && !el.parentElement.matches('[contenteditable="true"]')) el = el.parentElement; return el?.nextElementSibling?.tagName ?? null; }), 'P');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent offline: with the network cut after loading, a presentation is made, edited, rehearsed, played and saved as .kaipresent, PowerPoint and PDF', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const failed = []; page.on('requestfailed', (r) => { if (!r.url().startsWith('data:') && !r.url().startsWith('blob:')) failed.push(r.url()); });
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  // As for a returning user: the offline copy is installed and looks after the page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'networkidle' });
  assert.ok(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'the offline copy is not in charge of the page');
  await context.setOffline(true);
  // Opening KaiWriter again with no network at all.
  await page.reload({ waitUntil: 'load' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('Offline kitchen pitch');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-pick').nth(3).click();
  await page.getByRole('tab', { name: 'Comments' }).click();
  await page.getByRole('region', { name: 'Comments' }).getByLabel('Comment on slide 4').fill('Check the price offline');
  await page.getByRole('region', { name: 'Comments' }).getByRole('button', { name: 'Add comment' }).click();
  await page.getByRole('tab', { name: 'Comments (1)' }).waitFor();
  await page.getByRole('button', { name: 'Rehearse', exact: true }).click();
  await page.getByRole('dialog', { name: 'Rehearse' }).getByRole('button', { name: 'Start rehearsing' }).click();
  const show = page.getByRole('dialog', { name: 'Slideshow' });
  await show.waitFor();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Rehearse' }).getByRole('button', { name: 'Close' }).click();
  const dir = mkdtempSync(join(tmpdir(), 'kp-off-'));
  const save = async (format) => {
    await page.getByRole('button', { name: 'Export / share' }).click();
    await page.getByRole('radio', { name: new RegExp('^' + format) }).first().check();
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
    const to = join(dir, d.suggestedFilename()); await d.saveAs(to);
    await page.locator('.kw-kp-dialog [role=status]').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    return to;
  };
  const pptx = await JSZip.loadAsync(readFileSync(await save('PowerPoint')));
  assert.ok(Object.keys(pptx.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length >= 5);
  assert.equal(readFileSync(await save('PDF')).subarray(0, 5).toString(), '%PDF-');
  const native = await JSZip.loadAsync(readFileSync(await save('KaiPresent')));
  assert.match(await native.file('presentation.json').async('string'), /Check the price offline/);
  assert.deepEqual(failed, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent accessibility: no serious or critical axe-core problems on the home screen, editor, comments, rehearsal, Refresh Studio and slideshow', async () => {
  const axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const scan = async (where, include) => {
    await page.addScriptTag({ content: axe });
    const r = await page.evaluate(async (sel) => {
      const res = await axe.run(sel ? { include: [[sel]] } : document, { resultTypes: ['violations'] });
      return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }, include ?? null);
    return r.map((x) => `${where}: ${x}`);
  };
  const problems = [];
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  problems.push(...await scan('Home'));
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('Accessible kitchen pitch');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  problems.push(...await scan('Storyboard'));
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-pick').nth(2).waitFor();
  problems.push(...await scan('Editor'));
  await page.getByRole('tab', { name: 'Comments' }).click();
  problems.push(...await scan('Comments', '.kw-kp-comments'));
  await page.getByRole('button', { name: 'Rehearse', exact: true }).click();
  await page.getByRole('dialog', { name: 'Rehearse' }).waitFor();
  problems.push(...await scan('Rehearse', '.kw-kp-modal'));
  await page.getByRole('dialog', { name: 'Rehearse' }).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.getByRole('dialog', { name: 'Refresh Studio' }).waitFor();
  problems.push(...await scan('Refresh Studio', '.kw-kp-modal'));
  await page.getByRole('dialog', { name: 'Refresh Studio' }).getByRole('button', { name: 'Close' }).first().click();
  await page.getByRole('button', { name: '▶ Play' }).click();
  const show = page.getByRole('dialog', { name: 'Slideshow' });
  await show.waitFor();
  problems.push(...await scan('Slideshow', '[role=dialog][aria-label="Slideshow"]'));
  await page.keyboard.press('Escape');
  assert.deepEqual(problems, []);
  await context.close();
});

test('Bin clean-up: finds cache, clutter and dead files, shows each, and cleans only what is ticked after a confirmation', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const DAY = 86400000, now = Date.now();
    const text = (t) => JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: t }] }] } });
    const blank = JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [] }] } });
    const db = await new Promise((res, rej) => { const r = indexedDB.open('kaiwriter'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res) => {
      const tx = db.transaction(['documents', 'versions'], 'readwrite');
      const d = tx.objectStore('documents');
      d.put({ id: 'kq', name: 'Kitchen quote', content: text('£4,200 for the units'), lastModified: now - 90 * DAY, revision: 1 });
      d.put({ id: 'bl', name: 'Untitled Document', content: blank, lastModified: now - 3 * DAY, revision: 1 });
      d.put({ id: 'od', name: 'Old draft', content: text('draft'), lastModified: now - 60 * DAY, deletedAt: now - 45 * DAY, revision: 1 });
      d.put({ id: 'br', name: 'Broken file', content: '{"root": {"chil', lastModified: now - 5 * DAY, revision: 1 });
      tx.objectStore('versions').put({ id: 'v1', documentId: 'gone', createdAt: now, content: 'x' });
      tx.oncomplete = res;
    });
    db.close();
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^Trash/ }).first().click();
  const panel = page.getByRole('region', { name: 'Clean up' });
  await panel.getByRole('button', { name: 'Check for cache, clutter and dead files' }).click();
  await panel.getByText('Old draft').waitFor();
  const text = await panel.innerText();
  assert.match(text, /Clutter \(2\)/);
  assert.match(text, /Dead files \(2\)/);
  assert.doesNotMatch(text, /Kitchen quote/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bin-clean.png` });
  // Nothing in clutter or dead files is ticked until the person ticks it.
  assert.equal(await panel.getByRole('checkbox', { name: /Untitled Document/ }).isChecked(), false);
  await panel.getByRole('checkbox', { name: /Untitled Document/ }).check();
  await panel.getByRole('checkbox', { name: /saved version/ }).check();
  // Saying no to the confirmation changes nothing.
  page.once('dialog', (d) => d.dismiss());
  await panel.getByRole('button', { name: /^Clean up \d+ selected$/ }).click();
  assert.match(await panel.innerText(), /Untitled Document/);
  let confirmText = '';
  page.once('dialog', (d) => { confirmText = d.message(); d.accept(); });
  await panel.getByRole('button', { name: /^Clean up \d+ selected$/ }).click();
  await panel.getByText(/^Cleaned \d+ items?\.$/).waitFor();
  assert.match(confirmText, /Untitled Document \(to the bin\)/);
  assert.match(confirmText, /removed for good/);
  // The blank document is in the bin, restorable; the real document is untouched.
  await page.getByText('Untitled Document', { exact: true }).last().waitFor();
  const after = await panel.innerText();
  assert.doesNotMatch(after, /saved version/);
  assert.match(after, /Old draft/);
  await page.getByRole('button', { name: /^Recents/ }).first().click();
  await page.getByText('Kitchen quote').first().waitFor();
  assert.ok(await page.evaluate(async () => { const db = await new Promise((res) => { const r = indexedDB.open('kaiwriter'); r.onsuccess = () => res(r.result); }); const d = await new Promise((res) => { const r = db.transaction('documents').objectStore('documents').get('kq'); r.onsuccess = () => res(r.result); }); db.close(); return d && !d.deletedAt && /4,200/.test(d.content); }));
  assert.deepEqual(errors, []);
  await context.close();
});

test('tables are safe to edit: Backspace and Delete around and inside a table never remove it; selected cells clear and Undo restores them', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const { page } = await openNewDocument(context, 'table-keys');
  const cells = page.locator('[contenteditable="true"] table td, [contenteditable="true"] table th');
  await editor(page).click(); await page.keyboard.type('Intro'); await page.keyboard.press('Enter');
  await insertTable(page, 3, 3);
  for (let i = 0; i < 9; i++) { await cells.nth(i).click(); await page.keyboard.type(`v${i}`); }
  await page.waitForTimeout(500);
  // Backspace in a cell edits only the text.
  await cells.nth(4).click(); await page.keyboard.press('End'); await page.keyboard.press('Backspace');
  assert.equal((await cells.nth(4).innerText()).trim(), 'v');
  await page.keyboard.type('4');
  // Backspace at the start of an emptied first cell, and Delete at the end of the line above, keep the table.
  await cells.nth(0).click(); await page.keyboard.press('End'); for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
  assert.equal(await count(page, 'table'), 1);
  await editor(page).locator('p').first().click(); await page.keyboard.press('End'); for (let i = 0; i < 3; i++) await page.keyboard.press('Delete');
  assert.equal(await count(page, 'table'), 1);
  assert.match(await editor(page).innerText(), /Intro/);
  // Shift+click selects a row of cells; Delete clears just those; Undo brings the text back.
  await cells.nth(3).click(); await page.waitForTimeout(300);
  await cells.nth(5).click({ modifiers: ['Shift'] }); await page.waitForTimeout(500);
  await page.keyboard.press('Delete'); await page.waitForTimeout(300);
  const texts = async () => (await cells.allInnerTexts()).map((s) => s.trim());
  assert.deepEqual((await texts()).slice(3, 6), ['', '', '']);
  assert.deepEqual((await texts()).slice(6, 9), ['v6', 'v7', 'v8']);
  assert.equal(await count(page, 'table'), 1);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  assert.deepEqual((await texts()).slice(3, 6), ['v3', 'v4', 'v5']);
  // Tab in the last cell adds a row, as in Word.
  await cells.nth(8).click(); await page.waitForTimeout(400); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  assert.equal(await count(page, 'table tr'), 4);
  await context.close();
});

test('a picture resized, rotated and captioned keeps all three after reopening and in the Word file', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true });
  const { page, id } = await openNewDocument(context, 'picture-format');
  await editor(page).click(); await page.keyboard.type('Bathroom after.'); await page.keyboard.press('Enter');
  await addPictures(page, ['diagram.png']);
  await waitForPictures(page, 1);
  const img = page.locator('[contenteditable="true"] img').first();
  await img.click(); await page.waitForTimeout(400);
  const before = (await img.boundingBox()).width;
  const handle = await page.locator('[data-handle="se"]').first().boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down();
  await page.mouse.move(handle.x - 200, handle.y - 150, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(400);
  const width = Math.round((await img.boundingBox()).width);
  assert.ok(width < before - 100, `picture got smaller (${before} → ${width})`);
  await img.click(); await page.getByRole('button', { name: 'Picture Format', exact: true }).click();
  await page.getByRole('button', { name: /Rotate Right/ }).click();
  await page.getByRole('button', { name: /Add Caption/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Caption' });
  await dialog.locator('input:not([type=checkbox]):not([type=radio]), textarea').first().fill('Finished bathroom');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await waitSaved(page); await page.close();

  const again = await context.newPage();
  await again.goto(`${BASE}/doc/${id}`, { waitUntil: 'networkidle' });
  await waitForPictures(again, 1); await again.waitForTimeout(500);
  const node = await again.evaluate(() => { const e = document.querySelector('[contenteditable="true"]').__lexicalEditor; for (const [, n] of e.getEditorState()._nodeMap) if (n.__type === 'image') return { w: n.__width, rot: n.__rotation, cap: n.__caption }; return null; });
  assert.equal(node.rot, 90);
  assert.equal(Math.round(node.w), width);
  assert.match(node.cap, /Finished bathroom/);
  const centre = await prepareFiles(again, { pdf: false, docx: true });
  const files = await downloadAll(again, centre);
  const { xml } = await docxParts(byExt(files, '.docx'));
  const extent = xml.match(/<wp:extent cx="(\d+)"/);
  assert.equal(Math.round(Number(extent[1]) / 9525), width, 'same width in Word');
  assert.match(xml, /<a:xfrm[^>]*rot="5400000"/, 'rotated 90° in Word');
  assert.match(xml, /Finished bathroom/, 'caption in Word');
  await context.close();
});

test('workspace backup: a presentation and a document go into the backup file and come back in an empty workspace', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const { page: doc } = await openNewDocument(context, 'Backup letter');
  await editor(doc).type('Dear Mrs Patel, please find the kitchen quotation attached.');
  await waitSaved(doc);
  await doc.close();
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('Patel kitchen proposal');
  await page.getByLabel(/Key message/).fill('A kitchen that fits how your family cooks');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(3).waitFor();
  const slides = await page.locator('.kw-kp-item').count();
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });

  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  await page.getByText('What a backup includes').click();
  assert.match(await page.getByText(/^Included:/).innerText(), /Presentations/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup (unencrypted)' }).click()]);
  const path = f('workspace-backup.json');
  await download.saveAs(path);
  assert.match(await page.getByRole('status').filter({ hasText: 'Backup saved' }).first().innerText(), /1 document, 1 presentation/);
  const saved = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(saved.version, 3);
  assert.equal(saved.brand.presentations.length, 1);

  // A brand-new, empty browser profile: nothing from the first one is on this "device".
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const target = await fresh.newPage();
  target.on('pageerror', (e) => errors.push(e.message));
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByTitle('Settings').first().click();
  await target.locator('input[type=file][accept=".json,.kwbackup"]').setInputFiles(path);
  await target.getByRole('status').filter({ hasText: 'Restored' }).first().waitFor({ timeout: 20000 });
  assert.match(await target.getByRole('status').filter({ hasText: 'Restored' }).first().innerText(), /Restored 1 documents and 1 presentations as new copies\.$/);
  await target.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await target.getByRole('button', { name: 'Open Patel kitchen proposal (restored)' }).click();
  await target.waitForURL(/\/present\//);
  await target.locator('.kw-kp-item').nth(slides - 1).waitFor();
  assert.equal(await target.locator('.kw-kp-item').count(), slides);
  assert.deepEqual(errors, []);
  await fresh.close();
  await context.close();
});

test('Kai AI: Settings shows where each kind of help runs, one shared AI limit, and nothing is sent to an AI service while writing and proofreading', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const outside = [];
  context.on('request', (r) => { if (/anthropic\.com|openai\.com|languagetool/.test(r.url())) outside.push(r.url()); });
  const { page: doc } = await openNewDocument(context, 'Kai AI routing');
  const errors = []; doc.on('pageerror', (e) => errors.push(e.message));
  await editor(doc).type('Their is a mistake in this sentense. ');
  await doc.locator('.kw-proof-mark, [data-proof-issue]').first().waitFor({ timeout: 20000 }).catch(() => {});
  await waitSaved(doc);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  await page.getByText('Where your text goes · Kai AI').click();
  const table = page.getByRole('table', { name: 'Where each kind of help runs' });
  const row = (name) => table.getByRole('row').filter({ hasText: name });
  assert.match(await row('Spelling').innerText(), /KaiProofread rules on this device\s+Only if you add a key/);
  assert.match(await row('Clarity and tone').innerText(), /Never$/);
  assert.match(await row('Synonyms').innerText(), /KaiLexicon word data on this device\s+Never/);
  assert.match(await row('Local phrase rewrite').innerText(), /KaiProofread rules on this device\s+Never/);
  assert.match(await row('Rewrite with AI').innerText(), /Your own AI account, when you choose\s+Only if you add a key/);
  const limit = page.getByLabel(/Daily limit for all AI requests/);
  await limit.fill('0');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  await page.getByText('Where your text goes · Kai AI').click();
  assert.equal(await page.getByLabel(/Daily limit for all AI requests/).inputValue(), '0');
  assert.deepEqual(outside, [], 'no request to an AI or LanguageTool service');
  assert.deepEqual(errors, []);
  await context.close();
});

test('PDF Studio: a scanned page becomes searchable, pictures are saved, the file is made smaller, and a disguised file is refused', async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // A "scan": a picture of a typed letter, and a coloured photo-like picture.
  await page.setContent('<body style="margin:0;background:#fff"><div id="s" style="width:1240px;height:1754px;padding:120px;box-sizing:border-box;font:44px Georgia,serif;color:#111">Dear Mrs Patel,<br><br>Thank you for choosing us for the kitchen refit at Rowan Cottage. The quotation total is 4,850 pounds.<br><br>Yours sincerely,<br>Jackson</div><canvas id="c" width="1600" height="1200"></canvas></body>');
  const scan = await page.locator('#s').screenshot({ type: 'png' });
  const photo = Buffer.from((await page.evaluate(() => { const c = document.getElementById('c'); const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 1600, 1200); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, 1600, 1200); const d = x.getImageData(0, 0, 1600, 1200); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 60; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', 0.97); })).split(',')[1], 'base64');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]);
  p1.drawText('Kitchen refit: site photos', { x: 60, y: 760, size: 20, font });
  p1.drawImage(await doc.embedJpg(photo), { x: 60, y: 420, width: 400, height: 300 });
  const p2 = doc.addPage([595, 842]);
  p2.drawImage(await doc.embedPng(scan), { x: 0, y: 0, width: 595, height: 842 });
  const pdfPath = f('patel-scan.pdf');
  writeFileSync(pdfPath, await doc.save({ useObjectStreams: false }));

  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(pdfPath);
  await page.getByRole('dialog', { name: 'Local file reader' }).waitFor();
  await page.getByRole('button', { name: 'Organise pages…' }).click();
  const studio = page.getByRole('dialog', { name: 'Organise pages' });
  const status = studio.getByRole('status');

  // Searchable: only the scanned page is recognised; its text can then be found in the PDF.
  const [searchable] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), studio.getByRole('button', { name: 'Make searchable' }).click()]);
  await searchable.saveAs(f('searchable.pdf'));
  await status.filter({ hasText: 'Saved' }).waitFor({ timeout: 30000 });
  assert.match(await status.innerText(), /recognised on 1 scanned page; 1 page already had text/);
  const searchBytes = readFileSync(f('searchable.pdf'));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const read = await pdfjs.getDocument({ data: new Uint8Array(searchBytes) }).promise;
  assert.equal(read.numPages, 2);
  const pageText = async (n) => (await (await read.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ');
  assert.match(await pageText(1), /Kitchen refit: site photos/, 'the page that already had text is unchanged');
  const scanned = await pageText(2);
  assert.match(scanned, /Patel/, 'recognised name');
  assert.match(scanned, /Rowan\s+Cottage/, 'recognised address');
  assert.match(scanned, /4,850/, 'recognised figure');

  // Pictures: the photo and the scan come out as PNG files.
  const [pics] = await Promise.all([page.waitForEvent('download'), studio.getByRole('button', { name: 'Save pictures' }).click()]);
  await pics.saveAs(f('pictures.zip'));
  const zip = await JSZip.loadAsync(readFileSync(f('pictures.zip')));
  const names = Object.keys(zip.files).sort();
  assert.deepEqual(names, ['page-001-picture-1.png', 'page-002-picture-1.png']);
  const png = await zip.file('page-001-picture-1.png').async('nodebuffer');
  assert.equal(png.readUInt32BE(16), 1600, 'the photo keeps its full width');

  // Smaller: saved more compactly with the same pages.
  const [small] = await Promise.all([page.waitForEvent('download'), studio.getByRole('button', { name: 'Make smaller' }).click()]);
  await small.saveAs(f('smaller.pdf'));
  assert.match(await status.innerText(), /KB instead of .* KB\. 1 photo was saved at a slightly lower quality; text and drawings are unchanged\./);
  assert.equal((await PDFDocument.load(readFileSync(f('smaller.pdf')))).getPageCount(), 2);

  // A Windows program renamed to .pdf is not added.
  writeFileSync(f('invoice.pdf'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(4000)]));
  await studio.locator('input[type=file]').setInputFiles(f('invoice.pdf'));
  await status.filter({ hasText: 'was not added' }).waitFor();
  assert.match(await studio.locator('small').first().innerText(), /^2 pages/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent file safety: a program renamed .pptx and a damaged .pptx are refused with a reason, and nothing is created', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  const before = await page.locator('.kw-kp-home button[aria-label^="Open "]').count();
  writeFileSync(f('quarterly.pptx'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(4000)]));
  await page.getByLabel('Open a KaiPresent or PowerPoint file').setInputFiles(f('quarterly.pptx'));
  await page.getByText(/“quarterly\.pptx” was not opened\./).waitFor();
  assert.match(await page.getByText(/“quarterly\.pptx” was not opened\./).innerText(), /Windows program/);
  writeFileSync(f('broken.pptx'), Buffer.from('PK\u0003\u0004 this archive stops here'));
  await page.getByLabel('Open a KaiPresent or PowerPoint file').setInputFiles(f('broken.pptx'));
  await page.getByText(/“broken\.pptx” was not opened\./).waitFor();
  assert.equal(await page.locator('.kw-kp-home button[aria-label^="Open "]').count(), before, 'no presentation was created');
  assert.deepEqual(errors, []);
  await context.close();
});

test('PDF highlights and notes: selected text is highlighted, a note is placed, and both are saved as standard PDF annotations', async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p = doc.addPage([595, 842]);
  p.drawText('Payment is due within 30 days of the invoice date.', { x: 60, y: 700, size: 16, font });
  p.drawText('Late payments may incur interest.', { x: 60, y: 660, size: 16, font });
  const path = f('terms.pdf');
  writeFileSync(path, await doc.save());
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(path);
  const reader = page.getByRole('dialog', { name: 'Local file reader' });
  const line = reader.locator('.kw-pdf-text span', { hasText: 'Payment is due' }).first();
  await line.waitFor();
  // Select the first line with the mouse, as a person would.
  const box = await line.boundingBox();
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await reader.getByRole('button', { name: 'Highlight', exact: true }).click();
  assert.equal(await reader.locator('.kw-pdf-hl').count() > 0, true, 'the highlight shows on the page');
  await reader.getByRole('button', { name: 'Add note' }).click();
  const stage = await reader.locator('.kw-pdf-marks').boundingBox();
  await page.mouse.click(stage.x + 470, stage.y + 300);
  await reader.getByLabel('Note text').fill('Check with Zoë: 14 days for trade customers?');
  await reader.locator('.kw-pdf-note-form').getByRole('button', { name: 'Add note' }).click();
  assert.equal(await reader.locator('.kw-pdf-note').count(), 1);
  const [download] = await Promise.all([page.waitForEvent('download'), reader.getByRole('button', { name: 'Save with notes (2)' }).click()]);
  assert.equal(download.suggestedFilename(), 'terms (with notes).pdf');
  await download.saveAs(f('terms-notes.pdf'));
  await reader.getByText(/with 1 highlight and 1 note/).waitFor();
  // Read the saved copy with a different PDF reader (pdf.js in Node).
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const read = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(f('terms-notes.pdf'))) }).promise;
  const annots = await (await read.getPage(1)).getAnnotations();
  const hl = annots.find((a) => a.subtype === 'Highlight');
  const note = annots.find((a) => a.subtype === 'Text');
  assert.ok(hl, 'a Highlight annotation');
  assert.ok(hl.rect[1] < 705 && hl.rect[3] > 700 && hl.rect[0] < 70, `the highlight covers the first line, got ${hl.rect.map(Math.round)}`);
  assert.ok(hl.rect[2] > 300, 'the highlight spans the selected line');
  assert.ok(note, 'a Text (sticky note) annotation');
  assert.equal(note.contentsObj.str, 'Check with Zoë: 14 days for trade customers?');
  assert.equal((await (await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)) }).promise.then((d) => d.getPage(1))).getAnnotations()).length, 0, 'the original file is untouched');
  // Reopened, the saved copy draws the highlight itself (from the PDF, not from KaiWriter's memory).
  await reader.getByRole('button', { name: 'Close reader' }).click();
  const [again] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await again.setFiles(f('terms-notes.pdf'));
  await reader.locator('.kw-pdf-text span', { hasText: 'Payment is due' }).first().waitFor();
  await page.waitForTimeout(800);
  const yellow = await reader.locator('.kw-pdf-page canvas').evaluate((c) => {
    const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 200 && d[i + 2] < 120) n++;
    return n;
  });
  assert.ok(yellow > 500, `yellow highlight pixels drawn from the saved PDF: ${yellow}`);
  assert.equal(await reader.locator('.kw-pdf-hl').count(), 0, 'nothing left over from before');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiPresent arranging: distribute three shapes evenly, align them, group them, duplicate the slide, undo and redo, and it all survives reopening', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Create blank presentation' }).click();
  await page.waitForURL(/\/present\//);
  await page.getByRole('button', { name: 'Rectangle' }).first().waitFor();
  await page.locator('.kw-kp-stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  const status = page.locator('.kw-ds-status span').first();
  // Three rectangles, moved apart by uneven amounts.
  for (const [dx, dy] of [[-28, 0], [6, 8], [30, -6]]) {
    await page.getByRole('button', { name: 'Rectangle' }).first().click();
    for (let i = 0; i < Math.abs(dx); i++) await page.keyboard.press(dx < 0 ? 'Shift+ArrowLeft' : 'Shift+ArrowRight');
    for (let i = 0; i < Math.abs(dy); i++) await page.keyboard.press(dy < 0 ? 'Shift+ArrowUp' : 'Shift+ArrowDown');
  }
  await status.filter({ hasText: '3 objects' }).waitFor();
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('.kw-kp-stage [data-node]')]
    .filter((g) => !g.parentElement.closest('[data-node]'))
    .map((g) => { const r = g.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })
    .sort((a, b) => a.x - b.x));
  const before = await boxes();
  const gapsOf = (b) => [b[1].x - (b[0].x + b[0].w), b[2].x - (b[1].x + b[1].w)];
  assert.ok(Math.abs(gapsOf(before)[0] - gapsOf(before)[1]) > 20, `the gaps start uneven: ${gapsOf(before)}`);
  await page.keyboard.press('Control+a');
  await page.getByRole('button', { name: 'Distribute horizontally' }).click();
  const even = await boxes();
  assert.ok(Math.abs(gapsOf(even)[0] - gapsOf(even)[1]) < 1.5, `equal gaps after Distribute: ${gapsOf(even)}`);
  assert.ok(Math.abs(even[0].x - before[0].x) < 1 && Math.abs(even[2].x - before[2].x) < 1, 'the outer shapes stay put');
  await page.getByRole('button', { name: 'Align top' }).click();
  const aligned = await boxes();
  assert.ok(Math.max(...aligned.map((b) => b.y)) - Math.min(...aligned.map((b) => b.y)) < 1, 'all three tops line up');
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  const structure = () => page.evaluate(() => [...document.querySelectorAll('.kw-kp-stage [data-node]')].filter((g) => !g.parentElement.closest('[data-node]')).map((g) => g.querySelectorAll('[data-node]').length));
  assert.deepEqual(await structure(), [3], 'one group holding the three shapes');
  // Duplicate the slide, then undo and redo it.
  await page.locator('.kw-kp-pick').first().click();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  assert.equal(await page.locator('.kw-kp-item').count(), 2);
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.locator('.kw-kp-item').count(), 1);
  await page.getByRole('button', { name: 'Redo' }).click();
  assert.equal(await page.locator('.kw-kp-item').count(), 2);
  await page.locator('.kw-kp-save', { hasText: 'Saved on this device' }).waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.kw-kp-item').nth(1).waitFor();
  assert.equal(await page.locator('.kw-kp-item').count(), 2, 'both slides came back');
  await page.locator('.kw-kp-pick').nth(1).click();
  await status.filter({ hasText: /Slide 2 of 2/ }).waitFor();
  await page.waitForTimeout(300);
  assert.deepEqual(await structure(), [3], 'the duplicated slide kept the group of three shapes');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A WebP logo in document branding reaches Word as a picture Word can show, with the name beside it', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [];
  const { page: doc } = await openNewDocument(context, 'WebP logo letter');
  doc.on('pageerror', (e) => errors.push(e.message));
  await toEnd(doc); await doc.keyboard.type('Dear Ms Okafor, please find our quote attached.');
  // A real WebP made by the browser itself.
  const webp = await doc.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 60; const g = c.getContext('2d'); g.fillStyle = '#1d4ed8'; g.fillRect(0, 0, 240, 60); g.fillStyle = '#fff'; g.fillRect(10, 10, 40, 40); return c.toDataURL('image/webp'); });
  assert.match(webp, /^data:image\/webp;base64,/, 'this browser can make WebP');
  await doc.getByRole('button', { name: 'Layout', exact: true }).first().click();
  await doc.getByRole('button', { name: 'Document branding' }).click();
  const dialog = doc.getByRole('dialog', { name: 'Document branding' });
  await dialog.getByPlaceholder('Acme Corp').fill('Okafor Electrical');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'logo.webp', mimeType: 'image/webp', buffer: Buffer.from(webp.split(',')[1], 'base64') });
  await dialog.getByAltText('Logo preview').waitFor();
  assert.equal(await dialog.getByRole('checkbox', { name: /logo already shows the company name/ }).isChecked(), false);
  await dialog.getByRole('button', { name: 'Save branding' }).click();
  await doc.getByText('Okafor Electrical').first().waitFor();
  await waitSaved(doc);
  await doc.getByRole('button', { name: 'File', exact: true }).first().click();
  const download = doc.waitForEvent('download');
  await doc.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
  const zip = await JSZip.loadAsync(readFileSync(await (await download).path()));
  const media = Object.keys(zip.files).filter((n) => n.startsWith('word/media/') && !zip.files[n].dir);
  assert.equal(media.length, 1, `one logo picture: ${media}`);
  assert.match(media[0], /\.png$/, 'the WebP logo was converted to PNG for Word');
  const head = await zip.file(media[0]).async('uint8array');
  assert.deepEqual(Array.from(head.slice(0, 4)), [0x89, 0x50, 0x4e, 0x47], 'the picture really is a PNG');
  const headers = await Promise.all(Object.keys(zip.files).filter((n) => /^word\/header\d*\.xml$/.test(n)).map((n) => zip.file(n).async('string')));
  assert.ok(headers.some((h) => /<w:t[^>]*>[^<]*Okafor Electrical/.test(h)), 'the name is printed beside the logo');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Brand Studio to a letter: a logo and brand profile fill in a document’s branding, Word keeps the logo’s shape, and the backup brings the brand, logo and designs back on an empty device', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  // A logo of their own, saved to the logo archive.
  await page.getByRole('button', { name: 'Logo designer' }).click();
  const logo = page.locator('.kw-logo-studio');
  await logo.getByLabel('Brand name', { exact: true }).fill('Harbour Joinery');
  await logo.getByLabel('Tagline', { exact: true }).fill('Fitted kitchens since 1998');
  await page.getByRole('button', { name: 'Save design' }).click();
  // A brand profile using that logo and the company's real details.
  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  await page.getByLabel('Profile name').fill('Harbour Joinery');
  await page.getByLabel('Trading name').fill('Harbour Joinery Ltd');
  await page.getByLabel('Address').fill('4 Quay Street\nBristol BS1 4DB');
  await page.getByLabel('Phone').fill('0117 496 0123');
  await page.getByLabel('E-mail').fill('hello@harbourjoinery.example');
  await page.getByRole('tab', { name: 'Logos', exact: true }).or(page.getByRole('button', { name: 'Logos', exact: true })).first().click();
  await page.getByRole('button', { name: 'Use Logo Designer artwork' }).click();
  await page.getByText('Saved', { exact: false }).last().waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);

  // A letter takes the brand in one step.
  const { page: doc } = await openNewDocument(context, 'Brand letter');
  doc.on('pageerror', (e) => errors.push(e.message));
  await toEnd(doc); await doc.keyboard.type('Dear Mr Hughes, thank you for choosing us for your kitchen.');
  await doc.getByRole('button', { name: 'Layout', exact: true }).first().click();
  await doc.getByRole('button', { name: 'Document branding' }).click();
  const dialog = doc.getByRole('dialog', { name: 'Document branding' });
  await dialog.getByLabel('Use a brand profile').selectOption({ label: 'Harbour Joinery' });
  await dialog.getByText(/^Filled in from Harbour Joinery\./).waitFor({ timeout: 15000 });
  assert.equal(await dialog.getByPlaceholder('Acme Corp').inputValue(), 'Harbour Joinery Ltd');
  assert.equal(await dialog.getByPlaceholder(/Confidential/).inputValue(), '4 Quay Street, Bristol BS1 4DB · 0117 496 0123 · hello@harbourjoinery.example');
  assert.equal(await dialog.locator('input[type=color]').inputValue(), '#162c43', 'the profile’s primary colour');
  const preview = dialog.getByAltText('Logo preview');
  await preview.waitFor();
  const shape = await preview.evaluate((i) => i.naturalWidth / i.naturalHeight);
  assert.ok(shape > 3, `the wide logo, not a square: ${shape}`);
  // The wide logo spells the name, so it is not printed again beside it (the owner's duplicate-name report).
  assert.equal(await dialog.getByRole('checkbox', { name: /logo already shows the company name/ }).isChecked(), true);
  await dialog.getByRole('button', { name: 'Save branding' }).click();
  await doc.getByAltText('Harbour Joinery Ltd').first().waitFor();
  assert.equal(await doc.locator('[class*="brandCompany"]').count(), 0, 'the name is not printed beside a logo that shows it');
  await waitSaved(doc);

  // Word keeps the logo's own proportions in the header.
  await doc.getByRole('button', { name: 'File', exact: true }).first().click();
  const download = doc.waitForEvent('download');
  await doc.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
  const wordFile = readFileSync(await (await download).path());
  if (process.env.KW_E2E_SHOTS) writeFileSync(join(process.env.KW_E2E_SHOTS, 'brand-letter.docx'), wordFile);
  const zip = await JSZip.loadAsync(wordFile);
  const headers = await Promise.all(Object.keys(zip.files).filter((n) => /^word\/header\d*\.xml$/.test(n)).map((n) => zip.file(n).async('string')));
  const header = headers.find((h) => h.includes('Harbour Joinery Ltd'));
  assert.ok(header, 'the company name is in the Word header (as the logo’s description)');
  assert.ok(!/<w:t[^>]*>[^<]*Harbour Joinery Ltd/.test(header), 'the name is not printed again beside the logo in Word');
  const ext = header.match(/<wp:extent cx="(\d+)" cy="(\d+)"/);
  assert.ok(ext, 'the logo is in the Word header');
  const ratio = Number(ext[1]) / Number(ext[2]);
  assert.ok(Math.abs(ratio - shape) / shape < 0.05, `Word header logo keeps its shape: ${ratio.toFixed(2)} vs ${shape.toFixed(2)}`);

  // The backup carries the brand profile, the saved logo and the branded letter to an empty device.
  await page.bringToFront();
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup (unencrypted)' }).click()]);
  const path = f('brand-backup.json');
  await file.saveAs(path);
  const saved = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(saved.brand.profiles.length, 1);
  assert.equal(saved.assets.logoDraft?.name, 'Harbour Joinery', 'the logo design');
  assert.equal(saved.documents.find((d) => /Dear Mr Hughes/.test(d.content))?.branding?.companyName, 'Harbour Joinery Ltd', 'the letter keeps its branding');
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const target = await fresh.newPage();
  target.on('pageerror', (e) => errors.push(e.message));
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByTitle('Settings').first().click();
  await target.locator('input[type=file][accept=".json,.kwbackup"]').setInputFiles(path);
  await target.getByRole('status').filter({ hasText: 'Restored' }).first().waitFor({ timeout: 20000 });
  await target.keyboard.press('Escape');
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByRole('button', { name: 'Brand Studio' }).first().click();
  await target.getByRole('button', { name: /Harbour Joinery/ }).first().waitFor();
  assert.equal(await target.getByLabel('Trading name').inputValue().catch(async () => { await target.getByRole('button', { name: /Harbour Joinery/ }).first().click(); return target.getByLabel('Trading name').inputValue(); }), 'Harbour Joinery Ltd');
  await target.getByRole('button', { name: 'Logo designer' }).click();
  assert.equal(await target.locator('.kw-logo-studio').getByLabel('Brand name', { exact: true }).inputValue(), 'Harbour Joinery', 'the logo design came back');
  assert.deepEqual(errors, []);
  await fresh.close();
  await context.close();
});

test('KaiStudio vectors: two shapes united into one, then SVG and PDF exports that LibreOffice opens and draws as the same shape', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'KaiStudio', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle' }).first().click();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.getByRole('button', { name: 'Ellipse' }).first().click();
  await page.keyboard.press('Control+a');
  await page.locator('.kw-ds-status').filter({ hasText: '2 objects' }).first().waitFor();
  await page.getByRole('group', { name: 'Combine shapes' }).getByRole('button', { name: /Unite/ }).click();
  await page.locator('.kw-ds-status').filter({ hasText: '1 object' }).first().waitFor();
  const save = async (format) => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export design' });
    for (const [label, on] of [['PDF (vector)', format === 'pdf'], ['SVG (vector)', format === 'svg']]) await dialog.getByLabel(label, { exact: true }).setChecked(on);
    await dialog.getByLabel('Export').selectOption('selection');
    const [d] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Export', exact: true }).click()]);
    const to = f(`united.${format}`); await d.saveAs(to); return to;
  };
  const svgPath = await save('svg');
  const svg = readFileSync(svgPath, 'utf8');
  assert.match(svg, /^<\?xml|^<svg/, 'an SVG file');
  assert.equal((svg.match(/<path\b/g) ?? []).length, 1, 'one united path, not two shapes');
  assert.doesNotMatch(svg, /<rect\b|<ellipse\b|<script/i);
  const pdfPath = await save('pdf');
  assert.match(readFileSync(pdfPath).subarray(0, 5).toString(), /%PDF-/);
  // LibreOffice, a separate program, draws both files; the dark shape covers about the same share of each.
  const { execFileSync } = require('node:child_process');
  const coverage = (file) => {
    execFileSync('soffice', ['--headless', '--convert-to', 'png', '--outdir', dir, file], { stdio: 'ignore', timeout: 120000 });
    const out = execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("L");px=im.getdata();print(sum(1 for v in px if v<200)/len(px))', file.replace(/\.(svg|pdf)$/, '.png')]);
    return Number(String(out));
  };
  let hasOffice = true;
  try { execFileSync('soffice', ['--version'], { stdio: 'ignore' }); } catch { hasOffice = false; }
  if (hasOffice) {
    const a = coverage(svgPath), b = coverage(pdfPath);
    assert.ok(a > 0.05 && b > 0.05, `LibreOffice drew the shape (SVG ${a.toFixed(3)}, PDF ${b.toFixed(3)})`);
    assert.ok(Math.abs(a - b) / Math.max(a, b) < 0.15, `same shape in both files (SVG ${a.toFixed(3)}, PDF ${b.toFixed(3)})`);
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Quotation to proposal: a KaiInvoice quotation opens as a branded proposal with its exact figures, photographs, proofreading, PDF and Word files, a warning for unfilled parts, and a backup that brings it back', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const times = {}; let t0 = Date.now(); const lap = (step) => { times[step] = Date.now() - t0; t0 = Date.now(); };
  // DEMONSTRATION DATA: a made-up customer and prices, as KaiInvoice's "Send to KaiPresent" writes them.
  const quote = {
    format: 'kaihub-quote', version: 1, createdAt: 1, createdBy: 'KaiInvoice', kind: 'estimate', reference: 'DEMO-0042',
    date: '2027-01-04', validUntil: '2027-02-03', currency: 'GBP', title: 'Kitchen rewire and new lighting (demo)',
    description: 'Rewire the kitchen to current regulations.\nFit six LED downlights and under-cabinet lighting.', notes: '50% deposit to book, balance on completion.',
    company: { name: 'Demo Electrical Ltd', address: '1 Example Road\nBristol BS1 1AA', phone: '0117 000 0000', email: 'demo@example.com', website: '', vatNumber: 'GB000000000' },
    customer: { name: 'Mrs A. Example (demo)', address: '2 Sample Street\nBristol BS2 2BB', phone: '', email: '', website: '', vatNumber: '' },
    lines: [
      { description: 'Labour: rewire kitchen', detail: '2 electricians, 2 days', category: 'labour', quantity: 1, unitPence: 96000, amountPence: 96000 },
      { description: 'LED downlights', detail: 'IP65, 4000 K', category: 'parts', quantity: 6, unitPence: 1833, amountPence: 10998 },
    ],
    totals: { subtotalPence: 106998, vatRate: 20, vatPence: 21400, cisRate: null, cisPence: 0, totalPence: 128398, depositPence: 64199 },
  };
  const FIGURES = ['£960.00', '£18.33', '£109.98', '£1,069.98', '£214.00', '£1,283.98', '£641.99'];
  const quotePath = f('Estimate-DEMO-0042.kaiquote.json');
  writeFileSync(quotePath, JSON.stringify(quote));

  // The business's brand profile (made once, used on every document).
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  await page.getByLabel('Profile name').fill('Demo Electrical');
  await page.getByLabel('Trading name').fill('Demo Electrical Ltd');
  await page.getByLabel('Phone').fill('0117 000 0000');
  await page.waitForTimeout(800);
  lap('brand profile');

  // 1–2. The approved quotation opens from the dashboard as a proposal.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(quotePath);
  await page.waitForURL(/\/doc\//, { timeout: 30000 });
  await editor(page).getByText('Proposal: Kitchen rewire and new lighting (demo)').waitFor();
  const opened = await editor(page).innerText();
  for (const fig of FIGURES) assert.ok(opened.includes(fig), `the quotation's own figure ${fig}`);
  assert.match(opened, /VAT at 20%/);
  assert.match(opened, /These figures come exactly from estimate DEMO-0042 in KaiInvoice/);
  assert.equal(await editor(page).locator('table').count(), 1, 'one costs table');
  const costs = editor(page).locator('table');
  const tw = await costs.evaluate((t) => ({ table: t.getBoundingClientRect().width, amount: t.rows[1].cells[3].getBoundingClientRect().width }));
  assert.ok(tw.table > 450 && tw.amount > 90, `the costs table is page-wide and the amounts fit: ${JSON.stringify(tw)}`);
  if (process.env.KW_E2E_SHOTS) { await costs.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.KW_E2E_SHOTS, 'proposal-costs.png') }); }
  lap('open quotation');

  // 3. Branding from the profile.
  await page.getByRole('button', { name: 'Layout', exact: true }).first().click();
  await page.getByRole('button', { name: 'Document branding' }).click();
  const brand = page.getByRole('dialog', { name: 'Document branding' });
  await brand.getByLabel('Use a brand profile').selectOption({ label: 'Demo Electrical' });
  await brand.getByText(/^Filled in from Demo Electrical\./).waitFor({ timeout: 15000 });
  assert.equal(await brand.getByAltText('Logo preview').count(), 0, 'no made-up logo: this profile has none of its own');
  await brand.getByRole('button', { name: 'Save branding' }).click();
  lap('branding');

  // Send and export warns about the parts still in [brackets].
  await page.getByRole('button', { name: 'Send and export' }).click();
  const gaps = page.getByRole('alert', { name: 'Parts still to fill in' });
  await gaps.waitFor();
  assert.match(await gaps.innerText(), /3 parts in \[brackets\] still need your words/);
  assert.deepEqual(await gaps.locator('li').allInnerTexts(), ['[Add site photographs: Insert ▸ Pictures]', '[Add materials, finishes and measurements]', '[Explain how the customer accepts this proposal]']);
  await page.getByRole('button', { name: 'Close Send & Export' }).click();

  // 4–5. Photographs, specification and next steps replace the placeholders.
  const replace = async (placeholder, words) => {
    await editor(page).getByText(placeholder, { exact: true }).click();
    await page.keyboard.press('Home'); await page.keyboard.press('Shift+End');
    await page.keyboard.type(words);
  };
  await replace('[Add site photographs: Insert ▸ Pictures]', 'Photographs from the survey visit:');
  await page.keyboard.press('End'); await page.keyboard.press('Enter');
  await addPictures(page, ['photo1.jpg', 'photo2.jpg']);
  await waitForPictures(page, 2);
  await replace('[Add materials, finishes and measurements]', 'Cable: 2.5 mm² twin and earth. Consumer unit: 10-way RCBO board.');
  await replace('[Explain how the customer accepts this proposal]', 'Please sign and return this proposal to book the work; we look forward to your responce.');
  lap('photos and words');

  // 6. KaiProofread: the trade word "downlights" from the quotation is offered its word pack in one tap,
  // and the real misspelling in the new words is fixed. Nothing in the figures is marked.
  const marked = () => page.evaluate(() => [...(CSS.highlights.get('kw-live-error') ?? [])].map((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset)));
  const clickWord = async (word) => {
    const at = await page.evaluate((w) => { const t = document.createTreeWalker(document.querySelector('[contenteditable="true"]'), NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { const i = n.textContent.indexOf(w); if (i >= 0) { n.parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(n, i + 2); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } } return null; }, word);
    await page.mouse.click(at.x, at.y);
    return page.getByRole('dialog', { name: 'Spelling and grammar suggestion' });
  };
  await page.waitForFunction(() => [...(CSS.highlights.get('kw-live-error') ?? [])].some((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset) === 'responce'), null, { timeout: 20000 });
  assert.deepEqual((await marked()).sort(), ['downlights', 'responce'], 'only the trade word and the real misspelling are marked');
  await (await clickWord('downlights')).getByRole('button', { name: 'Add Building and electrical words' }).click();
  await page.waitForFunction(() => ![...(CSS.highlights.get('kw-live-error') ?? [])].some((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset) === 'downlights'), null, { timeout: 20000 });
  await (await clickWord('responce')).getByRole('button', { name: 'response', exact: true }).click();
  assert.match(await editor(page).innerText(), /we look forward to your response/);
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) === 0, null, { timeout: 20000 });
  await waitSaved(page);
  lap('proofread');

  // 8–9, 11. PDF and Word files prepared for e-mail, with no unfilled parts left.
  const centre = await prepareFiles(page, { pdf: true, docx: true });
  assert.equal(await page.getByRole('alert', { name: 'Parts still to fill in' }).count(), 0, 'no warning once everything is filled in');
  const out = await downloadAll(page, centre);
  const pdf = byExt(out, '.pdf'), docx = byExt(out, '.docx');
  assert.ok(pdf && docx, `both files: ${Object.keys(out)}`);
  const read = await pdfRead(pdf);
  const flat = read.text.replace(/\s+/g, ' ');
  for (const fig of FIGURES) assert.ok(flat.includes(fig), `PDF shows ${fig}`);
  assert.ok(flat.includes('Demo Electrical Ltd'), 'PDF carries the company name');
  assert.ok(!/\[[A-Z][^\]]{2,}\]/.test(flat), 'no [placeholders] in the PDF');
  assert.ok(pdfFacts(pdf).images >= 2, 'the photographs are in the PDF');
  const pages = read.text.split('\n');
  assert.match(pages[0], /^\s*Demo Electrical Ltd/, 'the branding heads the first page of the PDF');
  const costsPage = pages.find((p) => /\bCosts\b/.test(p));
  assert.match(costsPage, /Unit price/, 'the Costs heading stays on the page with its table');
  const word = await docxParts(docx);
  assert.equal(word.tables, 1); assert.ok(word.drawings >= 2, `photographs in Word: ${word.drawings}`);
  const wordText = word.xml.replace(/<[^>]+>/g, '');
  for (const fig of FIGURES) assert.ok(wordText.includes(fig), `Word shows ${fig}`);
  if (process.env.KW_E2E_SHOTS) { writeFileSync(join(process.env.KW_E2E_SHOTS, 'proposal.pdf'), pdf); writeFileSync(join(process.env.KW_E2E_SHOTS, 'proposal.docx'), docx); }
  await page.getByRole('button', { name: 'Close Send & Export' }).click();
  lap('PDF and Word');

  // 12–13. Backed up, then restored on an empty device: the proposal comes back with its figures, photographs and branding.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup (unencrypted)' }).click()]);
  const backupPath = f('proposal-backup.json');
  await file.saveAs(backupPath);
  if (process.env.KW_E2E_SHOTS) writeFileSync(join(process.env.KW_E2E_SHOTS, 'proposal-backup.json'), readFileSync(backupPath));
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const target = await fresh.newPage();
  target.on('pageerror', (e) => errors.push(e.message));
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByTitle('Settings').first().click();
  await target.locator('input[type=file][accept=".json,.kwbackup"]').setInputFiles(backupPath);
  await target.getByRole('status').filter({ hasText: 'Restored' }).first().waitFor({ timeout: 20000 });
  await target.keyboard.press('Escape');
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByText('Proposal – Kitchen rewire and new lighting (demo)').first().click();
  await target.waitForURL(/\/doc\//);
  await editor(target).getByText('we look forward to your response', { exact: false }).waitFor({ timeout: 20000 });
  const back = await editor(target).innerText();
  for (const fig of FIGURES) assert.ok(back.includes(fig), `restored ${fig}`);
  await waitForPictures(target, 2);
  assert.equal(await editor(target).locator('img').count(), 2, 'the photographs came back');
  await target.getByText('Demo Electrical Ltd').first().waitFor();
  lap('backup and restore');

  console.log('quotation-to-proposal step times (ms):', JSON.stringify(times));
  assert.deepEqual(errors, []);
  await fresh.close();
  await context.close();
});

test('A scanned survey becomes an editable technical report: the text is recognised, every measurement comes through exactly, nothing in it is marked as misspelt, and Word keeps it', async () => {
  const { PDFDocument } = require('pdf-lib');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  const LINES = ['Site survey: Flat 2, 14 Mill Lane', 'Kitchen 4.2 m by 3.1 m, ceiling height 2.4 m.', 'Cooker circuit 32 A radial in 6 mm cable.', 'Ring final 2.5 mm cable, 18 sockets.', 'Earth loop impedance 0.42 ohms.'];
  await page.setContent(`<body style="margin:0;background:#fff"><div id="s" style="width:1240px;height:1754px;padding:140px;box-sizing:border-box;font:46px Arial,sans-serif;line-height:1.6;color:#111">${LINES.join('<br>')}</div></body>`);
  const scan = await page.locator('#s').screenshot({ type: 'png' });
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]).drawImage(await doc.embedPng(scan), { x: 0, y: 0, width: 595, height: 842 });
  const pdfPath = f('mill-lane-survey.pdf');
  writeFileSync(pdfPath, await doc.save());

  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(pdfPath);
  const reader = page.getByRole('dialog', { name: 'Local file reader' });
  await reader.waitFor();
  await reader.getByRole('button', { name: 'Edit / OCR' }).click();
  await page.getByRole('button', { name: 'Extract editable text' }).click();
  const open = page.getByRole('button', { name: 'Open editable copy' });
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Open editable copy'); return b && !b.disabled; }, null, { timeout: 180000 });
  await open.click();
  await page.waitForURL(/\/doc\//, { timeout: 30000 });
  await editor(page).getByText('Mill Lane', { exact: false }).first().waitFor({ timeout: 30000 });
  const text = (await editor(page).innerText()).replace(/\s+/g, ' ');
  for (const m of ['4.2 m', '3.1 m', '2.4 m', '32 A', '6 mm', '2.5 mm', '18 sockets', '0.42 ohms']) assert.ok(text.includes(m), `the measurement ${m} came through exactly: ${text.slice(0, 300)}`);
  const ocrSeconds = (Date.now() - t0) / 1000;

  // KaiProofread leaves measurements and units alone.
  await page.waitForTimeout(4000);
  const flagged = await page.evaluate(() => [...(CSS.highlights.get('kw-live-error') ?? [])].map((r) => r.startContainer.textContent.slice(r.startOffset, r.endOffset)));
  assert.deepEqual(flagged.filter((w) => /\d|^(mm|m|A|ohms)$/.test(w)), [], `no measurement marked: ${flagged}`);

  // Word keeps every figure.
  await waitSaved(page);
  await page.getByRole('button', { name: 'File', exact: true }).first().click();
  const download = page.waitForEvent('download');
  await page.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
  const word = (await docxParts(readFileSync(await (await download).path()))).xml.replace(/<[^>]+>/g, '');
  for (const m of ['4.2 m', '32 A', '2.5 mm', '0.42 ohms']) assert.ok(word.includes(m), `Word keeps ${m}`);
  console.log(`scanned survey to editable report: ${ocrSeconds.toFixed(1)} s to recognise and open; flagged words: ${JSON.stringify(flagged)}`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('One company logo reused on three documents: each Word file carries the same logo, at its own shape', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // The business's own logo file: a wide PNG, 600 × 150.
  await page.setContent('<canvas id="c" width="600" height="150"></canvas>');
  const png = Buffer.from((await page.evaluate(() => { const c = document.getElementById('c'); const x = c.getContext('2d'); x.fillStyle = '#0b5'; x.fillRect(0, 0, 150, 150); x.fillStyle = '#123'; x.font = 'bold 90px Arial'; x.fillText('ACME', 170, 110); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  const logoPath = f('acme-logo.png'); writeFileSync(logoPath, png);

  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  await page.getByLabel('Profile name').fill('Acme Electrical');
  await page.getByLabel('Trading name').fill('Acme Electrical Ltd');
  await page.getByRole('tab', { name: 'Logos', exact: true }).or(page.getByRole('button', { name: 'Logos', exact: true })).first().click();
  await page.locator('.kw-brand-logo-table input[type=file]').first().setInputFiles(logoPath);
  await page.locator('.kw-brand-logo-table img').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);

  const logos = [];
  for (const name of ['Letter', 'Quotation cover', 'Report']) {
    const { page: doc } = await openNewDocument(context, name);
    doc.on('pageerror', (e) => errors.push(e.message));
    await toEnd(doc); await doc.keyboard.type(`${name} for Mr Hughes.`);
    await doc.getByRole('button', { name: 'Layout', exact: true }).first().click();
    await doc.getByRole('button', { name: 'Document branding' }).click();
    const dialog = doc.getByRole('dialog', { name: 'Document branding' });
    await dialog.getByLabel('Use a brand profile').selectOption({ label: 'Acme Electrical' });
    await dialog.getByText(/^Filled in from Acme Electrical\./).waitFor({ timeout: 15000 });
    await dialog.getByAltText('Logo preview').waitFor();
    await dialog.getByRole('button', { name: 'Save branding' }).click();
    await waitSaved(doc);
    await doc.getByRole('button', { name: 'File', exact: true }).first().click();
    const download = doc.waitForEvent('download');
    await doc.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
    const zip = await JSZip.loadAsync(readFileSync(await (await download).path()));
    const headers = await Promise.all(Object.keys(zip.files).filter((n) => /^word\/header\d*\.xml$/.test(n)).map((n) => zip.file(n).async('string')));
    const header = headers.find((h) => h.includes('Acme Electrical Ltd'));
    assert.ok(header, `${name}: the company name is in the Word header`);
    const ext = header.match(/<wp:extent cx="(\d+)" cy="(\d+)"/);
    assert.ok(ext, `${name}: the logo is in the Word header`);
    const media = Object.keys(zip.files).filter((n) => n.startsWith('word/media/') && !zip.files[n].dir);
    const bytes = await Promise.all(media.map((n) => zip.file(n).async('nodebuffer')));
    logos.push({ ratio: Number(ext[1]) / Number(ext[2]), sizes: bytes.map((b) => b.length).sort() });
    await doc.close();
  }
  for (const l of logos) assert.ok(Math.abs(l.ratio - 4) / 4 < 0.08, `logo keeps its 4:1 shape: ${l.ratio.toFixed(2)}`);
  assert.deepEqual(logos[1].sizes, logos[0].sizes); assert.deepEqual(logos[2].sizes, logos[0].sizes);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Documents made in Microsoft Word open through Open with all their words, and save back to Word without losing any', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const wordsOf = (xml) => new Set(xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:(?:tab|br|cr)\b[^>]*\/>|<\/w:p>/g, ' ')
    .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").toLowerCase().split(/[\s\u00a0]+/).filter((w) => /\p{L}/u.test(w)));
  const report = [];
  for (const name of ['IllustrativeCases.docx', 'footnotes.docx', 'TestTableCellAlign.docx']) {
    const file = join(process.cwd(), 'src/lib/__tests__/fixtures/docx/genuine-word', name);
    const original = wordsOf(await (await JSZip.loadAsync(readFileSync(file))).file('word/document.xml').async('string'));
    const t0 = Date.now();
    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
    await chooser.setFiles(file);
    await page.waitForURL(/\/doc\//, { timeout: 60000 });
    await editor(page).waitFor();
    await page.waitForTimeout(1500);
    const seconds = (Date.now() - t0) / 1000;
    const shownText = (await editor(page).innerText()).toLowerCase();
    const shown = new Set(shownText.split(/[\s\u00a0]+/).filter((w) => /\p{L}/u.test(w)));
    const missingOpen = [...original].filter((w) => !shown.has(w) && !shownText.includes(w));
    await page.getByRole('button', { name: 'File', exact: true }).first().click();
    const download = page.waitForEvent('download');
    await page.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
    const saved = wordsOf((await docxParts(readFileSync(await (await download).path()))).xml);
    const missingSaved = [...original].filter((w) => !saved.has(w));
    report.push({ name, words: original.size, seconds, missingOpen: missingOpen.length, missingSaved: missingSaved.length });
    assert.ok(missingOpen.length / original.size < 0.01, `${name}: words lost on opening: ${missingOpen.slice(0, 12)}`);
    assert.ok(missingSaved.length / original.size < 0.01, `${name}: words lost saving back to Word: ${missingSaved.slice(0, 12)}`);
  }
  console.log('Word files through Open and back:', JSON.stringify(report));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Untrusted content is made safe: a pasted page and an opened HTML file with scripts, event handlers, javascript: links, frames and outside pictures run nothing and contact nobody', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const outside = []; context.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !/^(data|blob):/.test(u)) outside.push(u); });
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss(); });
  const hostile = `<h1>Quote for Alex Example</h1><p>Kitchen <b>refit</b> £4,200.</p>
    <script>window.__pwned='script'</script><img src="https://tracker.invalid/pixel.png" onerror="window.__pwned='onerror'">
    <p><a href="javascript:window.__pwned='link'">Click me</a> and <a href="https://example.com/terms">terms</a></p>
    <iframe src="https://evil.invalid/"></iframe><svg onload="window.__pwned='svg'"><circle r="5"/></svg>
    <p style="background:url(https://tracker.invalid/bg.png)" onmouseover="window.__pwned='hover'">End of quote.</p>`;
  const checkEditor = async (label) => {
    const ed = editor(page);
    await ed.hover();
    await page.waitForTimeout(800);
    const state = await page.evaluate(() => {
      const root = document.querySelector('[contenteditable="true"]');
      return {
        pwned: window.__pwned ?? null,
        scripts: root.querySelectorAll('script, iframe, object, embed').length,
        handlers: [...root.querySelectorAll('*')].filter((el) => [...el.attributes].some((a) => /^on/i.test(a.name))).length,
        jsLinks: [...root.querySelectorAll('a')].filter((a) => /^\s*javascript:/i.test(a.getAttribute('href') ?? '')).length,
        outsideImages: [...root.querySelectorAll('img')].filter((i) => /^https?:/i.test(i.getAttribute('src') ?? '') && !i.src.startsWith(location.origin)).length,
        text: root.innerText,
      };
    });
    assert.equal(state.pwned, null, `${label}: no script ran`);
    assert.deepEqual([state.scripts, state.handlers, state.jsLinks, state.outsideImages], [0, 0, 0, 0], `${label}: nothing dangerous kept`);
    assert.match(state.text, /Quote for Alex Example/); assert.match(state.text, /£4,200/); assert.match(state.text, /End of quote\./);
  };
  // 1. Pasted from a web page.
  await page.goto(`${BASE}/doc/e2e-p11-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await editor(page).click();
  await page.evaluate((html) => {
    const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'Quote');
    document.querySelector('[contenteditable="true"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, hostile);
  await checkEditor('paste');
  // 2. Opened as a file.
  const file = join(mkdtempSync(join(tmpdir(), 'kw-hostile-')), 'quote.html');
  writeFileSync(file, `<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://evil.invalid/"><link rel="stylesheet" href="https://tracker.invalid/a.css"></head><body>${hostile}</body></html>`);
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(file);
  await page.waitForURL(/\/doc\//, { timeout: 60000 });
  await editor(page).waitFor();
  await checkEditor('open');
  assert.ok(page.url().startsWith(BASE), 'the page did not navigate away');
  assert.deepEqual(dialogs, []);
  assert.deepEqual(outside, [], 'nothing outside KaiWriter was contacted');
  await context.close();
});

test('Review without a server (collaboration stages 1 and 2): comment and track changes, send as Word, and the reviewer’s copy opens with the comment and the changes', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const outside = []; context.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !/^(data|blob):/.test(u)) outside.push(u); });
  await page.goto(`${BASE}/doc/e2e-p11-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  const ed = editor(page);
  await ed.click();
  await page.keyboard.type('The kitchen refit starts on Monday and takes ten days.');
  await waitSaved(page);
  // Stage 1: a comment on "ten days" …
  await page.evaluate(() => {
    const root = document.querySelector('[contenteditable="true"]');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = walker.nextNode())) { const i = n.textContent.indexOf('ten days'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 8); const s = getSelection(); s.removeAllRanges(); s.addRange(r); break; } }
  });
  await page.getByRole('button', { name: 'Review', exact: true }).first().click();
  await page.getByRole('button', { name: 'New Comment', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'New comment' });
  await box.getByLabel('Comment').fill('Please confirm with Alex Example (example data).');
  await box.getByRole('button', { name: 'Post' }).click();
  await page.getByRole('article').filter({ hasText: 'Please confirm with Alex Example' }).first().waitFor();
  // … and a tracked change.
  await page.getByRole('button', { name: /^Track Changes/ }).click();
  await ed.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Materials are included.');
  await ed.locator('ins').filter({ hasText: 'Materials are included.' }).first().waitFor();
  await waitSaved(page);
  // Stage 2: send it as a Word file.
  await page.getByRole('button', { name: 'File', exact: true }).first().click();
  const download = page.waitForEvent('download');
  await page.locator('[aria-label="File actions"]').getByRole('button', { name: 'Export Word (.docx)…', exact: true }).click();
  const path = await (await download).path();
  const zip = await JSZip.loadAsync(readFileSync(path));
  const xml = await zip.file('word/document.xml').async('string');
  const comments = await zip.file('word/comments.xml')?.async('string');
  assert.match(xml, /<w:commentRangeStart\b/, 'the Word file marks where the comment is');
  assert.match(comments ?? '', /Please confirm with Alex Example/, 'the comment is in the Word file');
  assert.match(xml.replace(/<[^>]+>/g, (t) => (t.startsWith('<w:ins') || t.startsWith('</w:ins') ? t : '')), /<w:ins\b[^>]*>[^<]*Materials are included\./, 'the addition is a Word tracked change');
  // The reviewer opens the Word file: the comment and the change are still there.
  const copy = join(mkdtempSync(join(tmpdir(), 'kw-review-')), 'Kitchen refit - for review.docx');
  writeFileSync(copy, readFileSync(path));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(copy);
  await page.waitForURL(/\/doc\//, { timeout: 60000 });
  await editor(page).waitFor();
  // The comment shows beside the page straight away, as in Word (it used to need an edit first).
  await page.locator('[role="complementary"][aria-label="Comments"]').getByRole('article').filter({ hasText: 'Please confirm with Alex Example' }).first().waitFor({ timeout: 15000 });
  // A tracked change in a Word file opens as a Word change, listed under Review ▸ Word changes.
  await editor(page).locator('.kw-revision-insert').filter({ hasText: 'Materials are included.' }).first().waitFor();
  await page.getByRole('button', { name: 'Review', exact: true }).first().click();
  await page.getByRole('button', { name: 'Word changes (1)' }).click();
  await page.getByRole('button', { name: 'Accept all', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[contenteditable="true"] .kw-revision-insert'));
  assert.match(await editor(page).innerText(), /takes ten days\. Materials are included\./);
  assert.deepEqual(outside, [], 'all of this happened without a server');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy project: a ten-slide presentation is planned, made, brought to ten slides, rehearsed and saved as PowerPoint with ten slides', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // The project page lists its guides and what it is checked by.
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Projects' }).click();
  await page.getByRole('button', { name: /^Build a ten-slide presentation/ }).click();
  await page.getByRole('heading', { name: 'Build a ten-slide presentation' }).waitFor();
  assert.ok(await page.getByRole('region', { name: 'Guides to follow' }).getByRole('button').count() >= 4);
  // The job itself, as the project describes it: plan with the Storyboard, make the slides, bring them to ten.
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByLabel('Kind of presentation').selectOption('customer-pitch');
  await page.getByLabel('Subject or title').fill('New kitchen for Alex Example (example data)');
  await page.getByRole('button', { name: 'Build the storyboard' }).click();
  await page.getByRole('list', { name: 'Storyboard' }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-pick').nth(1).waitFor();
  const count = () => page.locator('.kw-kp-pick').count();
  while ((await count()) < 10) { const n = await count(); await page.getByRole('button', { name: '+ New slide' }).click(); await page.locator('.kw-kp-pick').nth(n).waitFor(); }
  while ((await count()) > 10) { const n = await count(); await page.locator('.kw-kp-pick').last().click(); await page.getByTitle('Delete the selected slides (Delete)').click(); await page.waitForFunction((m) => document.querySelectorAll('.kw-kp-pick').length < m, n); }
  assert.equal(await count(), 10);
  // Rehearse: the timing report has a row for every slide.
  await page.getByRole('button', { name: 'Rehearse', exact: true }).click();
  const rehearse = page.getByRole('dialog', { name: 'Rehearse' });
  await rehearse.getByRole('button', { name: '5 minutes', exact: true }).click();
  assert.match(await rehearse.getByRole('region', { name: 'Timing' }).innerText(), /for 10 slides/);
  await rehearse.getByRole('button', { name: 'Close' }).click();
  // Saved as PowerPoint: the file has ten slides.
  await page.getByRole('button', { name: 'Export / share' }).click();
  await page.getByRole('radio', { name: /^PowerPoint/ }).first().check();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save file' }).click()]);
  const zip = await JSZip.loadAsync(readFileSync(await download.path()));
  assert.equal(Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length, 10, 'the PowerPoint file has ten slides');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy problem report: a guide makes a report with its version, the step and what happened, saved on this device and sent nowhere', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const outside = []; context.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.goto(`${BASE}/app?view=academy&lesson=pdf-smaller`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Make a PDF smaller and save its pictures' }).waitFor();
  await page.getByRole('button', { name: 'Report a problem with this guide' }).click();
  const form = page.getByRole('region', { name: 'Report a problem' });
  await form.getByLabel('Which step?').selectOption({ index: 2 });
  await form.getByLabel('What happened?').fill('Nothing downloaded.');
  const [download] = await Promise.all([page.waitForEvent('download'), form.getByRole('button', { name: 'Save the report' }).click()]);
  const text = readFileSync(await download.path(), 'utf8');
  assert.match(text, /Guide: Make a PDF smaller and save its pictures \(pdf-smaller, guide version 1/);
  assert.match(text, /KaiWriter version: /);
  assert.match(text, /Step: 2\. Select Make smaller/);
  assert.match(text, /What happened: Nothing downloaded\./);
  assert.equal(download.suggestedFilename(), 'KaiAcademy problem - pdf-smaller.txt');
  await form.getByRole('status').filter({ hasText: 'Saved the report' }).waitFor();
  assert.deepEqual(outside, [], 'nothing was sent anywhere');
  await context.close();
});

test('KaiWriter accessibility: no serious or critical axe-core problems on the main screens, in light and dark, and windows close with Escape and give focus back', async () => {
  const axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  const found = [];
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme });
    const page = await context.newPage();
    const scan = async (where) => {
      await page.waitForTimeout(500);
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0].target.join(' ')}`));
      for (const x of v) found.push(`${colorScheme} ${where}: ${x}`);
    };
    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' }); await scan('home');
    await page.getByRole('button', { name: 'New', exact: true }).first().click(); await scan('new');
    await page.goto(`${BASE}/doc/e2e-a11y-${colorScheme}-${Date.now()}`, { waitUntil: 'networkidle' });
    await editor(page).waitFor(); await page.keyboard.type('Ths is a tset.'); await scan('editor');
    for (const tab of ['Insert', 'Design', 'Review']) { await page.getByRole('button', { name: tab, exact: true }).first().click(); await scan(`${tab} ribbon`); }
    for (const name of ['Settings', 'Account']) {
      await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
      const opener = page.getByTitle(name).first();
      await opener.focus(); await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name });
      await dialog.waitFor();
      assert.ok(await dialog.evaluate((d) => d.contains(document.activeElement)), `${name}: focus moves into the window`);
      await scan(name);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('title') ?? document.activeElement?.getAttribute('aria-label')), name, `${name}: focus returns to its button`);
    }
    await context.close();
  }
  assert.deepEqual(found, []);
});

test('Reduced motion: with the device set to reduce motion, animations and transitions are off', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const longest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((el) => { const s = getComputedStyle(el); return Math.max(...s.transitionDuration.split(',').map(parseFloat), ...s.animationDuration.split(',').map(parseFloat)); })));
  assert.ok(longest < 0.01, `longest transition or animation ${longest}s`);
  await context.close();
});

test('Calendar: the import help says where the file comes from in Google, Apple and Outlook, and Google\'s .zip export imports without unzipping', async () => {
  const JSZip = require('jszip');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app?view=calendar`, { waitUntil: 'networkidle' });
  await page.getByText('Where do I get the file? (Google, Apple, Outlook)').click();
  for (const h of ['Google Calendar (on a computer)', 'Apple Calendar (Mac)', 'Outlook', 'Sending KaiWriter events to another calendar']) await page.getByRole('heading', { name: h, exact: true }).waitFor();
  await page.getByText('A .zip file downloads.').waitFor();
  const y = new Date().getFullYear(), m = String(new Date().getMonth() + 1).padStart(2, '0');
  const cal = (uid, title, d) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `UID:${uid}`, `DTSTART;VALUE=DATE:${y}${m}${d}`, `SUMMARY:${title}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const zip = new JSZip();
  zip.file('someone@gmail.com.ical/Work.ics', cal('w1@google.com', 'Boiler service', '11'));
  zip.file('someone@gmail.com.ical/Family.ics', cal('f1@google.com', 'School play', '12'));
  await page.getByLabel('Import a calendar file (.ics or Google .zip)').setInputFiles({ name: 'calendar-export.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) });
  const dialog = page.getByRole('dialog', { name: 'Import calendar' });
  await dialog.getByRole('button', { name: 'Import 2 events' }).click();
  await page.getByText('Imported 2 new events from calendar-export.zip.').waitFor();
  for (const t of ['Boiler service', 'School play']) assert.equal(await page.locator('[class*="eventChip"]').filter({ hasText: t }).count(), 1);
  await context.close();
});

test('KaiAcademy 2.0 foundation: bookmark a guide, see it in My learning with real history, set how you like to learn, and read course details and guide status', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'KaiAcademy' }).click();
  // A fresh workspace shows no made-up progress: no bookmarks, nothing completed, an empty history.
  await page.getByRole('region', { name: 'Learning centres' }).waitFor();
  assert.equal(await page.getByRole('region', { name: 'Bookmarked guides' }).count(), 0);
  await page.getByText(/^0 of \d+ guides finished on this device\.$/).waitFor();
  for (const c of ['Start here', 'Professional productivity centre', 'Creative learning centre', 'AI and language intelligence centre']) await page.getByRole('region', { name: 'Learning centres' }).getByText(c, { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'My learning' }).click();
  await page.getByRole('region', { name: 'Completed courses' }).getByText('None yet.', { exact: false }).waitFor();
  await page.getByRole('region', { name: 'Learning history' }).getByText('Nothing yet.').waitFor();
  // Hands-on first: the exercise comes before the steps in a guide.
  await page.getByRole('tab', { name: 'Learn', exact: true }).click();
  await page.getByLabel('Show first').selectOption('practice');
  await page.getByLabel('Search KaiAcademy').fill('insert table');
  await page.getByRole('region', { name: 'Search results' }).getByRole('button').first().click();
  await page.getByRole('heading', { name: 'Insert a table and give it a style' }).waitFor();
  const order = await page.locator('article.kw-ac-lesson > section').evaluateAll((s) => s.map((x) => x.getAttribute('aria-label')));
  assert.ok(order.indexOf('Try it') < order.indexOf('Steps'), order.join(','));
  await page.locator('.kw-ac-lesson-tools .kw-ac-status').getByText('Verified').waitFor();
  await page.getByRole('button', { name: '☆ Bookmark' }).click();
  await page.getByRole('button', { name: '★ Bookmarked' }).waitFor();
  await page.getByRole('button', { name: /Mark as finished/ }).click();
  // Survives a reload: the bookmark, the history and the preference.
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'KaiAcademy' }).click();
  await page.getByRole('region', { name: 'Bookmarked guides' }).getByRole('button', { name: /Insert a table and give it a style/ }).waitFor();
  await page.getByRole('region', { name: 'Continue learning' }).getByRole('button', { name: /^Next: / }).waitFor();
  await page.getByRole('region', { name: 'Recommended for you' }).getByText(/Suggested after “Insert a table and give it a style”, which you finished\.|Next in Tables, charts and data, a course you started\./).first().waitFor();
  assert.equal(await page.getByLabel('Show first').inputValue(), 'practice');
  await page.getByRole('tab', { name: 'My learning' }).click();
  const hist = page.getByRole('region', { name: 'Learning history' });
  await hist.getByText('Finished', { exact: false }).first().waitFor();
  await hist.getByText('Opened', { exact: false }).first().waitFor();
  await page.getByRole('region', { name: 'Finished guides' }).getByRole('button', { name: 'Insert a table and give it a style' }).waitFor();
  await page.getByRole('button', { name: 'Clear learning history' }).click();
  await hist.getByText('Nothing yet.').waitFor();
  await page.getByRole('region', { name: 'Finished guides' }).getByRole('button', { name: 'Insert a table and give it a style' }).waitFor();
  // Course details are worked out from the guides.
  await page.getByRole('tab', { name: 'All courses' }).click();
  const tables = page.getByRole('tabpanel', { name: 'All courses' }).locator('li.kw-ac-card', { hasText: 'Tables, charts and data' });
  await tables.getByText('About this course').click();
  await tables.getByText(/About \d+ minutes in all/).waitFor();
  await tables.getByText(/Finish all \d+ guides/).waitFor();
  // Guide status in Feature health.
  await page.getByRole('tab', { name: 'Feature health' }).click();
  await page.getByRole('region', { name: 'Guide status' }).getByText(/^\d+$/).first().waitFor();
  const verified = await page.getByRole('region', { name: 'Guide status' }).locator('li', { hasText: 'verified' }).innerText();
  assert.match(verified, /^\d+\s+verified$/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy guided tutorial: the table tutorial highlights the real buttons, recognises each action in the practice document, pauses and resumes, and leaves the user’s own document alone', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const { page: own, id: ownId } = await openNewDocument(context, 'tour-own');
  await editor(own).type('My own quotation. A tutorial must not touch it.');
  await waitSaved(own);
  const ownText = await editor(own).innerText();
  await own.close();
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Guided tutorials' }).getByRole('group', { name: /Insert, change, delete and restore a table/ }).getByRole('button', { name: 'Start' }).click();
  await page.waitForURL(/\/doc\/practice-tut-table-/);
  const step = (title) => page.getByRole('heading', { name: title, exact: true }).waitFor();
  await step('Open the Insert tab');
  // The highlight sits on the real Insert tab and does not catch clicks.
  const spot = await page.locator('.kw-tour-spot').boundingBox();
  const tab = await page.locator('button[data-kw-tab="Insert"]').boundingBox();
  assert.ok(Math.abs(spot.x + 6 - tab.x) < 2 && Math.abs(spot.y + 6 - tab.y) < 2, 'spotlight is on the Insert tab');
  assert.equal(await page.locator('.kw-tour-spot').evaluate((e) => getComputedStyle(e).pointerEvents), 'none');
  await page.getByRole('button', { name: 'Explain this tool' }).click();
  await page.getByText(/Insert tab: Things you can add/).waitFor();
  await page.locator('button[data-kw-tab="Insert"]').click();
  await step('Open Table');
  // Pause, reload, and resume where it was.
  await page.getByRole('button', { name: 'Pause tutorial' }).click();
  await page.getByRole('region', { name: 'Guided tutorial paused' }).getByText(/step 2 of 8/).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Resume tutorial' }).click();
  await step('Open Table');
  await page.locator('[data-kw-target="editor.insert.table"]').click();
  await step('Choose 3 columns and 4 rows');
  // A different size is not accepted as the step.
  await page.getByRole('button', { name: '2 by 2 table' }).click();
  await page.waitForTimeout(1200);
  await step('Choose 3 columns and 4 rows');
  await page.keyboard.press('Control+z');
  await page.locator('[data-kw-target="editor.insert.table"]').click();
  await page.getByRole('button', { name: '3 by 4 table' }).click();
  await step('Open Table Layout');
  await page.locator('button[data-kw-tab="Table Layout"]').click();
  await step('Add a row');
  await page.locator('[data-kw-target="editor.table.insertRowBelow"]').click();
  await step('Open Delete');
  await page.locator('[data-kw-target="editor.table.delete"]').click();
  await step('Delete the table');
  await page.locator('[data-kw-target="editor.table.deleteTable"]').click();
  await step('Bring it back with Undo');
  assert.equal(await editor(page).locator('table').count(), 0);
  await page.keyboard.press('Control+z');
  const done = page.getByRole('dialog', { name: 'Guided tutorial finished' });
  await done.getByText('8 of 8 steps carried out in KaiWriter.', { exact: false }).waitFor();
  assert.equal(await editor(page).locator('table tr').count(), 5);
  await done.getByRole('button', { name: 'Back to the guide' }).click();
  await page.getByRole('heading', { name: 'Insert a table and give it a style' }).waitFor();
  await page.getByText(/✓ Completed .*: all 8 steps carried out\./).waitFor();
  // The user's own document is unchanged.
  const check = await context.newPage();
  await check.goto(`${BASE}/doc/${ownId}`, { waitUntil: 'networkidle' });
  await editor(check).waitFor();
  assert.equal(await editor(check).innerText(), ownText);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy guided tutorial: spelling is fixed through the real suggestion card and F7 opens Spelling & Grammar; a skipped step is not counted as done', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Guided tutorials' }).getByRole('group', { name: /Fix a spelling mistake/ }).getByRole('button', { name: 'Start' }).click();
  await page.waitForURL(/\/doc\/practice-tut-proofread-/);
  await page.getByRole('heading', { name: 'Click the underlined word' }).waitFor();
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0, null, { timeout: 15_000 });
  const at = await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[data-lexical-editor]'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.textContent.indexOf('recieve'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 2); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + 1, y: b.y + b.height / 2 }; } } return null; });
  await page.mouse.click(at.x, at.y);
  await page.getByRole('heading', { name: 'Accept the correction' }).waitFor();
  await page.getByRole('dialog', { name: 'Spelling and grammar suggestion' }).getByRole('button', { name: 'receive', exact: true }).click();
  await page.getByRole('heading', { name: 'Open the Review tab' }).waitFor();
  assert.match(await editor(page).innerText(), /We will receive the materials/);
  await page.getByRole('button', { name: 'Skip step' }).click();
  await page.getByRole('heading', { name: 'Check the whole document' }).waitFor();
  await editor(page).locator('p').first().click();
  await page.keyboard.press('F7');
  const done = page.getByRole('dialog', { name: 'Guided tutorial finished' });
  await done.getByText('3 of 4 steps carried out in KaiWriter, 1 skipped.', { exact: false }).waitFor();
  assert.equal(await page.locator('[data-kw-target="proofread.pane"]').count(), 1);
  await done.getByRole('button', { name: 'Close' }).click();
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: /Fix a spelling mistake/ }).getByText('Last run: 3 of 4 steps carried out, 1 skipped.').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy guided tutorial: the backup tutorial goes from Settings to a verified protected backup file', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  const card = page.getByRole('group', { name: /Make a protected backup/ });
  await card.getByText(/saves a real backup file/).waitFor();
  await card.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('heading', { name: 'Open Settings' }).waitFor();
  await page.locator('[data-kw-target="dashboard.settings"]').click();
  await page.getByRole('heading', { name: 'Choose Export protected backup' }).waitFor();
  await page.locator('[data-kw-target="backup.workspace.export"]').click();
  await page.getByRole('heading', { name: 'Set a password and save' }).waitFor();
  // The instructions stay above the backup window.
  const z = await page.locator('.kw-tour-card').evaluate((e) => document.elementFromPoint(e.getBoundingClientRect().left + 20, e.getBoundingClientRect().top + 20)?.closest('.kw-tour-card') === e);
  assert.ok(z, 'tutorial card is on top');
  await page.getByLabel('Backup password', { exact: true }).fill('example practice password 2026');
  await page.getByLabel('Confirm backup password').fill('example practice password 2026');
  await page.getByLabel(/I understand this password cannot be recovered/).check();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download encrypted copy' }).click()]);
  assert.match(download.suggestedFilename(), /\.kwbackup$/);
  await page.getByRole('dialog', { name: 'Guided tutorial finished' }).getByText('3 of 3 steps carried out in KaiWriter.', { exact: false }).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy guided tutorial: when a needed control cannot be found, it says so, points at nothing unrelated, and notes it in Feature health', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: /Insert, change, delete and restore a table/ }).getByRole('button', { name: 'Start' }).click();
  await page.waitForURL(/\/doc\/practice-tut-table-/);
  // Jump to "Open Table Layout" with no table in the document: the table tabs do not exist.
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: 'Skip step' }).click(); }
  await page.getByRole('heading', { name: 'Open Table Layout', exact: true }).waitFor();
  await page.getByText(/KaiWriter cannot find Table Layout tab on this screen\..*noted in KaiAcademy ▸ Feature health/).waitFor({ timeout: 10_000 });
  assert.equal(await page.locator('.kw-tour-spot').count(), 0, 'no highlight on an unrelated control');
  await page.getByRole('button', { name: 'Exit tutorial' }).click();
  assert.equal(await page.locator('.kw-tour-card').count(), 0);
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Feature health' }).click();
  await page.getByRole('region', { name: 'Tutorial problems' }).getByText(/step “layout-tab”: Table Layout tab was not found on this screen\./).waitFor();
  await context.close();
});

test('KaiHelp: F1 on a tool shows its help, Pick a tool explains a button without using it, and Guide me starts the real tutorial', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const { page } = await openNewDocument(context, 'kaihelp');
  page.on('pageerror', (e) => errors.push(e.message));
  await page.locator('button[data-kw-tab="Insert"]').click();
  await page.locator('[data-kw-target="editor.insert.table"]').hover();
  await editor(page).focus();
  await page.keyboard.press('F1');
  const help = page.getByRole('dialog', { name: 'KaiHelp' });
  await help.getByRole('heading', { name: 'Insert a table', exact: true }).waitFor();
  for (const h of ['What it does', 'When to use it', 'How to use it', 'Settings and options', 'Common mistakes', 'Related guides', 'Interactive tutorial']) await help.getByRole('heading', { name: h, exact: true }).waitFor();
  // Pick a tool: clicking Convert shows its help, and does not open Convert.
  await help.getByRole('button', { name: 'Pick a tool' }).click();
  await page.getByRole('status').filter({ hasText: 'Click any button or tool' }).waitFor();
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  await help.getByRole('heading', { name: 'Convert to another format' }).waitFor();
  assert.equal(await page.getByRole('dialog', { name: /Convert document|Convert to/ }).count(), 0, 'Convert did not open');
  // A ribbon tab lists the tools on it.
  await help.getByRole('button', { name: 'Pick a tool' }).click();
  await page.locator('button[data-kw-tab="Review"]').click();
  await help.getByRole('heading', { name: 'Review tab' }).waitFor();
  await help.getByRole('button', { name: 'Spelling and grammar' }).click();
  await help.getByRole('heading', { name: 'Spelling and grammar' }).waitFor();
  await help.getByText('F7: Spelling & Grammar').waitFor();
  // Back to the table help, then Guide me.
  await help.getByLabel('Search help').fill('insert a table');
  await help.locator('.kw-help-results button').filter({ hasText: 'Tool' }).filter({ hasText: 'Insert a table' }).click();
  await help.getByRole('button', { name: /Guide me: Insert, change, delete and restore a table/ }).click();
  await page.waitForURL(/\/doc\/practice-tut-table-/);
  await page.getByRole('heading', { name: 'Open the Insert tab' }).waitFor();
  await page.getByRole('button', { name: 'Exit tutorial' }).click();
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiHelp: Why? on a suggestion explains the engine’s rule, and help search answers everyday questions offline', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page } = await openNewDocument(context, 'kaihelp-why');
  await editor(page).type('He are late. We will collect the matierals tomorrow.');
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0 && (CSS.highlights.get('kw-live-style')?.size ?? 0) > 0, null, { timeout: 15_000 });
  const clickWord = async (word) => {
    const at = await page.evaluate((w) => { const t = document.createTreeWalker(document.querySelector('[data-lexical-editor]'), NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { const i = n.textContent.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 1); r.setEnd(n, i + 2); const b = r.getBoundingClientRect(); return { x: b.x + 1, y: b.y + b.height / 2 }; } } return null; }, word);
    await page.mouse.click(at.x, at.y);
  };
  const card = page.getByRole('dialog', { name: 'Spelling and grammar suggestion' });
  await clickWord('are late');
  await card.getByRole('button', { name: 'Why?' }).click();
  await card.getByLabel('Why this is flagged').getByText('Subject and verb agreement').waitFor();
  await card.getByLabel('Why this is flagged').getByText(/A correction/).waitFor();
  await card.getByRole('button', { name: 'More help' }).click();
  const help = page.getByRole('dialog', { name: 'KaiHelp' });
  await help.getByRole('heading', { name: 'Why is this flagged? Subject and verb agreement' }).waitFor();
  await help.getByText(/KaiWriter flagged “He are”/).waitFor();
  await help.getByRole('heading', { name: 'Suggested', exact: true }).waitFor();
  // Everyday questions, with no network.
  await context.setOffline(true);
  await help.getByLabel('Search help').fill('How do I attach my document to an email?');
  await help.locator('.kw-help-results button').filter({ hasText: 'Attach my document to an email' }).click();
  await help.getByRole('heading', { name: 'Attach my document to an email' }).waitFor();
  await help.getByText(/Prepare files/).waitFor();
  await help.getByLabel('Search help').fill('Why is sweetener not appearing in my vocabulary suggestions?');
  await help.locator('.kw-help-results li').first().getByText('A word I use is not suggested, or is underlined as a mistake').waitFor();
  await context.setOffline(false);
  await help.getByRole('button', { name: 'Close help' }).click();
  // The guide link opens KaiAcademy on the language lesson.
  await clickWord('matierals');
  await card.getByRole('button', { name: 'Why?' }).click();
  await card.getByRole('button', { name: 'More help' }).click();
  await help.getByRole('button', { name: /Learn this in KaiAcademy: Check spelling and grammar/ }).click();
  await page.waitForURL(/view=academy&lesson=pr-spelling/);
  await page.getByRole('heading', { name: 'Check spelling and grammar' }).waitFor();
  await context.close();
});

test('KaiHelp: on the dashboard, F1 over KaiPresent gives KaiPresent help, and the KaiAcademy search opens answers', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.locator('[data-kw-help="kaipresent"]').hover();
  await page.keyboard.press('F1');
  const help = page.getByRole('dialog', { name: 'KaiHelp' });
  await help.getByRole('heading', { name: 'KaiPresent presentations' }).waitFor();
  await help.getByText(/PowerPoint \(\.pptx\), PDF slides/).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await help.count(), 0);
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('searchbox').first().fill('How do I restore my documents?');
  await page.getByRole('button', { name: /Answer.*Restore my documents/ }).click();
  await help.getByRole('heading', { name: 'Restore my documents' }).waitFor();
  await context.close();
});

test('KaiAcademy guided tutorial: the gradient tutorial goes from the dashboard to a radial gradient fading to transparent in a new KaiStudio design, and other designs are kept', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  const card = page.getByRole('group', { name: /Fill a shape with a gradient/ });
  await card.getByText(/new KaiStudio design to practise in/).waitFor();
  await card.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('heading', { name: 'Open Brand Studio' }).waitFor();
  await page.locator('[data-kw-target="dashboard.brandStudio"]').click();
  await page.getByRole('heading', { name: 'Open KaiStudio' }).waitFor();
  await page.locator('[data-kw-target="studio.open"]').click();
  await page.getByRole('heading', { name: 'Start a practice design' }).waitFor();
  const nd = page.locator('[data-kw-target="studio.newDesign"]');
  await nd.selectOption(await nd.evaluate((s) => [...s.options].find((o) => o.value && !/^(demo|cal):/.test(o.value)).value));
  await page.getByRole('heading', { name: 'Draw a rectangle' }).waitFor();
  // The tutorial is not finished by clicking the tool: it waits for a real rectangle.
  await page.locator('[data-kw-target="studio.tool.rect"]').click();
  await page.waitForTimeout(1200);
  await page.getByRole('heading', { name: 'Draw a rectangle' }).waitFor();
  const art = await page.getByLabel('Design canvas', { exact: true }).first().boundingBox();
  await page.mouse.move(art.x + art.width / 2 - 100, art.y + art.height / 2 - 70);
  await page.mouse.down();
  await page.mouse.move(art.x + art.width / 2 + 100, art.y + art.height / 2 + 70, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('heading', { name: 'Choose a linear gradient' }).waitFor();
  await page.locator('[data-kw-target="studio.fill.linear"]').click();
  await page.getByRole('heading', { name: 'Add a colour stop' }).waitFor();
  assert.equal(await page.locator('[data-kw-target="studio.fill.stop"]').count(), 2);
  const bar = await page.locator('[data-kw-target="studio.fill.stops"]').boundingBox();
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.getByRole('heading', { name: 'Fade one end to transparent' }).waitFor();
  assert.equal(await page.locator('[data-kw-target="studio.fill.stop"]').count(), 3);
  await page.locator('[data-kw-target="studio.fill.stopOpacity"]').fill('0');
  await page.getByRole('heading', { name: 'Try a radial gradient' }).waitFor();
  await page.locator('[data-kw-target="studio.fill.radial"]').click();
  await page.getByRole('dialog', { name: 'Guided tutorial finished' }).getByText('8 of 8 steps carried out in KaiWriter.', { exact: false }).waitFor({ timeout: 30_000 });
  // The rectangle really has a radial gradient with a transparent stop.
  const fill = await page.locator('[aria-label="Design canvas"] radialGradient stop').evaluateAll((s) => s.map((x) => x.getAttribute('stop-opacity') ?? x.style.stopOpacity ?? ''));
  assert.ok(fill.length >= 3, `three stops on the canvas (${fill})`);
  assert.ok(fill.some((o) => Number(o) === 0), `one stop is transparent (${fill})`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy creative export guide: a KaiStudio PNG with Transparent background ticked really is transparent outside the artwork, and is opaque without it', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'KaiStudio', exact: true }).click();
  const nd = page.getByLabel('New design', { exact: true });
  await nd.selectOption(await nd.evaluate((s) => [...s.options].find((o) => o.value && !/^(demo|cal):/.test(o.value)).value));
  await page.getByRole('radio', { name: 'Ellipse', exact: true }).click();
  const art = await page.getByLabel('Design canvas', { exact: true }).first().boundingBox();
  await page.mouse.move(art.x + art.width / 2 - 60, art.y + art.height / 2 - 60);
  await page.mouse.down();
  await page.mouse.move(art.x + art.width / 2 + 60, art.y + art.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  const corner = async (transparent) => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export design' });
    for (const [label, on] of [['PDF (vector)', false], ['SVG (vector)', false], ['PNG', true]]) await dialog.getByLabel(label, { exact: true }).setChecked(on);
    await dialog.getByLabel('Transparent background', { exact: true }).setChecked(transparent);
    const [d] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Export', exact: true }).click()]);
    const to = f(`transparent-${transparent}.png`); await d.saveAs(to);
    const { execFileSync } = require('node:child_process');
    // The top-left pixel is outside the ellipse: its alpha is 0 only when the background was left out.
    return Number(String(execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGBA");print(im.getpixel((2,2))[3])', to])));
  };
  assert.equal(await corner(true), 0, 'transparent corner');
  assert.equal(await corner(false), 255, 'opaque corner without Transparent background');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy learning paths: a path is started, its final project fails with reasons, is corrected, passes, and is in the printable summary', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const remote = []; page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) remote.push(r.url()); });
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Learning paths' }).click();
  // All seven paths, each with honest progress.
  for (const t of ['Beginner', 'Professional business', 'Creative designer', 'Presentation designer', 'Advanced writing and language', 'AI productivity', 'Privacy and data protection'])
    await page.getByRole('button', { name: `${t} path` }).waitFor();
  await page.getByRole('button', { name: 'AI productivity path' }).click();
  await page.getByRole('region', { name: 'Not covered yet' }).waitFor();
  await page.getByRole('button', { name: '← All learning paths' }).click();
  await page.getByRole('button', { name: 'Advanced writing and language path' }).click();
  await page.getByRole('button', { name: 'Start this path' }).click();
  await page.getByText(/^Started \d\d\/\d\d\/\d{4}/).waitFor();
  // The final project opens a practice report with the planted mistakes.
  await page.getByRole('button', { name: 'Start the project' }).click();
  await page.waitForURL(/\/doc\/practice-path-writing-/);
  const ed = page.locator('[contenteditable="true"]').first();
  await ed.waitFor();
  await page.waitForTimeout(1200);
  assert.match(await ed.innerText(), /Their is a mistake in this sentense/);
  const projectUrl = page.url();
  // Checking it before correcting: each mistake is named, with what to change and why.
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  // A started path is recommended on the Learn tab.
  await page.getByRole('region', { name: 'From your learning paths' }).waitFor();
  await page.getByRole('tab', { name: 'Learning paths' }).click();
  await page.getByRole('button', { name: 'Advanced writing and language path' }).click();
  await page.getByRole('button', { name: 'Check my work' }).click();
  const results = page.getByRole('region', { name: 'Check results' });
  await results.getByText('1 of 9 checks passed.').waitFor();
  assert.match(await results.innerText(), /“recieve” is still there[\s\S]*Change it to “receive”/);
  assert.ok(await results.getByRole('button', { name: /^Guide: / }).count() > 0, 'a failed check links to its guide');
  // Correct the report in the editor.
  await page.goto(projectUrl, { waitUntil: 'networkidle' });
  await ed.waitFor();
  await page.waitForTimeout(800);
  await ed.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  for (const line of ['Practice report (example data)', 'There is a mistake in this sentence, and we will receive the parts on Monday.', 'We have checked the measurements twice.', 'The new lighting is complementary to the kitchen design, and the team made fewer mistakes this week.', 'Sam Sample, Sample Ltd']) {
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  }
  await page.waitForTimeout(2500);
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Learning paths' }).click();
  await page.getByRole('button', { name: 'Advanced writing and language path' }).click();
  await page.getByRole('button', { name: 'Check my work' }).click();
  await results.getByText('All 9 checks passed.').waitFor();
  await page.getByText(/2 checks so far · best 9 of 9/).waitFor();
  // My learning lists the path and the last check; the summary says what it is and is not.
  await page.getByRole('button', { name: '← All learning paths' }).click();
  await page.getByRole('tab', { name: 'My learning' }).click();
  assert.match(await page.getByRole('region', { name: 'My learning paths' }).innerText(), /Advanced writing and language · last project check 9 of 9/);
  await page.evaluate(() => { window.__printed = ''; const open = window.open; window.open = (u, ...r) => { fetch(u).then((x) => x.text()).then((t) => { window.__printed = t; }); return open.call(window, 'about:blank', ...r); }; });
  await page.getByRole('button', { name: 'Print completion summary' }).click();
  await page.waitForFunction(() => window.__printed.length > 0);
  const printed = await page.evaluate(() => window.__printed);
  assert.match(printed, /not an accredited professional qualification/);
  assert.match(printed, /Advanced writing and language: 0 of 5 guides, final project passed/);
  assert.deepEqual(remote, [], 'nothing is sent anywhere');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy Ask Kai: answers from KaiAcademy offline, from Help too; the optional AI tutor sends only what it shows, after a tick, and its reply is checked', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const { page } = await openNewDocument(context, 'asks-kai');
  page.on('pageerror', (e) => errors.push(e.message));
  await editor(page).focus();
  await page.keyboard.type('Confidential customer letter for Mrs Example.');
  await page.waitForTimeout(1200);
  // From Help in a document: ask Kai about what was searched.
  await page.keyboard.press('F1');
  const help = page.getByRole('dialog', { name: 'KaiHelp' });
  await help.getByLabel('Search help').fill('delete a table');
  await help.getByRole('button', { name: 'Ask Kai about “delete a table”' }).click();
  await page.waitForURL(/view=academy&ask=delete/);
  const fromAcademy = page.getByRole('region', { name: 'From KaiAcademy' });
  await fromAcademy.waitFor();
  assert.ok(await fromAcademy.locator('ol li').count() > 0, 'the answer has the guide’s steps');
  await fromAcademy.getByRole('button', { name: /^Guide me: / }).waitFor();
  // Offline, with the AI tutor off: nothing is offered to be sent.
  await context.setOffline(true);
  await page.getByRole('note', { name: 'Online processing' }).getByText('On this device only: nothing is sent anywhere.').waitFor();
  await page.getByLabel('Tutor mode').selectOption({ label: 'Creative coach' });
  await page.getByLabel('Your question').fill('how do I make a gold gradient');
  await page.getByRole('button', { name: 'Ask Kai', exact: true }).click();
  await fromAcademy.getByRole('button', { name: 'Guide me: Fill a shape with a gradient that fades to transparent' }).waitFor();
  await fromAcademy.getByRole('button', { name: 'Gradients, colour stops and transparency' }).waitFor();
  assert.equal(await page.getByText('Ask an AI service as well').count(), 0, 'no AI offer while the AI tutor is off');
  // Unclear questions are answered honestly.
  await page.getByLabel('Your question').fill('zxqv wibble frobnicate');
  await page.getByRole('button', { name: 'Ask Kai', exact: true }).click();
  await fromAcademy.getByText(/KaiAcademy has no guide that clearly answers this/).waitFor();
  // Writing coach explains a sentence with KaiProofread on this device.
  await page.getByLabel('Tutor mode').selectOption({ label: 'Writing coach' });
  await page.getByLabel('Sentence to explain').fill('We has checked the the measurements.');
  await page.getByRole('button', { name: 'Explain', exact: true }).click();
  await page.getByRole('region', { name: 'Explain my writing' }).getByRole('button', { name: /^Guide: / }).first().waitFor();
  await context.setOffline(false);
  // Turn the AI tutor on: still nothing is sent until a key, a tick and a press.
  const sentBodies = [];
  await context.route('https://api.anthropic.com/**', async (route) => {
    sentBodies.push(route.request().postData() ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      id: 'msg_test', type: 'message', role: 'assistant', model: 'test', stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'text', text: JSON.stringify({ answer: 'Select the shape, then choose Linear under Fill paint and add a light gold and a dark gold stop.', steps: ['Draw a shape', 'Choose Linear', 'Add colour stops'], lessons: ['ks-gradients', 'not-a-guide'], tutorial: 'tut-gradient', uncertain: false }) }],
    }) });
  });
  await page.getByLabel('Tutor mode').selectOption({ label: 'Creative coach' });
  await page.getByLabel('Your question').fill('how do I make a gold gradient');
  await page.getByRole('button', { name: 'Ask Kai', exact: true }).click();
  await page.getByLabel('Use the AI tutor as well (optional)').check();
  assert.equal(await page.getByText('Ask an AI service as well').count(), 0, 'KaiAcademy only is still on');
  await page.getByLabel('KaiAcademy only: never offer to send a question').uncheck();
  await page.getByRole('note', { name: 'Online processing' }).getByText(/AI tutor on/).waitFor();
  await page.getByText('Ask an AI service as well').click();
  await page.getByLabel('Anthropic API key').fill(`sk-ant-test-${'x'.repeat(40)}`);
  await page.getByRole('button', { name: 'Add key' }).click();
  assert.match(await page.getByLabel('What will be sent').innerText(), /Question: how do I make a gold gradient/);
  await page.getByText('See everything that will be sent').click();
  const everything = await page.getByLabel('Everything that will be sent').innerText();
  assert.match(everything, /\[guide ks-gradients\]/);
  assert.doesNotMatch(everything, /Learning context/, 'learning context only when ticked');
  assert.equal(sentBodies.length, 0, 'nothing sent before the tick and the press');
  await page.getByLabel(/^Allow sending the lines above to Anthropic/).check();
  await page.getByRole('button', { name: 'Ask Claude' }).click();
  const fromAi = page.getByRole('region', { name: 'From the AI service (check it against the guides)' });
  await fromAi.waitFor();
  await fromAi.getByRole('alert').filter({ hasText: 'The AI named guides that do not exist; they were left out.' }).waitFor();
  await fromAi.getByRole('button', { name: 'Guide me: Fill a shape with a gradient that fades to transparent' }).waitFor();
  assert.equal(sentBodies.length, 1);
  assert.match(sentBodies[0], /how do I make a gold gradient/);
  assert.match(sentBodies[0], /guide ks-gradients/);
  assert.doesNotMatch(sentBodies[0], /Confidential customer letter|Mrs Example/, 'the document is never sent');
  // History can be deleted.
  await page.getByText(/^Conversation \(\d+\)$/).click();
  await page.getByRole('button', { name: 'Delete conversation' }).click();
  await page.getByRole('button', { name: 'Delete conversation' }).isDisabled();
  assert.equal(await page.getByText(/^Conversation \(\d+\)$/).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

const TUTORIAL_TITLES = ['Insert, change, delete and restore a table', 'Fix a spelling mistake', 'Make a protected backup of your workspace', 'Fill a shape with a gradient that fades to transparent'];
async function startTutorialByTitle(page, title) {
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Guided tutorials' }).getByRole('group', { name: title }).getByRole('button', { name: 'Start' }).click();
  await page.locator('.kw-tour-card').waitFor();
}

test('KaiAcademy QA: every published tutorial finds a real control for its first step on desktop, tablet and phone, and the card never covers it', async () => {
  const { devices } = require('playwright');
  const failures = [];
  for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['tablet', devices['iPad (gen 7)']], ['phone', devices['iPhone 13']]]) {
    for (const title of TUTORIAL_TITLES) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await startTutorialByTitle(page, title);
      await page.waitForTimeout(4500); // longer than the 4 s after which a missing control is reported
      const r = await page.evaluate(() => {
        const card = document.querySelector('.kw-tour-card').getBoundingClientRect();
        const spot = document.querySelector('.kw-tour-spot')?.getBoundingClientRect();
        const cx = spot ? spot.x + spot.width / 2 : 0, cy = spot ? spot.y + spot.height / 2 : 0;
        return {
          spot: !!spot, covered: !!spot && cx >= card.left && cx <= card.right && cy >= card.top && cy <= card.bottom,
          cardOnScreen: card.left >= 0 && card.right <= innerWidth + 1 && card.top >= 0 && card.bottom <= innerHeight + 1,
          overflowX: document.documentElement.scrollWidth > innerWidth + 1,
          missing: /cannot find/.test(document.querySelector('.kw-tour-card [role=status]')?.textContent ?? ''),
        };
      });
      if (!r.spot || r.covered || !r.cardOnScreen || r.overflowX || r.missing || errors.length) failures.push(`${name} · ${title}: ${JSON.stringify(r)} ${errors.join(' ')}`);
      await context.close();
    }
  }
  assert.deepEqual(failures, []);
});

test('KaiAcademy QA: on a phone, the table tutorial leads through More ▾ to the Insert tab', async () => {
  const { devices } = require('playwright');
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await context.newPage();
  await startTutorialByTitle(page, TUTORIAL_TITLES[0]);
  await page.getByRole('heading', { name: 'Open the Insert tab', exact: true }).waitFor();
  await page.getByText('First select More ▾.').waitFor();
  await page.locator('[data-kw-target="editor.tab.more"]').click();
  await page.getByRole('menuitem', { name: 'Insert' }).click();
  await page.getByRole('heading', { name: 'Open Table', exact: true }).waitFor();
  await context.close();
});

test('KaiAcademy QA: tutorials work from the keyboard and announce each step to screen readers', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await startTutorialByTitle(page, TUTORIAL_TITLES[0]);
  const announce = page.getByTestId('tour-announce');
  await announce.getByText(/^Guided tutorial, step 1 of 8: Open the Insert tab\./).waitFor();
  assert.equal(await announce.getAttribute('aria-live'), 'polite');
  // Wait for the practice document to finish opening (it takes the focus when it does).
  await page.locator('[contenteditable="true"]').first().waitFor();
  await page.waitForTimeout(1200);
  // Alt+Shift+G moves into the guide card and back.
  await page.keyboard.press('Alt+Shift+G');
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.kw-tour-card')), 'focus is in the guide card');
  await page.keyboard.press('Alt+Shift+G');
  assert.ok(await page.evaluate(() => !document.activeElement?.closest('.kw-tour-card')), 'focus is back in KaiWriter');
  // Step 1 with the keyboard only, as the card says: Alt+Shift+R to the ribbon, Tab until Insert, then Enter.
  await page.locator('[contenteditable="true"]').first().focus();
  await page.keyboard.press('Alt+Shift+R');
  assert.ok(await page.evaluate(() => document.activeElement?.hasAttribute('data-kw-tab')), 'Alt+Shift+R moves to the ribbon tabs');
  for (let i = 0; i < 20; i++) {
    if (await page.evaluate(() => document.activeElement?.getAttribute('data-kw-tab') === 'Insert')) break;
    await page.keyboard.press('Tab');
  }
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-kw-tab')), 'Insert', 'Insert can be reached with Tab');
  await page.keyboard.press('Enter');
  await announce.getByText(/^Guided tutorial, step 2 of 8: Open Table\./).waitFor();
  // The card's own buttons work from the keyboard: Pause, then Resume.
  await page.keyboard.press('Alt+Shift+G');
  for (let i = 0; i < 12 && (await page.evaluate(() => document.activeElement?.textContent)) !== 'Pause tutorial'; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await announce.getByText('Tutorial paused at step 2 of 8.').waitFor();
  await context.close();
});

test('KaiAcademy QA: no serious accessibility problems (axe, WCAG 2 AA) in KaiAcademy, Ask Kai, paths, guides and the tutorial card, in light and dark', async () => {
  const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const found = [];
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript((t) => { try { localStorage.setItem('kaiwriter-theme', t); } catch { /* blocked */ } }, theme);
    const scan = async (where) => {
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} ×${x.nodes.length} ${x.nodes[0].target.join(' ')}`));
      for (const x of v) found.push(`${theme} · ${where}: ${x}`);
    };
    await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
    await scan('Learn');
    for (const tab of ['Ask Kai', 'Learning paths', 'All courses', 'Projects', 'My learning', 'Keyboard shortcuts', 'Feature health']) { await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(300); await scan(tab); }
    await page.getByRole('tab', { name: 'Learning paths' }).click();
    await page.getByRole('button', { name: 'Beginner path' }).click();
    await scan('Beginner path');
    for (const l of ['qg-insert-table', 'ks-gradients', 'pr-spelling']) { await page.goto(`${BASE}/app?view=academy&lesson=${l}`, { waitUntil: 'networkidle' }); await scan(l); }
    await page.goto(`${BASE}/app?view=academy&ask=delete%20a%20table`, { waitUntil: 'networkidle' });
    await scan('Ask Kai answer');
    await startTutorialByTitle(page, TUTORIAL_TITLES[0]);
    await scan('tutorial card');
    await context.close();
  }
  assert.deepEqual(found, []);
});

test('KaiAcademy QA: after one visit, KaiAcademy works with no internet connection, even after a reload', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  const sw = await page.evaluate(async () => { if (!('serviceWorker' in navigator)) return false; await navigator.serviceWorker.ready; return true; });
  assert.ok(sw, 'the offline service worker is installed');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // Let the worker finish caching the app files.
  await page.waitForTimeout(3000);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Learning paths' }).click();
  await page.getByRole('button', { name: 'Beginner path' }).waitFor();
  await page.getByRole('tab', { name: 'Ask Kai' }).click();
  await page.getByLabel('Your question').fill('delete a table');
  await page.getByRole('button', { name: 'Ask Kai', exact: true }).click();
  await page.getByRole('region', { name: 'From KaiAcademy' }).locator('ol li').first().waitFor();
  await page.goto(`${BASE}/app?view=academy&lesson=qg-insert-table`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Insert a table and give it a style' }).waitFor();
  await context.close();
});

test('Logo designer: insert your own image, drag it into place and resize it; business cards: choose where the accent stripe goes', async () => {
  const zlib = require('node:zlib');
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(64, 0); ihdr.writeUInt32BE(64, 4); ihdr[8] = 8; ihdr[9] = 6;
  const rows = Buffer.concat(Array.from({ length: 64 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(256, 0xc8)])));
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Logo designer' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Insert image or logo…' }).click()]);
  await chooser.setFiles({ name: 'my-logo.png', mimeType: 'image/png', buffer: png });
  await page.getByText('Image added. Drag it to move it').waitFor();
  const img = page.locator('.kw-logo-art [data-kw-logo-image]');
  const a = await img.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 100, a.y + a.height / 2 + 40, { steps: 5 }); await page.mouse.up();
  const b = await img.boundingBox();
  assert.ok(Math.abs(b.x - a.x - 100) < 3 && Math.abs(b.y - a.y - 40) < 3, `image follows the mouse ${JSON.stringify([a, b])}`);
  await page.getByLabel(/Image size/).fill('150');
  const c = await img.boundingBox();
  assert.ok(Math.abs(c.width / b.width - 1.5) < 0.02, 'Image size resizes it');
  await page.getByRole('button', { name: 'Reset image position' }).click();
  assert.ok(Math.abs((await img.boundingBox()).width - a.width) < 2);
  await page.getByRole('button', { name: 'Remove image' }).click();
  assert.equal(await img.count(), 0);
  await page.getByRole('button', { name: 'Business cards' }).click();
  assert.equal(await page.locator('.kw-card-preview [data-kw-stripe]').getAttribute('data-kw-stripe'), 'top');
  await page.getByText('Guides are never printed.').waitFor();
  await page.getByLabel('Accent stripe on the front').selectOption('none');
  assert.equal(await page.locator('.kw-card-preview [data-kw-stripe]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Business card: a mistyped web address is pointed out and fixed with one click', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Business cards' }).click();
  const website = page.getByLabel('Website', { exact: true });
  await website.fill('http//:www.jlinteriorsandelectrical.co.uk');
  const note = page.locator('#kw-card-web-fix');
  await note.waitFor();
  assert.match(await note.innerText(), /should read http:\/\/www\.jlinteriorsandelectrical\.co\.uk/);
  await note.getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await website.inputValue(), 'http://www.jlinteriorsandelectrical.co.uk');
  assert.equal(await note.count(), 0);
  await website.fill('www.jlinteriorsandelectrical.co.uk');
  assert.equal(await note.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Business card: a mistyped e-mail address is pointed out and fixed with one click', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Business cards' }).click();
  const email = page.getByLabel('Email', { exact: true });
  await email.fill('jo@hotmial,co.uk');
  const note = page.locator('#kw-card-email-fix');
  await note.waitFor();
  assert.match(await note.innerText(), /Did you mean jo@hotmail\.co\.uk\?/);
  await note.getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await email.inputValue(), 'jo@hotmail.co.uk');
  assert.equal(await note.count(), 0);
  await email.fill('info@jlinteriorsandelectrical.co.uk');
  assert.equal(await note.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Business card: a UK phone number with a digit missing is pointed out', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Business cards' }).click();
  const phone = page.getByLabel('Phone', { exact: true });
  await phone.fill('07700 90012');
  const note = page.locator('#kw-card-phone-check');
  await note.waitFor();
  assert.match(await note.innerText(), /11 digits.*This one has 10/);
  assert.equal(await phone.getAttribute('aria-describedby'), 'kw-card-phone-check');
  await phone.fill('07700 900123');
  assert.equal(await note.count(), 0);
  await phone.fill('+44 (0)20 7946 0958');
  assert.equal(await note.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Brand profile: company details point out a mistyped web address, e-mail, phone, VAT and company number', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  const notes = page.locator('.kw-brand-check');
  await page.getByLabel('Website', { exact: true }).fill('http//:www.jlinteriorsandelectrical.co.uk');
  await page.getByLabel('E-mail', { exact: true }).fill('info@gmial.com');
  await page.getByLabel('Phone', { exact: true }).fill('07700 90012');
  await page.getByLabel('VAT / tax number', { exact: true }).fill('GB 123 4567 8');
  await page.getByLabel('Company registration number', { exact: true }).fill('1234567');
  await notes.nth(4).waitFor();
  assert.equal(await notes.count(), 5);
  // The field's name stays just its label; the note is linked as its description.
  const website = page.getByLabel('Website', { exact: true });
  assert.ok(await website.getAttribute('aria-describedby'));
  for (const name of ['Website', 'E-mail', 'Company registration number']) {
    const box = page.getByLabel(name, { exact: true });
    await page.locator(`#${(await box.getAttribute('aria-describedby')).replace(/:/g, '\\:')}`).getByRole('button', { name: 'Fix it' }).click();
  }
  assert.equal(await website.inputValue(), 'http://www.jlinteriorsandelectrical.co.uk');
  assert.equal(await page.getByLabel('E-mail', { exact: true }).inputValue(), 'info@gmail.com');
  assert.equal(await page.getByLabel('Company registration number', { exact: true }).inputValue(), '01234567');
  assert.equal(await notes.count(), 2); // phone and VAT: only the owner knows the right digits
  await page.getByLabel('Phone', { exact: true }).fill('07700 900123');
  await page.getByLabel('VAT / tax number', { exact: true }).fill('GB 123 4567 89');
  assert.equal(await notes.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Postcode: a business card and a brand profile tidy a postcode typed in lower case or without its space', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Business cards' }).click();
  const cardAddress = page.getByLabel('Address', { exact: true });
  await cardAddress.fill('4 Quay Street, Bristol bs14db');
  const note = page.locator('#kw-card-postcode-fix');
  await note.waitFor();
  assert.match(await note.innerText(), /BS1 4DB/);
  assert.equal(await cardAddress.getAttribute('aria-describedby'), 'kw-card-postcode-fix');
  await note.getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await cardAddress.inputValue(), '4 Quay Street, Bristol BS1 4DB');
  assert.equal(await note.count(), 0);

  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  // Once it holds text, a text area's label reads as "Address" plus its text, so find the box itself.
  const address = page.locator('.kw-brand-field textarea');
  await address.fill('4 Quay Street\nBristol BS1 ODB');
  const check = page.locator('.kw-brand-check');
  await check.waitFor();
  assert.match(await check.innerText(), /BS1 0DB/);
  await check.getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await address.inputValue(), '4 Quay Street\nBristol BS1 0DB');
  assert.equal(await check.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Thesaurus: the meaning that fits the sentence comes first ("We will bill you" opens on the verb)', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const { page } = await openNewDocument(context, 'thesaurus-verb');
  await editor(page).focus();
  await page.keyboard.type('We will bill you next week.');
  await page.keyboard.press('Home');
  for (let i = 0; i < 9; i += 1) await page.keyboard.press('ArrowRight'); // the caret inside "bill"
  await page.waitForTimeout(300); // the editor picks up the caret a moment after the browser moves it
  await page.keyboard.press('Shift+F7');
  const pane = page.getByRole('complementary', { name: 'Thesaurus' });
  await pane.getByText(/Used here as a verb/).waitFor({ timeout: 15_000 });
  const first = await pane.locator('section').filter({ hasText: /Similar|Opposite|·/ }).first().innerText();
  assert.match(first, /verb/i, 'the first meaning is a verb');
  assert.match(first, /after “will”/, 'the pane says why');
  assert.match(await pane.innerText(), /noun/i, 'the noun meanings are still listed');
  await context.close();
});

test('Personal dictionary: add, search, edit, remove and save the word list as a file', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true });
  const { page } = await openNewDocument(context, 'personal-dictionary');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await editor(page).focus();
  await page.keyboard.type('Draft for Kainotr.');
  await page.keyboard.press('F7');
  await page.getByText(/^Personal dictionary · \d+ words$/).click();
  await page.getByLabel('Personal dictionary words').fill('Kainotr\nnoggin, drylining');
  await page.getByRole('button', { name: 'Add words', exact: true }).click();
  await page.getByRole('status').filter({ hasText: '3 words added.' }).waitFor();
  await page.getByText('Personal dictionary · 3 words').waitFor();
  await page.getByLabel('Search your dictionary').fill('nog');
  const list = page.getByRole('list', { name: 'Your words' });
  assert.deepEqual(await list.getByRole('listitem').allInnerTexts().then((t) => t.map((s) => s.split('\n')[0].replace(/Edit.*/, '').trim())), ['noggin']);
  await page.getByLabel('Search your dictionary').fill('');
  await page.getByRole('button', { name: 'Edit Kainotr' }).click();
  await page.getByLabel('New spelling for Kainotr', { exact: true }).fill('Kainoter');
  await page.getByRole('button', { name: 'Save new spelling for Kainotr' }).click();
  await page.getByRole('status').filter({ hasText: 'Changed “Kainotr” to “Kainoter”.' }).waitFor();
  await page.getByRole('button', { name: 'Remove drylining from dictionary' }).click();
  await page.getByText('Personal dictionary · 2 words').waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save list as a file' }).click()]);
  const saved = readFileSync(await download.path(), 'utf8');
  assert.match(saved, /^# KaiWriter personal dictionary, 2 words\nKainoter\nnoggin\n$/);
  await page.getByRole('button', { name: 'Clear all…' }).click();
  await page.getByRole('button', { name: 'Yes, remove all 2 words' }).click();
  await page.getByText('Personal dictionary · 0 words').waitFor();
  await page.locator('input[aria-label="Word list file"]').setInputFiles({ name: 'words.txt', mimeType: 'text/plain', buffer: Buffer.from(saved) });
  await page.getByRole('status').filter({ hasText: '2 words added from words.txt.' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Correction memory: a chosen correction comes first next time; a word kept twice gets an offer to add it, never added by itself', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const { page } = await openNewDocument(context, 'correction-memory');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const card = page.getByRole('dialog', { name: 'Spelling and grammar suggestion' });
  // The underlines are worked out again a moment after each edit, so a click straight after
  // a correction can land before they move; try again after a short wait.
  const openCard = async (word) => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0, null, { timeout: 15_000 });
      const at = await page.evaluate((w) => { const tw = document.createTreeWalker(document.querySelector('[data-lexical-editor]'), NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { const i = n.textContent.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 2); r.setEnd(n, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + 1, y: b.y + b.height / 2 }; } } return null; }, word);
      await page.mouse.click(at.x, at.y);
      if (await card.waitFor({ timeout: 2_000 }).then(() => true, () => false)) return;
      await page.waitForTimeout(1_000);
    }
    throw new Error(`no suggestion card for ${word}`);
  };
  const fixes = () => card.locator('button').evaluateAll((bs) => bs.map((b) => b.textContent).filter((t) => t && !['Ignore', 'Why?', 'Add to dictionary'].includes(t) && !t.startsWith('Add ')));
  const reopen = async () => {
    await page.waitForTimeout(1_500); // the document is saved a moment after typing
    await page.reload({ waitUntil: 'load' });
    await editor(page).waitFor();
  };
  await editor(page).focus();
  await page.keyboard.type('Please sweetenr the tea. We fit the kainotr panel.');
  await openCard('sweetenr');
  const before = await fixes();
  assert.equal(before[0], 'sweetener');
  assert.ok(before.includes('sweeten'), `sweeten is offered: ${before}`);
  await card.getByRole('button', { name: 'sweeten', exact: true }).click();
  assert.match(await editor(page).innerText(), /Please sweeten the tea/);
  await openCard('kainotr');
  assert.equal(await card.getByText(/You have kept/).count(), 0);
  await card.getByRole('button', { name: 'Ignore' }).click();
  await reopen();
  await openCard('kainotr');
  await card.getByRole('button', { name: 'Ignore' }).click();
  await reopen();
  await openCard('kainotr');
  await card.getByText('You have kept “kainotr” 2 times. Add it to your dictionary so it is not flagged again.').waitFor();
  await page.keyboard.press('Escape');
  await editor(page).focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Then sweetenr it again.');
  await openCard('sweetenr');
  assert.equal((await fixes())[0], 'sweeten', 'the word chosen last time comes first');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F7');
  await page.getByText(/^Personal dictionary · 0 words$/).click();
  await page.getByRole('list', { name: 'Remembered corrections' }).getByText('sweetenr → sweeten').waitFor();
  await page.getByRole('list', { name: 'Words you keep' }).getByText('kainotr (kept 2 times)').waitFor();
  await page.getByRole('button', { name: 'Forget all of this' }).click();
  assert.equal(await page.getByRole('list', { name: 'Remembered corrections' }).count(), 0);
  await page.getByText('Personal dictionary · 0 words').waitFor();
  await context.close();
});

test('Brand profile: people and social links point out a mistyped e-mail, phone or link instead of saving it mangled', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Brand Studio' }).first().click();
  await page.getByRole('button', { name: 'Brand profiles' }).click();
  await page.getByRole('button', { name: 'New profile' }).click();
  await page.getByRole('tab', { name: 'Contacts & social', exact: true }).or(page.getByRole('button', { name: 'Contacts & social', exact: true })).first().click();
  await page.getByRole('button', { name: 'Add person' }).click();
  const notes = page.locator('.kw-brand-check');
  const email = page.getByLabel('E-mail', { exact: true });
  await email.fill('jo@hotmial.co.uk');
  await page.getByLabel('Phone', { exact: true }).fill('07700 90012');
  await notes.nth(1).waitFor();
  await notes.filter({ hasText: 'e-mail' }).getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await email.inputValue(), 'jo@hotmail.co.uk');
  await page.getByLabel('Phone', { exact: true }).fill('07700 900123');
  assert.equal(await notes.count(), 0);

  await page.getByRole('button', { name: 'Add link' }).click();
  const link = page.getByLabel('Link', { exact: true });
  await link.fill('http//:www.facebook.com/jlinteriors');
  await link.blur();
  const linkNote = notes.filter({ hasText: 'link' });
  await linkNote.waitFor();
  assert.match(await linkNote.innerText(), /http:\/\/www\.facebook\.com\/jlinteriors/);
  await linkNote.getByRole('button', { name: 'Fix it' }).click();
  assert.equal(await link.inputValue(), 'http://www.facebook.com/jlinteriors');
  assert.equal(await notes.count(), 0);
  // Something that is not a link says it won't be saved, rather than vanishing quietly.
  await link.fill('my facebook page');
  await link.blur();
  await notes.filter({ hasText: 'won’t be saved' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Fix All: one tap fixes the sure mistakes, leaves prices and quotes alone, and one Undo puts everything back', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page } = await openNewDocument(context, 'fix-all');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const original = 'We could of left earlier. She dont know the answer. Please send the the report. The quote is £1,250 and he said “we could of won”.';
  await editor(page).focus();
  await page.keyboard.type(original);
  await page.getByRole('button', { name: 'Review', exact: true }).first().click();
  await page.getByRole('button', { name: 'Fix All', exact: true }).click();
  const bar = page.getByRole('status', { name: 'Fix All result' });
  await bar.getByText(/^Fixed 3 mistakes\./).waitFor({ timeout: 20_000 });
  assert.equal(await editor(page).innerText(), "We could have left earlier. She doesn't know the answer. Please send the report. The quote is £1,250 and he said “we could of won”.");
  await bar.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await editor(page).innerText(), original, 'one Undo restores every change');
  await page.getByRole('button', { name: 'Fix Spelling', exact: true }).click();
  await bar.getByText(/^No spelling mistakes KaiWriter is sure about\./).waitFor({ timeout: 20_000 });
  assert.equal(await editor(page).innerText(), original);
  await bar.getByRole('button', { name: 'Review' }).click();
  await page.getByText(/^Personal dictionary · \d+ words$/).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('AI rewrite check: the preview warns when a rewrite changes an amount or drops a name, before anything is replaced', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page } = await openNewDocument(context, 'rewrite-facts');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await context.route('https://api.anthropic.com/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      id: 'msg_test', type: 'message', role: 'assistant', model: 'test', stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'text', text: JSON.stringify({ rewrite: 'The quote is around £1,200 and the team starts on Monday.' }) }],
    }) });
  });
  const original = 'The quote is £1,250 and Mike starts on Monday.';
  await editor(page).focus();
  await page.keyboard.type(original);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('F7');
  await page.getByRole('button', { name: 'Rewrite', exact: true }).click();
  await page.getByLabel('Anthropic API key').fill(`sk-ant-test-${'x'.repeat(40)}`);
  await page.getByRole('button', { name: 'Use this key' }).click();
  await page.getByRole('checkbox', { name: /Allow sending the text I select/ }).check();
  await editor(page).focus();
  await page.keyboard.press('Control+A');
  await page.getByRole('button', { name: 'Improve', exact: true }).click();
  const note = page.getByRole('note', { name: 'Check before replacing' });
  await note.waitFor({ timeout: 20_000 });
  const text = await note.innerText();
  assert.match(text, /£1,250 is not in the rewrite/);
  assert.match(text, /£1,200 is new in the rewrite/);
  assert.match(text, /Mike is not in the rewrite/);
  assert.equal(await editor(page).innerText(), original, 'nothing changes until Replace is pressed');
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiAcademy language tutorials: choosing British English through the status bar, and Fix All undone with one Undo', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => { if (!sessionStorage.getItem('kw-us')) { sessionStorage.setItem('kw-us', '1'); localStorage.setItem('kaiwriter-editor-preferences', JSON.stringify({ localeId: 'en-US', localeChosen: true, zoom: 100, viewMode: 'print', detectLanguageAutomatically: true, disableSpellCheck: false })); } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // British English, starting from American English.
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Guided tutorials' }).getByRole('group', { name: /Choose British English/ }).getByRole('button', { name: 'Start' }).click();
  await page.waitForURL(/\/doc\/practice-tut-language-/);
  await page.getByRole('heading', { name: 'Open the language choice' }).waitFor();
  const status = page.locator('[data-kw-target="editor.language"]');
  assert.equal((await status.innerText()).trim(), 'English (United States)');
  await status.click();
  await page.getByRole('heading', { name: 'Choose English (United Kingdom)' }).waitFor();
  const dialog = page.getByRole('dialog', { name: 'Language' });
  await dialog.getByText('Check spelling and grammar in:').waitFor();
  await dialog.getByRole('option', { name: 'English (United Kingdom)' }).click();
  await page.getByRole('heading', { name: 'Save it with OK' }).waitFor();
  await dialog.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('heading', { name: 'Fix the American spelling' }).waitFor();
  assert.equal((await status.innerText()).trim(), 'English (United Kingdom)');
  await page.waitForFunction(() => (CSS.highlights.get('kw-live-error')?.size ?? 0) > 0, null, { timeout: 15_000 });
  const at = await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[data-lexical-editor]'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.textContent.indexOf('color'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i + 1); r.setEnd(n, i + 2); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } } return null; });
  await page.mouse.click(at.x, at.y);
  await page.getByRole('dialog', { name: 'Spelling and grammar suggestion' }).getByRole('button', { name: 'colour', exact: true }).click();
  const done = page.getByRole('dialog', { name: 'Guided tutorial finished' });
  await done.getByText('4 of 4 steps carried out in KaiWriter.', { exact: false }).waitFor();
  assert.match(await editor(page).innerText(), /a light colour before/);
  await done.getByRole('button', { name: 'Close' }).click();
  // Fix All, then one Undo.
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Guided tutorials' }).getByRole('group', { name: /Fix the certain mistakes/ }).getByRole('button', { name: 'Start' }).click();
  await page.waitForURL(/\/doc\/practice-tut-fix-all-/);
  await page.getByRole('heading', { name: 'Open the Review tab' }).waitFor();
  await editor(page).locator('p').first().click();
  await page.locator('[data-kw-tab="Review"]').first().click();
  await page.getByRole('heading', { name: 'Select Fix All' }).waitFor();
  await page.locator('[data-kw-target="proofread.fixAll"]').click();
  await page.getByRole('heading', { name: 'Put them all back with one Undo' }).waitFor();
  assert.equal((await editor(page).innerText()).replace(/\s+/g, ' ').trim(), 'We could have left earlier. Please send the report. The delay will affect the price.');
  await page.getByRole('status', { name: 'Fix All result' }).waitFor();
  await page.keyboard.press('Control+z');
  await page.getByRole('dialog', { name: 'Guided tutorial finished' }).getByText('3 of 3 steps carried out in KaiWriter.', { exact: false }).waitFor();
  assert.equal((await editor(page).innerText()).replace(/\s+/g, ' ').trim(), 'We could of left earlier. Please send the the report. The delay will effect the price.');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Ask Kai word help: spelling, British spelling and meanings are answered on this device with nothing sent', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const sent = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== new URL(BASE).origin) sent.push(r.url()); });
  await page.goto(`${BASE}/app?view=academy`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Ask Kai' }).click();
  const box = page.getByRole('textbox', { name: 'Your question' });
  const word = page.getByRole('region', { name: 'Word help' });
  await box.fill('Is recieve spelt right?'); await box.press('Enter');
  await word.getByText('“recieve” is not in KaiWriter’s British English dictionary.').waitFor({ timeout: 20_000 });
  await word.getByText(/Did you mean: receive/).waitFor();
  await box.fill('What is the British spelling of color?'); await box.press('Enter');
  await word.getByText('British English: “colour”.').waitFor();
  await box.fill('What does estimate mean?'); await box.press('Enter');
  await word.getByText(/^(noun|verb): /).first().waitFor({ timeout: 20_000 });
  await word.getByText(/Nothing was sent anywhere/).waitFor();
  // A question about the app still gets the KaiAcademy answer, with no word help.
  await box.fill('How do I insert a table?'); await box.press('Enter');
  await page.getByText('From KaiAcademy').first().waitFor();
  assert.equal(await word.count(), 0);
  assert.deepEqual(sent, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KaiHub flagship workflow with KaiInvoice’s own file: the same quotation opens as a proposal and as slides, both with exactly KaiInvoice’s figures', async () => {
  // Made by KaiInvoice's "Send to KaiPresent" code (KaiInvoice#34). Invented demonstration data only.
  const file = 'src/lib/__tests__/fixtures/Estimate-DEMO-Q-117.kaiquote.json';
  const FIGURES = ['£400.00', '£245.10', '£200.00', '£845.10', '£169.02', '£80.00', '£934.12', '£280.24'];
  const money = (t) => [...t.matchAll(/£[\d,]+\.\d\d/g)].map((m) => m[0]);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const sent = []; page.on('request', (r) => { if (new URL(r.url()).origin !== new URL(BASE).origin) sent.push(r.url()); });
  // A proposal in KaiWriter.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open', exact: true }).first().click()]);
  await chooser.setFiles(file);
  await page.waitForURL(/\/doc\//, { timeout: 30000 });
  await editor(page).getByText('Proposal: Consumer unit replacement and EICR (demo)').waitFor();
  const proposal = await editor(page).innerText();
  for (const fig of FIGURES) assert.ok(proposal.includes(fig), `proposal shows ${fig}`);
  for (const m of money(proposal)) assert.ok(FIGURES.includes(m), `no amount of KaiWriter’s own: ${m}`);
  assert.match(proposal, /CIS deduction at 20%/);
  assert.match(proposal, /These figures come exactly from estimate DEMO-Q-117 in KaiInvoice/);
  // Slides in KaiPresent, from the same file.
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'From KaiHub apps' }).click();
  await page.getByLabel('Open a KaiInvoice quotation file').setInputFiles(file);
  await page.getByLabel('Review the plan').getByText('Planned from KaiInvoice estimate DEMO-Q-117', { exact: false }).waitFor();
  await page.getByRole('button', { name: /^Make \d+ slides$/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').first().waitFor();
  const n = await page.locator('.kw-kp-item').count();
  let all = '';
  for (let i = 0; i < n; i++) { await page.locator('.kw-kp-pick').nth(i).click(); all += (await page.locator('.kw-ds-canvas-wrap svg').first().textContent()) ?? ''; }
  for (const fig of ['£845.10', '£169.02', '£934.12']) assert.ok(all.includes(fig), `slides show ${fig}`);
  for (const m of money(all)) assert.ok(FIGURES.includes(m), `no slide amount of KaiPresent’s own: ${m}`);
  assert.deepEqual(sent, [], 'nothing left the device');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Device check: runs KaiWriter’s features on this device, names the device, and saves a report with the hand checks', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const sent = []; page.on('request', (r) => { if (new URL(r.url()).origin !== new URL(BASE).origin) sent.push(r.url()); });
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  const before = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort()));
  await page.locator('[data-kw-target="dashboard.settings"]').click();
  await page.getByRole('button', { name: 'Device check' }).click();
  const dialog = page.getByRole('dialog', { name: 'Device check' });
  await dialog.getByText('Chrome on Linux computer, browser tab').waitFor();
  await dialog.getByLabel(/Which device is this/).fill('Test computer (headless Chromium)');
  await dialog.getByRole('button', { name: 'Run the checks' }).click();
  const results = dialog.getByRole('region', { name: 'Automatic results' });
  await results.getByRole('heading', { name: /^Checked on this device:/ }).waitFor({ timeout: 120_000 });
  const items = await results.locator('li').evaluateAll((li) => li.map((l) => [l.dataset.result, l.textContent]));
  assert.equal(items.length, 10);
  const failed = items.filter(([r, t]) => r === 'fail' && !/Ready to work without the internet/.test(t));
  assert.deepEqual(failed, [], 'only the offline copy may be missing on a first visit');
  for (const name of ['Spelling and grammar on this device', 'One-click correction', 'Personal vocabulary is respected', 'Photographs', 'Backup file', 'Documents can be saved on this device']) assert.ok(items.some(([r, t]) => r === 'pass' && t.includes(name)), `${name} passed`);
  // Hand checks.
  const mail = dialog.getByRole('group', { name: 'Apple Mail' });
  await mail.getByLabel('Did not work').check();
  await mail.getByLabel('What went wrong?').fill('The PDF did not attach');
  await dialog.getByRole('group', { name: 'Microsoft Word' }).getByLabel('Worked').check();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save the report' }).click()]);
  const text = readFileSync(await download.path(), 'utf8');
  assert.match(download.suggestedFilename(), /^KaiWriter device check \d{4}-\d\d-\d\d Test computer headless Chromium\.txt$/);
  assert.match(text, /Device \(confirmed by the person running it\): Test computer \(headless Chromium\)/);
  assert.match(text, /\[FAIL\] Apple Mail: The PDF did not attach/);
  assert.match(text, /\[PASS\] Microsoft Word/);
  assert.match(text, /\[NOT TRIED\] Backup restoration/);
  await dialog.getByText('Earlier reports on this device (1)').waitFor();
  // The person's own data is untouched: only the device-check record is added.
  const after = await page.evaluate(() => Object.keys(localStorage).sort());
  assert.deepEqual(after.filter((k) => !JSON.parse(before).includes(k)), ['kaiwriter-device-checks']);
  assert.deepEqual(sent, []);
  assert.deepEqual(errors, []);
  await context.close();
});
