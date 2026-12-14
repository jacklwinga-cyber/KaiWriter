import { useEffect, useMemo, useState } from 'react';
import type { Artboard, Design } from '../../lib/design/model';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { OUTPUT_CONDITIONS, conditionForProfile, preflightDesign, type PreflightItem } from '../../lib/design/printProduction';
import { printPdf, type PrintChoice } from '../../lib/design/designExport';
import { downloadBlob, exportFilename } from '../../lib/exportPlainText';
import { iccConverter, parseIcc, type Intent } from '../../lib/design/icc';
import { addIccProfile, listIccProfiles, removeIccProfile, type StoredProfile } from '../../lib/design/iccStore';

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
  const [profiles, setProfiles] = useState<StoredProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [intent, setIntent] = useState<Intent>('relative');
  const [profileMsg, setProfileMsg] = useState('');
  useEffect(() => { let live = true; void listIccProfiles().then((ps) => { if (live) setProfiles(ps); }).catch(() => undefined); return () => { live = false; }; }, []);
  const profile = profiles.find((x) => x.id === profileId) ?? null;
  const [custom, setCustom] = useState({ identifier: '', condition: '' });
  const [condNote, setCondNote] = useState('');
  /** Choosing a profile picks the printing condition it was made for, or the printer's own. */
  const pickProfile = (id: string, list = profiles) => {
    setProfileId(id);
    const row = list.find((x) => x.id === id);
    if (!row) { setCondNote(''); setC((v) => (v.conditionId === 'custom' ? { ...v, conditionId: 'fogra39' } : v)); return; }
    let target = ''; let description = row.name;
    try { const p = parseIcc(row.bytes); target = p.target; description = p.description || row.name; } catch { /* name only */ }
    const hit = conditionForProfile(`${description} ${row.name}`, target);
    if (hit) { setC((v) => ({ ...v, conditionId: hit.id })); setCondNote(`Printing condition set to ${hit.identifier} to match this profile.`); }
    else { setC((v) => ({ ...v, conditionId: 'custom' })); setCustom({ identifier: description.slice(0, 120), condition: '' }); setCondNote('This profile isn’t one of the standard conditions, so the file names it as your printer’s own. Check the name with your printer.'); }
  };
  const conv = useMemo(() => { try { return profile ? iccConverter(parseIcc(profile.bytes), intent) : null; } catch { return null; } }, [profile, intent]);
  const loadProfile = async (f: File | undefined) => {
    if (!f) return;
    try { const row = await addIccProfile(f); setProfiles((ps) => [row, ...ps]); pickProfile(row.id, [row, ...profiles]); setProfileMsg(`Loaded “${row.name}”.`); }
    catch (e) { setProfileMsg(e instanceof Error ? e.message : 'Could not read that profile.'); }
  };
  const dropProfile = async () => {
    if (!profile || !window.confirm(`Remove the profile “${profile.name}” from this device?`)) return;
    await removeIccProfile(profile.id); setProfiles((ps) => ps.filter((x) => x.id !== profile.id)); pickProfile(''); setProfileMsg('Profile removed.');
  };
  const ids = useMemo(() => (scope === 'all' ? design.artboards.map((a) => a.id) : [artboard.id]), [scope, design.artboards, artboard.id]);
  const pdfx = c.standard === 'pdfx1a';
  const items = useMemo(() => preflightDesign(design, ids, { colour: pdfx ? 'cmyk' : c.colour, pdfx, text: c.text, includeBleed: c.includeBleed, brand, convert: conv?.rgb }), [design, ids, pdfx, c.colour, c.text, c.includeBleed, brand, conv]);
  const counts = { error: items.filter((i) => i.level === 'error').length, warning: items.filter((i) => i.level === 'warning').length };
  const shown = items.filter((i) => showNotes || i.level !== 'info');
  const run = async () => {
    setBusy(true); setResult(['Preparing the print file…']);
    try {
      const fileName = exportFilename(`${design.name}${pdfx ? ' PDF-X1a' : ' print'}`, 'pdf');
      const r = await printPdf(design, { ...c, customCondition: custom, artboardIds: ids, fileName, brand, icc: profile && (pdfx || c.colour === 'cmyk') ? { bytes: profile.bytes, name: profile.name, intent } : null });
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
        {OUTPUT_CONDITIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}<option value="custom">My printer’s own condition…</option></select></label>}
      {(pdfx || c.colour === 'cmyk') && c.conditionId === 'custom' && <div className="kw-ds-grid2">
        <label className="kw-ds-text">Condition name<input value={custom.identifier} maxLength={120} placeholder="As your printer gives it" onChange={(e) => setCustom({ ...custom, identifier: e.target.value })} /></label>
        <label className="kw-ds-text">Description (optional)<input value={custom.condition} maxLength={250} placeholder="Paper, press and standard" onChange={(e) => setCustom({ ...custom, condition: e.target.value })} /></label>
      </div>}
      {(pdfx || c.colour === 'cmyk') && c.conditionId === 'custom' && pdfx && !profile && <p className="kw-ds-hint" role="alert">Load your printer’s ICC profile below: a PDF/X file with their own condition must include it.</p>}
      {condNote && profile && <p className="kw-ds-hint">{condNote}</p>}
      {(pdfx || c.colour === 'cmyk') && <fieldset className="kw-ds-marks kw-ds-icc"><legend>Colour management</legend>
        <label className="kw-ds-text">Printer profile (ICC)<select value={profileId} onChange={(e) => pickProfile(e.target.value)}>
          <option value="">None: standard conversion</option>{profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        {profile && <label className="kw-ds-text">Rendering intent<select value={intent} onChange={(e) => setIntent(e.target.value as Intent)}>
          <option value="relative">Relative colorimetric (exact where possible)</option><option value="perceptual">Perceptual (smooth for photos)</option></select></label>}
        <div className="kw-ds-row"><label className="kw-ds-filebtn">Load profile…<input type="file" accept=".icc,.icm,application/vnd.iccprofile" onChange={(e) => { void loadProfile(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {profile && <button type="button" onClick={() => void dropProfile()}>Remove</button>}</div>
        <p className="kw-ds-hint">{profile ? `Colours are converted for “${profile.name}”${conv ? (conv.method === 'table' ? ' using its own tables' : ' by matching its colour measurements') : ''} and the profile is embedded in PDF/X files. Brand colours with exact CMYK values are kept as they are.` : 'Ask your printer for their ICC profile (for example FOGRA39 or GRACoL) for the most accurate colour. Without one, a standard conversion is used.'}</p>
        {profileMsg && <p className="kw-ds-hint" role="status">{profileMsg}</p>}
      </fieldset>}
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
      <div className="kw-ds-row"><button type="button" className="kw-ds-primary" disabled={busy || (pdfx && c.conditionId === 'custom' && !profile)} onClick={() => void run()}>{busy ? 'Working…' : 'Export print PDF'}</button><button type="button" onClick={onClose}>Close</button></div>
      {result.length > 0 && <div role="status" className="kw-ds-hint">{result.map((l, i) => <p key={i}>{l}</p>)}</div>}
    </div>
  );
}
