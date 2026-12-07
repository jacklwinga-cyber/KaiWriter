/**
 * Header & Footer: left, centre and right text with fields (page number,
 * number of pages, title, date) and a picture such as a logo; a different
 * first page and different odd and even pages; page number format and the
 * number to start at.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import {
  formatPageNumber,
  legacyHeaderFooterFields,
  resolveHeaderFooters,
  type HeaderFooterParts,
  type HeaderFooters,
  type HeaderFooterSet,
  type PageNumberFormat,
  type PageSetup,
} from '../../lib/pageSetup';
import { prepareImageFile } from '../../lib/imageProcessing';

type Which = 'default' | 'first' | 'even';
type Where = 'header' | 'footer';
type Part = 'left' | 'center' | 'right';

const FIELDS: Array<{ token: string; label: string }> = [
  { token: '{page}', label: 'Page number' },
  { token: '{pages}', label: 'Number of pages' },
  { token: '{title}', label: 'Title' },
  { token: '{date}', label: 'Date' },
];

const FORMATS: PageNumberFormat[] = ['decimal', 'lowerRoman', 'upperRoman', 'lowerLetter', 'upperLetter'];

/** Logos are small: keep the stored picture small too. */
const MAX_LOGO_BYTES = 300 * 1024;

export function HeaderFooterDialog({ pageSetup, onSave, onClose, section = 0, linked = false }: {
  pageSetup: PageSetup;
  onSave: (patch: Partial<PageSetup>) => void;
  onClose: () => void;
  /** The section being edited (0-based); later sections can link to the one before. */
  section?: number;
  /** Whether this section's headers and footers are those of the section before. */
  linked?: boolean;
}) {
  const [sameAsPrevious, setSameAsPrevious] = useState(linked);
  const [continueNumbering, setContinueNumbering] = useState(section > 0 && pageSetup.pageNumberStart === undefined);
  const [sets, setSets] = useState<HeaderFooters>(() => {
    const resolved = resolveHeaderFooters(pageSetup);
    return { default: resolved.default ?? {}, first: resolved.first ?? {}, even: resolved.even ?? {} };
  });
  const [differentFirstPage, setDifferentFirstPage] = useState(Boolean(pageSetup.differentFirstPage));
  const [differentOddEven, setDifferentOddEven] = useState(Boolean(pageSetup.differentOddEven));
  const [format, setFormat] = useState<PageNumberFormat>(pageSetup.pageNumberFormat ?? 'decimal');
  const [start, setStart] = useState(String(pageSetup.pageNumberStart ?? 1));
  const [which, setWhich] = useState<Which>('default');
  const [error, setError] = useState<string | null>(null);
  const focused = useRef<{ where: Where; part: Part; el: HTMLInputElement } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pictureFor = useRef<Where>('header');

  const tabs: Which[] = ['default', ...(differentFirstPage ? ['first' as Which] : []), ...(differentOddEven ? ['even' as Which] : [])];
  // The tab shown: back to "all pages" when its option is turned off.
  const active: Which = tabs.includes(which) ? which : 'default';
  const current: HeaderFooterSet = sets[active] ?? {};
  const update = (where: Where, patch: Partial<HeaderFooterParts>) => {
    setSets((prev) => {
      const set = prev[active] ?? {};
      return { ...prev, [active]: { ...set, [where]: { ...(set[where] ?? {}), ...patch } } };
    });
  };

  const insertField = (token: string) => {
    const f = focused.current;
    if (!f) { setError('Click in a header or footer box first.'); return; }
    const value = current[f.where]?.[f.part] ?? '';
    const at = f.el.selectionStart ?? value.length;
    const end = f.el.selectionEnd ?? at;
    update(f.where, { [f.part]: value.slice(0, at) + token + value.slice(end) });
    setError(null);
    requestAnimationFrame(() => { f.el.focus(); f.el.setSelectionRange(at + token.length, at + token.length); });
  };

  const addPageNumbers = (where: Where, part: Part) => {
    update(where, { [part]: 'Page {page} of {pages}' });
  };

  const pickPicture = async (file: File) => {
    try {
      const prepared = await prepareImageFile(file);
      // Rough size of the data URL in bytes.
      if (prepared.src.length * 0.75 > MAX_LOGO_BYTES) {
        // Shrink: logos never need to be big.
        const img = new Image();
        img.src = prepared.src;
        await img.decode();
        const scale = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        prepared.src = canvas.toDataURL('image/png');
      }
      update(pictureFor.current, { image: { src: prepared.src, height: 48, align: 'left' } });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That picture couldn’t be used.');
    }
  };

  const save = () => {
    const startNumber = Math.round(Number(start));
    if (!Number.isFinite(startNumber) || startNumber < 0 || startNumber > 9999) { setError('Start at must be a number from 0 to 9999.'); return; }
    const clean = (set?: HeaderFooterSet): HeaderFooterSet => {
      const part = (p?: HeaderFooterParts) => {
        if (!p) return undefined;
        const out: HeaderFooterParts = {};
        for (const k of ['left', 'center', 'right'] as Part[]) if (p[k]?.trim()) out[k] = p[k];
        if (p.image) out.image = p.image;
        return Object.keys(out).length ? out : undefined;
      };
      return { header: part(set?.header), footer: part(set?.footer) };
    };
    const headerFooters: HeaderFooters = {
      default: clean(sets.default),
      first: clean(sets.first),
      even: clean(sets.even),
    };
    if (section > 0) {
      // A later section: its own headers and footers, or linked to the section before.
      onSave({
        headerFooters: sameAsPrevious ? undefined : headerFooters,
        differentFirstPage,
        differentOddEven,
        pageNumberFormat: format,
        pageNumberStart: continueNumbering ? undefined : startNumber,
      });
      onClose();
      return;
    }
    onSave({
      headerFooters,
      ...legacyHeaderFooterFields(headerFooters),
      differentFirstPage,
      differentOddEven,
      pageNumberFormat: format === 'decimal' ? undefined : format,
      pageNumberStart: startNumber === 1 ? undefined : startNumber,
    });
    onClose();
  };

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, minWidth: 0, width: '100%', boxSizing: 'border-box' };
  const small: React.CSSProperties = { ...field, width: 'auto', cursor: 'pointer' };
  const label = (where: Where) => (where === 'header' ? 'Header' : 'Footer');
  const whichLabel = (w: Which) => (w === 'default' ? (differentOddEven ? 'Odd pages' : 'All pages') : w === 'first' ? 'First page' : 'Even pages');

  const partFields = (where: Where) => {
    const parts = current[where] ?? {};
    return (
      <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px 12px', margin: '0 0 12px' }}>
        <legend style={{ fontSize: 13, fontWeight: 600, padding: '0 4px' }}>{label(where)}</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {(['left', 'center', 'right'] as Part[]).map((part) => (
            <input
              key={part}
              aria-label={`${label(where)} ${part === 'center' ? 'centre' : part}`}
              placeholder={part === 'left' ? 'Left' : part === 'center' ? 'Centre' : 'Right'}
              value={parts[part] ?? ''}
              maxLength={200}
              onFocus={(e) => { focused.current = { where, part, el: e.currentTarget }; }}
              onChange={(e) => update(where, { [part]: e.target.value })}
              style={{ ...field, textAlign: part }}
            />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          {parts.image ? (
            <>
              <img src={parts.image.src} alt="" style={{ height: 28, maxWidth: 80, objectFit: 'contain', border: '1px solid var(--border-color)', borderRadius: 4 }} />
              <select aria-label={`${label(where)} picture position`} value={parts.image.align} style={small}
                onChange={(e) => update(where, { image: { ...parts.image!, align: e.target.value as 'left' | 'center' | 'right' } })}>
                <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
              </select>
              <select aria-label={`${label(where)} picture size`} value={parts.image.height} style={small}
                onChange={(e) => update(where, { image: { ...parts.image!, height: Number(e.target.value) } })}>
                <option value={24}>Small</option><option value={48}>Medium</option><option value={72}>Large</option>
              </select>
              <button type="button" style={small} onClick={() => update(where, { image: undefined })} aria-label={`Remove ${label(where).toLowerCase()} picture`}>
                <Trash2 size={13} />
              </button>
            </>
          ) : (
            <button type="button" style={{ ...small, display: 'inline-flex', gap: 6, alignItems: 'center' }}
              onClick={() => { pictureFor.current = where; fileInput.current?.click(); }}>
              <ImagePlus size={14} /> Picture…
            </button>
          )}
          <span style={{ flex: 1 }} />
          <select aria-label={`Add page numbers to the ${label(where).toLowerCase()}`} value="" style={small}
            onChange={(e) => { if (e.target.value) addPageNumbers(where, e.target.value as Part); }}>
            <option value="">Page X of Y…</option>
            <option value="left">at the left</option>
            <option value="center">in the centre</option>
            <option value="right">at the right</option>
          </select>
        </div>
      </fieldset>
    );
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div
        role="dialog"
        aria-label="Header and footer"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width: 'min(620px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', overflow: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Header &amp; Footer{section > 0 ? ` — Section ${section + 1}` : ''}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>

        {section > 0 && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10 }}>
            <input type="checkbox" checked={sameAsPrevious} onChange={(e) => setSameAsPrevious(e.target.checked)} />
            Link to previous (same headers and footers as section {section})
          </label>
        )}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={differentFirstPage} onChange={(e) => setDifferentFirstPage(e.target.checked)} />
            Different first page
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={differentOddEven} onChange={(e) => setDifferentOddEven(e.target.checked)} />
            Different odd and even pages
          </label>
        </div>

        {tabs.length > 1 && (
          <div role="tablist" aria-label="Pages" style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
            {tabs.map((w) => (
              <button key={w} type="button" role="tab" aria-selected={w === active} onClick={() => setWhich(w)}
                style={{ ...small, background: w === active ? 'var(--brand-primary)' : 'var(--bg-primary)', color: w === active ? '#fff' : 'var(--text-primary)', border: 'none' }}>
                {whichLabel(w)}
              </button>
            ))}
          </div>
        )}
        {active === 'first' && <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)' }}>Leave these empty for no header or footer on the first page (a cover page).</p>}

        {partFields('header')}
        {partFields('footer')}

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <span style={{ color: 'var(--text-secondary)' }}>Insert:</span>
          {FIELDS.map((f) => (
            <button key={f.token} type="button" style={small} onMouseDown={(e) => e.preventDefault()} onClick={() => insertField(f.token)}>{f.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            Number format
            <select value={format} onChange={(e) => setFormat(e.target.value as PageNumberFormat)} style={small}>
              {FORMATS.map((f) => (
                <option key={f} value={f}>{[1, 2, 3].map((n) => formatPageNumber(n, f)).join(', ')}, …</option>
              ))}
            </select>
          </label>
          {section > 0 && (
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={continueNumbering} onChange={(e) => setContinueNumbering(e.target.checked)} />
              Continue from previous section
            </label>
          )}
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            Start at
            <input type="number" min={0} max={9999} value={start} disabled={continueNumbering} onChange={(e) => setStart(e.target.value)} style={{ ...field, width: 80 }} />
          </label>
        </div>

        {error && <p role="alert" style={{ margin: '10px 0 0', color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
        <input ref={fileInput} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pickPicture(f); }} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button type="button" onClick={onClose} style={small}>Cancel</button>
          <button type="button" onClick={save} style={{ ...small, background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>Apply</button>
        </div>
      </div>
    </div>
  );
}
