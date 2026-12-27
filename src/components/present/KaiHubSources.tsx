/**
 * Plan a presentation from another KaiHub app's file: a KaiInvoice quotation (.kaiquote.json) or
 * KaiNotes notes (.kainotes.json, or Markdown / plain text). The file is only read, on this device.
 */
import { useState } from 'react';
import type { Outline } from '../../lib/present/outline';
import { NOTES_MODES, outlineFromNotes, outlineFromQuote, parseQuote, quoteSource, readNotes, type NotesMode, type SharedNote } from '../../lib/present/kaihub';

type From = 'quote' | 'notes';
interface Props {
  status: (m: string) => void;
  onPlan: (outline: Outline, from: From, source: string, figures?: Record<string, string[]>) => void;
}

const MAX_BYTES = 1_000_000;

export function KaiHubSources({ status, onPlan }: Props) {
  const [notes, setNotes] = useState<{ name: string; list: SharedNote[] } | null>(null);
  const [pasted, setPasted] = useState('');
  const [mode, setMode] = useState<NotesMode>('meeting');

  const readText = async (f: File) => {
    if (f.size > MAX_BYTES) throw new Error(`${f.name} is too large (over 1 MB) for this.`);
    return f.text();
  };
  const openQuote = async (f: File) => {
    try {
      const { quote, warnings } = parseQuote(await readText(f));
      const { outline, figures } = outlineFromQuote(quote);
      const byId: Record<string, string[]> = {};
      outline.slides.forEach((s, i) => { if (figures[i]?.length) byId[s.id] = figures[i]; });
      const source = quoteSource(quote);
      onPlan(outline, 'quote', source, byId);
      status([`Read ${source} (${quote.lines.length} line${quote.lines.length === 1 ? '' : 's'}). The file is not changed.`, ...warnings].join(' '));
    } catch (e) { status(e instanceof Error ? e.message : 'That quotation could not be read.'); }
  };
  const openNotes = async (f: File) => {
    try {
      const r = readNotes(await readText(f), f.name);
      setNotes({ name: f.name, list: r.notes }); setPasted('');
      status([`Read ${r.notes.length} note${r.notes.length === 1 ? '' : 's'} from ${f.name}.`, ...r.warnings].join(' '));
    } catch (e) { status(e instanceof Error ? e.message : 'Those notes could not be read.'); }
  };
  const planNotes = () => {
    try {
      const src = notes ?? (pasted.trim() ? { name: 'Notes', list: readNotes(pasted, 'Notes').notes } : null);
      if (!src) { status('Open a KaiNotes file or paste your notes first.'); return; }
      const outline = outlineFromNotes(src.list, mode, src.name.replace(/\.kainotes\.json$|\.[^.]+$/, '') || 'Notes');
      onPlan(outline, 'notes', src.list.length > 1 ? `${src.list.length} notes from KaiNotes` : `the note “${src.list[0].title}”`);
      status('');
    } catch (e) { status(e instanceof Error ? e.message : 'Those notes could not be planned.'); }
  };

  return (
    <div className="kw-kp-plan-body">
      <section className="kw-kp-hub" aria-label="From a KaiInvoice quotation">
        <h4>From a KaiInvoice quotation</h4>
        <p className="kw-ds-hint">In KaiInvoice, open an estimate and choose <b>Send to KaiPresent</b>; it saves a .kaiquote.json file. Open it here for client slides: the work, the price breakdown and the total, with every amount exactly as on the quotation.</p>
        <label className="kw-ds-filebtn">Open a quotation file…
          <input type="file" aria-label="Open a KaiInvoice quotation file" accept=".json,application/json"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openQuote(f); }} />
        </label>
      </section>
      <section className="kw-kp-hub" aria-label="From KaiNotes">
        <h4>From KaiNotes</h4>
        <p className="kw-ds-hint">In KaiNotes, select notes and choose <b>Send to KaiPresent</b> (a .kainotes.json file), or open or paste notes as Markdown or plain text.</p>
        <label className="kw-ds-filebtn">Open notes…
          <input type="file" aria-label="Open KaiNotes notes" accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openNotes(f); }} />
        </label>
        {notes ? <p className="kw-ds-hint">Using {notes.list.length} note{notes.list.length === 1 ? '' : 's'} from {notes.name}. <button type="button" className="kw-ds-mini" onClick={() => setNotes(null)}>Clear</button></p> : (
          <label>Or paste notes
            <textarea rows={4} maxLength={40000} value={pasted} onChange={(e) => setPasted(e.target.value)}
              placeholder={'# Site meeting\n- Tiles arriving Monday\n- Decision: keep the existing window\n- Action: order the shower tray @Sam by Friday'} />
          </label>
        )}
        <label>Kind of presentation
          <select value={mode} onChange={(e) => setMode(e.target.value as NotesMode)}>
            {NOTES_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <p className="kw-ds-hint">{NOTES_MODES.find((m) => m.id === mode)?.hint}. Planned on this device; nothing is sent anywhere.</p>
        <button type="button" className="kw-ds-primary" onClick={planNotes}>Plan the slides</button>
      </section>
    </div>
  );
}
