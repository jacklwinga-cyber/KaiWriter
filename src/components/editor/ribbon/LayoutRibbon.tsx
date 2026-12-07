import { useState } from 'react';
import { Palette, Lock, X } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { pageMargins, type Margins, type PageSetup } from '../../../lib/pageSetup';
import { PageBackgroundMenus } from './PageBackgroundMenus';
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
  onOpenBranding,
  isPro,
  onRequestUpgrade,
  section = 0,
  sections = 1,
  documentSetup,
  onDocumentSetupChange,
}: LayoutRibbonProps) {
  const docSetup = documentSetup ?? pageSetup;
  const onDocChange = onDocumentSetupChange ?? onPageSetupChange;
  const [customOpen, setCustomOpen] = useState(false);
  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup}>
        <div className={styles.ribbonColumn}>
          <label style={labelStyle} htmlFor="kw-page-size">Size</label>
          <select id="kw-page-size" className={styles.toolbarSelect} value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
            <option value="Letter">Letter (8.5 × 11 in)</option>
            <option value="A4">A4 (21 × 29.7 cm)</option>
            <option value="Legal">Legal (8.5 × 14 in)</option>
            <option value="A5">A5 (14.8 × 21 cm)</option>
            <option value="Executive">Executive (7.25 × 10.5 in)</option>
          </select>
        </div>
        <div className={styles.ribbonColumn}>
          <label style={labelStyle} htmlFor="kw-orientation">Orientation</label>
          <select id="kw-orientation" className={styles.toolbarSelect} value={orientation} onChange={(e) => setOrientation(e.target.value)}>
            <option value="Portrait">Portrait</option>
            <option value="Landscape">Landscape</option>
          </select>
        </div>
        <div className={styles.ribbonColumn}>
          <label style={labelStyle} htmlFor="kw-margins">Margins</label>
          <select
            id="kw-margins"
            className={styles.toolbarSelect}
            value={margins}
            onChange={(e) => {
              if (e.target.value === 'Custom') { if (onPageSetupChange) setCustomOpen(true); return; }
              setMargins(e.target.value);
            }}
          >
            <option value="Normal">Normal (1 in)</option>
            <option value="Narrow">Narrow (0.5 in)</option>
            <option value="Moderate">Moderate (1 × 0.75 in)</option>
            <option value="Wide">Wide (1.5 in)</option>
            <option value="Custom">{margins === 'Custom' ? 'Custom' : 'Custom margins…'}</option>
          </select>
          {margins === 'Custom' && onPageSetupChange && (
            <button type="button" className={styles.toolbarSelect} style={{ marginTop: 4, cursor: 'pointer' }} onClick={() => setCustomOpen(true)}>Edit custom…</button>
          )}
        </div>
        {sections > 1 && <span style={{ ...labelStyle, alignSelf: 'center' }} title="Size, orientation, margins and columns apply to the section the cursor is in">Section {section + 1} of {sections}</span>}
      </div>
      {pageSetup && onPageSetupChange && (
        <div className={styles.compactRibbonGroup}>
          <ColumnsMenu pageSetup={pageSetup} onChange={onPageSetupChange} />
          <BreaksMenu />
        </div>
      )}
      {docSetup && onDocChange && (
        <>
          <div className={styles.compactRibbonGroup}>
            <div className={styles.ribbonColumn}>
              <label style={labelStyle} htmlFor="kw-line-numbers">Line Numbers</label>
              <select id="kw-line-numbers" className={styles.toolbarSelect} value={docSetup.lineNumbers ?? 'none'}
                onChange={(e) => onDocChange({ lineNumbers: e.target.value === 'none' ? undefined : e.target.value as 'continuous' | 'page' })}>
                <option value="none">None</option>
                <option value="continuous">Continuous</option>
                <option value="page">Restart each page</option>
              </select>
            </div>
            <div className={styles.ribbonColumn}>
              <label style={labelStyle} htmlFor="kw-hyphenation">Hyphenation</label>
              <select id="kw-hyphenation" className={styles.toolbarSelect} value={docSetup.hyphenation ? 'auto' : 'none'}
                onChange={(e) => onDocChange({ hyphenation: e.target.value === 'auto' ? true : undefined })}>
                <option value="none">None</option>
                <option value="auto">Automatic</option>
              </select>
            </div>
          </div>
          <div className={styles.compactRibbonGroup}>
            <PageBackgroundMenus pageSetup={docSetup} onChange={onDocChange} />
          </div>
        </>
      )}
      <div className={styles.compactRibbonGroup} style={{ borderRight: 'none' }}>
        <button type="button"
          className={styles.largeToolBtn}
          title="Document branding"
          onClick={() => (isPro ? onOpenBranding?.() : onRequestUpgrade?.())}
          style={{ position: 'relative' }}
        >
          <Palette size={24} />
          <span>Branding</span>
          {!isPro && <Lock size={10} style={{ position: 'absolute', top: 8, right: 8, opacity: 0.7 }} />}
        </button>
      </div>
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
