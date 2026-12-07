import { useState } from 'react';
import { X, PanelsTopLeft, RectangleHorizontal, RectangleVertical, FileText, ListOrdered, WholeWord } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { pageMargins, type Margins, type PageSetup } from '../../../lib/pageSetup';
import { Dropdown } from './PageBackgroundMenus';
import { ParagraphSpacingGroup } from './ParagraphSpacingGroup';

const MARGIN_PRESETS = [
  { value: 'Normal', label: 'Normal', hint: 'Top, bottom, left, right: 2.54 cm' },
  { value: 'Narrow', label: 'Narrow', hint: 'All sides: 1.27 cm' },
  { value: 'Moderate', label: 'Moderate', hint: 'Top, bottom: 2.54 cm · left, right: 1.91 cm' },
  { value: 'Wide', label: 'Wide', hint: 'All sides: 3.81 cm' },
];
const SIZE_PRESETS = [
  { value: 'A4', hint: '21 × 29.7 cm' },
  { value: 'A5', hint: '14.8 × 21 cm' },
  { value: 'Letter', hint: '21.59 × 27.94 cm (8.5 × 11 in)' },
  { value: 'Legal', hint: '21.59 × 35.56 cm (8.5 × 14 in)' },
  { value: 'Executive', hint: '18.42 × 26.67 cm (7.25 × 10.5 in)' },
];
import { BreaksMenu, ColumnsMenu } from './SectionMenus';

interface LayoutRibbonProps {
  pageSize: string;
  setPageSize: (s: string) => void;
  orientation: string;
  setOrientation: (s: string) => void;
  margins: string;
  setMargins: (s: string) => void;
  pageSetup?: PageSetup;
  onPageSetupChange?: (patch: Partial<PageSetup>) => void;
  onOpenBranding?: () => void;
  isPro?: boolean;
  onRequestUpgrade?: () => void;
  /** The section the settings above apply to (0-based) and how many there are. */
  section?: number;
  sections?: number;
  /** Document-wide settings (page colour, watermark…), when the page setup above is a section's. */
  documentSetup?: PageSetup;
  onDocumentSetupChange?: (patch: Partial<PageSetup>) => void;
}

const labelStyle: React.CSSProperties = { fontSize: '11px', color: 'var(--text-secondary)' };

/** Custom margins in inches or centimetres. */
function CustomMarginsDialog({ initial, onApply, onClose }: { initial: Margins; onApply: (m: Margins) => void; onClose: () => void }) {
  const [unit, setUnit] = useState<'in' | 'cm'>(() => (navigator.language?.startsWith('en-US') ? 'in' : 'cm'));
  const toUnit = (inches: number) => (unit === 'in' ? inches : inches * 2.54);
  const [values, setValues] = useState<Record<keyof Margins, string>>(() => ({
    top: String(initial.top), right: String(initial.right), bottom: String(initial.bottom), left: String(initial.left),
  }));
  const [error, setError] = useState<string | null>(null);
  const switchUnit = (next: 'in' | 'cm') => {
    if (next === unit) return;
    const factor = next === 'cm' ? 2.54 : 1 / 2.54;
    setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(Math.round(Number(x) * factor * 100) / 100)])) as Record<keyof Margins, string>);
    setUnit(next);
  };
  const apply = () => {
    const inches = Object.fromEntries(Object.entries(values).map(([k, x]) => [k, unit === 'in' ? Number(x) : Number(x) / 2.54])) as unknown as Margins;
    if (Object.values(inches).some((v) => !Number.isFinite(v) || v < 0 || v > 4)) { setError(`Margins must be from 0 to ${toUnit(4).toFixed(unit === 'in' ? 0 : 1)} ${unit}.`); return; }
    onApply(inches);
    onClose();
  };
  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, width: 80 };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div role="dialog" aria-label="Custom margins" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width: 'min(360px, calc(100vw - 32px))', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Custom margins</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', gap: 8, alignItems: 'center', justifyContent: 'start' }}>
          {(['top', 'bottom', 'left', 'right'] as Array<keyof Margins>).map((side) => (
            <label key={side} style={{ display: 'contents' }}>
              <span style={{ textTransform: 'capitalize' }}>{side}</span>
              <input type="number" step={unit === 'in' ? 0.05 : 0.1} min={0} value={values[side]} style={field}
                onChange={(e) => { setValues((v) => ({ ...v, [side]: e.target.value })); setError(null); }} />
            </label>
          ))}
          <label style={{ display: 'contents' }}>
            <span>Units</span>
            <select value={unit} onChange={(e) => switchUnit(e.target.value as 'in' | 'cm')} style={field}>
              <option value="in">inches</option>
              <option value="cm">cm</option>
            </select>
          </label>
        </div>
        {error && <p role="alert" style={{ margin: '10px 0 0', color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onClose} style={{ ...field, width: 'auto', cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={apply} style={{ ...field, width: 'auto', cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>Apply</button>
        </div>
      </div>
    </div>
  );
}

export function LayoutRibbon({
  pageSize,
  setPageSize,
  orientation,
  setOrientation,
  margins,
  setMargins,
  pageSetup,
  onPageSetupChange,
  section = 0,
  sections = 1,
  documentSetup,
  onDocumentSetupChange,
}: LayoutRibbonProps) {
  const docSetup = documentSetup ?? pageSetup;
  const onDocChange = onDocumentSetupChange ?? onPageSetupChange;
  const [customOpen, setCustomOpen] = useState(false);
  const item = (selected: boolean): React.CSSProperties => ({
    display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4,
    background: selected ? 'var(--bg-hover)' : 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13, fontWeight: selected ? 600 : 400,
  });
  const hint: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--text-secondary)', fontWeight: 400 };
  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Page setup">
        <Dropdown label="Margins" icon={<PanelsTopLeft size={24} />} title="Page margins">
          {(close) => (
            <div role="menu" aria-label="Margins">
              {MARGIN_PRESETS.map((m) => (
                <button key={m.value} type="button" role="menuitemradio" aria-checked={margins === m.value} style={item(margins === m.value)}
                  onClick={() => { setMargins(m.value); close(); }}>
                  {m.label}<span style={hint}>{m.hint}</span>
                </button>
              ))}
              <button type="button" role="menuitem" style={item(margins === 'Custom')} disabled={!onPageSetupChange}
                onClick={() => { close(); setCustomOpen(true); }}>
                Custom Margins…
              </button>
            </div>
          )}
        </Dropdown>
        <Dropdown label="Orientation" icon={orientation === 'Landscape' ? <RectangleHorizontal size={24} /> : <RectangleVertical size={24} />} title="Page orientation">
          {(close) => (
            <div role="menu" aria-label="Orientation">
              {(['Portrait', 'Landscape'] as const).map((o) => (
                <button key={o} type="button" role="menuitemradio" aria-checked={orientation === o} style={item(orientation === o)}
                  onClick={() => { setOrientation(o); close(); }}>{o}</button>
              ))}
            </div>
          )}
        </Dropdown>
        <Dropdown label="Size" icon={<FileText size={24} />} title="Paper size">
          {(close) => (
            <div role="menu" aria-label="Size">
              {SIZE_PRESETS.map((z) => (
                <button key={z.value} type="button" role="menuitemradio" aria-checked={pageSize === z.value} style={item(pageSize === z.value)}
                  onClick={() => { setPageSize(z.value); close(); }}>
                  {z.value}<span style={hint}>{z.hint}</span>
                </button>
              ))}
            </div>
          )}
        </Dropdown>
        {pageSetup && onPageSetupChange && (
          <>
            <ColumnsMenu pageSetup={pageSetup} onChange={onPageSetupChange} />
            <BreaksMenu />
          </>
        )}
        {docSetup && onDocChange && (
          <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
            <Dropdown small label="Line Numbers" icon={<ListOrdered size={14} aria-hidden />} active={Boolean(docSetup.lineNumbers)} title="Number the lines in the margin">
              {(close) => (
                <div role="menu" aria-label="Line Numbers">
                  {([['none', 'None'], ['continuous', 'Continuous'], ['page', 'Restart Each Page']] as const).map(([v, label]) => {
                    const on = (docSetup.lineNumbers ?? 'none') === v;
                    return (
                      <button key={v} type="button" role="menuitemradio" aria-checked={on} style={item(on)}
                        onClick={() => { onDocChange({ lineNumbers: v === 'none' ? undefined : v }); close(); }}>{label}</button>
                    );
                  })}
                </div>
              )}
            </Dropdown>
            <Dropdown small label="Hyphenation" icon={<WholeWord size={14} aria-hidden />} active={Boolean(docSetup.hyphenation)} title="Break words between lines">
              {(close) => (
                <div role="menu" aria-label="Hyphenation">
                  {([[false, 'None'], [true, 'Automatic']] as const).map(([v, label]) => {
                    const on = Boolean(docSetup.hyphenation) === v;
                    return (
                      <button key={label} type="button" role="menuitemradio" aria-checked={on} style={item(on)}
                        onClick={() => { onDocChange({ hyphenation: v || undefined }); close(); }}>{label}</button>
                    );
                  })}
                </div>
              )}
            </Dropdown>
          </div>
        )}
        {sections > 1 && <span style={{ ...labelStyle, alignSelf: 'center' }} title="Margins, orientation, size and columns apply to the section the cursor is in">Section {section + 1} of {sections}</span>}
      </div>
      <ParagraphSpacingGroup />
      {customOpen && pageSetup && onPageSetupChange && (
        <CustomMarginsDialog
          initial={pageMargins(pageSetup)}
          onApply={(m) => onPageSetupChange({ margins: 'Custom', customMargins: m })}
          onClose={() => setCustomOpen(false)}
        />
      )}
    </div>
  );
}
