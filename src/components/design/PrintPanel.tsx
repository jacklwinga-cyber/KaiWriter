import { useMemo, useState } from 'react';
import type { Artboard, Design } from '../../lib/design/model';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { OUTPUT_CONDITIONS, preflightDesign, type PreflightItem } from '../../lib/design/printProduction';
import { printPdf, type PrintChoice } from '../../lib/design/designExport';
import { downloadBlob, exportFilename } from '../../lib/exportPlainText';

const LEVEL: Record<PreflightItem['level'], string> = { error: 'Problem', warning: 'Check', info: 'Note' };

/** Print production: preflight, CMYK, bleed, printer marks and PDF/X-1a. */
export function PrintPanel({ design, artboard, brand, onClose, onSelect }: { design: Design; artboard: Artboard; brand: BrandProfile | null; onClose: () => void; onSelect: (artboardId: string, nodeId?: string) => void }) {
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [c, setC] = useState<Omit<PrintChoice, 'artboardIds' | 'fileName' | 'brand'>>({
    colour: 'cmyk', standard: 'pdfx1a', conditionId: 'fogra39', text: 'embed', includeBleed: true,
    marks: { crop: true, bleed: false, registration: false, colourBars: false, pageInfo: true },
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const ids = useMemo(() => (scope === 'all' ? design.artboards.map((a) => a.id) : [artboard.id]), [scope, design.artboards, artboard.id]);
  const pdfx = c.standard === 'pdfx1a';
  const items = useMemo(() => preflightDesign(design, ids, { colour: pdfx ? 'cmyk' : c.colour, pdfx, text: c.text, includeBleed: c.includeBleed, brand }), [design, ids, pdfx, c.colour, c.text, c.includeBleed, brand]);
  const counts = { error: items.filter((i) => i.level === 'error').length, warning: items.filter((i) => i.level === 'warning').length };
  const shown = items.filter((i) => showNotes || i.level !== 'info');
  const run = async () => {
    setBusy(true); setResult(['Preparing the print file…']);
    try {
      const fileName = exportFilename(`${design.name}${pdfx ? ' PDF-X1a' : ' print'}`, 'pdf');
      const r = await printPdf(design, { ...c, artboardIds: ids, fileName, brand });
      await downloadBlob(new Blob([r.bytes.slice().buffer], { type: 'application/pdf' }), fileName);
      const lines = [`Saved ${fileName}.`];
      if (r.check) lines.push(r.check.ok ? `PDF/X-1a checks: all ${r.check.checks} passed. These are KaiWriter’s own checks, not a certified preflight — ask your printer to run theirs too.` : `PDF/X-1a checks found ${r.check.failures.length} problem(s): ${r.check.failures.join(' ')}`);
      if (r.flattened.length) lines.push(`Printed solid (no transparency): ${r.flattened.join(', ')}.`);
      if (r.substitutions.length) lines.push(`Fonts replaced: ${r.substitutions.join(', ')}.`);
      setResult(lines);
    } catch (e) { setResult([e instanceof Error ? e.message : 'Could not make the print file.']); }
    finally { setBusy(false); }
  };
  const mark = (k: keyof PrintChoice['marks'], label: string) => (
    <label className="kw-ds-check"><input type="checkbox" checked={c.marks[k]} onChange={(e) => setC({ ...c, marks: { ...c.marks, [k]: e.target.checked } })} />{label}</label>
  );
  return (
    <div className="kw-ds-export kw-ds-print" role="dialog" aria-label="Print production" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <h3>Print production</h3>
      <div className="kw-ds-grid2">
        <label className="kw-ds-text">Artboards<select value={scope} onChange={(e) => setScope(e.target.value as 'current' | 'all')} autoFocus>
          <option value="current">{artboard.name}</option><option value="all">All {design.artboards.length}</option></select></label>
        <label className="kw-ds-text">Standard<select value={c.standard} onChange={(e) => setC({ ...c, standard: e.target.value as PrintChoice['standard'] })}>
          <option value="pdfx1a">PDF/X-1a:2001 (press-ready)</option><option value="pdf">Standard PDF</option></select></label>
        <label className="kw-ds-text">Colour<select value={pdfx ? 'cmyk' : c.colour} disabled={pdfx} onChange={(e) => setC({ ...c, colour: e.target.value as 'cmyk' | 'rgb' })}>
          <option value="cmyk">CMYK</option><option value="rgb">RGB (digital print)</option></select></label>
        <label className="kw-ds-text">Text<select value={c.text} onChange={(e) => setC({ ...c, text: e.target.value as 'embed' | 'outline' })}>
          <option value="embed">Embed fonts</option><option value="outline">Outline text</option></select></label>
      </div>
      {(pdfx || c.colour === 'cmyk') && <label className="kw-ds-text">Printing condition<select value={c.conditionId} onChange={(e) => setC({ ...c, conditionId: e.target.value })}>
        {OUTPUT_CONDITIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
      <fieldset className="kw-ds-marks"><legend>Bleed and marks</legend>
        <label className="kw-ds-check"><input type="checkbox" checked={c.includeBleed} onChange={(e) => setC({ ...c, includeBleed: e.target.checked })} />Include bleed</label>
        {mark('crop', 'Crop marks')}{mark('bleed', 'Bleed marks')}{mark('registration', 'Registration marks')}{mark('colourBars', 'Colour bars')}{mark('pageInfo', 'Page information')}
      </fieldset>
      <p className="kw-ds-hint">{pdfx ? 'CMYK only, fonts embedded, no transparency, with trim and bleed boxes and the printing condition named in the file.' : 'Brand colours use their exact CMYK values; other colours and images are converted.'}</p>
      <div className="kw-ds-preflight" aria-label="Preflight">
        <div className="kw-ds-row"><strong>Preflight</strong>
          <span className={counts.error ? 'kw-ds-bad' : counts.warning ? 'kw-ds-warn' : 'kw-ds-good'}>{counts.error ? `${counts.error} problem${counts.error > 1 ? 's' : ''}` : counts.warning ? `${counts.warning} to check` : 'Ready to print'}</span>
          <label className="kw-ds-check"><input type="checkbox" checked={showNotes} onChange={(e) => setShowNotes(e.target.checked)} />Show notes</label></div>
        <ul>{shown.map((i, k) => <li key={k} className={`is-${i.level}`}><button type="button" onClick={() => onSelect(i.artboardId, i.nodeId)}><b>{LEVEL[i.level]}</b> {i.message}</button></li>)}</ul>
        {!shown.length && <p className="kw-ds-hint">No problems found.</p>}
      </div>
      <div className="kw-ds-row"><button type="button" className="kw-ds-primary" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Export print PDF'}</button><button type="button" onClick={onClose}>Close</button></div>
      {result.length > 0 && <div role="status" className="kw-ds-hint">{result.map((l, i) => <p key={i}>{l}</p>)}</div>}
    </div>
  );
}
