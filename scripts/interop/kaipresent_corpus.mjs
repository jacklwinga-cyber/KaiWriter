// Builds every KaiPresent template (plus a 120-slide deck, a chart/photo/shape deck and a
// transitions deck) as .pptx and as KaiPresent's own PDF, for comparison with other apps.
// Run `npx vite --port 5199` first, then: node scripts/interop/kaipresent_corpus.mjs <out-dir>
// Then: soffice --headless --convert-to pdf --outdir <out-dir>/lo <out-dir>/*.pptx
//       python3 scripts/interop/compare_renders.py <out-dir>
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { writeFileSync, mkdirSync } from 'fs';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await chromium.launch(); const page = await b.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
const ids = await page.evaluate(async () => (await import('/src/lib/present/templates.ts')).PRESENTATION_TEMPLATES.map((t) => t.id));
for (const id of (process.env.ONLY ? process.env.ONLY.split(',') : [...ids, 'large-120', 'mixed'])) {
  const r = await page.evaluate(async (id) => {
    const T = await import('/src/lib/present/templates.ts');
    const M = await import('/src/lib/present/model.ts');
    const { fitText } = await import('/src/components/design/fitText.ts');
    const { canvasMeasure } = await import('/src/lib/design/render.ts');
    const X = await import('/src/lib/present/pptxExport.ts');
    const E = await import('/src/lib/present/exportPresentation.ts');
    const measure = canvasMeasure();
    let p = T.presentationFromTemplate(id === 'large-120' || id.startsWith('mixed') ? 'client-quotation' : id, M.SLIDE_SIZES[0], (n) => fitText(n, measure));
    if (id === 'large-120') { while (p.deck.artboards.length < 120) p = M.duplicateSlides(p, p.deck.artboards.slice(0, Math.min(p.deck.artboards.length, 120 - p.deck.artboards.length)).map((a) => a.id)).presentation; }
    if (id.startsWith('mixed')) {
      const D = await import('/src/lib/design/dataBlock.ts');
      const G = await import('/src/lib/design/model.ts');
      const grid = [['', 'Quoted', 'Actual'], ['Kitchen', '14000', '13200'], ['Bathroom', '9500', '9900'], ['Electrics', '4200', '4650']];
      const chart = D.chartFromGrid(grid, { ...D.newChart('column'), title: 'Quoted and actual cost (£)' }).data;
      const pie = D.chartFromGrid([['', 'Share'], ['Labour', '55'], ['Materials', '35'], ['Waste', '10']], { ...D.newChart('pie'), title: 'Where the money goes' }).data;
      const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 1200, 800); g.addColorStop(0, '#c0392b'); g.addColorStop(1, '#2c7fb8'); x.fillStyle = g; x.fillRect(0, 0, 1200, 800);
      x.fillStyle = '#fff'; x.font = 'bold 90px sans-serif'; x.fillText('SITE PHOTO', 300, 430);
      const photo = c.toDataURL('image/jpeg', 0.9);
      let r = M.addBlankSlide(p, p.deck.artboards.at(-1).id); p = r.presentation;
      let a = p.deck.artboards.find((s) => s.id === r.id);
      a.children.push(D.makeDataBlock(chart, { x: 60, y: 60, w: 520, h: 400 }), D.makeDataBlock(pie, { x: 600, y: 60, w: 320, h: 400 }));
      r = M.addBlankSlide(p, r.id); p = r.presentation; a = p.deck.artboards.find((s) => s.id === r.id);
      a.children.push(G.makeImage(photo, { x: 60, y: 60, w: 480, h: 320 }, 1200, 800, 'Site photo'), G.makeShape('ellipse', { x: 620, y: 80, w: 200, h: 200 }, '#27ae60', '#145a32'), G.makeShape('rect', { x: 620, y: 320, w: 280, h: 120 }, '#f1c40f'));
    }
    if (id === 'mixed-trans') { const kinds = ['fade', 'dissolve', 'push', 'cover', 'wipe', 'zoom', 'rise']; p.deck.artboards.forEach((a, i) => { p = M.updateSlideMeta(p, [a.id], { transition: kinds[i % kinds.length], advanceAfter: i === 1 ? 5 : 0 }); }); }
    p.deck.artboards.forEach((a, i) => { p = M.updateSlideMeta(p, [a.id], { notes: `Notes for slide ${i + 1}: deposit £1,250, ask Zoë.\nSecond line.` }); });
    const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    const t0 = performance.now(); const pptx = await X.presentationPptx(p); const ms = Math.round(performance.now() - t0);
    const pdf = await E.slidesPdf(p, p.deck.artboards);
    const notes = p.deck.artboards.map((a) => M.metaOf(p, a.id).notes);
    return { pptx: await b64(pptx.blob), pdf: await b64(pdf.blob), report: pptx.report, slides: p.deck.artboards.length, notes, size: p.size, ms, bytes: pptx.blob.size };
  }, id);
  writeFileSync(`${out}/${id}.pptx`, Buffer.from(r.pptx, 'base64'));
  writeFileSync(`${out}/${id}.kp.pdf`, Buffer.from(r.pdf, 'base64'));
  writeFileSync(`${out}/${id}.json`, JSON.stringify({ report: r.report, slides: r.slides, notes: r.notes, size: r.size }));
  console.log(id, r.slides, 'slides', r.ms, 'ms', Math.round(r.bytes/1024), 'KB');
}
await b.close();
