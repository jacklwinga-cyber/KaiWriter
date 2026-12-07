import { BookOpen, BookOpenText, FileText, Globe, Grid3x3, Maximize, MessageSquare, Pilcrow, SpellCheck, ZoomIn, ZoomOut } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { useEditorPreferencesOptional } from '../../../contexts/EditorPreferencesContext';

interface ViewRibbonProps {
  onOpenNavigation?: () => void;
  onOpenComments?: () => void;
  onOpenProofread?: () => void;
  onToggleFocus?: () => void;
  isFocusMode?: boolean;
}

const checkLabel: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, padding: '2px 8px', cursor: 'pointer' };

/** The View tab: views (Read Mode, Print Layout, Web Layout), what to show, panes and zoom. */
export function ViewRibbon({ onOpenNavigation, onOpenComments, onOpenProofread, onToggleFocus, isFocusMode }: ViewRibbonProps) {
  const prefs = useEditorPreferencesOptional();
  const view = (mode: 'read' | 'print' | 'web', label: string, icon: React.ReactNode) => prefs && (
    <button type="button" className={styles.largeToolBtn} aria-pressed={prefs.viewMode === mode} onClick={() => prefs.setViewMode(mode)}
      style={prefs.viewMode === mode ? { background: 'var(--bg-hover, rgba(127,127,127,0.15))' } : undefined}>
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <div className={styles.ribbonToolbar}>
      {prefs && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Views">
          {view('read', 'Read Mode', <BookOpenText size={24} />)}
          {view('print', 'Print Layout', <FileText size={24} />)}
          {view('web', 'Web Layout', <Globe size={24} />)}
        </div>
      )}
      {prefs && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Show" style={{ flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center' }}>
          <label style={checkLabel} title="Rulers for indents, tab stops and margins (Print Layout)">
            <input type="checkbox" checked={prefs.showRuler} onChange={(e) => prefs.setShowRuler(e.target.checked)} />
            Ruler
          </label>
          <label style={checkLabel} title="Show paragraph marks (¶) and tabs (→) on screen. Ctrl+Shift+8">
            <input type="checkbox" checked={prefs.showFormattingMarks} onChange={(e) => prefs.setShowFormattingMarks(e.target.checked)} />
            <Pilcrow size={14} aria-hidden /> Formatting marks
          </label>
          <label style={checkLabel} title="Dashed lines on tables without borders (on screen only)">
            <input type="checkbox" checked={prefs.showGridlines} onChange={(e) => prefs.setShowGridlines(e.target.checked)} />
            <Grid3x3 size={14} aria-hidden /> Gridlines
          </label>
        </div>
      )}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Panes">
        <button type="button" className={styles.largeToolBtn} onClick={onOpenNavigation}>
          <BookOpen size={24} />
          <span>Navigation</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onOpenComments}>
          <MessageSquare size={24} />
          <span>Comments</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onOpenProofread}>
          <SpellCheck size={24} />
          <span>Proofread</span>
        </button>
        <button type="button" className={styles.largeToolBtn} aria-pressed={Boolean(isFocusMode)} onClick={onToggleFocus}>
          <Maximize size={24} />
          <span>{isFocusMode ? 'Exit Focus' : 'Focus'}</span>
        </button>
      </div>
      {prefs && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Zoom" style={{ borderRight: 'none' }}>
          <button type="button" className={styles.largeToolBtn} onClick={prefs.zoomOut} aria-label="Zoom out">
            <ZoomOut size={24} />
            <span>Zoom Out</span>
          </button>
          <button type="button" className={styles.largeToolBtn} onClick={prefs.resetZoom}>
            <ZoomIn size={24} />
            <span>100%</span>
          </button>
          <button type="button" className={styles.largeToolBtn} onClick={prefs.zoomIn} aria-label="Zoom in">
            <ZoomIn size={24} />
            <span>Zoom In</span>
          </button>
        </div>
      )}
    </div>
  );
}
