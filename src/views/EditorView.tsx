import { $getSelection, $isNodeSelection } from 'lexical';
import { $isImageNode } from '../components/editor/nodes/ImageNode';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { Ruler } from '../components/editor/ruler/Ruler';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthProvider';
import {
  downloadBlob,
  downloadText,
  exportFilename,
  lexicalToPlainText,
} from '../lib/exportPlainText';
import { reportImageError as showEditorNotice } from '../components/editor/imageInsert';
import { CompareDialog } from '../components/editor/review/CompareDialog';
import { AccessibilityPlugin } from '../components/editor/review/AccessibilityPlugin';
import { ProUpgradeModal, VersionHistoryModal, BrandSettingsModal, HeaderFooterModal } from '../components/ui/Modals';
import { EDITOR_NODES } from '../components/editor/nodes/editorNodes';
import { MainLayout } from '../components/layout/MainLayout';
import { EditorCanvas } from '../components/editor/EditorCanvas';
import { ToolbarPlugin } from '../components/editor/ToolbarPlugin';
import { StylesSidebarPlugin } from '../components/editor/plugins/StylesSidebarPlugin';
import { FindReplacePlugin } from '../components/editor/plugins/FindReplacePlugin';
import { AutoFormatPlugin } from '../components/editor/plugins/AutoFormatPlugin';
import { PastePlugin } from '../components/editor/plugins/PastePlugin';
import { ListFormatPlugin } from '../components/editor/plugins/ListFormatPlugin';
import { StylesPlugin } from '../components/editor/plugins/StylesPlugin';
import { TextToolsPlugin } from '../components/editor/plugins/TextToolsPlugin';
import { StatusBarPlugin } from '../components/editor/plugins/StatusBarPlugin';
import { NavigationSidebarPlugin } from '../components/editor/plugins/NavigationSidebarPlugin';
import { DocumentSavePlugin } from '../components/editor/plugins/DocumentSavePlugin';
import { TrackChangesPlugin } from '../components/editor/plugins/TrackChangesPlugin';
import { TableDesignPlugin } from '../components/editor/plugins/TableDesignPlugin';
import { $tableContext } from '../components/editor/table/tableActions';
import { LiveProofreadPlugin } from '../components/editor/plugins/LiveProofreadPlugin';
import { KeyboardShortcutsPlugin } from '../components/editor/plugins/KeyboardShortcutsPlugin';
import { WordShortcutsPlugin } from '../components/editor/shortcuts/WordShortcutsPlugin';
import { MiniToolbarPlugin } from '../components/editor/plugins/MiniToolbarPlugin';
import { ContextMenuPlugin } from '../components/editor/plugins/ContextMenuPlugin';
import { ShortcutsDialog } from '../components/editor/shortcuts/ShortcutsDialog';
import { TellMe } from '../components/editor/shortcuts/TellMe';
import { setTellMeOpen, type TellMeAction } from '../components/editor/shortcuts/tellMeState';
import { EditorChromeProvider, useEditorChrome } from '../contexts/EditorChromeContext';
import { CommentsSidebarPlugin } from '../components/editor/plugins/CommentsSidebarPlugin';
import { CommentsPlugin } from '../components/editor/comments/CommentsPlugin';
import { WritingAssistSidebarPlugin, type AssistTab } from '../components/editor/plugins/WritingAssistSidebarPlugin';
import { BrandHeader } from '../components/editor/BrandHeader';
import type { DocumentBranding } from '../lib/branding';
import { getTemplateById, getTemplateContent } from '../data/templates';
import { EditorPreferencesProvider, useEditorPreferences } from '../contexts/EditorPreferencesContext';
import { SearchPalette, useSearchPalette } from '../components/ui/SearchPalette';
import { KaiAssistModal } from '../components/ui/KaiAssistModal';
import {
  applyTemplateAssistToEditor,
  countPlaceholdersInEditor,
  requestTemplateAssist,
} from '../lib/aiTemplateAssist';
import { getPlainTextFromEditor } from '../lib/plainTextMap';
import { getDocument, migrateFromLocalStorage, saveDocument, updateDocumentName, updateDocumentPageSetup } from '../lib/documentStore';
import editorStyles from '../components/editor/Editor.module.css';
import commentStyles from '../components/editor/comments/comments.module.css';
import { DOCUMENT_UPDATED_EVENT, type DocumentUpdatedDetail } from '../lib/syncOutbox';
import { normalizePageSetup, pagePixels, type PageSetup } from '../lib/pageSetup';
import type { PdfComment } from '../lib/pdfDocument';
import { PrintDialog, type PrintOptions } from '../components/editor/print/PrintDialog';
import {
  clearRecoverySnapshot,
  hasNewerRecovery,
  loadRecoverySnapshot,
} from '../lib/recoveryStore';

const editorTheme = {
  mark: commentStyles.commentMark,
  paragraph: editorStyles.paragraph,
  quote: editorStyles.quote,
  code: editorStyles.code,
  text: {
    bold: editorStyles.textBold,
    italic: editorStyles.textItalic,
    underline: editorStyles.textUnderline,
    strikethrough: editorStyles.textStrikethrough,
    code: editorStyles.textCode,
  },
  list: {
    ul: editorStyles.ul,
    ol: editorStyles.ol,
    listitem: editorStyles.listitem,
    nested: { listitem: editorStyles.nestedListItem },
    // Lexical cycles through these by depth.
    olDepth: [editorStyles.olDepth1, editorStyles.olDepth2, editorStyles.olDepth3],
    ulDepth: [editorStyles.ulDepth1, editorStyles.ulDepth2, editorStyles.ulDepth3],
    listitemChecked: editorStyles.listItemChecked,
    listitemUnchecked: editorStyles.listItemUnchecked,
  },
  table: editorStyles.table,
  tableCell: editorStyles.tableCell,
  tableCellHeader: editorStyles.tableCellHeader,
  tableRow: editorStyles.tableRow,
  image: editorStyles.image,
  hr: editorStyles.hr,
  hrSelected: editorStyles.hrSelected,
  tab: editorStyles.tab,
};


function EditorWorkspace({
  documentId,
  templateId,
  initialEditorState,
  initialName,
  initialBranding,
  initialPageSetup,
  recoveryContent,
  recoveryName,
  onDismissRecovery,
}: {
  documentId: string;
  templateId?: string;
  initialEditorState?: string;
  initialName: string;
  initialBranding?: DocumentBranding;
  initialPageSetup?: PageSetup;
  recoveryContent?: string | null;
  recoveryName?: string;
  onDismissRecovery?: () => void;
}) {
  const [activeTab, setActiveTab] = useState('Home');
  const [documentName, setDocumentName] = useState(initialName);
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [pageSetup, setPageSetup] = useState<PageSetup>(() => normalizePageSetup(initialPageSetup));
  const updatePageSetup = (patch: Partial<PageSetup>) => {
    const next = normalizePageSetup({ ...pageSetup, ...patch });
    setPageSetup(next);
    void updateDocumentPageSetup(documentId, next);
  };
  const { pageSize, orientation, margins } = pageSetup;
  const setPageSize = (value: string) => updatePageSetup({ pageSize: value as PageSetup['pageSize'] });
  const setOrientation = (value: string) => updatePageSetup({ orientation: value as PageSetup['orientation'] });
  const setMargins = (value: string) => updatePageSetup({ margins: value as PageSetup['margins'] });

  const pagePx = pagePixels(pageSetup);
  const pageWidth = `${pagePx.width}px`;
  const pageHeight = `${pagePx.height}px`;
  const pagePadding = `${pagePx.top}px ${pagePx.right}px ${pagePx.bottom}px ${pagePx.left}px`;

  const initialConfig = useMemo(() => ({
    namespace: 'KaiWriter',
    theme: editorTheme,
    editorState: initialEditorState,
    nodes: EDITOR_NODES,
    onError: (error: Error) => console.error(error),
  }), [initialEditorState]);

  const handleNameChange = (newName: string) => {
    setDocumentName(newName);
    void updateDocumentName(documentId, newName);
  };

  // A rename on another device arrives with the pulled document.
  useEffect(() => {
    const onDocumentUpdated = (event: Event) => {
      const detail = (event as CustomEvent<DocumentUpdatedDetail>).detail;
      if (detail.id !== documentId) return;
      setDocumentName(detail.name);
      setPageSetup(normalizePageSetup(detail.pageSetup));
    };
    window.addEventListener(DOCUMENT_UPDATED_EVENT, onDocumentUpdated);
    return () => window.removeEventListener(DOCUMENT_UPDATED_EVENT, onDocumentUpdated);
  }, [documentId]);

  return (
    <EditorPreferencesProvider>
      <LexicalComposer initialConfig={initialConfig} key={documentId}>
        <EditorChromeProvider>
          <EditorLayout
          activeTab={activeTab}
          onTabChange={setActiveTab}
          documentName={documentName}
          onNameChange={handleNameChange}
          documentId={documentId}
          templateId={templateId}
          pageSize={pageSize}
          setPageSize={setPageSize}
          orientation={orientation}
          setOrientation={setOrientation}
          margins={margins}
          setMargins={setMargins}
          isLeftSidebarOpen={isLeftSidebarOpen}
          setIsLeftSidebarOpen={setIsLeftSidebarOpen}
          isRightSidebarOpen={isRightSidebarOpen}
          setIsRightSidebarOpen={setIsRightSidebarOpen}
          isFocusMode={isFocusMode}
          setIsFocusMode={setIsFocusMode}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          pagePadding={pagePadding}
          pageSetup={pageSetup}
          onPageSetupChange={updatePageSetup}
          initialBranding={initialBranding}
          recoveryContent={recoveryContent}
          recoveryName={recoveryName}
          onDismissRecovery={onDismissRecovery}
        />
        </EditorChromeProvider>
      </LexicalComposer>
    </EditorPreferencesProvider>
  );
}

function EditorLayout({
  activeTab, onTabChange, documentName, onNameChange, documentId, templateId,
  pageSize, setPageSize, orientation, setOrientation, margins, setMargins,
  isLeftSidebarOpen, setIsLeftSidebarOpen, isRightSidebarOpen, setIsRightSidebarOpen,
  isFocusMode, setIsFocusMode, pageWidth, pageHeight, pagePadding, pageSetup, onPageSetupChange,
  initialBranding, recoveryContent, recoveryName, onDismissRecovery,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  documentName: string;
  onNameChange: (name: string) => void;
  documentId: string;
  templateId?: string;
  pageSize: string;
  setPageSize: (s: string) => void;
  orientation: string;
  setOrientation: (s: string) => void;
  margins: string;
  setMargins: (s: string) => void;
  isLeftSidebarOpen: boolean;
  setIsLeftSidebarOpen: (v: boolean) => void;
  isRightSidebarOpen: boolean;
  setIsRightSidebarOpen: (v: boolean) => void;
  isFocusMode: boolean;
  setIsFocusMode: (v: boolean) => void;
  pageWidth: string;
  pageHeight: string;
  pagePadding: string;
  pageSetup: PageSetup;
  onPageSetupChange: (patch: Partial<PageSetup>) => void;
  initialBranding?: DocumentBranding;
  recoveryContent?: string | null;
  recoveryName?: string;
  onDismissRecovery?: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const { isPro, accessToken, user } = useAuth();
  const { zoom, viewMode, setViewMode, liveProofreading, setLiveProofreading, disableSpellCheck, languageToolCode, showRuler, showFormattingMarks, showGridlines, setShowFormattingMarks, setShowGridlines } = useEditorPreferences();
  const { canUndo, canRedo, undo, redo, saveStatus, setSaveStatus, syncStatus, pageInfo } = useEditorChrome();
  const [isSearchOpen, , closeSearch] = useSearchPalette();
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isBrandSettingsOpen, setIsBrandSettingsOpen] = useState(false);
  const [isHeaderFooterOpen, setIsHeaderFooterOpen] = useState(false);
  const trackChangesKey = `kaiwriter-track-changes:${documentId}`;
  const [trackChanges, setTrackChanges] = useState(() => {
    try {
      return localStorage.getItem(trackChangesKey) === '1';
    } catch {
      return false;
    }
  });
  const [changeCount, setChangeCount] = useState(0);
  const toggleTrackChanges = () => {
    const next = !trackChanges;
    setTrackChanges(next);
    if (next) {
      // Say plainly what is and isn't recorded.
      showEditorNotice(
        'Track Changes is on: typing, deleting, paragraph breaks, character formatting and pictures are tracked. Paragraph formatting (styles, alignment, indents, spacing) is not tracked, and table rows and columns can\u2019t be changed until it\u2019s off.',
      );
    }
    try {
      if (next) localStorage.setItem(trackChangesKey, '1');
      else localStorage.removeItem(trackChangesKey);
    } catch {
      // per-device preference only
    }
  };
  const [isKaiAssistOpen, setIsKaiAssistOpen] = useState(false);
  const [showAssistBanner, setShowAssistBanner] = useState(true);
  const [placeholderCount, setPlaceholderCount] = useState(0);
  const [branding, setBranding] = useState<DocumentBranding | undefined>(initialBranding);
  const templateMeta = templateId ? getTemplateById(templateId) : undefined;
  const [leftPane, setLeftPane] = useState<'navigation' | 'comments' | 'writing'>('navigation');
  const [writingAssistSession, setWritingAssistSession] = useState(0);
  const [writingAssistTab, setWritingAssistTab] = useState<AssistTab>('grammar');
  const [writingAssistAutoRun, setWritingAssistAutoRun] = useState(false);

  // Read Mode is for reading, as in Word: typing is off until "Edit Document".
  useEffect(() => {
    editor.setEditable(viewMode !== 'read');
    return () => editor.setEditable(true);
  }, [editor, viewMode]);

  // The Table Design and Table Layout tabs are offered while the cursor is in a table (and stay while open);
  // the Picture Format tab while a picture is selected.
  const [inTable, setInTable] = useState(false);
  const [pictureKey, setPictureKey] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      setInTable(editor.read(() => $tableContext() !== null));
      setPictureKey(editor.read(() => {
        const selection = $getSelection();
        const nodes = $isNodeSelection(selection) ? selection.getNodes() : [];
        return nodes.length === 1 && $isImageNode(nodes[0]) ? nodes[0].getKey() : null;
      }));
    };
    read();
    // Braces matter: Lexical treats a listener's return value as a cleanup function.
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);

  const openWritingAssist = (tab: AssistTab, autoRun = true) => {
    setWritingAssistTab(tab);
    setWritingAssistAutoRun(autoRun);
    setWritingAssistSession((n) => n + 1);
    setLeftPane('writing');
    setIsLeftSidebarOpen(true);
    onTabChange('Review');
  };

  useEffect(() => {
    const updatePlaceholders = () => {
      setPlaceholderCount(countPlaceholdersInEditor(editor));
    };
    updatePlaceholders();
    return editor.registerUpdateListener(updatePlaceholders);
  }, [editor]);

  useEffect(() => {
    if (!templateId) return;
    const key = `kai-assist-offered-${documentId}`;
    if (sessionStorage.getItem(key)) return;
    const count = countPlaceholdersInEditor(editor);
    if (templateId === 'storyboard' || count >= 6) {
      setIsKaiAssistOpen(true);
      sessionStorage.setItem(key, '1');
    }
  }, [templateId, documentId, editor]);

  const persistDocument = async (content: string, nextBranding = branding) => {
    await saveDocument({
      id: documentId,
      name: documentName,
      lastModified: Date.now(),
      content,
      templateId,
      branding: nextBranding,
    });
  };

  const handleKaiAssistGenerate = async (brief: string) => {
    const plainText = getPlainTextFromEditor(editor);
    const result = await requestTemplateAssist({
      templateId,
      brief,
      plainText,
      accessToken,
    });
    applyTemplateAssistToEditor(editor, result);
    const content = JSON.stringify(editor.getEditorState().toJSON());
    await persistDocument(content);
    setShowAssistBanner(false);
  };

  const handleExportDocx = async () => {
    if (!isPro) {
      setIsUpgradeOpen(true);
      return;
    }
    const { lexicalToDocxBlob } = await import('../lib/exportDocx');
    const json = editor.getEditorState().toJSON();
    const { listComments } = await import('../lib/commentStore');
    // Comments go into the Word file as Word comments (with replies and resolved state).
    const comments = await listComments(documentId).catch(() => []);
    const blob = await lexicalToDocxBlob(json, documentName, branding, pageSetup, { comments });
    downloadBlob(blob, exportFilename(documentName, 'docx'));
  };

  const handleExportTxt = () => {
    const json = editor.getEditorState().toJSON();
    downloadText(lexicalToPlainText(json), exportFilename(documentName, 'txt'));
  };

  const handleExportMarkdown = async () => {
    const { editorStateToMarkdown } = await import('../lib/markdownDocument');
    downloadBlob(new Blob([editorStateToMarkdown(editor.getEditorState().toJSON())], { type: 'text/markdown;charset=utf-8' }), exportFilename(documentName, 'md'));
  };

  const handleExportHtml = async () => {
    const { editorStateToHtml } = await import('../lib/markdownDocument');
    downloadBlob(new Blob([editorStateToHtml(editor.getEditorState().toJSON(), documentName)], { type: 'text/html;charset=utf-8' }), exportFilename(documentName, 'html'));
  };

  const toggleFocus = () => {
    setIsFocusMode(!isFocusMode);
    if (!isFocusMode) {
      setIsLeftSidebarOpen(false);
      setIsRightSidebarOpen(false);
    }
  };
  const tellMeActions: TellMeAction[] = [
    { label: 'Print', keywords: 'printer paper', run: () => void openPrintDialog('print') },
    { label: 'Export as PDF', keywords: 'save download pdf', run: () => void handleExportPdf() },
    { label: 'Export as Word document', keywords: 'save download docx microsoft', run: () => void handleExportDocx() },
    { label: 'Export as Markdown', keywords: 'save download md', run: () => void handleExportMarkdown() },
    { label: 'Export as web page', keywords: 'save download html', run: () => void handleExportHtml() },
    { label: 'Export as plain text', keywords: 'save download txt', run: handleExportTxt },
    { label: 'Styles pane', keywords: 'modify style', run: () => setIsRightSidebarOpen(true) },
    { label: 'Navigation pane', keywords: 'headings outline', run: () => { setLeftPane('navigation'); setIsLeftSidebarOpen(true); } },
    { label: 'Show comments', keywords: 'comments pane', run: () => { setLeftPane('comments'); setIsLeftSidebarOpen(true); } },
    { label: 'Track changes on or off', keywords: 'revisions markup', run: toggleTrackChanges },
    { label: 'Compare documents', keywords: 'combine versions difference', run: () => setIsCompareOpen(true) },
    { label: 'Spelling and grammar', keywords: 'proofread check spell', run: () => openWritingAssist('grammar', true) },
    { label: 'Rewrite', keywords: 'paraphrase ai', run: () => openWritingAssist('rewrite', false) },
    { label: 'Header and footer', keywords: 'page numbers', run: () => setIsHeaderFooterOpen(true) },
    { label: 'Insert picture', keywords: 'image photo', run: () => onTabChange('Insert') },
    { label: 'Page setup', keywords: 'margins orientation size paper layout indent spacing', run: () => onTabChange('Layout') },
    { label: 'Page colour, watermark and page borders', keywords: 'design background color watermark border branding', run: () => onTabChange('Design') },
    { label: 'Focus mode', keywords: 'distraction free', run: toggleFocus },
    { label: 'Read mode', keywords: 'reading view', run: () => setViewMode('read') },
    { label: 'Print layout', keywords: 'pages view', run: () => setViewMode('print') },
    { label: 'Web layout', keywords: 'view', run: () => setViewMode('web') },
    { label: 'Show or hide formatting marks', keywords: 'paragraph marks pilcrow ¶ nonprinting characters', run: () => setShowFormattingMarks(!showFormattingMarks) },
    { label: 'Show or hide table gridlines', keywords: 'view gridlines borders', run: () => setShowGridlines(!showGridlines) },
    { label: 'Version history', keywords: 'restore previous', run: () => (isPro ? setIsVersionHistoryOpen(true) : setIsUpgradeOpen(true)) },
  ];

  // Print and Export as PDF open the same dialog, with a preview of the PDF.
  const [printDialog, setPrintDialog] = useState<null | { mode: 'print' | 'export'; hasMarkup: boolean; comments: PdfComment[] }>(null);
  const openPrintDialog = async (mode: 'print' | 'export') => {
    const json = JSON.stringify(editor.getEditorState().toJSON());
    let comments: PdfComment[] = [];
    try {
      const { listComments } = await import('../lib/commentStore');
      comments = (await listComments(documentId)).filter((c) => !c.resolved).sort((a, b) => a.createdAt - b.createdAt);
    } catch {
      // Comments are optional here.
    }
    setPrintDialog({ mode, hasMarkup: /"type":"tracked-(insert|delete)"/.test(json), comments });
  };
  const handleExportPdf = () => openPrintDialog('export');
  const printComments = printDialog?.comments;
  const makePrintPdf = useCallback(async (options: PrintOptions) => {
    const { lexicalToPdfBlob } = await import('../lib/exportPdf');
    return lexicalToPdfBlob(editor.getEditorState().toJSON(), documentName, branding, pageSetup, {
      markup: options.markup,
      comments: options.comments ? printComments ?? [] : [],
    });
  }, [editor, documentName, branding, pageSetup, printComments]);
  const openPrintRef = useRef(openPrintDialog);
  useEffect(() => { openPrintRef.current = openPrintDialog; });
  useEffect(() => {
    // Ctrl/Cmd+P: KaiWriter's print, with its preview (the browser's would print the screen).
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void openPrintRef.current('print');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const handleRestoreFromCrash = () => {
    if (!recoveryContent) return;
    const state = editor.parseEditorState(recoveryContent);
    editor.setEditorState(state);
    void persistDocument(recoveryContent);
    setSaveStatus('recovered');
    onDismissRecovery?.();
  };

  const handleRestoreVersion = (content: string) => {
    const state = editor.parseEditorState(content);
    editor.setEditorState(state);
    void persistDocument(content);
  };

  const handleSaveBranding = (next: DocumentBranding) => {
    setBranding(next);
    const content = JSON.stringify(editor.getEditorState().toJSON());
    void persistDocument(content, next);
  };

  const currentContent = JSON.stringify(editor.getEditorState().toJSON());

  const leftSidebar = isLeftSidebarOpen && !isFocusMode ? (
    leftPane === 'comments' ? (
      <CommentsSidebarPlugin
        documentId={documentId}
        onClose={() => setIsLeftSidebarOpen(false)}
      />
    ) : leftPane === 'writing' ? (
      <WritingAssistSidebarPlugin
        key={writingAssistSession}
        initialTab={writingAssistTab}
        autoRun={writingAssistAutoRun}
        trackChanges={trackChanges}
        author={user?.displayName || 'Guest'}
        onClose={() => setIsLeftSidebarOpen(false)}
      />
    ) : (
      <NavigationSidebarPlugin onClose={() => setIsLeftSidebarOpen(false)} />
    )
  ) : null;

  return (
    <>
      <MainLayout
        activeTab={activeTab}
        onTabChange={onTabChange}
        contextTabs={[
          ...(inTable || activeTab === 'Table Design' || activeTab === 'Table Layout' ? ['Table Design', 'Table Layout'] : []),
          ...(pictureKey || activeTab === 'Picture Format' ? ['Picture Format'] : []),
        ]}
        documentName={documentName}
        onNameChange={onNameChange}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        saveStatus={saveStatus}
        syncStatus={syncStatus}
        isPro={isPro}
        onExportDocx={() => void handleExportDocx()}
        onExportTxt={handleExportTxt}
        onOpenTellMe={() => setTellMeOpen(true)}
        onExportMarkdown={() => void handleExportMarkdown()}
        onExportHtml={() => void handleExportHtml()}
        onExportPdf={() => void handleExportPdf()}
        onPrint={() => void openPrintDialog('print')}
        onRequestUpgrade={() => setIsUpgradeOpen(true)}
        onOpenVersionHistory={() => setIsVersionHistoryOpen(true)}
        toolbar={
          <ToolbarPlugin
            activeTab={activeTab}
            pictureKey={pictureKey}
            pageSize={pageSize}
            setPageSize={setPageSize}
            orientation={orientation}
            setOrientation={setOrientation}
            margins={margins}
            setMargins={setMargins}
            pageSetup={pageSetup}
            onPageSetupChange={onPageSetupChange}
            onOpenStyles={() => setIsRightSidebarOpen(true)}
            onOpenNavigation={() => {
              setLeftPane('navigation');
              setIsLeftSidebarOpen(true);
            }}
            onOpenComments={() => {
              setLeftPane('comments');
              setIsLeftSidebarOpen(true);
            }}
            onOpenCompare={() => setIsCompareOpen(true)}
            onOpenProofread={() => openWritingAssist('grammar', true)}
            onOpenWritingSuggestions={() => openWritingAssist('suggestions', true)}
            onOpenRewrite={() => openWritingAssist('rewrite', false)}
            onOpenKaiAssist={() => setIsKaiAssistOpen(true)}
            onOpenBranding={() => setIsBrandSettingsOpen(true)}
            onOpenHeaderFooter={() => setIsHeaderFooterOpen(true)}
            trackChanges={trackChanges}
            onToggleTrackChanges={toggleTrackChanges}
            changeCount={changeCount}
            liveProofreading={liveProofreading}
            onToggleLiveProofreading={() => setLiveProofreading(!liveProofreading)}
            isPro={isPro}
            onRequestUpgrade={() => setIsUpgradeOpen(true)}
            isFocusMode={isFocusMode}
            onToggleFocus={() => {
              setIsFocusMode(!isFocusMode);
              if (!isFocusMode) {
                setIsLeftSidebarOpen(false);
                setIsRightSidebarOpen(false);
              }
            }}
          />
        }
        editorTopBar={viewMode === 'read' ? (
          <div className={editorStyles.readBanner} role="status">
            <span>Read Mode: the document can’t be changed here.</span>
            <button type="button" onClick={() => setViewMode('print')}>Edit Document</button>
          </div>
        ) : viewMode === 'print' && showRuler ? (
          <Ruler pageWidth={pagePixels(pageSetup).width} marginLeft={pagePixels(pageSetup).left} marginRight={pagePixels(pageSetup).right} />
        ) : null}
        rightSidebar={isRightSidebarOpen && !isFocusMode ? <StylesSidebarPlugin onClose={() => setIsRightSidebarOpen(false)} /> : null}
        leftSidebar={leftSidebar}
        statusBar={(
          <StatusBarPlugin
            isFocusMode={isFocusMode}
            onToggleFocus={() => {
              setIsFocusMode(!isFocusMode);
              if (!isFocusMode) {
                setIsLeftSidebarOpen(false);
                setIsRightSidebarOpen(false);
              }
            }}
          />
        )}
      >
        <div
          className={`${editorStyles.editorScrollInner} ${viewMode === 'web' ? editorStyles.editorScrollInnerWeb : ''} ${viewMode === 'read' ? editorStyles.editorScrollInnerRead : ''} ${showFormattingMarks ? editorStyles.showMarks : ''} ${showGridlines ? editorStyles.showGridlines : ''}`}
          style={{
            '--page-width': pageWidth,
            '--page-min-height': pageHeight,
            '--page-padding': pagePadding,
            '--page-pad-left': `${pagePixels(pageSetup).left}px`,
            '--page-pad-right': `${pagePixels(pageSetup).right}px`,
            '--editor-zoom': String(zoom / 100),
          } as React.CSSProperties}
        >
          {recoveryContent && (
            <div className={editorStyles.recoveryBanner}>
              <span>⚠️ Unsaved content recovered{recoveryName ? ` for “${recoveryName}”` : ' from a previous session'}.</span>
              <button type="button" onClick={handleRestoreFromCrash}>Restore</button>
              <button type="button" className={editorStyles.assistDismiss} onClick={onDismissRecovery}>Discard</button>
            </div>
          )}
          {showAssistBanner && placeholderCount >= 3 && (
            <div className={editorStyles.assistBanner}>
              <p>
                This template has <strong>{placeholderCount}</strong> fields to fill.
                {templateMeta?.name ? ` (${templateMeta.name})` : ''}
                {' '}Use <strong>Kai Assist</strong> on the Review tab to auto-fill text
                {templateId === 'storyboard' ? ' and generate storyboard images' : ''}.
              </p>
              <button type="button" onClick={() => setIsKaiAssistOpen(true)}>Open Kai Assist</button>
              <button type="button" className={editorStyles.assistDismiss} onClick={() => setShowAssistBanner(false)}>Dismiss</button>
            </div>
          )}
          <div
            className={`${editorStyles.pageStack} ${viewMode === 'web' ? editorStyles.pageStackWeb : ''}`}
            data-page-stack
          >
            <BrandHeader branding={branding} />
            <EditorCanvas pageSetup={pageSetup} title={documentName} />
          </div>
        </div>
        <SearchPalette isOpen={isSearchOpen} onClose={closeSearch} />
      </MainLayout>
      <DocumentSavePlugin documentId={documentId} documentName={documentName} templateId={templateId} isPro={isPro} branding={branding} />
      <TrackChangesPlugin enabled={trackChanges} author={user?.displayName || 'Guest'} onChangeCount={setChangeCount} />
      <CommentsPlugin documentId={documentId} author={user?.displayName || 'Guest'} userId={user?.id ?? null} />
      <AccessibilityPlugin pageColor={pageSetup.pageColor} />
      <TableDesignPlugin trackChanges={trackChanges} onOpenTableTab={() => onTabChange('Table Layout')} />
      <LiveProofreadPlugin
        // Paused while the Review panel shows its own (fuller) results.
        enabled={liveProofreading && !disableSpellCheck && !(leftPane === 'writing' && isLeftSidebarOpen && !isFocusMode)}
        languageCode={languageToolCode}
        userId={user?.id ?? null}
      />
      <FindReplacePlugin trackChanges={trackChanges} author={user?.displayName || 'Guest'} />
      <AutoFormatPlugin trackChanges={trackChanges} userId={user?.id ?? null} />
      <PastePlugin />
      <ListFormatPlugin trackChanges={trackChanges} />
      <StylesPlugin />
      <TextToolsPlugin trackChanges={trackChanges} />
      <WordShortcutsPlugin />
      <MiniToolbarPlugin />
      <ContextMenuPlugin />
      <ShortcutsDialog />
      <TellMe actions={tellMeActions} />
      <KeyboardShortcutsPlugin
        onProofread={() => openWritingAssist('grammar', true)}
        onRewrite={() => openWritingAssist('rewrite', false)}
      />
      {printDialog && (
        <PrintDialog
          mode={printDialog.mode}
          makePdf={makePrintPdf}
          currentPage={pageInfo.current}
          hasMarkup={printDialog.hasMarkup}
          commentCount={printDialog.comments.length}
          onExport={(blob) => downloadBlob(blob, exportFilename(documentName, 'pdf'))}
          onClose={() => setPrintDialog(null)}
        />
      )}
      <ProUpgradeModal isOpen={isUpgradeOpen} onClose={() => setIsUpgradeOpen(false)} />
      <HeaderFooterModal
        isOpen={isHeaderFooterOpen}
        onClose={() => setIsHeaderFooterOpen(false)}
        pageSetup={pageSetup}
        onSave={onPageSetupChange}
      />
      {isCompareOpen && (
        <CompareDialog
          documentId={documentId}
          documentName={documentName}
          getContent={() => JSON.stringify(editor.getEditorState().toJSON())}
          pageSetup={pageSetup}
          author={user?.displayName ?? 'Guest'}
          isPro={isPro}
          onRequestUpgrade={() => { setIsCompareOpen(false); setIsUpgradeOpen(true); }}
          onClose={() => setIsCompareOpen(false)}
        />
      )}
      <VersionHistoryModal
        isOpen={isVersionHistoryOpen}
        onClose={() => setIsVersionHistoryOpen(false)}
        documentId={documentId}
        documentName={documentName}
        isPro={isPro}
        currentContent={currentContent}
        onRestore={handleRestoreVersion}
        onRequestUpgrade={() => {
          setIsVersionHistoryOpen(false);
          setIsUpgradeOpen(true);
        }}
      />
      <BrandSettingsModal
        isOpen={isBrandSettingsOpen}
        onClose={() => setIsBrandSettingsOpen(false)}
        branding={branding ?? {}}
        isPro={isPro}
        onSave={handleSaveBranding}
        onRequestUpgrade={() => {
          setIsBrandSettingsOpen(false);
          setIsUpgradeOpen(true);
        }}
      />
      <KaiAssistModal
        isOpen={isKaiAssistOpen}
        templateName={templateMeta?.name}
        placeholderCount={placeholderCount}
        onClose={() => setIsKaiAssistOpen(false)}
        onGenerate={handleKaiAssistGenerate}
      />
    </>
  );
}

/** Each document gets a fresh load and editor (opening another document from inside one changes only the URL). */
export function EditorView() {
  const { id } = useParams<{ id: string }>();
  return <DocumentEditorView key={id} />;
}

function DocumentEditorView() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user, isCloudAccount } = useAuth();
  const templateId = searchParams.get('template') ?? undefined;
  const populateMode = searchParams.get('populate') === 'sample' ? 'sample' : 'placeholders';

  const [loading, setLoading] = useState(true);
  const [initialEditorState, setInitialEditorState] = useState<string | undefined>();
  const [initialName, setInitialName] = useState('Untitled Document');
  const [initialBranding, setInitialBranding] = useState<DocumentBranding | undefined>();
  const [initialPageSetup, setInitialPageSetup] = useState<PageSetup | undefined>();
  const [recoveryContent, setRecoveryContent] = useState<string | null>(null);
  const [recoveryName, setRecoveryName] = useState<string>('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      await migrateFromLocalStorage();
      const saved = await getDocument(id);
      if (cancelled) return;

      if (isCloudAccount && user?.id) {
        const { mergeCommentsFromCloud } = await import('../lib/cloudSync');
        await mergeCommentsFromCloud(user.id, id);
      }

      setInitialPageSetup(saved?.pageSetup);
      if (saved?.content) {
        setInitialEditorState(saved.content);
        setInitialName(saved.name);
        setInitialBranding(saved.branding);
      } else if (templateId) {
        const template = getTemplateById(templateId);
        if (template) {
          const content = getTemplateContent(templateId, populateMode) ?? template.content;
          setInitialEditorState(content);
          setInitialName(template.defaultDocumentName);
          await saveDocument({
            id,
            name: template.defaultDocumentName,
            lastModified: Date.now(),
            content,
            templateId,
          });
        }
      }
      // Check for a crash-recovery snapshot newer than the saved document
      const lastSaved = saved?.lastModified ?? 0;
      if (hasNewerRecovery(id, lastSaved)) {
        const snap = loadRecoverySnapshot(id);
        if (snap && snap.content !== saved?.content) {
          setRecoveryContent(snap.content);
          setRecoveryName(snap.name);
        }
      }

      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [id, templateId, populateMode, isCloudAccount, user?.id]);

  if (!id) return <Navigate to="/app" replace />;

  const handleDismissRecovery = () => {
    if (id) clearRecoverySnapshot(id);
    setRecoveryContent(null);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-secondary)' }}>
        Loading document…
      </div>
    );
  }

  return (
    <EditorWorkspace
      documentId={id}
      templateId={templateId}
      initialEditorState={initialEditorState}
      initialName={initialName}
      initialBranding={initialBranding}
      initialPageSetup={initialPageSetup}
      recoveryContent={recoveryContent}
      recoveryName={recoveryName}
      onDismissRecovery={handleDismissRecovery}
    />
  );
}
