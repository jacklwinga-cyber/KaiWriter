import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './MainLayout.module.css';
import { setShortcutsDialogOpen } from '../editor/shortcuts/shortcutsDialogState';
import { Search, Settings, User, ChevronLeft, Undo, Redo, Printer, X, ChevronRight, Lock, History } from 'lucide-react';
import { SettingsModal, ProfileModal } from '../ui/Modals';
import { LegacyPinProBanner } from '../ui/LegacyPinProBanner';
import { useAuth } from '../../contexts/AuthProvider';
import { createDocumentId } from '../../lib/ids';
import { FREE_DOCUMENT_LIMIT } from '../../lib/stripe';
import { useOpenDocumentFile } from '../../hooks/useOpenDocumentFile';
import type { SaveStatus, SyncStatus } from '../../contexts/EditorChromeContext';

const RIBBON_TABS = ['File', 'Home', 'Insert', 'Design', 'Layout', 'References', 'Review', 'View'] as const;

interface MainLayoutProps {
  children: React.ReactNode;
  /** A bar above the document that doesn't scroll with it (the ruler). */
  editorTopBar?: React.ReactNode;
  toolbar?: React.ReactNode;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  /** Extra tabs shown while relevant (e.g. Table while the cursor is in a table). */
  contextTabs?: string[];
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
  /** Opens "Tell me what you want to do". */
  onOpenTellMe?: () => void;
  onExportMarkdown?: () => void;
  onExportHtml?: () => void;
  onExportPdf?: () => void;
  /** Print with a preview (defaults to the browser's print). */
  onPrint?: () => void;
  onRequestUpgrade?: () => void;
  onOpenVersionHistory?: () => void;
}

export function MainLayout({
  children,
  editorTopBar,
  toolbar,
  activeTab = 'Home',
  onTabChange,
  contextTabs = [],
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
  onExportTxt,
  onOpenTellMe,
  onExportMarkdown,
  onExportHtml,
  onExportPdf,
  onPrint,
  onRequestUpgrade,
  onOpenVersionHistory,
}: MainLayoutProps) {
  const navigate = useNavigate();
  const openFile = useOpenDocumentFile(async () => {
    if (isPro) return true;
    const { countDocuments } = await import('../../lib/documentStore');
    if ((await countDocuments()) < FREE_DOCUMENT_LIMIT) return true;
    onRequestUpgrade?.();
    return false;
  });
  const { user } = useAuth();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileDefaultView, setProfileDefaultView] = useState<'main' | 'signin'>('main');
  const [isFileMenuOpen, setIsFileMenuOpen] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const fileTabRef = useRef<HTMLButtonElement>(null);
  // The File menu works from the keyboard: focus goes to its first item; arrows, Home/End and Escape.
  useEffect(() => {
    if (isFileMenuOpen) fileMenuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
  }, [isFileMenuOpen]);
  const onFileMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [...(fileMenuRef.current?.querySelectorAll<HTMLElement>(':scope > [role=menuitem], :scope > div > [role=menuitem]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      setIsFileMenuOpen(false);
      setShowExportMenu(false);
      if (e.key === 'Escape') fileTabRef.current?.focus();
    }
  };

  const saveLabel =
    saveStatus === 'saving'   ? 'Saving…' :
    saveStatus === 'unsaved'  ? 'Unsaved' :
    saveStatus === 'error'    ? 'Save failed' :
    saveStatus === 'recovered' ? 'Recovered' :
    'Saved';

  const openAccount = (view: 'main' | 'signin' = 'main') => {
    setProfileDefaultView(view);
    setIsProfileOpen(true);
  };

  return (
    <div className={styles.appContainer}>
      {openFile.input}
      <LegacyPinProBanner onSignIn={() => openAccount('signin')} />
      <div className={styles.titleBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className={styles.windowControls} aria-hidden="true">
            <div className={`${styles.windowControl} ${styles.close}`} />
            <div className={`${styles.windowControl} ${styles.minimize}`} />
            <div className={`${styles.windowControl} ${styles.maximize}`} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '12px' }}>
            <Link to="/app" className={styles.iconButton} title="Back to Dashboard">
              <ChevronLeft size={16} />
            </Link>

            <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', gap: '4px' }}>
              <span>AutoSave</span>
              <div style={{ width: '24px', height: '14px', background: '#fff', borderRadius: '10px', position: 'relative' }}>
                <div style={{ width: '10px', height: '10px', background: 'var(--accent-gold-light)', borderRadius: '50%', position: 'absolute', right: '2px', top: '2px' }} />
              </div>
            </div>

            <button type="button" className={styles.iconButton} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" style={{ opacity: canUndo ? 1 : 0.4 }}>
              <Undo size={20} />
            </button>
            <button type="button" className={styles.iconButton} onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)" style={{ opacity: canRedo ? 1 : 0.4 }}>
              <Redo size={20} />
            </button>
          </div>
        </div>

        <div className={styles.title} style={{ flex: 1, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <input
            type="text"
            value={documentName}
            onChange={(e) => onNameChange?.(e.target.value)}
            style={{ background: 'transparent', border: 'none', color: 'white', fontSize: '14px', textAlign: 'center', outline: 'none', minWidth: '200px' }}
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

        <div className={styles.titleActions} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button type="button" className={styles.iconButton} onClick={() => onExportPdf?.() ?? window.print()} title="Export to PDF">
            <Printer size={16} />
          </button>
          <button type="button" title="Account" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', border: 0, background: 'transparent', color: 'inherit', font: 'inherit', padding: '2px 4px', borderRadius: 6 }} onClick={() => openAccount()}>
            <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#fff', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <User size={16} style={{ color: 'var(--brand-primary)' }} aria-hidden />
            </div>
            <span style={{ fontSize: '12px' }}>{user?.displayName ?? 'Guest'}</span>
          </button>
          <button type="button" className={styles.iconButton} onClick={() => setIsSettingsOpen(true)} title="Settings">
            <Settings size={16} />
          </button>
        </div>
      </div>

      <div className={styles.ribbonContainer}>
        <div className={styles.ribbonTabs}>
          {[...RIBBON_TABS, ...contextTabs].map((tab) => (
            <div key={tab} style={{ position: 'relative' }}>
              <button
                type="button"
                ref={tab === 'File' ? fileTabRef : undefined}
                aria-haspopup={tab === 'File' ? 'menu' : undefined}
                aria-expanded={tab === 'File' ? isFileMenuOpen : undefined}
                aria-pressed={tab === 'File' ? undefined : activeTab === tab}
                className={`${styles.tab} ${activeTab === tab && tab !== 'File' ? styles.tabActive : ''}`}
                style={tab === 'File'
                  ? { backgroundColor: isFileMenuOpen ? 'var(--accent-light)' : 'transparent' }
                  : contextTabs.includes(tab) ? { color: 'var(--brand-primary)', fontWeight: 600 } : {}}
                onClick={() => {
                  if (tab === 'File') setIsFileMenuOpen(!isFileMenuOpen);
                  else {
                    setIsFileMenuOpen(false);
                    onTabChange?.(tab);
                  }
                }}
              >
                {tab}
              </button>

              {tab === 'File' && isFileMenuOpen && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={() => setIsFileMenuOpen(false)} />
                  <div className={styles.fileDropdown} role="menu" aria-label="File" ref={fileMenuRef} onKeyDown={onFileMenuKey}>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); navigate(`/doc/${createDocumentId()}`); }}>New Document</button>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); navigate('/app'); }}>New from Template…</button>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); void openFile.open(); }}>Open…</button>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); navigate('/app'); }}>Open Recent…</button>
                    <div className={styles.fileMenuDivider} role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.fileMenuItem}
                      onClick={() => {
                        setIsFileMenuOpen(false);
                        if (isPro) onOpenVersionHistory?.();
                        else onRequestUpgrade?.();
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                      <History size={14} aria-hidden /> Version History
                      {!isPro && <Lock size={12} style={{ marginLeft: 'auto', opacity: 0.7 }} aria-label="Pro" />}
                    </button>
                    <div className={styles.fileMenuDivider} role="separator" />
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); navigate('/app'); }}>
                      <X size={14} style={{ marginRight: '8px' }} aria-hidden /> Close
                    </button>
                    <div className={styles.fileMenuDivider} role="separator" />
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); onExportPdf?.() ?? window.print(); }}>Export as PDF…</button>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); if (onPrint) onPrint(); else window.print(); }}>Print…</button>
                    <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); setShortcutsDialogOpen(true); }}>Keyboard Shortcuts</button>
                    <div
                      style={{ position: 'relative' }}
                      onMouseEnter={() => setShowExportMenu(true)}
                      onMouseLeave={() => setShowExportMenu(false)}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={showExportMenu}
                        className={styles.fileMenuItem}
                        onClick={() => setShowExportMenu(!showExportMenu)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowRight') {
                            e.preventDefault();
                            e.stopPropagation();
                            setShowExportMenu(true);
                            const button = e.currentTarget;
                            setTimeout(() => (button.nextElementSibling?.querySelector('[role=menuitem]') as HTMLElement | null)?.focus(), 0);
                          }
                        }}
                      >
                        Export as… <ChevronRight size={14} style={{ marginLeft: 'auto' }} aria-hidden />
                      </button>
                      {showExportMenu && (
                        <div
                          role="menu"
                          aria-label="Export as"
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: '100%',
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '4px',
                            zIndex: 101,
                            minWidth: '200px',
                            boxShadow: 'var(--shadow-dropdown)',
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowLeft' || e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setShowExportMenu(false);
                              (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                            }
                          }}
                        >
                          <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); setShowExportMenu(false); onExportTxt?.(); }}>
                            Plain Text (.txt)
                          </button>
                          <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); setShowExportMenu(false); onExportMarkdown?.(); }}>
                            Markdown (.md)
                          </button>
                          <button type="button" role="menuitem" className={styles.fileMenuItem} onClick={() => { setIsFileMenuOpen(false); setShowExportMenu(false); onExportHtml?.(); }}>
                            Web Page (.html)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.fileMenuItem}
                            onClick={() => {
                              setIsFileMenuOpen(false);
                              setShowExportMenu(false);
                              if (isPro) onExportDocx?.();
                              else onRequestUpgrade?.();
                            }}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                          >
                            Word Document (.docx)
                            {!isPro && <Lock size={12} style={{ marginLeft: 'auto', opacity: 0.7 }} aria-label="Pro" />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
          {onOpenTellMe && (
            <button type="button" onClick={onOpenTellMe} aria-label="Tell me what you want to do (Alt+Q)" title="Tell me what you want to do (Alt+Q)"
              style={{ marginLeft: 12, alignSelf: 'center', display: 'flex', alignItems: 'center', gap: 6, padding: '3px 10px', minWidth: 200, borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-secondary)', fontSize: 12, cursor: 'text' }}>
              <Search size={13} aria-hidden /> Tell me what you want to do
            </button>
          )}
        </div>
        {toolbar}
      </div>

      <div className={styles.workspace}>
        {leftSidebar}
        <div className={styles.editorColumn}>
          {editorTopBar}
          <div className={styles.editorScrollArea} data-editor-scroll>
            {children}
          </div>
        </div>
        {rightSidebar}
      </div>

      {statusBar}

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        defaultView={profileDefaultView}
      />
    </div>
  );
}
