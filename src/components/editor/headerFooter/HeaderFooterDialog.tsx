/**
 * Insert ▸ Header / Footer, as in Word's Header & Footer tab: left, centre
 * and right text for the header and the footer, fields (page number, number
 * of pages, title, date), a different first page, and the page number
 * format and starting number. It sets the document's (first section's)
 * header and footer; later sections can change theirs in Section Settings.
 */
import { useEffect, useRef, useState } from 'react';
import { Shell } from '../dialogShell';
import type { PageLayout } from '../../../lib/pageLayout';
import { HEADER_FIELDS, PAGE_NUMBER_FORMATS, fillFields, formatPageNumber, joinParts, pageHeaderFooter, splitParts, todayText, type PageNumberFormat } from '../../../lib/headerFooter';
import { OPEN_HEADER_FOOTER_EVENT, type HeaderFooterPart } from './headerFooterEvents';

type Parts = [string, string, string];
type Key = 'header' | 'footer' | 'firstHeader' | 'firstFooter' | 'evenHeader' | 'evenFooter';

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, flex: 1, minWidth: 0 };
const input: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit', font: 'inherit', minWidth: 0 };
const legend: React.CSSProperties = { fontWeight: 600, fontSize: 13, margin: '4px 0 0' };

function PartsRow({ id, label, parts, onChange, onFocus }: { id: Key; label: string; parts: Parts; onChange: (p: Parts) => void; onFocus: (k: Key, i: number, el: HTMLInputElement) => void }) {
  const names = ['Left', 'Centre', 'Right'];
  return (
    <div>
      <p style={legend}>{label}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {names.map((n, i) => (
          <label key={n} style={field}>{n}
            <input
              style={{ ...input, textAlign: i === 0 ? 'left' : i === 1 ? 'center' : 'right' }}
              value={parts[i]}
              data-part={`${id}-${i}`}
              aria-label={`${label}, ${n.toLowerCase()}`}
              onFocus={(e) => onFocus(id, i, e.currentTarget)}
              onChange={(e) => { const next = [...parts] as Parts; next[i] = e.target.value.replace(/\t/g, ' '); onChange(next); }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function Preview({ parts, title, page, pages }: { parts: Parts; title: string; page: string; pages: number }) {
  const fill = (t: string) => fillFields(t, { page, pages, title, date: todayText() });
  if (!parts.some(Boolean)) return <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontStyle: 'italic' }}>(empty)</div>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, fontSize: 11, color: '#43586c', background: '#fff', border: '1px solid var(--border-color)', borderRadius: 4, padding: '4px 8px' }}>
      <span>{fill(parts[0])}</span><span style={{ textAlign: 'center' }}>{fill(parts[1])}</span><span style={{ textAlign: 'right' }}>{fill(parts[2])}</span>
    </div>
  );
}

export function HeaderFooterDialog({ layout, title, focus, onChange, onClose }: { layout: PageLayout; title: string; focus: HeaderFooterPart; onChange: (l: PageLayout) => void; onClose: () => void }) {
  const [header, setHeader] = useState<Parts>(splitParts(layout.headerText));
  const [footer, setFooter] = useState<Parts>(splitParts(layout.footerText));
  const [differentFirst, setDifferentFirst] = useState(Boolean(layout.differentFirstPage));
  const [firstHeader, setFirstHeader] = useState<Parts>(splitParts(layout.firstHeaderText));
  const [firstFooter, setFirstFooter] = useState<Parts>(splitParts(layout.firstFooterText));
  const [oddEven, setOddEven] = useState(Boolean(layout.differentOddEven));
  const [evenHeader, setEvenHeader] = useState<Parts>(splitParts(layout.evenHeaderText));
  const [evenFooter, setEvenFooter] = useState<Parts>(splitParts(layout.evenFooterText));
  const [format, setFormat] = useState<PageNumberFormat>(layout.pageNumberFormat ?? 'decimal');
  const [start, setStart] = useState(layout.pageNumberStart !== undefined ? String(layout.pageNumberStart) : '');
  const [showNumbers, setShowNumbers] = useState(Boolean(layout.showPageNumbers));
  const last = useRef<{ key: Key; index: number; el: HTMLInputElement } | null>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = body.current?.querySelector<HTMLInputElement>(`[data-part="${focus}-0"]`);
    el?.focus();
  }, [focus]);

  const setters: Record<Key, [Parts, (p: Parts) => void]> = {
    header: [header, setHeader], footer: [footer, setFooter], firstHeader: [firstHeader, setFirstHeader], firstFooter: [firstFooter, setFirstFooter], evenHeader: [evenHeader, setEvenHeader], evenFooter: [evenFooter, setEvenFooter],
  };
  const onFocus = (key: Key, index: number, el: HTMLInputElement) => { last.current = { key, index, el }; };
  const insertField = (token: string) => {
    const at = last.current ?? { key: focus as Key, index: focus === 'footer' ? 2 : 0, el: null as unknown as HTMLInputElement };
    const [parts, set] = setters[at.key];
    const value = parts[at.index];
    const pos = at.el && document.activeElement === at.el ? at.el.selectionStart ?? value.length : value.length;
    const next = [...parts] as Parts;
    next[at.index] = value.slice(0, pos) + token + value.slice(pos);
    set(next);
    requestAnimationFrame(() => {
      const el = body.current?.querySelector<HTMLInputElement>(`[data-part="${at.key}-${at.index}"]`);
      // Only place the caret if nothing was typed, and no other box chosen, meanwhile.
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active !== el) return;
      if (el && el.value === next[at.index]) { el.focus(); el.setSelectionRange(pos + token.length, pos + token.length); }
    });
  };

  const save = () => {
    const startNum = Number(start);
    const next: PageLayout = {
      ...layout,
      headerText: joinParts(header),
      footerText: joinParts(footer),
      showPageNumbers: showNumbers,
      pageNumberFormat: format,
      differentFirstPage: differentFirst,
      firstHeaderText: joinParts(firstHeader),
      firstFooterText: joinParts(firstFooter),
      differentOddEven: oddEven,
      evenHeaderText: joinParts(evenHeader),
      evenFooterText: joinParts(evenFooter),
    };
    if (start.trim() !== '' && Number.isInteger(startNum) && startNum >= 0 && startNum <= 9999) next.pageNumberStart = startNum;
    else delete next.pageNumberStart;
    onChange(next);
    onClose();
  };

  const firstNumber = start.trim() !== '' && Number.isInteger(Number(start)) ? Number(start) : 1;
  const sample = formatPageNumber(firstNumber + (differentFirst ? 1 : 0), format);

  return (
    <Shell title="Header & Footer" onClose={onClose} width={560}>
      <div ref={body} style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '68vh', overflowY: 'auto', paddingRight: 4 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label="Insert a field">
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Insert:</span>
          {HEADER_FIELDS.map((f) => (
            <button key={f.token} type="button" className="kw-button" style={{ padding: '3px 8px', fontSize: 12 }} onMouseDown={(e) => e.preventDefault()} onClick={() => insertField(f.token)}>{f.label}</button>
          ))}
        </div>
        <PartsRow id="header" label="Header" parts={header} onChange={setHeader} onFocus={onFocus} />
        <Preview parts={header} title={title} page={sample} pages={9} />
        <PartsRow id="footer" label="Footer" parts={footer} onChange={setFooter} onFocus={onFocus} />
        <Preview parts={splitParts(pageHeaderFooter({ headerText: joinParts(header), footerText: joinParts(footer), showPageNumbers: showNumbers }, false).footer)} title={title} page={sample} pages={9} />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={differentFirst} onChange={(e) => setDifferentFirst(e.target.checked)} /> Different first page
        </label>
        {differentFirst && (
          <>
            <PartsRow id="firstHeader" label="First page header" parts={firstHeader} onChange={setFirstHeader} onFocus={onFocus} />
            <PartsRow id="firstFooter" label="First page footer" parts={firstFooter} onChange={setFirstFooter} onFocus={onFocus} />
            <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)' }}>Leave these empty for a title page with no header or footer.</p>
          </>
        )}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={oddEven} onChange={(e) => setOddEven(e.target.checked)} /> Different odd &amp; even pages
        </label>
        {oddEven && (
          <>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)' }}>The header and footer above are for odd pages; these are for even pages (as in a printed book, often mirrored: page numbers on the outside edge).</p>
            <div><button type="button" className="kw-button" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => { setEvenHeader([header[2], header[1], header[0]]); setEvenFooter([footer[2], footer[1], footer[0]]); }}>Mirror the odd pages</button></div>
            <PartsRow id="evenHeader" label="Even page header" parts={evenHeader} onChange={setEvenHeader} onFocus={onFocus} />
            <PartsRow id="evenFooter" label="Even page footer" parts={evenFooter} onChange={setEvenFooter} onFocus={onFocus} />
          </>
        )}
        <p style={legend}>Page numbers</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={field}>Number format
            <select style={input} value={format} onChange={(e) => setFormat(e.target.value as PageNumberFormat)}>
              {PAGE_NUMBER_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
          <label style={field}>Start at
            <input style={input} type="number" min="0" max="9999" value={start} onChange={(e) => setStart(e.target.value)} placeholder="1" />
          </label>
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={showNumbers} onChange={(e) => setShowNumbers(e.target.checked)} /> Add the page number at the bottom right (when no field above shows it)
        </label>
        <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)' }}>
          These are the document's header and footer. If the document has section breaks, a section can have its own in Layout ▸ Breaks ▸ Section Settings. Tip: double-click the top or bottom of a page in Print Layout to open this.
        </p>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="kw-button" onClick={onClose}>Cancel</button>
        <button type="button" className="kw-button kw-button-primary" onClick={save}>OK</button>
      </div>
    </Shell>
  );
}

/** Mounted once beside the editor; opens on OPEN_HEADER_FOOTER_EVENT. */
export function HeaderFooterHost({ layout, title, onChange, onClosed }: { layout: PageLayout; title: string; onChange: (l: PageLayout) => void; onClosed?: () => void }) {
  const [open, setOpen] = useState<HeaderFooterPart | null>(null);
  useEffect(() => {
    const show = (e: Event) => setOpen((e as CustomEvent<HeaderFooterPart>).detail === 'footer' ? 'footer' : 'header');
    window.addEventListener(OPEN_HEADER_FOOTER_EVENT, show);
    return () => window.removeEventListener(OPEN_HEADER_FOOTER_EVENT, show);
  }, []);
  if (!open) return null;
  return <HeaderFooterDialog layout={layout} title={title} focus={open} onChange={onChange} onClose={() => { setOpen(null); onClosed?.(); }} />;
}
