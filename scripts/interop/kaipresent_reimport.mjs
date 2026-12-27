// Opens LibreOffice's re-saved copies (<dir>/lo-pptx) and KaiPresent's own exports in KaiPresent's importer
// and compares slides, titles, body text and speaker notes. Needs `npx vite --port 5199` running.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, readdirSync, writeFileSync } from 'fs';
const dir = process.argv[2];
const b = await chromium.launch(); const page = await b.newPage();
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
const rows = [];
for (const f of readdirSync(`${dir}/lo-pptx`).filter((f) => f.endsWith('.pptx')).sort()) {
  const id = f.replace(/\.pptx$/, '');
  const meta = JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8'));
  const own = readFileSync(`${dir}/${id}.pptx`).toString('base64');
  const lo = readFileSync(`${dir}/lo-pptx/${f}`).toString('base64');
  const r = await page.evaluate(async ({ own, lo }) => {
    const I = await import('/src/lib/present/pptxImport.ts');
    const M = await import('/src/lib/present/model.ts');
    const E = await import('/src/lib/present/exportPresentation.ts');
    const read = async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const x = await I.readPptxFile(new Blob([bytes]));
      const p = x.presentation;
      return { n: p.deck.artboards.length, notes: p.deck.artboards.map((a) => M.metaOf(p, a.id).notes), titles: p.deck.artboards.map((a) => E.slideTitle(p, a)), body: p.deck.artboards.map((a) => E.slideBody(p, a).join(' | ')), warnings: x.warnings };
    };
    return { own: await read(own), lo: await read(lo) };
  }, { own, lo });
  const same = (k) => JSON.stringify(r.own[k]) === JSON.stringify(r.lo[k]);
  const notesOk = r.lo.notes.every((n, i) => n === meta.notes[i]);
  const row = { id, slides: [meta.slides, r.own.n, r.lo.n], titlesSame: same('titles'), bodySame: same('body'), notesKept: notesOk, ownNotesKept: r.own.notes.every((n, i) => n === meta.notes[i]), loWarnings: r.lo.warnings.length };
  if (!row.titlesSame) row.titleDiff = r.own.titles.map((t, i) => t !== r.lo.titles[i] ? [t, r.lo.titles[i]] : null).filter(Boolean).slice(0, 2);
  if (!row.bodySame) row.bodyDiff = r.own.body.map((t, i) => t !== r.lo.body[i] ? [t, r.lo.body[i]] : null).filter(Boolean).slice(0, 1);
  if (!notesOk) row.notesDiff = [meta.notes[0], r.lo.notes[0]];
  rows.push(row); console.log(JSON.stringify(row));
}
writeFileSync(`${dir}/reimport.json`, JSON.stringify(rows, null, 1));
await b.close();
