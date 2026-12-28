// Measured performance of everyday work in a real browser, with budgets that catch regressions.
// Run: npm run test:perf   (builds first). Set KW_PERF_OUT=file.json to save the measurements.
// The budgets in performance-budgets.json are about three times the times measured on the
// development container, so a slower computer passes but a real slowdown fails.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 4318;
const BASE = `http://localhost:${PORT}`;
const budgets = JSON.parse(readFileSync(new URL('./performance-budgets.json', import.meta.url), 'utf8'));
const results = {};
let server, browser, dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kw-perf-'));
  server = spawn(join(process.cwd(), 'node_modules', '.bin', 'vite'), ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
});
after(async () => {
  await browser?.close(); server?.kill(); rmSync(dir, { recursive: true, force: true });
  const lines = Object.entries(results).map(([k, v]) => `  ${k.padEnd(34)} ${String(v).padStart(8)}   budget ${budgets[k] ?? '—'}`);
  console.log(`\nKaiWriter performance (ms unless stated)\n${lines.join('\n')}`);
  if (process.env.KW_PERF_OUT) writeFileSync(process.env.KW_PERF_OUT, JSON.stringify(results, null, 1));
});

/** Records a measurement and checks it against its budget. */
function measure(name, value) {
  results[name] = Math.round(value);
  if (budgets[name] != null) assert.ok(value <= budgets[name], `${name}: ${Math.round(value)} is over the budget of ${budgets[name]}`);
}
const editor = (page) => page.locator('[contenteditable="true"]').first();
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const p95 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]; };

/** Time from each key press to the frame after it is painted, measured inside the page. */
async function typingLatency(page, text) {
  await page.evaluate(() => {
    window.__lat = [];
    document.addEventListener('keydown', (e) => { const t = e.timeStamp; requestAnimationFrame(() => setTimeout(() => window.__lat.push(performance.now() - t), 0)); }, true);
  });
  await page.keyboard.type(text, { delay: 60 });
  await page.waitForTimeout(400);
  return page.evaluate(() => window.__lat);
}

/** About 100 pages of business text with a few deliberate mistakes. */
function longDocumentHtml(paragraphs = 900) {
  const words = 'The inspection covered the consumer unit, the kitchen circuits, the outside lighting and the earthing arrangements before the new worktops were fitted and the customer signed the schedule'.split(' ');
  const out = [];
  for (let i = 0; i < paragraphs; i++) {
    if (i % 30 === 0) out.push(`<h2>Section ${i / 30 + 1}</h2>`);
    const n = 50 + (i % 7) * 3;
    const text = Array.from({ length: n }, (_, k) => words[(i + k) % words.length]).join(' ');
    out.push(`<p>${text}${i % 25 === 0 ? ' Ths sentense has a mistake.' : '.'}</p>`);
  }
  return out.join('');
}

async function pasteHtml(page, html) {
  await editor(page).focus();
  await page.evaluate((h) => {
    const data = new DataTransfer(); data.setData('text/html', h); data.setData('text/plain', h.replace(/<[^>]+>/g, ' '));
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
}

async function heapMb(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  await cdp.detach();
  return usedSize / 1048576;
}

test('startup: the home screen and an empty document', async () => {
  const times = [], editorTimes = [];
  for (let i = 0; i < 3; i++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const t0 = Date.now();
    await page.goto(`${BASE}/app`);
    await page.getByRole('button', { name: 'Home', exact: true }).first().waitFor();
    times.push(Date.now() - t0);
    const t1 = Date.now();
    await page.goto(`${BASE}/doc/perf-start-${i}-${Date.now()}`);
    await editor(page).waitFor();
    editorTimes.push(Date.now() - t1);
    await context.close();
  }
  measure('startup: home screen (first visit)', times[0]);
  measure('startup: home screen (median)', median(times));
  measure('startup: empty document ready', median(editorTimes));
});

test('typing, a 100-page document, proofreading, memory and PDF', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/doc/perf-long-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  const before = await heapMb(page);

  const small = await typingLatency(page, 'A short note to check how quickly letters appear on the page. ');
  measure('typing, short document: median', median(small));
  measure('typing, short document: 95th percentile', p95(small));

  const t0 = Date.now();
  await pasteHtml(page, longDocumentHtml());
  await page.waitForFunction(() => document.querySelectorAll('[contenteditable="true"] p').length >= 900, null, { timeout: 120_000 });
  measure('100 pages: paste until shown', Date.now() - t0);
  const pages = await page.evaluate(() => Math.round(document.querySelector('[contenteditable="true"]').scrollHeight / 1123));
  results['100 pages: pages (A4 at 96 dpi)'] = pages;
  assert.ok(pages >= 80, `expected about 100 pages, got ${pages}`);

  // Proofreading: the first marked mistake, without anyone asking. Underlines are drawn only near
  // what is on screen (to keep typing fast), and a paste leaves the view at the end, so go to the top.
  const t1 = Date.now();
  await page.keyboard.press('Control+Home');
  await page.waitForFunction(() => (CSS.highlights?.get('kw-live-error')?.size ?? 0) > 0, null, { timeout: 60_000, polling: 100 });
  measure('100 pages: first spelling mark', Date.now() - t1);

  // Typing in the middle of the long document.
  await page.locator('[contenteditable="true"] p').nth(450).click();
  await page.keyboard.press('End');
  const big = await typingLatency(page, ' Added on site after the second visit.');
  measure('typing, 100 pages: median', median(big));
  measure('typing, 100 pages: 95th percentile', p95(big));

  // Scrolling from top to bottom: frames longer than 50 ms.
  const jank = await page.evaluate(async () => {
    const scroller = (() => { let el = document.querySelector('[contenteditable="true"]'); while (el && el !== document.body) { const s = getComputedStyle(el); if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight) return el; el = el.parentElement; } return document.scrollingElement; })();
    let long = 0, last = performance.now(), worst = 0;
    for (let y = 0; y < scroller.scrollHeight; y += 900) {
      scroller.scrollTop = y;
      await new Promise((r) => requestAnimationFrame(() => r()));
      const now = performance.now(); const gap = now - last; last = now; worst = Math.max(worst, gap); if (gap > 50) long++;
    }
    return { long, worst };
  });
  measure('100 pages: scroll, slowest frame', jank.worst);

  const after = await heapMb(page);
  measure('memory: empty document (MB)', before);
  measure('memory: with 100 pages (MB)', after);

  // PDF of the whole document.
  const t2 = Date.now();
  await page.getByRole('button', { name: 'Send and export' }).click();
  const centre = page.getByRole('dialog', { name: /Send/ });
  const box = (label) => centre.locator('label', { hasText: label }).locator('input[type=checkbox]');
  if (!(await box('Document as PDF').isChecked())) await box('Document as PDF').click();
  if (await box('Document as Word').isChecked()) await box('Document as Word').click();
  await centre.getByRole('button', { name: /Prepare files|Prepare again/ }).click();
  await centre.getByRole('list', { name: 'Prepared files' }).waitFor({ timeout: 300_000 });
  measure('100 pages: prepare PDF', Date.now() - t2);
  const [download] = await Promise.all([page.waitForEvent('download'), centre.getByRole('button', { name: /^Download( all)?$/ }).click()]);
  const pdf = readFileSync(await download.path());
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  results['100 pages: PDF size (KB)'] = Math.round(pdf.length / 1024);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a 24-megapixel camera photo', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/perf-photo-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  const b64 = await page.evaluate(async () => {
    const c = new OffscreenCanvas(6000, 4000), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 6000, 4000); grd.addColorStop(0, '#345'); grd.addColorStop(1, '#fc9'); g.fillStyle = grd; g.fillRect(0, 0, 6000, 4000);
    const img = g.getImageData(0, 0, 6000, 4000); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 40; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s);
  });
  const file = join(dir, 'camera-24mp.jpg');
  writeFileSync(file, Buffer.from(b64, 'base64'));
  results['photo: file size (KB)'] = Math.round(Buffer.from(b64, 'base64').length / 1024);
  await page.getByRole('button', { name: 'Insert', exact: true }).first().click();
  const t0 = Date.now();
  await page.locator('input[type=file][accept*="dng"]').first().setInputFiles(file);
  await page.waitForFunction(() => { const i = document.querySelector('[contenteditable="true"] img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 120_000 });
  measure('photo: 24 MP inserted and shown', Date.now() - t0);
  const stored = await page.evaluate(() => { const i = document.querySelector('[contenteditable="true"] img'); return { w: i.naturalWidth, h: i.naturalHeight }; });
  results['photo: stored width (px)'] = stored.w;
  const typing = await typingLatency(page, ' Caption for the photo.');
  measure('typing, beside a 24 MP photo: 95th percentile', p95(typing));
  await context.close();
});

test('KaiPresent: open a template and play the slideshow', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app?view=present`, { waitUntil: 'networkidle' });
  const t0 = Date.now();
  await page.getByRole('button', { name: /Use the Renovation proposal template/ }).click();
  await page.waitForURL(/\/present\//);
  await page.locator('.kw-kp-item').nth(5).waitFor();
  measure('presentation: template opened', Date.now() - t0);
  await page.getByRole('button', { name: '▶ Play' }).click();
  const shown = page.locator('.kw-kp-show-slide');
  await shown.waitFor();
  const steps = [];
  for (let i = 0; i < 5; i++) {
    const before = await shown.getAttribute('aria-label');
    const t = Date.now();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(([b]) => document.querySelector('.kw-kp-show-slide')?.getAttribute('aria-label') !== b, [before]);
    steps.push(Date.now() - t);
  }
  measure('presentation: next slide (slowest)', Math.max(...steps));
  await context.close();
});

test('backup and restore of a workspace with a 100-page document', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${BASE}/doc/perf-backup-${Date.now()}`, { waitUntil: 'networkidle' });
  await editor(page).waitFor();
  await pasteHtml(page, longDocumentHtml());
  await page.waitForFunction(() => document.querySelectorAll('[contenteditable="true"] p').length >= 900, null, { timeout: 120_000 });
  await page.waitForTimeout(2500); // the automatic save
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await page.getByTitle('Settings').first().click();
  const t0 = Date.now();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup (unencrypted)' }).click()]);
  const path = join(dir, 'backup.json');
  await download.saveAs(path);
  measure('backup: download', Date.now() - t0);
  results['backup: size (KB)'] = Math.round(readFileSync(path).length / 1024);

  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const target = await fresh.newPage();
  await target.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
  await target.getByTitle('Settings').first().click();
  const t1 = Date.now();
  await target.locator('input[type=file][accept=".json,.kwbackup"]').setInputFiles(path);
  await target.getByRole('status').filter({ hasText: 'Restored' }).first().waitFor({ timeout: 120_000 });
  measure('backup: restore', Date.now() - t1);
  await fresh.close();
  await context.close();
});
