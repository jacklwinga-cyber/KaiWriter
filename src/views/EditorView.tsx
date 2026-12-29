import {compatibilityReport,layoutInUse,CHECK_DOCUMENT_EVENT,type FormatReport} from '../lib/documentCompatibility';
import { readScoped } from '../lib/scopedLocal';
import { ReadModeBar } from '../components/editor/view/ReadModePlugin';
import { DrawingPlugin } from '../components/editor/insert/DrawingPlugin';
import { EquationPlugin } from '../components/editor/equations/EquationPlugin';
import { $tableContext } from '../components/editor/table/tableActions';
import { TableDesignPlugin } from '../components/editor/plugins/TableDesignPlugin';
import { FormulaFieldsPlugin } from '../components/editor/table/FormulaFieldsPlugin';
import {ConvertDocumentModal} from '../components/ui/ConvertDocumentModal';
import {PREPARE_APP_UPDATE,type AppUpdatePreparation} from '../lib/prepareAppUpdate';
import {useDocumentShare} from '../lib/useDocumentShare';
import {useOpenDocument} from '../lib/useOpenDocument';
import {ProtectedBackupModal} from '../components/ui/ProtectedBackupModal';
import {validateDocumentContent} from '../lib/validateDocument';
import { useFileActions } from '../lib/useFileActions';
import { saveVersion } from '../lib/versionStore';
import { useDialogFocus } from '../components/ui/useDialogFocus';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useMemo, useState, useRef } from 'react';
import { Navigate, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {useAuth} from '../contexts/useAuth';
import {
  downloadBlob,
  downloadText,
  exportFilename,
  lexicalToPlainText,
} from '../lib/exportPlainText';
import { ProUpgradeModal, VersionHistoryModal, BrandSettingsModal } from '../components/ui/Modals';

import { MainLayout } from '../components/layout/MainLayout';
import { EditorCanvas } from '../components/editor/EditorCanvas';
import { ToolbarPlugin } from '../components/editor/ToolbarPlugin';
import { StylesSidebarPlugin } from '../components/editor/plugins/StylesSidebarPlugin';
import { FindReplacePlugin } from '../components/editor/plugins/FindReplacePlugin';
import { StatusBarPlugin } from '../components/editor/plugins/StatusBarPlugin';
import { NavigationSidebarPlugin } from '../components/editor/plugins/NavigationSidebarPlugin';
import { DocumentSavePlugin } from '../components/editor/plugins/DocumentSavePlugin';
import { KeyboardShortcutsPlugin } from '../components/editor/plugins/KeyboardShortcutsPlugin';
import {EditorChromeProvider} from '../contexts/EditorChromeContext';
import {useEditorChrome} from '../contexts/useEditorChrome';
import { CommentsSidebarPlugin } from '../components/editor/plugins/CommentsSidebarPlugin';
import { WritingAssistSidebarPlugin } from '../components/editor/plugins/WritingAssistSidebarPlugin';
import { OPEN_REWRITE_EVENT } from '../components/editor/plugins/rewriteEvents';
import { OPEN_PROOFREAD_EVENT } from '../components/editor/editorCommands';
import { BrandHeader } from '../components/editor/BrandHeader';
import type { DocumentBranding } from '../lib/branding';
import { getTemplateById, getTemplateContent } from '../data/templates';
import {EditorPreferencesProvider} from '../contexts/EditorPreferencesContext';
import {useEditorPreferences} from '../contexts/useEditorPreferences';
import { SearchPalette } from '../components/ui/SearchPalette';
import { PrintDialog } from '../components/editor/print/PrintDialog';
import { HeaderFooterHost } from '../components/editor/headerFooter/HeaderFooterDialog';
import { OPEN_PRINT_EVENT } from '../components/editor/print/printEvent';
import { caretPage } from '../lib/caretPage';
import { usePictureSelection } from '../components/editor/picture/pictureSelection';
import { useSearchPalette } from '../components/ui/useSearchPalette';
import { KaiAssistModal } from '../components/ui/KaiAssistModal';
import {
  applyTemplateAssistToEditor,
  countPlaceholdersInEditor,
  requestTemplateAssist,
} from '../lib/aiTemplateAssist';
import { getPlainTextFromEditor } from '../lib/plainTextMap';
import { SendExportCentre } from '../components/send/SendExportCentre';
import {getStorageOwner} from '../lib/idb';
import { patchDocument } from '../lib/documentStore';
import { DEFAULT_PAGE_LAYOUT, pageDimensions,normalizePageLayout,type PageLayout } from '../lib/pageLayout';
import { loadBusinessLibrary } from '../lib/businessLibrary';
import { BusinessLibraryModal } from '../components/ui/BusinessLibraryModal';
import { checkDocument } from '../lib/documentChecks';
import { recordEvent } from '../lib/productMetrics';
import { $getRoot, $getSelection, $createParagraphNode, $createTextNode } from 'lexical';
import { $isTableSelection } from '@lexical/table';
import type { TemplateAssistResult } from '../lib/aiTemplateAssist';
import { getDocument, migrateFromLocalStorage, saveDocument, updateDocumentName } from '../lib/documentStore';
import editorStyles from '../components/editor/Editor.module.css';
import {
  clearRecoverySnapshot,
  findNewerRecovery,
} from '../lib/recoveryStore';

const editorTheme = {
  paragraph: editorStyles.paragraph,
  tab: editorStyles.tab,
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
    listitemChecked: editorStyles.listItemChecked,
    listitemUnchecked: editorStyles.listItemUnchecked,
  },
  table: editorStyles.table,
  tableAlignment: { center: editorStyles.tableAlignCenter, right: editorStyles.tableAlignRight },
  tableCell: editorStyles.tableCell,
  tableCellHeader: editorStyles.tableCellHeader,
  tableCellSelected: editorStyles.tableCellSelected,
  tableRow: editorStyles.tableRow,
  image: editorStyles.image,
};

import { EDITOR_NODES } from '../components/editor/nodes/editorNodes';
import { Ruler } from '../components/editor/ruler/Ruler';
import { useNarrowScreen } from '../lib/useNarrowScreen';
import { usePageGuides } from '../lib/usePageGuides';
import { TrackChangesPlugin } from '../components/editor/plugins/TrackChangesPlugin';
import { CommentsPlugin } from '../components/editor/comments/CommentsPlugin';
import { AccessibilityPlugin } from '../components/editor/review/AccessibilityPlugin';
import { ThesaurusPlugin } from '../components/editor/thesaurus/ThesaurusPlugin';
import { CompareDialog } from '../components/editor/review/CompareDialog';
import { setMailMergeDocument } from '../lib/mailMergeStore';
import { setTrackingDocument, useTrackChangesOn } from '../components/editor/review/trackingState';
import { typingDebounce } from '../components/editor/typingOnly';

function EditorWorkspace({
  documentId,
  templateId,
  initialEditorState,
  initialName,
  initialBranding,
  initialPageLayout,
  recoveryContent,
  recoveryName,
  onDismissRecovery,
}: {
  documentId: string;
  templateId?: string;
  initialEditorState?: string;
  initialName: string;
  initialBranding?: DocumentBranding;
  initialPageLayout?: PageLayout;
  recoveryContent?: string | null;
  recoveryName?: string;
  onDismissRecovery?: () => void;
}) {
  const [activeTab, setActiveTab] = useState('Home');
  const [documentName, setDocumentName] = useState(initialName);
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [pageSize, setPageSize] = useState(initialPageLayout?.pageSize ?? DEFAULT_PAGE_LAYOUT.pageSize);
  const [orientation, setOrientation] = useState(initialPageLayout?.orientation ?? 'Portrait');
  const [margins, setMargins] = useState(initialPageLayout?.margins ?? 'Normal');
  const [layoutOptions,setLayoutOptions]=useState<PageLayout>(()=>{if(initialPageLayout)return initialPageLayout;try{return normalizePageLayout({...DEFAULT_PAGE_LAYOUT,...JSON.parse(readScoped('kaiwriter-design-default')??'{}')});}catch{return DEFAULT_PAGE_LAYOUT;}});

  // Page size and margins in screen pixels (96 per inch; Word measures in twips, 1440 per inch).
  const page = pageDimensions({pageSize,orientation,margins,customMargins:layoutOptions.customMargins});
  const pageWidth = `${page.width / 15}px`;
  const pageHeight = `${page.height / 15}px`;
  const pagePadding = `${page.margins.top / 15}px ${page.margins.right / 15}px ${page.margins.bottom / 15}px ${page.margins.left / 15}px`;
  const pagePaddingX = `${page.margins.left / 15}px`;

  useEffect(() => {
    void patchDocument(documentId, {pageLayout:{...layoutOptions,pageSize,orientation,margins}}).catch(console.error);
  }, [documentId,pageSize,orientation,margins,layoutOptions]);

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
          layoutOptions={layoutOptions} onLayoutOptionsChange={setLayoutOptions}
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
          pagePaddingX={pagePaddingX}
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
  pageSize, setPageSize, orientation, setOrientation, margins, setMargins, layoutOptions,onLayoutOptionsChange,
  isLeftSidebarOpen, setIsLeftSidebarOpen, isRightSidebarOpen, setIsRightSidebarOpen,
  isFocusMode, setIsFocusMode, pageWidth, pageHeight, pagePadding, pagePaddingX, initialBranding,
  recoveryContent, recoveryName, onDismissRecovery,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  documentName: string;
  onNameChange: (name: string) => void;
  documentId: string;
  templateId?: string;
  pageSize: string;
  setPageSize: (s: string) => void;
  layoutOptions:PageLayout;onLayoutOptionsChange:(s:PageLayout)=>void;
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
  pagePaddingX: string;
  initialBranding?: DocumentBranding;
  recoveryContent?: string | null;
  recoveryName?: string;
  onDismissRecovery?: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const { isPro, accessToken, user, isCloudAccount } = useAuth();
  const reviewAuthor = user?.displayName ?? 'Guest';
  const trackingOn = useTrackChangesOn();
  useEffect(() => { setTrackingDocument(documentId); return () => setTrackingDocument(null); }, [documentId]);
  useEffect(() => { setMailMergeDocument(documentId); }, [documentId]);
  // Table Design and Table Layout are offered while the cursor is in a table (and stay while open).
  const [inTable, setInTable] = useState(false);
  useEffect(() => {
    // An update that leaves no selection (a ribbon tool editing the table, the page losing focus)
    // isn't leaving the table, so the table tabs, and a tool like the Border Painter, stay.
    const read = () => { editor.read(() => { const sel = $getSelection(); if (sel !== null) setInTable($isTableSelection(sel) || $tableContext() !== null); }); };
    read();
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);
  // Clicking into a table opens Table Design; clicking back into ordinary text returns to the
  // tab that was open before. Choosing another tab while in the table is left alone.
  const tabBeforeTable = useRef<string | null>(null);
  const wasInTable = useRef(false);
  const tabRef = useRef(activeTab);
  const changeTabRef = useRef(onTabChange);
  useEffect(() => { tabRef.current = activeTab; changeTabRef.current = onTabChange; }, [activeTab, onTabChange]);
  useEffect(() => {
    if (inTable === wasInTable.current) return;
    wasInTable.current = inTable;
    const current = tabRef.current;
    if (inTable) {
      if (current !== 'Table Design' && current !== 'Table Layout') {
        tabBeforeTable.current = current;
        changeTabRef.current('Table Design');
      }
    } else if (current === 'Table Design' || current === 'Table Layout') {
      changeTabRef.current(tabBeforeTable.current ?? 'Home');
      tabBeforeTable.current = null;
    }
  }, [inTable]);
  // Picture Format is offered while a picture is selected (and stays while open).
  const [pictureSelected] = usePictureSelection(editor);
  const showTableTabs = inTable || activeTab === 'Table Design' || activeTab === 'Table Layout';
  const showPictureTab = pictureSelected !== null || activeTab === 'Picture Format';
  const contextTabs = useMemo(() => [
    ...(showTableTabs ? ['Table Design', 'Table Layout'] : []),
    ...(showPictureTab ? ['Picture Format'] : []),
  ], [showTableTabs, showPictureTab]);
  const { zoom, viewMode } = useEditorPreferences();
  const { guides: pageGuides } = usePageGuides();
  const rulerPage = pageDimensions({pageSize,orientation,margins,customMargins:layoutOptions.customMargins} as Parameters<typeof pageDimensions>[0]);
  const narrowScreen = useNarrowScreen();
  const pageBox = useMemo(() => ({ width: rulerPage.width / 15, height: rulerPage.height / 15, margins: { top: rulerPage.margins.top / 15, right: rulerPage.margins.right / 15, bottom: rulerPage.margins.bottom / 15, left: rulerPage.margins.left / 15 } }), [rulerPage.width, rulerPage.height, rulerPage.margins.top, rulerPage.margins.right, rulerPage.margins.bottom, rulerPage.margins.left]);
  // Print Layout shows separate pages (with their headers and footers) except with newspaper columns.
  const pagedView = viewMode === 'print' && !narrowScreen && (layoutOptions.columns ?? 1) <= 1;
  const { canUndo, canRedo, undo, redo, saveStatus, setSaveStatus, syncStatus } = useEditorChrome();
  const [isSearchOpen, , closeSearch] = useSearchPalette();
  const [protectedBackupOpen,setProtectedBackupOpen]=useState(false);
  const [isLibraryOpen,setIsLibraryOpen] = useState(false);
  const [compareOpen,setCompareOpen]=useState(false);
  const [actionMessage,setActionMessage] = useState('');
  const [importReport,setImportReport] = useState<string[]>([]);
  useEffect(()=>{if(new URLSearchParams(window.location.search).has('imported'))void getDocument(documentId).then(doc=>{if(doc?.importWarnings?.length)setImportReport(doc.importWarnings);}).catch(()=>{});},[documentId]);
  const [conversionOpen,setConversionOpen]=useState(false);
  const [propertiesOpen,setPropertiesOpen]=useState(false);
  const [readOnly,setReadOnly]=useState(false);
  const navigate=useNavigate();
  const [checks,setChecks] = useState<string[]|null>(null);
  const [compat,setCompat] = useState<FormatReport[]>([]);
  const runChecks=()=>{const json=editor.getEditorState().toJSON();setChecks(checkDocument(json));setCompat(compatibilityReport(json,layoutInUse(layoutOptions as unknown as Record<string,unknown>)));};
  useEffect(()=>{const open=()=>{const json=editor.getEditorState().toJSON();setChecks(checkDocument(json));setCompat(compatibilityReport(json,layoutInUse(layoutOptions as unknown as Record<string,unknown>)));};window.addEventListener(CHECK_DOCUMENT_EVENT,open);return()=>window.removeEventListener(CHECK_DOCUMENT_EVENT,open);},[editor,layoutOptions]);
  const assistSnapshot = useRef('');
  const [scope]=useState(getStorageOwner);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const [isBrandSettingsOpen, setIsBrandSettingsOpen] = useState(false);
  const [isKaiAssistOpen, setIsKaiAssistOpen] = useState(false);
  const [showAssistBanner, setShowAssistBanner] = useState(true);
  const [placeholderCount, setPlaceholderCount] = useState(0);
  const [branding, setBranding] = useState<DocumentBranding | undefined>(initialBranding ?? loadBusinessLibrary().brand);
  const documentShare=useDocumentShare(editor,documentName,branding,{...layoutOptions,pageSize,orientation,margins});
  // Like Word, a new untitled document takes its name from its first line once there is one.
  const renameRef=useRef(onNameChange);useEffect(()=>{renameRef.current=onNameChange;},[onNameChange]);
  useEffect(()=>{
    if(documentName!=='Untitled Document'||readOnly)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const name=()=>{const first=editor.getEditorState().read(()=>{for(const child of $getRoot().getChildren()){const text=child.getTextContent().replace(/\s+/g,' ').trim();if(text)return text;}return '';});if(!first)return;
      const title=first.length>60?`${first.slice(0,60).replace(/\s+\S*$/,'')}…`:first;if(title.replace(/[^\p{L}\p{N}]/gu,'').length>=2)renameRef.current(title.replace(/[.:;,]+$/,''));};
    const unregister=editor.registerUpdateListener(({dirtyElements,dirtyLeaves})=>{if(!dirtyElements.size&&!dirtyLeaves.size)return;clearTimeout(timer);timer=setTimeout(name,2000);});
    return()=>{clearTimeout(timer);unregister();};
  },[documentName,editor,readOnly]);
  const [shareFallbackOpen,setShareFallbackOpen]=useState(false);
  const shareDocument=()=>{
    void documentShare.share().then(result=>{
      if(result==='unavailable')setShareFallbackOpen(true);// The Send & Export Centre offers download and email instead.
      else if(result==='shared')setActionMessage('Share menu opened. Choose an app and recipient on your device.');
    }).catch(error=>setActionMessage(error instanceof DOMException&&error.name==='NotAllowedError'?'The device blocked sharing. Open KaiWriter directly in Safari and press Share. Your document remains saved.':error instanceof Error?error.message:'Could not open the device share menu.'));
  };
  const templateMeta = templateId ? getTemplateById(templateId) : undefined;
  const [leftPane, setLeftPane] = useState<'navigation' | 'comments' | 'writing'>('navigation');
  const [writingAssistSession, setWritingAssistSession] = useState(0);
  const [writingAssistTab, setWritingAssistTab] = useState<'grammar' | 'suggestions' | 'rewrite'>('grammar');
  const [writingAssistAutoRun, setWritingAssistAutoRun] = useState(false);

  useEffect(()=>{
    const notice=(event:Event)=>{if((event as CustomEvent).detail?.documentId===documentId)setActionMessage('Another device changed this document. Your edits were kept as a conflict copy. Reopen this document from the dashboard to continue safely.');};
    window.addEventListener('kaiwriter-conflict',notice);return()=>window.removeEventListener('kaiwriter-conflict',notice);
  },[documentId]);

  const openWritingAssist = (tab: 'grammar' | 'suggestions' | 'rewrite', autoRun = true) => {
    setIsFocusMode(false);
    setWritingAssistTab(tab);
    setWritingAssistAutoRun(autoRun);
    setWritingAssistSession((n) => n + 1);
    setLeftPane('writing');
    setIsLeftSidebarOpen(true);
    onTabChange('Review');
  };
  // F7 checks spelling and grammar, as in Word (the ribbon button says so). Shift+F7 is the thesaurus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F7' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      e.preventDefault();
      open();
    };
    // Fix All's Review button opens the same pane on what it left.
    const open = () => {
      setIsFocusMode(false);
      setWritingAssistTab('grammar');
      setWritingAssistAutoRun(true);
      setWritingAssistSession((n) => n + 1);
      setLeftPane('writing');
      setIsLeftSidebarOpen(true);
      onTabChange('Review');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_PROOFREAD_EVENT, open);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_PROOFREAD_EVENT, open); };
  }, [onTabChange, setIsFocusMode, setIsLeftSidebarOpen]);
  // Review ▸ Rewrite with AI (and Tell Me) open the side pane on its Rewrite tab.
  useEffect(() => {
    const open = () => {
      setIsFocusMode(false);
      setWritingAssistTab('rewrite');
      setWritingAssistAutoRun(false);
      setWritingAssistSession((n) => n + 1);
      setLeftPane('writing');
      setIsLeftSidebarOpen(true);
    };
    window.addEventListener(OPEN_REWRITE_EVENT, open);
    return () => window.removeEventListener(OPEN_REWRITE_EVENT, open);
  }, [setIsFocusMode, setIsLeftSidebarOpen]);


  useEffect(() => {
    const updatePlaceholders = () => {
      setPlaceholderCount(countPlaceholdersInEditor(editor));
    };
    updatePlaceholders();
    // A whole-document scan: wait for a pause in typing.
    const [soon, cancel] = typingDebounce(updatePlaceholders);
    const off = editor.registerUpdateListener(soon);
    return () => { cancel(); off(); };
  }, [editor]);


  const persistDocument = async (content: string, nextBranding = branding) => {
    await saveDocument({
      id: documentId,
      name: documentName,
      lastModified: Date.now(),
      content,
      templateId,
      branding: nextBranding,
      pageLayout:{...layoutOptions,pageSize,orientation,margins},
    },scope);
  };

  const handleKaiAssistGenerate = async (brief: string, online: boolean) => {
    const plainText=getPlainTextFromEditor(editor); assistSnapshot.current=plainText;
    return requestTemplateAssist({templateId,brief,plainText,accessToken,online});
  };
  const handleApplyAssist = async (result:TemplateAssistResult) => {
    if(!editor.isEditable())throw new Error('Enable editing before applying assistance.');
    if (assistSnapshot.current !== getPlainTextFromEditor(editor)) throw new Error('The document changed. Generate a fresh preview first.');
    applyTemplateAssistToEditor(editor,result);
    await persistDocument(JSON.stringify(editor.getEditorState().toJSON()));setShowAssistBanner(false);
  };

  const exportInProgress=useRef(false);
  const handleExportDocx = async () => {
    // Word export is free in every edition; it never asks for an upgrade.
    if(exportInProgress.current)return;
    exportInProgress.current=true;
    const json = editor.getEditorState().toJSON();
    try {
      await persistDocument(JSON.stringify(json));
      const { lexicalToDocxBlob } = await import('../lib/exportDocx');
      const { listComments } = await import('../lib/commentStore');
      const blob = await lexicalToDocxBlob(json, documentName, branding, {...layoutOptions,pageSize,orientation,margins}, { comments: await listComments(documentId) });
      const saved=await downloadBlob(blob, exportFilename(documentName, 'docx'));if(saved){recordEvent('export_docx');setActionMessage('Word copy prepared. Check the save confirmation below; your workspace copy is kept separately.');}else setActionMessage('Export cancelled. Your document is still saved in KaiWriter.');
    } catch(error) {recordEvent('export_failed');setActionMessage(error instanceof Error?error.message:'Could not export your document.');}finally{exportInProgress.current=false;}
  };

  /** The Word file as the editor is now, for the Send & Export Centre. */
  const makeDocx = async () => {
    const json = editor.getEditorState().toJSON();
    await persistDocument(JSON.stringify(json));
    const { lexicalToDocxBlob } = await import('../lib/exportDocx');
    const { listComments } = await import('../lib/commentStore');
    return lexicalToDocxBlob(json, documentName, branding, {...layoutOptions,pageSize,orientation,margins}, { comments: await listComments(documentId) });
  };

  const handleExportTxt = async () => {
    try {const json=editor.getEditorState().toJSON();if(await downloadText(lexicalToPlainText(json,{notes:true}),exportFilename(documentName,'txt')))recordEvent('export_txt');}
    catch(error){setActionMessage(error instanceof Error?error.message:'Text export failed.');}
  };

  const [printMode,setPrintMode]=useState<'print'|'export'|null>(null);
  const handleExportPdf = (mode:'print'|'export'='print') => { setPrintMode(mode); };
  // Ctrl/⌘+P opens Print with its preview and page range, as in Word.
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='p'){e.preventDefault();setPrintMode('print');}};
    const onOpen=(e:Event)=>{const mode=(e as CustomEvent<'print'|'export'>).detail;setPrintMode(mode==='export'?'export':'print');};
    window.addEventListener('keydown',onKey);window.addEventListener(OPEN_PRINT_EVENT,onOpen);
    return()=>{window.removeEventListener('keydown',onKey);window.removeEventListener(OPEN_PRINT_EVENT,onOpen);};
  },[]);
  const makePdf=async()=>{const {editorToPdfBlob}=await import('../lib/documentPdf');return editorToPdfBlob(editor,documentName,{...layoutOptions,pageSize,orientation,margins} as PageLayout,undefined,branding);};

  const saveNow=async(quiet=false)=>{
    if(!editor.isEditable()&&(!readOnly||saveStatus==='error'))throw new Error('Resolve the document conflict before saving.');
    setSaveStatus('saving');
    try{const content=JSON.stringify(editor.getEditorState().toJSON());await persistDocument(content);setSaveStatus('saved');if(quiet)return;try{await saveVersion(documentId,documentName,content,'manual',scope);setActionMessage('Saved on this device, with a version snapshot.');}catch{setActionMessage('Document saved. A version snapshot could not be created; download a backup if storage is full.');}}
    catch(e){setSaveStatus('error');throw e;}
  };
  useEffect(()=>{
    const prepare=(event:Event)=>{
      const detail=(event as CustomEvent<AppUpdatePreparation>).detail;
      detail.tasks.push(saveNow(!detail.navigateToDashboard).then(()=>{if(detail.navigateToDashboard)navigate('/app');}));
    };
    window.addEventListener(PREPARE_APP_UPDATE,prepare);
    return()=>window.removeEventListener(PREPARE_APP_UPDATE,prepare);
  });
  const {open:openDocument,notice:openNotice}=useOpenDocument(()=>saveNow());
  useFileActions(async action=>{
    if(document.querySelector('[aria-modal="true"]'))return;
    try{
      if(action==='open'){openDocument();return;}
      if(action==='backup'){await saveNow();setProtectedBackupOpen(true);return;}
      if(['new','template','recent','calendar','close'].includes(action)){
        await saveNow();
        navigate(action==='new'?`/doc/${crypto.randomUUID()}`:action==='close'?'/app':`/app?view=${action==='template'?'new':action==='recent'?'recents':action}`);return;
      }
      if(action==='save')await saveNow();
      else if(action==='saveas'){
        await saveNow();
        await handleExportDocx();
      }
      else if(action==='save-editable-backup'){
        await saveNow();
        const file={format:'kaiwriter-document',version:1,name:documentName,content:JSON.stringify(editor.getEditorState().toJSON()),branding,pageLayout:{...layoutOptions,pageSize,orientation,margins}};
        const saved=await downloadBlob(new Blob([JSON.stringify(file)],{type:'application/json'}),exportFilename(documentName,'kaiwriter'));
        setActionMessage(saved?'KaiWriter document saved as a file.':'Save As cancelled. Your document remains saved here.');
      }
      else if(action==='save-template')setIsLibraryOpen(true);
      else if(action==='history')setIsVersionHistoryOpen(true);
      else if(action==='share')shareDocument();
      else if(action==='send')setShareFallbackOpen(true);
      else if(action==='readonly'){if(!editor.isEditable()&&(!readOnly||saveStatus==='error'))throw new Error('This document is locked because of a conflict. Reopen it from the dashboard.');editor.setEditable(readOnly);setReadOnly(!readOnly);setActionMessage(readOnly?'Editing enabled.':'Read-only view enabled. Use File → Toggle read-only to resume editing.');}
      else if(action==='pagesetup')onTabChange('Layout');
      else if(action==='print')handleExportPdf();
      else if(action==='properties')setPropertiesOpen(true);
      else if(action==='compact'){
        const {compactDocumentImages}=await import('../lib/compactDocument');
        const snapshot=JSON.stringify(editor.getEditorState().toJSON());
        const result=await compactDocumentImages(snapshot);
        if(snapshot!==JSON.stringify(editor.getEditorState().toJSON()))throw new Error('The document changed. Try reducing its size again.');
        const file={format:'kaiwriter-document',version:1,name:documentName,content:result.content,branding,pageLayout:{...layoutOptions,pageSize,orientation,margins}};
        const saved=await downloadBlob(new Blob([JSON.stringify(file)],{type:'application/json'}),exportFilename(`${documentName} — compact copy`,'kaiwriter'));
        setActionMessage(saved?`Compact copy saved. Embedded image size reduced by ${Math.round(result.saved/1024)} KB. Your open document is unchanged.`:'Compact export cancelled.');
      }
    }catch(e){setActionMessage(e instanceof Error?e.message:'The file action could not be completed.');}
  });

  const handleRestoreFromCrash = async () => {
    if(!recoveryContent)return;
    try{if(!editor.isEditable())throw new Error('Enable editing before restoring.');const state=editor.parseEditorState(recoveryContent);editor.setEditorState(state);await persistDocument(recoveryContent);setSaveStatus('recovered');onDismissRecovery?.();}
    catch(e){setSaveStatus('error');setActionMessage(e instanceof Error?e.message:'Could not restore. The recovery copy is still available.');}
  };
  const handleRestoreVersion = async(content:string)=>{
    try{if(!editor.isEditable())throw new Error('Enable editing before restoring a version.');validateDocumentContent(content);const state=editor.parseEditorState(content);editor.setEditorState(state);await persistDocument(content);setSaveStatus('saved');}
    catch(e){setSaveStatus('error');setActionMessage(e instanceof Error?e.message:'Could not restore this version.');throw e;}
  };
  const handleSaveBranding = async(next:DocumentBranding)=>{
    try{if(!editor.isEditable())throw new Error('Enable editing before changing branding.');await persistDocument(JSON.stringify(editor.getEditorState().toJSON()),next);setBranding(next);}
    catch(e){setActionMessage(e instanceof Error?e.message:'Could not save branding.');}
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
        onClose={() => setIsLeftSidebarOpen(false)}
      />
    ) : (
      <NavigationSidebarPlugin onClose={() => setIsLeftSidebarOpen(false)} />
    )
  ) : null;

  return (
    <>
      {propertiesOpen&&<DocumentProperties onClose={()=>setPropertiesOpen(false)} name={documentName} id={documentId} words={getPlainTextFromEditor(editor).trim().split(/\s+/).filter(Boolean).length} bytes={new Blob([JSON.stringify(editor.getEditorState().toJSON())]).size} layout={`${pageSize} · ${orientation} · ${margins} margins`}/>}
      <HeaderFooterHost layout={layoutOptions} title={documentName} onChange={onLayoutOptionsChange} onClosed={()=>editor.focus()}/>
      {printMode&&<PrintDialog mode={printMode} makePdf={makePdf} currentPage={caretPage(editor,{...layoutOptions,pageSize,orientation,margins} as PageLayout)} hasMarkup={false} commentCount={0}
        onExport={pdf=>{void downloadBlob(pdf,exportFilename(documentName,'pdf')).then(saved=>{if(saved){recordEvent('export_pdf');setActionMessage('PDF prepared. Check the save confirmation below.');}else setActionMessage('Export cancelled.');});}}
        onClose={()=>{setPrintMode(null);editor.focus();}}/>}
      {conversionOpen&&<ConvertDocumentModal current={{editor,name:documentName,layout:{...layoutOptions,pageSize,orientation,margins}}} onClose={()=>setConversionOpen(false)}/>}
      <MainLayout
        readOnly={readOnly}
        activeTab={activeTab}
        contextTabs={contextTabs}
        onTabChange={onTabChange}
        documentName={documentName}
        onNameChange={onNameChange}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        saveStatus={saveStatus}
        syncStatus={syncStatus}
        isPro={isPro}
        onConvert={()=>setConversionOpen(true)}
        onMakePresentation={()=>{void saveNow(true).finally(()=>navigate(`/app?view=present&convert=${encodeURIComponent(documentId)}`));}}
        onShare={shareDocument}
        onSendExport={()=>setShareFallbackOpen(true)}
        shareReady={documentShare.ready}
        shareError={documentShare.error}
        onOpenImport={()=>openDocument()}
        onOpenLibrary={()=>setIsLibraryOpen(true)}
        onExportReview={()=>{void import('../lib/reviewExport').then(m=>m.exportReviewCopy(editor,documentName,documentId)).catch(e=>setActionMessage(String(e)));}}
        onCheckDocument={runChecks}
        onExportDocx={() => void handleExportDocx()}
        onExportFormat={format=>{void import('../lib/exportDocument').then(m=>m.exportDocument(editor,documentName,format)).then(saved=>setActionMessage(saved?(format==='rtf'?'Rich Text exported. Fonts, colours, page layout and comments are not included; keep a DOCX or KaiWriter copy.':format==='md'?'Markdown exported. Tables, images and page layout may be simplified; keep a DOCX or KaiWriter copy.':'HTML exported with embedded images. Review its appearance before sharing.'):'Export cancelled.')).catch(e=>setActionMessage(e instanceof Error?e.message:'Export failed.'));}}
        onExportTxt={handleExportTxt}
        onExportPdf={handleExportPdf}
        onRequestUpgrade={() => setIsUpgradeOpen(true)}
        onOpenVersionHistory={() => setIsVersionHistoryOpen(true)}
        editorTopBar={viewMode === 'read' ? <ReadModeBar /> : viewMode === 'print' && pageGuides.ruler ? <Ruler pageWidth={rulerPage.width / 15} marginLeft={rulerPage.margins.left / 15} marginRight={rulerPage.margins.right / 15} /> : null}
        toolbar={
          <ToolbarPlugin branding={branding} documentName={documentName}
            activeTab={activeTab}
            onCheckDocument={runChecks}
            onCompare={()=>setCompareOpen(true)}
            layoutOptions={layoutOptions} onLayoutOptionsChange={onLayoutOptionsChange}
          pageSize={pageSize}
            setPageSize={setPageSize}
            orientation={orientation}
            setOrientation={setOrientation}
            margins={margins}
            setMargins={setMargins}
            // Opening a pane leaves Focus mode, which hides every pane.
            onOpenStyles={() => { setIsFocusMode(false); setIsRightSidebarOpen(true); }}
            onOpenNavigation={() => {
              setIsFocusMode(false);
              setLeftPane('navigation');
              setIsLeftSidebarOpen(true);
            }}
            onOpenComments={() => {
              setIsFocusMode(false);
              setLeftPane('comments');
              setIsLeftSidebarOpen(true);
            }}
            onOpenProofread={() => openWritingAssist('grammar', true)}
            onOpenWritingSuggestions={() => openWritingAssist('suggestions', true)}
            onOpenKaiAssist={() => setIsKaiAssistOpen(true)}
            onOpenBranding={() => setIsBrandSettingsOpen(true)}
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
          className={`${editorStyles.editorScrollInner} ${viewMode === 'web' ? editorStyles.editorScrollInnerWeb : ''} ${viewMode === 'read' ? editorStyles.editorScrollInnerRead : ''}`}
          style={{
            '--page-width': pageWidth,
            '--page-min-height': pageHeight,
            '--page-padding': pagePadding,
            '--page-padding-x': pagePaddingX,
            '--editor-zoom': String(zoom / 100),
          } as React.CSSProperties}
        >
          {openNotice}
          {importReport.length>0 && <div className="kw-notice" role="status" aria-label="Import report"><strong>Opened a copy of this file</strong><ul>{importReport.map((w,i)=><li key={i}>{w}</li>)}</ul><button onClick={()=>setImportReport([])}>Dismiss</button></div>}
          {shareFallbackOpen&&<SendExportCentre editor={editor} documentName={documentName} makePdf={makePdf} makeDocx={makeDocx} onClose={()=>{setShareFallbackOpen(false);editor.focus();}}/>}
          {actionMessage && <div className="kw-notice" role="status">{actionMessage}<button onClick={()=>setActionMessage('')}>Dismiss</button></div>}
          {checks && <div className="kw-notice"><strong>Before you send</strong>{checks.length?<ul>{checks.map(c=><li key={c}>{c}</li>)}</ul>:<p>No unfinished placeholders or obvious completeness issues found. Please review the document before sending.</p>}<details className="kw-compat"><summary>If you save in another format</summary><p>Word documents (.docx) keep everything in this document.</p>{compat.filter(c=>c.notes.length).map(c=><section key={c.format} aria-label={c.format}><strong>{c.format}</strong><ul>{c.notes.map(n=><li key={n}>{n}</li>)}</ul></section>)}</details><button onClick={()=>setChecks(null)}>Close checks</button></div>}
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
            {!pagedView&&layoutOptions.headerText&&<div style={{borderBottom:'1px solid #cbd5e1',padding:'8px 24px',color:'#334155',background:layoutOptions.pageColor??'#ffffff'}}>{layoutOptions.headerText}</div>}
            <EditorCanvas columns={layoutOptions.columns} design={layoutOptions} paged={viewMode==='print'&&!narrowScreen} page={pageBox} title={documentName} />
            <TableDesignPlugin trackChanges={trackingOn} onOpenTableTab={() => onTabChange('Table Layout')} />
            <FormulaFieldsPlugin />
            <DrawingPlugin />
            <EquationPlugin />
            {!pagedView&&(layoutOptions.footerText||layoutOptions.showPageNumbers)&&<div style={{borderTop:'1px solid #cbd5e1',padding:'8px 24px',color:'#334155',background:layoutOptions.pageColor??'#ffffff'}}>{layoutOptions.footerText}{layoutOptions.showPageNumbers&&<span> · Page numbers show in Print Layout and in Word export</span>}</div>}
          </div>
        </div>
        <SearchPalette isOpen={isSearchOpen} onClose={closeSearch} />
      </MainLayout>
      <DocumentSavePlugin documentId={documentId} documentName={documentName} templateId={templateId} isPro={isPro} branding={branding} />
      <FindReplacePlugin />
      <TrackChangesPlugin enabled={trackingOn} author={reviewAuthor} />
      <CommentsPlugin documentId={documentId} author={reviewAuthor} userId={isCloudAccount ? user?.id : null} />
      <AccessibilityPlugin pageColor={layoutOptions.pageColor} />
      <ThesaurusPlugin />
      {compareOpen && <CompareDialog documentId={documentId} documentName={documentName} getContent={() => JSON.stringify(editor.getEditorState().toJSON())}
        pageLayout={{...layoutOptions,pageSize,orientation,margins}} author={reviewAuthor} onClose={() => setCompareOpen(false)} />}
      <KeyboardShortcutsPlugin />
      {protectedBackupOpen&&<ProtectedBackupModal onClose={()=>setProtectedBackupOpen(false)}/>}

      {isLibraryOpen && <BusinessLibraryModal currentContent={JSON.stringify(editor.getEditorState().toJSON())} onClose={()=>setIsLibraryOpen(false)} onInsert={text=>editor.update(()=>{$getRoot().append(...text.split(/\r?\n/).map(line=>$createParagraphNode().append($createTextNode(line))));})}/>}
      <ProUpgradeModal isOpen={isUpgradeOpen} onClose={() => setIsUpgradeOpen(false)} />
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
        onApply={handleApplyAssist}
      />
    </>
  );
}

export function EditorView(){
 const {id}=useParams<{id:string}>();const [params]=useSearchParams();
 return <EditorDocument key={`${getStorageOwner()}:${id}:${params.get('template')??''}:${params.get('populate')??''}`}/>;
}
function EditorDocument() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user, isCloudAccount } = useAuth();
  const templateId = searchParams.get('template') ?? undefined;
  const populateMode = searchParams.get('populate') === 'sample' ? 'sample' : 'placeholders';

  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState('');
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [loadedTemplateId,setLoadedTemplateId]=useState(templateId);
  const [initialEditorState, setInitialEditorState] = useState<string | undefined>();
  const [initialName, setInitialName] = useState('Untitled Document');
  const [initialPageLayout,setInitialPageLayout]=useState<PageLayout>();
  const [initialBranding, setInitialBranding] = useState<DocumentBranding | undefined>();
  const [recoveryContent, setRecoveryContent] = useState<string | null>(null);
  const [recoveryName, setRecoveryName] = useState<string>('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      await migrateFromLocalStorage();
      const saved = await getDocument(id);
      if (cancelled) return;

      if (saved?.deletedAt)throw new Error('This document is in Trash. Restore it from the library before editing.');
      if (isCloudAccount && user?.id)void import('../lib/cloudSync').then(m=>m.mergeCommentsFromCloud(user.id,id)).catch(console.error);

      if (saved?.content) {
        validateDocumentContent(saved.content);
        setLoadedTemplateId(saved.templateId??templateId);
        setInitialEditorState(saved.content);
        setInitialName(saved.name);
        setInitialBranding(saved.branding);
        setInitialPageLayout(normalizePageLayout(saved.pageLayout));
      } else if (templateId) {
        const template = getTemplateById(templateId);
        if (template) {
          const content = getTemplateContent(templateId, populateMode) ?? template.content;
          // Wide forms (such as the 12-column ledger) open in landscape.
          const pageLayout = template.pageLayout ? normalizePageLayout({ ...DEFAULT_PAGE_LAYOUT, ...template.pageLayout }) : undefined;
          setInitialEditorState(content);
          setInitialName(template.defaultDocumentName);
          if (pageLayout) setInitialPageLayout(pageLayout);
          await saveDocument({
            id,
            name: template.defaultDocumentName,
            lastModified: Date.now(),
            content,
            templateId,
            ...(pageLayout ? { pageLayout } : {}),
          });
        }
      }
      // Check for a crash-recovery snapshot newer than the saved document
      const lastSaved = saved?.lastModified ?? 0;
      // Large documents keep their crash copy in IndexedDB, so this looks in both places.
      const snap = await findNewerRecovery(id, lastSaved, saved?.content);
      if (snap && !cancelled) {
        setRecoveryContent(snap.content);
        setRecoveryName(snap.name);
      }

      if(!cancelled)setLoading(false);
    })().catch(error=>{if(!cancelled){setLoadError(error instanceof Error?error.message:'The document could not be read.');setLoading(false);}});
    return () => { cancelled = true; };
  }, [id, templateId, populateMode, isCloudAccount, user?.id,loadAttempt]);

  if (!id) return <Navigate to="/app" replace />;

  const handleDismissRecovery = () => {
    if (id) clearRecoverySnapshot(id);
    setRecoveryContent(null);
  };

  if(loadError)return <main role="alert" style={{padding:32,color:'var(--text-primary)'}}><h1>Could not open this document</h1><p style={{margin:'16px 0'}}>{loadError}</p><p>Your saved file has not been replaced. Return to the library to download a workspace backup.</p><button style={{padding:12,marginTop:16,color:'var(--accent-primary)'}} onClick={()=>{setLoadError('');setLoading(true);setLoadAttempt(n=>n+1);}}>Try again</button><a href="/app" style={{marginLeft:16,color:'var(--accent-primary)'}}>Document library</a></main>;
  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-secondary)' }}>
        Loading document…
      </div>
    );
  }

  return (
    <EditorWorkspace
      key={id}
      documentId={id}
      templateId={loadedTemplateId}
      initialEditorState={initialEditorState}
      initialName={initialName}
      initialBranding={initialBranding}
      initialPageLayout={initialPageLayout}
      recoveryContent={recoveryContent}
      recoveryName={recoveryName}
      onDismissRecovery={handleDismissRecovery}
    />
  );
}

function DocumentProperties({onClose,name,id,words,bytes,layout}:{onClose:()=>void;name:string;id:string;words:number;bytes:number;layout:string}) {
 useDialogFocus(onClose);
 return <div className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="properties-title"><header><h2 id="properties-title">Document properties</h2><button onClick={onClose} aria-label="Close properties">×</button></header><h3>{name}</h3><p>{words.toLocaleString()} words · {(bytes/1024).toFixed(1)} KB of document data</p><p>{layout}</p><p>Saved automatically on this device. Use Save As for a portable KaiWriter file or Export Word for a DOCX copy.</p><p className="kw-muted">Document ID: {id}</p><button onClick={onClose}>Done</button></section></div>;
}
