/** The View tab: views, what to show on screen, zoom, panes and appearance. */
import {
  BookOpen, BookOpenText, FileText, Globe, Maximize, MessageSquare, SpellCheck, ZoomIn, ZoomOut, Search, Frame, SunMoon, Ruler as RulerIcon,
} from 'lucide-react';
import { PageViewControls } from '../PageViewControls';
import { Dropdown } from './RibbonDropdown';
import { useTheme } from '../../../contexts/useTheme';
import { useEditorPreferences } from '../../../contexts/useEditorPreferences';
import { usePageGuides } from '../../../lib/usePageGuides';
import type { PageLayout } from '../../../lib/pageLayout';
import styles from '../../layout/MainLayout.module.css';

interface ViewRibbonProps {
  onOpenNavigation?: () => void;
  onOpenComments?: () => void;
  onOpenProofread?: () => void;
  onToggleFocus?: () => void;
  isFocusMode?: boolean;
  layoutOptions?: PageLayout;
  onLayoutOptionsChange?: (value: PageLayout) => void;
}

const icon = { size: 24, style: { color: 'var(--accent-primary)' } } as const;
const smallIcon = { size: 14, style: { color: 'var(--accent-primary)' }, 'aria-hidden': true } as const;
const large: React.CSSProperties = { border: 'none', background: 'transparent', color: 'inherit' };
const pressed: React.CSSProperties = { background: 'var(--accent-light)', boxShadow: 'inset 0 0 0 1px var(--accent-primary)', borderRadius: 6 };
const column: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 1 };
const paneBtn: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', fontFamily: 'inherit', fontSize: 12, minHeight: 0, height: 24, cursor: 'pointer', whiteSpace: 'nowrap' };
const check: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, padding: '2px 6px', cursor: 'pointer', whiteSpace: 'nowrap' };
const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 13 };

export function ViewRibbon({ onOpenNavigation, onOpenComments, onOpenProofread, onToggleFocus, isFocusMode, layoutOptions, onLayoutOptionsChange }: ViewRibbonProps) {
  const { theme, setTheme, darkPage, setDarkPage } = useTheme();
  const { viewMode, setViewMode, zoom, zoomIn, zoomOut, resetZoom } = useEditorPreferences();
  const { guides, update } = usePageGuides();

  const view = (mode: 'read' | 'print' | 'web', label: string, glyph: React.ReactNode, title: string) => (
    <button type="button" className={styles.largeToolBtn} aria-pressed={viewMode === mode} title={title} onClick={() => setViewMode(mode)}
      style={{ ...large, ...(viewMode === mode ? pressed : {}) }}>
      {glyph}<span>{label}</span>
    </button>
  );
  const box = (key: 'ruler' | 'marks' | 'tableGridlines' | 'grid' | 'boundaries', label: string, title: string, on: boolean) => (
    <label style={check} title={title}>
      <input type="checkbox" checked={on} onChange={(e) => update(key, e.target.checked)} />{label}
    </label>
  );

  return (
    <div className={`${styles.ribbonToolbar} ${styles.denseRibbon}`} style={{ flex: '1 1 auto', overflow: 'visible' }}>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Views">
        {view('read', 'Read Mode', <BookOpenText {...icon} />, 'Read without the editing tools')}
        {view('print', 'Print Layout', <FileText {...icon} />, 'See the document as it will print')}
        {view('web', 'Web Layout', <Globe {...icon} />, 'See the document as a web page')}
        <button type="button" className={styles.largeToolBtn} aria-pressed={Boolean(isFocusMode)} onClick={onToggleFocus}
          title="Hide the panes and write without distractions" style={{ ...large, ...(isFocusMode ? pressed : {}) }}>
          <Maximize {...icon} /><span>{isFocusMode ? 'Exit Focus' : 'Focus'}</span>
        </button>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Show">
        <div className={styles.ribbonColumn} style={column}>
          {box('ruler', 'Ruler', 'Rulers for indents, tab stops and margins (Print Layout)', Boolean(guides.ruler))}
          {box('marks', 'Formatting marks', 'Show paragraph marks (¶) and tabs (→) on screen. Ctrl+Shift+8', Boolean(guides.marks))}
          {box('tableGridlines', 'Gridlines', 'Dashed lines on tables without borders (on screen only)', guides.tableGridlines !== false)}
        </div>
        <div className={styles.ribbonColumn} style={column}>
          {box('grid', 'Page grid', 'A square grid over the page, to line things up', Boolean(guides.grid))}
          {box('boundaries', 'Text boundaries', 'A dashed line around the text area', Boolean(guides.boundaries))}
          <Dropdown small label={guides.rulerUnit === 'in' ? 'Inches' : 'Centimetres'} icon={<RulerIcon {...smallIcon} />} title="Units on the ruler">
            {(close) => (
              <div role="menu" aria-label="Ruler units" style={{ minWidth: 150, padding: 4 }}>
                {(['cm', 'in'] as const).map((u) => (
                  <button key={u} type="button" role="menuitemradio" aria-checked={(guides.rulerUnit ?? 'cm') === u}
                    style={{ ...menuItem, fontWeight: (guides.rulerUnit ?? 'cm') === u ? 600 : 400 }} onClick={() => { update('rulerUnit', u); close(); }}>
                    {u === 'cm' ? 'Centimetres' : 'Inches'}
                  </button>
                ))}
              </div>
            )}
          </Dropdown>
        </div>
        <Dropdown label="Page Boundary" icon={<Frame {...icon} />} active={Boolean(guides.pageBoundary)} title="A decorative frame around the page">
          {() => <div style={{ padding: 8 }}><PageViewControls layout={layoutOptions} onChange={onLayoutOptionsChange} /></div>}
        </Dropdown>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Zoom">
        <button type="button" className={styles.largeToolBtn} style={large} onClick={zoomOut} aria-label="Zoom out" title="Zoom out">
          <ZoomOut {...icon} /><span>Zoom Out</span>
        </button>
        <button type="button" className={styles.largeToolBtn} style={large} onClick={resetZoom} title="Back to 100%">
          <Search {...icon} /><span>{zoom === 100 ? '100%' : `${zoom}% → 100%`}</span>
        </button>
        <button type="button" className={styles.largeToolBtn} style={large} onClick={zoomIn} aria-label="Zoom in" title="Zoom in">
          <ZoomIn {...icon} /><span>Zoom In</span>
        </button>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Panes">
        <button type="button" className={styles.largeToolBtn} style={large} onClick={onOpenNavigation} title="Headings, pages and search results">
          <BookOpen {...icon} /><span>Navigation</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <button type="button" style={paneBtn} onMouseDown={(e) => e.preventDefault()} onClick={onOpenComments}>
            <MessageSquare {...smallIcon} /><span style={{ fontSize: 12, lineHeight: '16px' }}>Comments</span>
          </button>
          <button type="button" style={paneBtn} onMouseDown={(e) => e.preventDefault()} onClick={onOpenProofread}>
            <SpellCheck {...smallIcon} /><span style={{ fontSize: 12, lineHeight: '16px' }}>Proofread</span>
          </button>
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Appearance" style={{ borderRight: 'none' }}>
        <Dropdown label="Appearance" icon={<SunMoon {...icon} />} title="Light or dark colours; in dark mode the pages can be dark too">
          {(close) => (
            <div role="menu" aria-label="Appearance" style={{ minWidth: 170, padding: 4 }}>
              {([['light', 'Light'], ['dark', 'Dark'], ['system', 'Follow system']] as const).map(([value, label]) => (
                <button key={value} type="button" role="menuitemradio" aria-checked={theme === value}
                  style={{ ...menuItem, fontWeight: theme === value ? 600 : 400 }} onClick={() => { setTheme(value); close(); }}>{label}</button>
              ))}
              <div role="separator" style={{ height: 1, background: 'var(--border-color, #ddd)', margin: '4px 6px' }} />
              <button type="button" role="menuitemcheckbox" aria-checked={darkPage}
                title="Pages show dark with light text and lines while the app is dark. Printing, PDF and Word files stay white."
                style={{ ...menuItem, fontWeight: darkPage ? 600 : 400 }} onClick={() => { setDarkPage(!darkPage); close(); }}>
                {darkPage ? '✓ ' : ''}Dark pages in dark mode
              </button>
            </div>
          )}
        </Dropdown>
      </div>
    </div>
  );
}
