import { openHelp } from '../../lib/academy/help';
import { createPortal } from 'react-dom';
import { setTellMeOpen } from '../editor/shortcuts/tellMeState';
import { useRibbonFit } from './useRibbonFit';
import { setShortcutsDialogOpen } from '../editor/shortcuts/shortcutsDialogState';
import {ResizablePanel} from './ResizablePanel';
import { dispatchFileAction } from '../../lib/useFileActions';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './MainLayout.module.css';
import { User, ChevronLeft, ChevronUp, ChevronDown, Undo, Redo, Printer, Download, Share2, Search, ArrowLeftRight, Mail, CircleHelp } from 'lucide-react';
import { initialRibbonCollapsed, saveRibbonCollapsed, isToggleRibbonShortcut, TOGGLE_RIBBON_EVENT } from './ribbonCollapse';
import { ProfileModal } from '../ui/Modals';
import { LegacyPinProBanner } from '../ui/LegacyPinProBanner';
import {useAuth} from '../../contexts/useAuth';
import type { SaveStatus, SyncStatus } from '../../contexts/EditorChromeContext';

const RIBBON_TABS = ['File', 'Home', 'Insert', 'Design', 'Layout', 'References', 'Mailings', 'Mathematics', 'Review', 'View'] as const;

interface MainLayoutProps {
  children: React.ReactNode;
  readOnly?: boolean;
  toolbar?: React.ReactNode;
  /** A bar above the document that doesn't scroll with it (the ruler). */
  editorTopBar?: React.ReactNode;
  activeTab?: string;
  /** Extra tabs shown while relevant (Table Design and Table Layout while the cursor is in a table). */
  contextTabs?: string[];
  onTabChange?: (tab: string) => void;
  rightSidebar?: React.ReactNode;
  leftSidebar?: React.ReactNode;
  statusBar?: React.ReactNode;
  documentName?: string;
  onNameChange?: (name: string) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  saveStatus?: SaveStatus;
  syncStatus?: SyncStatus;
  isPro?: boolean;
  onExportDocx?: () => void;
  onExportTxt?: () => void;
  onExportFormat?: (format:'html'|'md'|'rtf') => void;
  /** Print (with preview and page range) or save a PDF. */
  onExportPdf?: (mode?: 'print' | 'export') => void;
  onRequestUpgrade?: () => void;
  onOpenVersionHistory?: () => void;
  onConvert?:()=>void;onMakePresentation?:()=>void;onShare?:()=>void;onSendExport?:()=>void;shareReady?:boolean;shareError?:string;
  onExportReview?:()=>void;
  onOpenImport?:()=>void;
  onOpenLibrary?:()=>void;
  onCheckDocument?:()=>void;
}

export function MainLayout({
  children,
  readOnly=false,
  toolbar,
  editorTopBar,
  activeTab = 'Home',
  contextTabs = [],
  onTabChange,
  rightSidebar,
  leftSidebar,
  statusBar,
  documentName = 'Untitled Document',
  onNameChange,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  saveStatus = 'saved',
  syncStatus = 'disabled' as SyncStatus,
  isPro = false,
  onExportDocx,
  onExportTxt, onExportFormat,
  onExportPdf,
  onRequestUpgrade,
  onOpenVersionHistory, onConvert, onMakePresentation, onShare, onSendExport, shareReady=true, shareError, onExportReview, onOpenImport, onOpenLibrary, onCheckDocument,
}: MainLayoutProps) {
  const { user } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileDefaultView, setProfileDefaultView] = useState<'main' | 'signin'>('main');
  const [isFileMenuOpen, setIsFileMenuOpen] = useState(false);
  // The tab strip scrolls sideways, which clips anything positioned inside it, so the
  // File menu is placed against the window, just under the File tab.
  const [fileMenuAt, setFileMenuAt] = useState<{ top: number; left: number } | null>(null);
  // Alt+Shift+R moves the keyboard from the document to the ribbon tabs (Tab and Enter from there).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR')) return;
      const tab = document.querySelector<HTMLElement>('button[data-kw-tab][data-kw-active]') ?? document.querySelector<HTMLElement>('button[data-kw-tab]');
      if (!tab) return;
      e.preventDefault();
      tab.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  useEffect(() => {
    if (!isFileMenuOpen) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsFileMenuOpen(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [isFileMenuOpen]);

  const saveLabel =
    saveStatus === 'saving'   ? 'Saving…' :
    saveStatus === 'unsaved'  ? 'Unsaved' :
    saveStatus === 'error'    ? 'Save failed' :
    saveStatus === 'recovered' ? 'Recovered' :
    'Saved in this workspace';

  const openAccount = (view: 'main' | 'signin' = 'main') => {
    setProfileDefaultView(view);
    setIsProfileOpen(true);
  };

  // When the tab strip has to scroll (Table Design and Table Layout added), keep the active tab, or the new tabs, in view.
  const tabStrip = useRef<HTMLDivElement>(null);
  const ribbonHost = useRef<HTMLDivElement>(null);
  useRibbonFit(ribbonHost, tabStrip);
  const [ribbonCollapsed, setRibbonCollapsedState] = useState(initialRibbonCollapsed);
  const setRibbonCollapsed = (next: boolean) => { setRibbonCollapsedState(next); saveRibbonCollapsed(next); };
  useEffect(() => {
    const toggle = () => setRibbonCollapsedState(current => { saveRibbonCollapsed(!current); return !current; });
    const onKey = (event: KeyboardEvent) => { if (isToggleRibbonShortcut(event)) { event.preventDefault(); toggle(); } };
    window.addEventListener('keydown', onKey);
    window.addEventListener(TOGGLE_RIBBON_EVENT, toggle);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(TOGGLE_RIBBON_EVENT, toggle); };
  }, []);
  // When the tabs don't all fit (Table Design and Table Layout added), the less used ones move
  // into a More menu at the end, as in Word for the web, so nothing is cut off or scrolled away.
  const [moreTabs, setMoreTabs] = useState<string[]>([]);
  const [moreOpen, setMoreOpen] = useState<{ top: number; left: number } | null>(null);
  const tabWidths = useRef(new Map<string, number>());
  const [fitTick, setFitTick] = useState(0);
  useEffect(() => {
    const strip = tabStrip.current;
    if (!strip || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setFitTick((n) => n + 1));
    ro.observe(strip);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const strip = tabStrip.current;
    if (!strip) return;
    for (const b of strip.querySelectorAll<HTMLButtonElement>('button[data-kw-tab]')) tabWidths.current.set(b.dataset.kwTab!, b.offsetWidth);
    const all = [...RIBBON_TABS, ...contextTabs] as string[];
    const gap = parseFloat(getComputedStyle(strip).columnGap) || 0;
    // The strip also holds Tell Me and the ribbon toggle; leave room for them.
    const others = [...strip.children].filter((el) => !el.querySelector('button[data-kw-tab]') && !(el as HTMLElement).dataset.kwMore)
      .reduce((sum, el) => sum + (el as HTMLElement).offsetWidth + gap, 0);
    const room = strip.clientWidth - others - 4;
    const width = (tabs: string[], more: boolean) => tabs.reduce((sum, t) => sum + (tabWidths.current.get(t) ?? 60) + gap, 0) + (more ? 64 + gap : 0);
    // Least used first; File, Home, the open tab and the table and picture tabs always stay.
    const order = ['Mathematics', 'Mailings', 'References', 'Review', 'View', 'Design', 'Layout', 'Insert'].filter((t) => t !== activeTab);
    const hidden: string[] = [];
    if (width(all, false) > room) {
      for (const t of order) {
        hidden.push(t);
        if (width(all.filter((x) => !hidden.includes(x)), true) <= room) break;
      }
    }
    setMoreTabs((prev) => (prev.join() === hidden.join() ? prev : hidden));
  }, [activeTab, contextTabs, fitTick]);

  return (
    <div className={styles.appContainer}>
      <LegacyPinProBanner onSignIn={() => openAccount('signin')} />
      <header className={styles.titleBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <div className={styles.windowControls}>
            <div className={`${styles.windowControl} ${styles.close}`} />
            <div className={`${styles.windowControl} ${styles.minimize}`} />
            <div className={`${styles.windowControl} ${styles.maximize}`} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '0px' }}>
            <Link to="/app" className={styles.iconButton} title="Back to Dashboard">
              <ChevronLeft size={16} />
            </Link>

            <span className={styles.compactBrand}>KaiWriter</span>

            <button type="button" data-kw-target="editor.undo" className={styles.iconButton} onClick={onUndo} disabled={!canUndo||readOnly} title="Undo (Ctrl+Z)" style={{ opacity: canUndo ? 1 : 0.4 }}>
              <Undo size={20} />
            </button>
            <button type="button" className={styles.iconButton} onClick={onRedo} disabled={!canRedo||readOnly} title="Redo (Ctrl+Y)" style={{ opacity: canRedo ? 1 : 0.4 }}>
              <Redo size={20} />
            </button>
          </div>
        </div>

        <div ref={tabStrip} data-kw-equation-tool="" className={`${styles.ribbonTabs} ${contextTabs.length ? styles.tabsCrowded : ''}`}>
          {[...RIBBON_TABS, ...contextTabs].filter((tab) => !moreTabs.includes(tab)).map((tab) => (
            <div key={tab} style={{ position: 'relative' }}>
              <button
                type="button"
                data-kw-tab={tab}
                data-kw-active={activeTab === tab ? '' : undefined}
                className={`${styles.tab} ${activeTab === tab && tab !== 'File' ? styles.tabActive : ''}`}
                style={tab === 'File' ? { backgroundColor: isFileMenuOpen ? 'var(--accent-light)' : 'transparent' } : contextTabs.includes(tab) ? { color: 'var(--accent-primary)', fontWeight: 600 } : {}}
                onClick={(event) => {
                  if (tab === 'File') {
                    const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
                    setFileMenuAt({ top: Math.round(r.bottom + 4), left: Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 336))) });
                    setIsFileMenuOpen(!isFileMenuOpen);
                  }
                  else {
                    setIsFileMenuOpen(false);
                    onTabChange?.(tab);
                    // Choosing a tab while the ribbon is collapsed shows it again.
                    if (ribbonCollapsed) setRibbonCollapsed(false);
                  }
                }}
                onDoubleClick={() => { if (tab !== 'File') setRibbonCollapsed(!ribbonCollapsed); }}
              >
                {tab}
              </button>

              {tab === 'File' && isFileMenuOpen && createPortal(
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={() => setIsFileMenuOpen(false)} />
                  <div className={styles.fileDropdown} aria-label="File actions" style={fileMenuAt ? { position: 'fixed', top: fileMenuAt.top, left: fileMenuAt.left, marginTop: 0, maxHeight: `calc(100vh - ${fileMenuAt.top + 12}px)` } : undefined}>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('new');}}>New document</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('template');}}>New from template…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('open');}}>Open…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('recent');}}>Open recent…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('save');}}>Save in KaiWriter</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('saveas');}}>Save Word document (.docx)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('save-template');}}>Save as template…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('readonly');}}>Toggle read-only view</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);setShortcutsDialogOpen(true);}}>Keyboard shortcuts (Ctrl+/)</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('compact');}}>Reduce file size — save compact copy…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('pagesetup');}}>Page setup…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('properties');}}>Document properties…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('calendar');}}>Calendar…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('close');}}>Close document</button>
                    <div className={styles.fileMenuDivider}/>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);if(isPro)onOpenVersionHistory?.();else onRequestUpgrade?.();}}>Browse version history…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onOpenImport?.();}}>Import Word / text file…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onOpenLibrary?.();}}>Business library…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onCheckDocument?.();}}>Check before sending…</button>
                    <div className={styles.fileMenuDivider}/>
<button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('backup');}}>Export protected workspace backup…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportDocx?.();}}>Export Word (.docx)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);dispatchFileAction('save-editable-backup');}}>Save KaiWriter backup (.kaiwriter)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportTxt?.();}}>Export plain text (.txt)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportFormat?.('html');}}>Export web document (.html)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportFormat?.('md');}}>Export Markdown (.md)…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportFormat?.('rtf');}}>Export Rich Text (.rtf)…</button>
                    {onMakePresentation&&<button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onMakePresentation();}}>Make a presentation from this document…</button>}
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onSendExport?.();}}>Send &amp; Export…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onShare?.();}}>Share…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);onExportReview?.();}}>Save review copy…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);if(onExportPdf)onExportPdf('export');else window.print();}}>Export as PDF…</button>
                    <button type="button" className={styles.fileMenuItem} onClick={()=>{setIsFileMenuOpen(false);if(onExportPdf)onExportPdf('print');else window.print();}}>Print… (Ctrl+P)</button>
                  </div>
                </>,
                document.body,
              )}
            </div>
          ))}
          {moreTabs.length > 0 && (
            <button type="button" data-kw-more="" data-kw-target="editor.tab.more" className={`${styles.tab} ${moreTabs.includes(activeTab) ? styles.tabActive : ''}`} aria-haspopup="menu" aria-expanded={Boolean(moreOpen)}
              title={`More tabs: ${moreTabs.join(', ')}`}
              onClick={(event) => {
                const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
                setMoreOpen(moreOpen ? null : { top: Math.round(r.bottom + 4), left: Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 200))) });
              }}>
              More ▾
            </button>
          )}
          {moreOpen && moreTabs.length > 0 && createPortal(
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={() => setMoreOpen(null)} />
              <div className={styles.fileDropdown} role="menu" aria-label="More tabs" style={{ position: 'fixed', top: moreOpen.top, left: moreOpen.left, marginTop: 0, minWidth: 180 }}>
                {RIBBON_TABS.filter((t) => moreTabs.includes(t)).map((t) => (
                  <button key={t} type="button" role="menuitem" data-kw-tab={t} className={styles.fileMenuItem}
                    onClick={() => { setMoreOpen(null); onTabChange?.(t); if (ribbonCollapsed) setRibbonCollapsed(false); }}>{t}</button>
                ))}
              </div>
            </>,
            document.body,
          )}
          <button type="button" className={styles.tab} onClick={() => setTellMeOpen(true)} title="Tell me what you want to do (Alt+Q)" aria-label="Tell me what you want to do"
            style={{ display: 'flex', alignItems: 'center', marginLeft: 4, color: 'var(--text-secondary)' }}>
            <Search size={15} aria-hidden />
          </button>
          <button type="button" className={styles.tab} onClick={() => openHelp()} title="Help on KaiWriter's tools (F1)" aria-label="Help" data-kw-help="kaiacademy"
            style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}>
            <CircleHelp size={15} aria-hidden />
          </button>
          <button type="button" className={styles.tab} onClick={() => setRibbonCollapsed(!ribbonCollapsed)}
            title={ribbonCollapsed ? 'Show the ribbon (Ctrl+F1)' : 'Collapse the ribbon (Ctrl+F1)'}
            aria-label={ribbonCollapsed ? 'Show the ribbon' : 'Collapse the ribbon'} aria-expanded={!ribbonCollapsed}
            style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}>
            {ribbonCollapsed ? <ChevronDown size={15} aria-hidden /> : <ChevronUp size={15} aria-hidden />}
          </button>
        </div>
        <div className={styles.title} style={{ flex: "0 1 240px", minWidth:0, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <input
            type="text"
            aria-label="Document title"
            readOnly={readOnly}
            value={documentName}
            onChange={(e) => onNameChange?.(e.target.value)}
            style={{ background: 'transparent', border: 'none', color: 'white', fontSize: '14px', textAlign: 'center', outline: 'none', minWidth: '70px', width:'150px', maxWidth:'100%' }}
          />
          <span style={{
                fontSize: '11px',
                color: saveStatus === 'error' ? '#fca5a5' :
                       saveStatus === 'recovered' ? '#86efac' :
                       'rgba(255,255,255,0.7)',
              }}>• {saveLabel}</span>
          {syncStatus !== 'disabled' && (
            <span style={{
              fontSize: '11px',
              marginLeft: '6px',
              color: syncStatus === 'sync_failed' ? '#fca5a5' :
                     syncStatus === 'synced'      ? 'rgba(255,255,255,0.5)' :
                     syncStatus === 'syncing'     ? 'rgba(255,255,255,0.7)' :
                                                    'rgba(255,255,255,0.4)',
            }}>
              {syncStatus === 'syncing'     ? '↑ Syncing…' :
               syncStatus === 'synced'      ? '✓ Synced' :
               syncStatus === 'sync_failed' ? '⚠ Sync failed' :
               syncStatus === 'offline'     ? '⚡ Offline' : null}
            </span>
          )}
        </div>

        <div className={styles.titleActions} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button type="button" className={styles.saveAction} onMouseDown={event=>event.preventDefault()} title="Save a Word document to your device" aria-label="Save" onClick={() => dispatchFileAction('saveas')}><Download size={16} aria-hidden="true"/><span className={styles.actionLabel}>Save</span></button>
          <button type="button" className={styles.shareAction} disabled={!shareReady} title={shareError||(!shareReady?'Preparing latest changes for sharing…':'Send a finished PDF using your device share menu')} aria-label={shareReady?'Share':'Preparing share'} onClick={() => onShare?.()}><Share2 size={16} aria-hidden="true"/><span className={styles.actionLabel}>{shareReady?'Share':'Preparing share…'}</span></button>
          <button type="button" className={styles.saveAction} aria-label="Send and export" title="Prepare PDF, Word and pictures to email or share" onClick={()=>onSendExport?.()}><Mail size={16} aria-hidden="true"/><span className={styles.actionLabel}>Send</span></button>
          <button type="button" className={styles.saveAction} aria-label="Convert" title="Convert to another format" data-kw-help="convert" onClick={()=>onConvert?.()}><ArrowLeftRight size={16} aria-hidden="true" className={styles.phoneOnly}/><span className={styles.actionLabel}>Convert</span></button>
          <button type="button" className={styles.iconButton} onClick={() => onExportPdf ? onExportPdf('print') : window.print()} title="Print (Ctrl+P)" aria-label="Print">
            <Printer size={16} />
          </button>
          <button type="button" aria-label="Account" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'white' }} onClick={() => openAccount()}>
            <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#fff', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <User size={16} style={{ color: 'var(--brand-primary)' }} />
            </div>
            <span style={{ fontSize: '12px' }}>{user?.displayName ?? 'Guest'}</span>
          </button>

        </div>
      </header>

      <div className={styles.ribbonContainer} role="region" aria-label="Ribbon" hidden={ribbonCollapsed} data-collapsed={ribbonCollapsed || undefined}>
        <div ref={ribbonHost} inert={readOnly&&!['View','Mathematics'].includes(activeTab??'')} style={{opacity:readOnly&&!['View','Mathematics'].includes(activeTab??'') ? .45 : 1}}>{toolbar}</div>
      </div>

      <div className={styles.workspace}>
        <ResizablePanel side="left" readOnly={readOnly}>{leftSidebar}</ResizablePanel>
        <main className={styles.editorColumn} aria-label="Document">
          <h1 className="kw-sr-only">{documentName || 'Untitled document'}</h1>
          {editorTopBar}
          <div className={styles.editorScrollArea} data-editor-scroll>
            {children}
          </div>
        </main>
        <ResizablePanel side="right" readOnly={readOnly}>{rightSidebar}</ResizablePanel>
      </div>

      {statusBar && <footer>{statusBar}</footer>}

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        defaultView={profileDefaultView}
      />
    </div>
  );
}
