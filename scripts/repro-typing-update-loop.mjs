/**
 * Repro for Lexical's "One or more update listeners are endlessly enqueueing
 * more updates" error while typing a long line.
 *
 * Opens a new document on the dev server, types a long sentence and reports
 * the error (if any), the highest update cascade Lexical reached (it gives up
 * at 100) and which listeners queued updates from inside an update.
 *
 *   npm run dev                                   # in another terminal
 *   node scripts/repro-typing-update-loop.mjs     # plain paragraph
 *   LEAD='# ' UNDO=1 node scripts/repro-typing-update-loop.mjs
 *       # paragraph left starting with a literal "# " (conversion undone)
 *
 * Env: BASE (default http://localhost:5173), ROUNDS (sentences, default 2),
 * DELAY (ms per key), LEAD (typed first), UNDO (press Ctrl+Z after LEAD).
 * Needs Playwright with Chromium (e.g. `npx playwright install chromium`).
 * Exits 1 when the error appears.
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:5173';
const ROUNDS = Number(process.env.ROUNDS || 2);
const DELAY = Number(process.env.DELAY || 0);
const LEAD = process.env.LEAD || '';
const TEXT = 'First paragraph of the body text, which goes on for a while so that a drop cap has lines to sit beside. More words here to wrap onto a third line of text in the page.';

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
const watch = (text) => { if (/endlessly enqueueing/.test(text)) errors.push(text); };
page.on('console', (m) => watch(m.text()));
page.on('pageerror', (e) => watch(e.message));

await page.goto(`${BASE}/doc/repro-${Date.now()}`);
const editable = page.locator('[contenteditable="true"]').first();
await editable.waitFor({ timeout: 60000 });
await page.waitForTimeout(1500);
await editable.click();

await page.evaluate(() => {
  const editor = document.querySelector('[contenteditable="true"]').__lexicalEditor;
  const proto = Object.getPrototypeOf(editor);
  const update = proto.update;
  window.__repro = { peak: 0, nested: 0, sources: {} };
  proto.update = function (fn, options) {
    if (this._updating) {
      // Called from inside an update (a listener): Lexical queues it.
      window.__repro.nested++;
      const at = (new Error().stack || '').split('\n').slice(2, 4).map((s) => s.trim().replace(/https?:\/\/[^/]+/, '').replace(/\?[vt]=\w+/g, '')).join(' | ');
      window.__repro.sources[at] = (window.__repro.sources[at] || 0) + 1;
    }
    return update.call(this, fn, options);
  };
  editor.registerUpdateListener(() => { window.__repro.peak = Math.max(window.__repro.peak, editor._cascadeCount); });
});

if (LEAD) await page.keyboard.type(LEAD, { delay: DELAY });
if (process.env.UNDO) { await page.keyboard.press('Control+z'); await page.waitForTimeout(300); }
for (let r = 0; r < ROUNDS && errors.length === 0; r++) {
  await page.keyboard.type(TEXT, { delay: DELAY });
  if (r < ROUNDS - 1) await page.keyboard.press('Enter');
}
await page.waitForTimeout(500);

const result = await page.evaluate(() => window.__repro);
console.log(errors.length ? `ERROR: ${errors[0].slice(0, 120)}…` : 'No endless-update error.');
console.log(`Peak update cascade: ${result.peak} (Lexical reports the error at 100)`);
console.log(`Updates queued from inside updates: ${result.nested}`);
for (const [at, n] of Object.entries(result.sources).sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`  ${n}× ${at}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
