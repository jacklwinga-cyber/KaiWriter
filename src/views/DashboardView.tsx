import { formatDate } from '../lib/dateFormat';
import { BinCleanup } from '../components/ui/BinCleanup';
import {NativeUpdateSettings} from '../components/ui/NativeUpdates';
import {AdvancedWritingSettings} from '../components/ui/AdvancedWritingSettings';
import {DataFlowsPanel} from '../components/ui/DataFlowsPanel';
import {EditOcrModal} from '../components/ui/EditOcrModal';
import {ScanCentre} from '../components/ui/ScanCentre';
import {ConvertDocumentModal} from '../components/ui/ConvertDocumentModal';
import {FileSafetyDialog} from '../components/ui/FileSafetyDialog';
import {FileSupport} from '../components/ui/FileSupport';
import {WorkspaceHealth} from '../components/ui/WorkspaceHealth';
import {useOpenDocument} from '../lib/useOpenDocument';
import {TravelModeDialog} from '../components/ui/TravelModeDialog';
import {DeviceCheckDialog} from '../components/ui/DeviceCheckDialog';
import {ProtectedBackupModal} from '../components/ui/ProtectedBackupModal';
import {InstallAppButton} from '../components/ui/InstallAppButton';
import { getStorageOwner } from '../lib/idb';
import { CalendarPanel } from '../components/ui/CalendarPanel';
import { useFileActions } from '../lib/useFileActions';
import { BusinessLibraryModal } from '../components/ui/BusinessLibraryModal';
import { loadBusinessLibrary } from '../lib/businessLibrary';
import { exportWorkspaceBackup, restoreWorkspaceBackupDetailed, describeBackup, BACKUP_COVERAGE } from '../lib/workspaceBackup';
import { importDeviceDocuments } from '../lib/documentStore';
import { recordEvent } from '../lib/productMetrics';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText, Plus, Search, Settings, User, Sparkles, Trash2, Pin, Lock, Pencil, LayoutGrid, FolderPlus, Folder, FolderOpen, Check,
  Briefcase, GraduationCap, Building2, Home, Clock, FilePlus,
  CalendarDays, Calculator, Shield, Usb, Megaphone, Palette, ClipboardList, ScanText, ScanLine, X, Presentation,
  PanelLeft,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './DashboardView.module.css';
import { SettingsModal, ProfileModal, ProUpgradeModal } from '../components/ui/Modals';
import { LegacyPinProBanner } from '../components/ui/LegacyPinProBanner';
import { hasSampleContent } from '../data/templateSamples';
import {
  DOCUMENT_TEMPLATES, TEMPLATE_CATEGORIES, TEMPLATE_PACKS, PREMIUM_TEMPLATE_COUNT, getTemplatesForPack,
  type DocumentTemplate,
} from '../data/templates';
import { TemplateThumbnail } from '../components/templates/TemplateThumbnail';
import { TemplateDetailPanel } from '../components/templates/TemplateDetailPanel';
import { TemplatePreviewModal } from '../components/templates/TemplatePreviewModal';
import { countDocuments, trashDocument, listDocuments, listTrashedDocuments, permanentlyDeleteDocument, restoreDocument, migrateFromLocalStorage, saveDocument, toggleDocumentPin, updateDocumentName, type StoredDocument } from '../lib/documentStore';
import { createDocumentId } from '../lib/ids';
import {
  createFolder,
  listFolders,
  renameFolder,
  deleteFolder,
  moveDocumentToFolder,
  listDocumentsInFolder,
  countDocumentsPerFolder,
  type StoredFolder,
} from '../lib/folderStore';
import { TemplateWizardModal } from '../components/templates/TemplateWizardModal';
import { FREE_DOCUMENT_LIMIT } from '../lib/stripe';
import { getKaiHubOrigin } from '../lib/site';
import {useAuth} from '../contexts/useAuth';
import { SearchPalette } from '../components/ui/SearchPalette';
import { useSearchPalette } from '../components/ui/useSearchPalette';
// Brand Studio and KaiStudio load only when opened, so the rest of the dashboard stays light.
const AcademyCentre = lazy(() => import('../components/academy/AcademyCentre').then((m) => ({ default: m.AcademyCentre })));
const PresentationsHome = lazy(() => import('../components/present/PresentationsHome').then((m) => ({ default: m.PresentationsHome })));
const LogoStudio = lazy(() => import('../components/ui/LogoStudio').then((m) => ({ default: m.LogoStudio })));

type PanelSide = 'left' | 'right' | 'top' | 'bottom';
const PANEL_SIDE_KEY = 'kw.dashboard.panelSide';
const PANEL_SIDES: Array<[PanelSide, string]> = [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']];
function readPanelSide(): PanelSide {
  try { const v = localStorage.getItem(PANEL_SIDE_KEY); return v === 'right' || v === 'top' || v === 'bottom' ? v : 'left'; } catch { return 'left'; }
}
type DashboardView = 'home' | 'new' | 'recents' | 'trash' | 'folder' | 'open' | 'calendar' | 'logo' | 'present' | 'academy' | 'scans';

function getInitials(name?: string | null): string {
  if (!name?.trim()) return 'KW';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function DashboardView() {
  const navigate = useNavigate();
  const [conversionOpen,setConversionOpen]=useState(false);
  const [safetyOpen,setSafetyOpen]=useState(false);
  const [travelOpen,setTravelOpen]=useState(false);
  const [deviceCheckOpen,setDeviceCheckOpen]=useState(false);
  // Travel workspaces an unfinished session left on this computer.
  const [leftoverTravel,setLeftoverTravel]=useState<string[]>([]);
  useEffect(()=>{let live=true;void import('../lib/travelMode').then(m=>m.leftoverTravelScopes()).then(s=>{if(live)setLeftoverTravel(s);}).catch(()=>undefined);return()=>{live=false;};},[]);
  const resolveLeftover=async(resume:boolean)=>{const m=await import('../lib/travelMode');const [first,...rest]=leftoverTravel;
   try{if(resume){m.resumeTravel(first);setLeftoverTravel(rest);}else{for(const s of leftoverTravel)await m.finishTravel(s).catch(()=>import('../lib/workspaceErase').then(e=>e.eraseWorkspaceData(s)));setLeftoverTravel([]);}}
   catch(e){window.alert(e instanceof Error?e.message:String(e));}};
  const [editOcr,setEditOcr]=useState(false);
  // The storage note can be hidden; Account ▸ Local workspaces says the same.
  const [storageNoteHidden,setStorageNoteHidden]=useState(()=>{try{return localStorage.getItem('kw-storage-note-hidden')==='1';}catch{return false;}});
  const hideStorageNote=()=>{setStorageNoteHidden(true);try{localStorage.setItem('kw-storage-note-hidden','1');}catch{/* private mode: hidden for this visit */}};
  const {open:openDocument,notice:openNotice}=useOpenDocument();
  const [isLibraryOpen,setIsLibraryOpen]=useState(false);
  const [toolMessage,setToolMessage]=useState('');
  const [protectedBackup,setProtectedBackup]=useState<{file?:File}|null>(null);
  const [libraryVersion,setLibraryVersion]=useState(0);
  const restoreInput=useRef<HTMLInputElement>(null);
  void libraryVersion;
  const { user, isPro, isCloudAccount } = useAuth();
  const [isSearchOpen, openSearch, closeSearch] = useSearchPalette();
  const [recentDocs, setRecentDocs] = useState<StoredDocument[]>([]);
  const [trashedDocs, setTrashedDocs] = useState<StoredDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>(()=>{const v=new URLSearchParams(window.location.search).get('view');return ['open','calendar','new','recents','logo','present','academy','scans'].includes(v??'')?v as DashboardView:'home';});
  // ── Folder state ──
  const [folders, setFolders] = useState<StoredFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [folderDocCounts, setFolderDocCounts] = useState<Map<string, number>>(new Map());
  const [folderDocs, setFolderDocs] = useState<StoredDocument[]>([]);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');
  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const [folderMenuDocId, setFolderMenuDocId] = useState<string | null>(null);

  // Close folder picker on any outside click or Escape
  useEffect(() => {
    if (!folderMenuDocId) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if ((e as KeyboardEvent).key === 'Escape' || e.type === 'mousedown') {
        setFolderMenuDocId(null);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [folderMenuDocId]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [populateSample, setPopulateSample] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Where the side panel sits: left (the usual place), right, top or bottom. Kept on this device.
  const [panelSide, setPanelSideState] = useState<PanelSide>(() => readPanelSide());
  const [panelMenu, setPanelMenu] = useState(false);
  const setPanelSide = (v: PanelSide) => { setPanelSideState(v); setPanelMenu(false); try { localStorage.setItem(PANEL_SIDE_KEY, v); } catch { /* private mode: still moves for now */ } };
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileDefaultView, setProfileDefaultView] = useState<'main' | 'signin'>('main');
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [wizardTemplate, setWizardTemplate] = useState<DocumentTemplate | null>(null);
  const [previewModalTemplate, setPreviewModalTemplate] = useState<DocumentTemplate | null>(null);
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>();
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const reloadLibrary=useCallback(async()=>{
    const scope=getStorageOwner();
    const [active,trashed,allFolders,counts]=await Promise.all([listDocuments(scope),listTrashedDocuments(scope),listFolders(),countDocumentsPerFolder()]);
    if(getStorageOwner()!==scope)return;
    setRecentDocs(active);setTrashedDocs(trashed);setFolders(allFolders);setFolderDocCounts(counts);
  },[]);

  useEffect(() => {
    if (renamingDocId) renameInputRef.current?.focus();
  }, [renamingDocId]);

  useEffect(()=>{
    const refresh=()=>{void reloadLibrary().catch(error=>setToolMessage(error instanceof Error?error.message:'Could not read your document library. Close other KaiWriter windows and reload to retry.'));};
    void migrateFromLocalStorage().then(refresh).catch(error=>setToolMessage(error instanceof Error?error.message:'Could not load your documents.'));
    window.addEventListener('kaiwriter-library-updated',refresh);
    return()=>window.removeEventListener('kaiwriter-library-updated',refresh);
  },[reloadLibrary]);


  const openAccount = (view: 'main' | 'signin' = 'main') => {
    setProfileDefaultView(view);
    setIsProfileOpen(true);
  };

  const openUpgrade = (reason?: string) => {
    setUpgradeReason(reason);
    setIsUpgradeOpen(true);
  };

  const ensureCanCreateDoc = async (): Promise<boolean> => {
    if (isPro) return true;
    const count = await countDocuments();
    if (count >= FREE_DOCUMENT_LIMIT) {
      openUpgrade(`You've reached the ${FREE_DOCUMENT_LIMIT}-document limit on the Free plan. Upgrade for unlimited documents.`);
      return false;
    }
    return true;
  };

  const handleCreate = async () => {
    if (!(await ensureCanCreateDoc())) return;
    if (selectedTemplate?.premium && !isPro) {
      openUpgrade(`"${selectedTemplate.name}" is a Pro template. Start your 14-day free trial to unlock it and ${PREMIUM_TEMPLATE_COUNT - 1} more flagship templates.`);
      return;
    }
    if (selectedTemplateId === 'blank') {
      navigate(`/doc/${createDocumentId()}`);
      return;
    }
    if (populateSample) {
      const params = new URLSearchParams({ template: selectedTemplateId, populate: 'sample' });
      navigate(`/doc/${createDocumentId()}?${params.toString()}`);
      return;
    }
    if (selectedTemplate) {
      setWizardTemplate(selectedTemplate);
      return;
    }
    navigate(`/doc/${createDocumentId()}`);
  };

  const handleWizardSkip = () => {
    if (!wizardTemplate) return;
    const params = new URLSearchParams({ template: wizardTemplate.id });
    navigate(`/doc/${createDocumentId()}?${params.toString()}`);
    setWizardTemplate(null);
  };

  const handleWizardComplete = async (content: string, documentName: string, clientId?:string) => {
    if (!wizardTemplate) return;
    const docId = createDocumentId();
    await saveDocument({
      id: docId,
      name: documentName,
      lastModified: Date.now(),
      content,
      templateId: wizardTemplate.id,
      branding:loadBusinessLibrary().brand,clientId,clientName:loadBusinessLibrary().clients.find(c=>c.id===clientId)?.name,
    });
    recordEvent('document_created');
    setWizardTemplate(null);
    navigate(`/doc/${docId}?template=${wizardTemplate.id}`);
  };

  const filteredTemplates = useMemo(() => {
    if (activePackId) return getTemplatesForPack(activePackId).filter(t => !searchQuery || `${t.name} ${t.description}`.toLowerCase().includes(searchQuery.toLowerCase()));
    return DOCUMENT_TEMPLATES.filter((t) => {
      const matchesCategory = categoryFilter === 'all' || t.category === categoryFilter;
      const q = searchQuery.toLowerCase();
      const matchesSearch = !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [activePackId, categoryFilter, searchQuery]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.toLowerCase();
    if (!q) return recentDocs;
    return recentDocs.filter((d) => d.name.toLowerCase().includes(q));
  }, [recentDocs, searchQuery]);

  const selectPack = (packId: string, category: string) => {
    setActivePackId(packId);
    setCategoryFilter(category);
    setActiveView('new');
  };

  const packIcon = (category: string) => {
    if (category === 'business') return Building2;
    if (category === 'academic') return GraduationCap;
    if (category === 'finance') return Calculator;
    if (category === 'legal') return Shield;
    if (category === 'marketing') return Megaphone;
    if (category === 'creative') return Palette;
    if (category === 'productivity') return ClipboardList;
    return Briefcase;
  };

  const selectedTemplate = selectedTemplateId !== 'blank'
    ? DOCUMENT_TEMPLATES.find((t) => t.id === selectedTemplateId)
    : undefined;

  const refreshDocs = async () => {
    const [active, trashed] = await Promise.all([listDocuments(), listTrashedDocuments()]);
    setRecentDocs(active);
    setTrashedDocs(trashed);
  };

  const handleDelete = async (e: React.MouseEvent, docId: string, docName: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Move "${docName}" to Trash?`)) return;
    await trashDocument(docId);
    await refreshDocs();
  };

  const handlePermanentDelete = async (docId: string, docName: string) => {
    if (!window.confirm(`Permanently delete "${docName}"? This cannot be undone.`)) return;
    await permanentlyDeleteDocument(docId);
    await refreshDocs();
  };

  const handleRestore = async (docId: string) => {
    await restoreDocument(docId);
    await refreshDocs();
  };

  const handleTogglePin = async (e: React.MouseEvent, docId: string) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleDocumentPin(docId);
    await refreshDocs();
  };

  const handleStartRename = (e: React.MouseEvent, doc: StoredDocument) => {
    e.preventDefault();
    e.stopPropagation();
    setRenamingDocId(doc.id);
    setRenameValue(doc.name);
  };

  const handleCommitRename = async (docId: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) await updateDocumentName(docId, trimmed);
    setRenamingDocId(null);
    await refreshDocs();
  };

  const handleCancelRename = () => {
    setRenamingDocId(null);
    setRenameValue('');
  };

  const selectTemplate = (id: string) => {
    setSelectedTemplateId(id);
    if (id === 'blank') setPopulateSample(false);
  };

  const showPopulateOption = selectedTemplateId !== 'blank' && hasSampleContent(selectedTemplateId);

  const docCountLabel = !isPro ? `${recentDocs.length}/${FREE_DOCUMENT_LIMIT} documents` : null;

  const renderTemplateCard = (id: string, name: string, template?: DocumentTemplate, isBlank = false) => {
    const isLocked = Boolean(template?.premium && !isPro);
    const hasSample = template ? hasSampleContent(template.id) : false;

    return (
    <button
      type="button"
      key={id}
      className={`${styles.templateCard} ${selectedTemplateId === id ? styles.templateCardSelected : ''} ${isLocked ? styles.templateCardLocked : ''}`}
      onClick={() => {selectTemplate(id);setActiveView('new');}}
      aria-pressed={selectedTemplateId === id}
      title={`Select ${name} to see details and create a document`}
    >
      <div className={`${styles.templatePreview} ${isBlank ? styles.blankPreview : ''}`} aria-hidden="true">
        {isBlank ? (
          <div className={styles.blankPage}>
            <Plus size={28} className={styles.blankIcon} />
            <div className={styles.blankLines}>
              <span /><span /><span />
            </div>
          </div>
        ) : (
          <TemplateThumbnail templateId={id} category={template?.category} previewImage={template?.previewImage} />
        )}
        {template?.premium && <span className={styles.premiumBadge}>Pro</span>}
        {hasSample && <span className={styles.sampleBadge}>Sample</span>}
        {isLocked && (
          <div className={styles.premiumLock} aria-hidden>
            <Lock size={18} />
          </div>
        )}
      </div>
      <span className={styles.templateName}>{name}{isLocked && <span className="kw-sr-only"> — Pro template</span>}</span>
      {template?.description && (
        <span className={styles.templateDesc}>{template.description}</span>
      )}
      {template?.features && selectedTemplateId === id && (
        <span className={styles.templateFeatures}>{template.features.slice(0, 2).join(' · ')}</span>
      )}
    </button>
    );
  };

  // ── Folder helpers ──
  const refreshFolders = async () => {
    const [allFolders, counts] = await Promise.all([listFolders(), countDocumentsPerFolder()]);
    setFolders(allFolders);
    setFolderDocCounts(counts);
  };

  const refreshFolderDocs = async (folderId: string | null) => {
    const docs = await listDocumentsInFolder(folderId);
    setFolderDocs(docs);
  };

  const handleOpenFolder = async (folder: StoredFolder) => {
    setActiveFolderId(folder.id);
    setActiveView('folder');
    await refreshFolderDocs(folder.id);
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) { setIsCreatingFolder(false); return; }
    await createFolder(newFolderName.trim());
    setNewFolderName('');
    setIsCreatingFolder(false);
    await refreshFolders();
  };

  const handleRenameFolder = async (id: string) => {
    if (renamingValue.trim()) await renameFolder(id, renamingValue.trim());
    setRenamingFolderId(null);
    await refreshFolders();
  };

  const handleDeleteFolder = async (id: string) => {
    const folder = folders.find((f) => f.id === id);
    const count = folderDocCounts.get(id) ?? 0;
    const msg = count > 0
      ? `Delete folder "${folder?.name}"? The ${count} document${count === 1 ? '' : 's'} inside will be moved to All Documents.`
      : `Delete folder "${folder?.name}"?`;
    if (!window.confirm(msg)) return;
    await deleteFolder(id);
    if (activeFolderId === id) { setActiveView('recents'); setActiveFolderId(null); }
    await refreshFolders();
    const [active, trashed2] = await Promise.all([listDocuments(), listTrashedDocuments()]);
    setRecentDocs(active);
    setTrashedDocs(trashed2);
  };

  const handleMoveDocToFolder = async (docId: string, folderId: string | null) => {
    await moveDocumentToFolder(docId, folderId);
    await refreshFolders();
    if (activeView === 'folder' && activeFolderId) await refreshFolderDocs(activeFolderId);
    const active = await listDocuments();
    setRecentDocs(active);
  };

  useFileActions(action=>{
    if(document.querySelector('[aria-modal="true"]'))return;
    if(action==='new')navigate(`/doc/${createDocumentId()}`);
    else if(action==='open')openDocument();
    else if(action==='backup')setProtectedBackup({});
    else if(['calendar','recent','template'].includes(action))setActiveView(action==='recent'?'recents':action==='template'?'new':'calendar');
    else if(action==='save'||action==='saveas')setToolMessage('Open a document first to save or export it.');
    else setToolMessage('Open a document to use this File action.');
  });
  const viewTitles: Record<DashboardView, { title: string; subtitle: string }> = {
    open: { title: 'Open a document', subtitle: 'Browse your Mac, removable drives or downloaded cloud files. Imported files open as a new KaiWriter document.' },
    scans:{title:'Scans',subtitle:'Scan receipts, delivery notes, certificates and drawings with any camera, including your phone. Saved on this device and included in backups; nothing is uploaded.'},
    academy:{title:'KaiAcademy',subtitle:'Guides, courses and keyboard shortcuts for KaiWriter, on this device.'},
    present:{title:'KaiPresent',subtitle:'Presentations and slideshows, kept privately in this workspace on this device.'},
    logo:{title:'Brand Studio',subtitle:'Brand profiles, logos, designs and print-ready artwork, stored on this device.'},
    calendar: {title:'Calendar',subtitle:'Appointments, meetings and events. Stored privately on this device.'},
    home: { title: recentDocs.length ? 'Welcome back' : 'Welcome to KaiWriter', subtitle: 'Create, open or convert a document. Your work is stored on this device.' },
    new: {
      title: activePackId
        ? (TEMPLATE_PACKS.find((p) => p.id === activePackId)?.name ?? 'Start a new document')
        : 'Start a new document',
      subtitle: `${filteredTemplates.length} templates available. Select a template to inspect its sections, then choose Create. Use Expand for a readable full-size preview.`,
    },
    recents: { title: 'Recent documents', subtitle: 'Pick up where you left off. Use the card actions to rename, pin, or delete.' },
    trash: { title: 'Trash', subtitle: trashedDocs.length > 0 ? `${trashedDocs.length} document${trashedDocs.length === 1 ? '' : 's'} — restore to recover, or permanently delete.` : 'Trash is empty.' },
    folder: {
      title: folders.find((f) => f.id === activeFolderId)?.name ?? 'Folder',
      subtitle: `${folderDocCounts.get(activeFolderId ?? '') ?? 0} document${(folderDocCounts.get(activeFolderId ?? '') ?? 0) === 1 ? '' : 's'} in this folder.`,
    },
  };

  const { title, subtitle } = viewTitles[activeView];
  // Pinned documents list first; Continue writing opens the one edited last.
  const lastEdited = recentDocs.reduce<StoredDocument | undefined>((a, d) => (!a || d.lastModified > a.lastModified ? d : a), undefined);

  return (
    <div className={styles.galleryShell} data-panel={panelSide}>
      <aside className={styles.iconSidebar} aria-label="Side panel">
        <div className={styles.userBlock}>
          <div className={styles.avatar} title={user?.displayName ?? 'Guest'}>
            {user ? getInitials(user.displayName) : <img src="/icons/icon-192.png" alt="KaiWriter" width="40" height="40"/>}
          </div>
          <span className={styles.userName}>{user?.displayName?.split(' ')[0] ?? 'Guest'}</span>
        </div>

        <nav className={styles.sidebarNav}>
          <button
            type="button"
            className={`${styles.sidebarBtn} ${activeView === 'home' ? styles.sidebarBtnActive : ''}`}
            onClick={() => setActiveView('home')}
          >
            <Home size={22} />
            Home
          </button>
          <button
            type="button"
            className={`${styles.sidebarBtn} ${activeView === 'new' ? styles.sidebarBtnActive : ''}`}
            onClick={() => setActiveView('new')}
          >
            <FilePlus size={22} />
            New
          </button>
          <button
            type="button"
            className={`${styles.sidebarBtn} ${activeView === 'recents' ? styles.sidebarBtnActive : ''}`}
            onClick={() => setActiveView('recents')}
          >
            <Clock size={22} />
            Recents
          </button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='present'?styles.sidebarBtnActive:''}`} onClick={()=>setActiveView('present')} data-kw-help="kaipresent" title="KaiPresent: presentations and slideshows" aria-label="KaiPresent presentations"><Presentation size={22}/>KaiPresent</button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='scans'?styles.sidebarBtnActive:''}`} onClick={()=>setActiveView('scans')} data-kw-help="scans" title="Scans: scan paperwork, keep scans and read them as text"><ScanLine size={22}/>Scans</button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='academy'?styles.sidebarBtnActive:''}`} onClick={()=>setActiveView('academy')} data-kw-help="kaiacademy" title="KaiAcademy: learn KaiWriter step by step"><GraduationCap size={22}/>KaiAcademy</button>
          <button
            type="button"
            className={`${styles.sidebarBtn} ${activeView === 'trash' ? styles.sidebarBtnActive : ''}`}
            onClick={() => setActiveView('trash')} data-kw-help="trash"
          >
            <Trash2 size={22} />
            Trash
            {trashedDocs.length > 0 && <span className={styles.trashCount}>{trashedDocs.length}</span>}
          </button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='open'?styles.sidebarBtnActive:''}`} onClick={()=>openDocument()} data-kw-help="open-files"><FolderOpen size={22}/>Open</button><button type="button" className={styles.sidebarBtn} onClick={()=>setEditOcr(true)}><ScanText size={22}/>Edit / OCR</button><button type="button" className={styles.sidebarBtn} onClick={()=>setSafetyOpen(true)} title="Check files for programs, damage and risky content before opening them"><Shield size={22}/>File safety</button><button type="button" className={styles.sidebarBtn} onClick={()=>setTravelOpen(true)} title="Carry your documents on a flash disk in a password-locked file"><Usb size={22}/>Travel mode</button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='calendar'?styles.sidebarBtnActive:''}`} onClick={()=>setActiveView('calendar')} data-kw-help="calendar"><CalendarDays size={22}/>Calendar</button>
          <button type="button" className={`${styles.sidebarBtn} ${activeView==='logo'?styles.sidebarBtnActive:''}`} onClick={()=>setActiveView('logo')} data-kw-help="brand-profiles" data-kw-target="dashboard.brandStudio"><Palette size={22}/>Brand Studio</button>
        </nav>

        {/* ── Folders section ── */}
        <div className={styles.folderSection}>
          <div className={styles.folderSectionHeader}>
            <span>Folders</span>
            <button
              type="button"
              className={styles.addFolderBtn}
              title="New folder"
              aria-label="New folder"
              onClick={() => {
                setIsCreatingFolder(true);
                setTimeout(() => newFolderInputRef.current?.focus(), 30);
              }}
            >
              <FolderPlus size={13} />
            </button>
          </div>

          {isCreatingFolder && (
            <div className={styles.newFolderRow}>
              <input
                ref={newFolderInputRef}
                className={styles.newFolderInput}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { void handleCreateFolder(); }
                  if (e.key === 'Escape') { setIsCreatingFolder(false); setNewFolderName(''); }
                }}
                onBlur={() => { void handleCreateFolder(); }}
              />
            </div>
          )}

          <div className={styles.folderList}>
            {folders.map((folder) => (
              <div
                key={folder.id}
                className={`${styles.folderItem} ${activeView === 'folder' && activeFolderId === folder.id ? styles.folderItemActive : ''}`}
                onClick={() => { if (renamingFolderId !== folder.id) void handleOpenFolder(folder); }}
              >
                {renamingFolderId === folder.id ? (
                  <input
                    className={styles.folderRenameInput}
                    value={renamingValue}
                    onChange={(e) => setRenamingValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { void handleRenameFolder(folder.id); }
                      if (e.key === 'Escape') setRenamingFolderId(null);
                    }}
                    onBlur={() => { void handleRenameFolder(folder.id); }}
                    autoFocus
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <>
                    {activeView === 'folder' && activeFolderId === folder.id
                      ? <FolderOpen size={18} />
                      : <Folder size={18} />
                    }
                    <span className={styles.folderItemName}>{folder.name}</span>
                    {(folderDocCounts.get(folder.id) ?? 0) > 0 && (
                      <span className={styles.folderItemCount}>
                        {folderDocCounts.get(folder.id)}
                      </span>
                    )}
                    <div className={styles.folderActions}>
                      <button
                        type="button"
                        className={styles.folderActionBtn}
                        title="Rename"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingFolderId(folder.id);
                          setRenamingValue(folder.name);
                        }}
                      >
                        <Pencil size={10} />
                      </button>
                      <button
                        type="button"
                        className={styles.folderActionBtn}
                        title="Delete folder"
                        onClick={(e) => { e.stopPropagation(); void handleDeleteFolder(folder.id); }}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className={styles.sidebarBottom}>
          {!isPro && (
            <button
              type="button"
              className={`${styles.sidebarBtn} ${styles.upgradeSidebar}`}
              onClick={() => openUpgrade()}
              title="Upgrade to Pro"
            >
              <Sparkles size={20} />
              Pro
            </button>
          )}
          <button type="button" className={styles.sidebarBtn} onClick={() => openAccount()} title="Account">
            <User size={20} />
            Account
          </button>
          <div className={styles.panelPlace}>
            <button type="button" className={styles.sidebarBtn} onClick={() => setPanelMenu((o) => !o)} aria-expanded={panelMenu} aria-haspopup="true" title="Move this panel to the left, right, top or bottom">
              <PanelLeft size={20} />
              Panel
            </button>
            {panelMenu && (
              <div className={styles.panelMenu} role="group" aria-label="Panel position">
                {PANEL_SIDES.map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={panelSide === id} onClick={() => setPanelSide(id)}>{label}</button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className={styles.sidebarBtn} onClick={() => setIsSettingsOpen(true)} title="Settings" data-kw-target="dashboard.settings">
            <Settings size={20} />
          </button>
          <a href={getKaiHubOrigin()} className={styles.sidebarBtn} title="KaiHub — all apps">
            <LayoutGrid size={20} />
            KaiHub
          </a>
        </div>
      </aside>

      <main className={styles.mainColumn}>
        <header className={styles.topBar}>
          <span className={styles.appTitle}>KaiWriter</span>
          <div className={styles.searchWrap}>
            <InstallAppButton/>
            <div className={styles.searchBar}>
              <button type="button" onClick={openSearch} title="Search all documents (⌘K)" aria-label="Search all documents"><Search size={16} className={styles.searchIcon} /></button>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search documents and templates…"
                aria-label="Search documents and templates"
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            {!isPro && (
              <button type="button" className={styles.upgradeBtn} onClick={() => openUpgrade()}>
                <Sparkles size={14} /> Pro
              </button>
            )}
          </div>
        </header>

        {leftoverTravel.length>0&&(
          <div className={styles.guestBanner} role="alert">
            <span>Documents from an unfinished travel session are still on this computer.</span>
            <button type="button" onClick={()=>void resolveLeftover(true)}>Resume and save</button>
            <button type="button" onClick={()=>{if(window.confirm('Erase the unfinished travel documents from this computer? Anything not saved to the travel file will be lost.'))void resolveLeftover(false);}}>Erase them</button>
          </div>
        )}
        {!storageNoteHidden && (
          <div className={styles.guestBanner}>
            <span>Documents are stored on this device. Optional Premium proofreading sends text only when you request it. Keep a backup of important work.</span>
            <button type="button" className={styles.guestBannerBtn} onClick={() => openAccount()}>Local workspaces</button>
            <button type="button" className={styles.bannerClose} aria-label="Hide this note" title="Hide this note" onClick={hideStorageNote}><X size={16} aria-hidden /></button>
          </div>
        )}
        {!isCloudAccount && user && !isPro && (
          <div className={styles.guestBanner}>
            <span>Signed in locally with PIN — Pro and cloud sync need a cloud account.</span>
            <button type="button" className={styles.guestBannerBtn} onClick={() => openAccount('signin')}>
              Sign in with Google or email
            </button>
          </div>
        )}

        <LegacyPinProBanner onSignIn={() => openAccount('signin')} />

        <div className={styles.scrollArea}>
          {openNotice}{editOcr&&<EditOcrModal onClose={()=>setEditOcr(false)}/>}
          {toolMessage&&<div className="kw-notice" role="status">{toolMessage}</div>}
          {activeView==='home'&&<>
          {loadBusinessLibrary().templates.length>0&&<div className="kw-notice"><strong>Your saved templates</strong><div className="kw-tools">{loadBusinessLibrary().templates.map(t=><button key={t.id} onClick={async()=>{const id=createDocumentId();await saveDocument({id,name:t.title,content:t.content,lastModified:Date.now(),branding:loadBusinessLibrary().brand});navigate(`/doc/${id}`);}}>{t.title}</button>)}</div></div>}</>}
          <h1 className={styles.viewTitle}>{title}</h1>
          <p className={styles.viewSubtitle}>
            {subtitle}
            {docCountLabel && activeView === 'new' && ` · ${docCountLabel} on Free plan`}
          </p>

          {activeView==='calendar'&&<CalendarPanel key={getStorageOwner()}/>}
          {activeView==='scans'&&<ScanCentre key={getStorageOwner()} startScanning={new URLSearchParams(window.location.search).get('scan')==='1'}/>}
          {activeView==='academy'&&<Suspense fallback={<p className="kw-muted" role="status">Opening KaiAcademy…</p>}><AcademyCentre key={getStorageOwner()}/></Suspense>}
          {activeView==='present'&&<Suspense fallback={<p className="kw-muted" role="status">Opening presentations…</p>}><PresentationsHome key={getStorageOwner()}/></Suspense>}
          {activeView==='logo'&&<Suspense fallback={<p className="kw-muted" role="status">Opening Brand Studio…</p>}><LogoStudio/></Suspense>}
          {activeView==='open'&&<section className="kw-notice"><h2>On this device</h2><p>Open Word (including templates and macro files), OpenDocument, RTF, KaiWriter, text, code, JSON/XML, Markdown, HTML and PowerPoint/ODP slides for editing. Read Excel (XLSX/XLS/XLSM/XLSB), ODS, CSV/TSV workbooks, EML and Outlook MSG e-mails (open their attachments in KaiWriter), PDF, PNG/JPEG/WebP/GIF images, EPUB, DRM-free MOBI/AZW/AZW3, FB2 and CBZ books locally. Reader files stay in their original location and must be reopened after closing; they are not included in workspace backups. Use the file chooser to browse folders, external drives and locally available iCloud Drive, OneDrive or Dropbox files.</p><div className="kw-tools"><button className="kw-primary" onClick={()=>openDocument()}><FolderOpen size={18}/> Browse files…</button><button onClick={()=>setConversionOpen(true)}>Convert document…</button><button onClick={()=>setSafetyOpen(true)}>Check files for safety…</button><button onClick={()=>setActiveView('recents')}><Clock size={18}/> Open recent documents</button></div><p className="kw-muted">Cloud providers are accessed through their folders on your Mac. No storage account is connected inside KaiWriter.</p></section>}
          {activeView === 'home' && !searchQuery && <section className={styles.welcomeTools} aria-label="Start here">
            <div className={styles.quickActions}>
              <button type="button" onClick={() => void (async () => { if (await ensureCanCreateDoc()) navigate(`/doc/${createDocumentId()}`); })()}>
                <FilePlus size={22} aria-hidden /><strong>Blank document</strong><span>Start writing straight away.</span>
              </button>
              <button type="button" onClick={() => setActiveView('present')}>
                <Presentation size={22} aria-hidden /><strong>New presentation</strong><span>Slides with KaiPresent.</span>
              </button>
              <button type="button" onClick={() => openDocument()}>
                <FolderOpen size={22} aria-hidden /><strong>Open a file</strong><span>Word, PDF, OpenDocument, Markdown and more.</span>
              </button>
              {lastEdited ? (
                <button type="button" onClick={() => navigate(`/doc/${lastEdited.id}`)}>
                  <Clock size={22} aria-hidden /><strong>Continue writing</strong><span className={styles.quickName}>{lastEdited.name || 'Untitled document'}</span>
                </button>
              ) : (
                <button type="button" onClick={() => { setActivePackId(null); setCategoryFilter('all'); setActiveView('new'); }}>
                  <LayoutGrid size={22} aria-hidden /><strong>Browse templates</strong><span>CVs, invoices, reports, letters and more.</span>
                </button>
              )}
              <button type="button" onClick={() => setEditOcr(true)}>
                <ScanText size={22} aria-hidden /><strong>Scan to text</strong><span>Turn a photo or scanned PDF into editable text.</span>
              </button>
            </div>
            <details className={styles.welcomeHelp} open={!recentDocs.length || undefined}>
              <summary>Getting started · saving, sharing and signatures</summary>
              <div className={styles.helpGrid}>
                <div><strong>Save for editing</strong><p>Use Save in the editor to export a Word (.docx) file for other apps. Changes are also stored in this workspace on this device.</p></div>
                <div><strong>Share a finished copy</strong><p>Use the separate Share button to send a PDF through your device’s share menu. Available apps depend on your device and browser.</p></div>
                <div><strong>Add your signature</strong><p>Open Insert → Signature. Type or draw a signature, save it for reuse, then insert and resize it in your document.</p></div>
                <div><strong>Read scans with OCR</strong><p>Choose Edit / OCR for images or scanned PDFs. Review the recognised English text before creating an editable copy; the original file stays unchanged.</p></div>
                <div><strong>Keep a backup</strong><p>Workspace storage is local to this app. Export important documents and make a workspace backup before changing devices or clearing app data. Reader files need their own backup.</p></div>
                <div><strong>Find your files</strong><p>Open goes straight to your device’s file chooser. Use Recents for KaiWriter documents, or the search box to find documents and templates.</p></div>
              </div>
            </details>
            <div className={styles.templateHeading}><h2>Start from a template</h2><button onClick={()=>{setActivePackId(null);setCategoryFilter('all');setActiveView('new');}}>Browse all templates →</button></div>
          </section>}
          {activeView === 'home' && !searchQuery && (
            <div className={styles.packGrid}>
              {TEMPLATE_PACKS.map((pack) => {
                const PackIcon = packIcon(pack.category);
                return (
                  <button
                    type="button"
                    key={pack.id}
                    className={styles.packCard}
                    onClick={() => selectPack(pack.id, pack.category)}
                  >
                    <PackIcon size={28} className={styles.packIcon} />
                    <span className={styles.packName}>{pack.name}</span>
                    <span className={styles.packDesc}>{pack.description}</span>
                    <span className={styles.packCount}>{pack.templateIds.length} templates</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeView === 'new' && (
            <div className={styles.newDocLayout}>
              <div className={styles.templatePickerColumn}>
                <div className={styles.filterRow}>
                  {activePackId && (
                    <button type="button" className={styles.filterBtn} onClick={() => { setActivePackId(null); setCategoryFilter('all'); }}>
                      ← All packs
                    </button>
                  )}
                  <button
                    type="button"
                    className={categoryFilter === 'all' && !activePackId ? styles.filterActive : styles.filterBtn}
                    onClick={() => { setCategoryFilter('all'); setActivePackId(null); }}
                  >
                    All
                  </button>
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={categoryFilter === c.id ? styles.filterActive : styles.filterBtn}
                      onClick={() => { setCategoryFilter(c.id); setActivePackId(null); }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className={styles.templateGrid}>
                  {renderTemplateCard('blank', 'Blank Document', undefined, true)}
                  {filteredTemplates.map((template: DocumentTemplate) =>
                    renderTemplateCard(template.id, template.name, template),
                  )}
                </div>
              </div>

              {selectedTemplate && (
                <TemplateDetailPanel
                  template={selectedTemplate}
                  isPro={isPro}
                  onPreviewFullscreen={() => setPreviewModalTemplate(selectedTemplate)}
                  onUpgrade={() => openUpgrade(`Unlock "${selectedTemplate.name}" and all Pro templates.`)}
                />
              )}
            </div>
          )}

          {activeView === 'recents' && (
            <>
              {filteredDocs.length === 0 ? (
                <p className={styles.emptyState}>
                  {searchQuery ? 'No documents match your search.' : 'No recent documents yet. Create one from the New tab.'}
                </p>
              ) : (
                <div className={styles.recentsGrid}>
                  {filteredDocs.map((doc) => (
                    <div key={doc.id} className={styles.recentCard} style={{ position: 'relative' }}>
                      <Link to={`/doc/${doc.id}`} className={styles.recentCardLink}>
                        <div className={styles.recentPreview}>
                          <div className={styles.recentPreviewLine} style={{ width: '70%' }} />
                          <div className={styles.recentPreviewLine} />
                          <div className={styles.recentPreviewLine} style={{ width: '85%' }} />
                          <div className={styles.recentPreviewLine} style={{ width: '55%' }} />
                          <div className={styles.recentActions}>
                            <button
                              type="button"
                              className={styles.recentActionBtn}
                              title="Rename"
                              onClick={(e) => handleStartRename(e, doc)}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className={styles.recentActionBtn}
                              title={doc.pinned ? 'Unpin' : 'Pin'}
                              onClick={(e) => void handleTogglePin(e, doc.id)}
                            >
                              <Pin size={13} fill={doc.pinned ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              type="button"
                              className={styles.recentActionBtn}
                              title="Delete"
                              onClick={(e) => void handleDelete(e, doc.id, doc.name)}
                            >
                              <Trash2 size={13} />
                            </button>
                            {folders.length > 0 && (
                              <button
                                type="button"
                                className={styles.recentActionBtn}
                                title="Move to folder"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setFolderMenuDocId((prev) => (prev === doc.id ? null : doc.id));
                                }}
                              >
                                <Folder size={13} />
                              </button>
                            )}
                          </div>
                          {/* Folder picker popover */}
                          {folderMenuDocId === doc.id && (
                            <div
                              style={{
                                position: 'absolute',
                                bottom: '100%',
                                right: 0,
                                zIndex: 200,
                                background: 'var(--bg-surface, #2c2c2e)',
                                border: '1px solid rgba(255,255,255,0.12)',
                                borderRadius: 8,
                                boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                                padding: '6px 0',
                                minWidth: 160,
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {doc.folderId && (
                                <div
                                  style={{ padding: '6px 14px', fontSize: 12, cursor: 'pointer', color: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', gap: 6 }}
                                  onClick={() => { void handleMoveDocToFolder(doc.id, null); setFolderMenuDocId(null); }}
                                >
                                  ✕ Remove from folder
                                </div>
                              )}
                              {folders.map((f) => (
                                <div
                                  key={f.id}
                                  style={{
                                    padding: '6px 14px',
                                    fontSize: 12,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    background: doc.folderId === f.id ? 'rgba(255,255,255,0.08)' : 'transparent',
                                    color: 'rgba(255,255,255,0.85)',
                                  }}
                                  onClick={() => { void handleMoveDocToFolder(doc.id, f.id); setFolderMenuDocId(null); }}
                                >
                                  <Folder size={11} />
                                  {f.name}
                                  {doc.folderId === f.id && <Check size={11} style={{ marginLeft: 'auto' }} />}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </Link>
                      {renamingDocId === doc.id ? (
                        <input
                          ref={renameInputRef}
                          className={styles.renameInput}
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => void handleCommitRename(doc.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleCommitRename(doc.id);
                            if (e.key === 'Escape') handleCancelRename();
                          }}
                        />
                      ) : (
                        <Link to={`/doc/${doc.id}`} className={styles.templateName}>
                          {doc.pinned && <Pin size={11} className={styles.pinIcon} />}
                          {doc.name}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeView === 'trash' && (
            <>
              <BinCleanup onCleaned={refreshDocs} />
              {trashedDocs.length === 0 ? (
                <p className={styles.emptyState}>Trash is empty.</p>
              ) : (
                <div className={styles.recentsGrid}>
                  {trashedDocs.map((doc) => (
                    <div key={doc.id} className={styles.recentCard}>
                      <div className={styles.recentPreview}>
                        <div className={styles.recentPreviewLine} style={{ width: '70%' }} />
                        <div className={styles.recentPreviewLine} />
                        <div className={styles.recentPreviewLine} style={{ width: '85%' }} />
                        <div className={styles.recentActions} style={{ opacity: 1 }}>
                          <button
                            type="button"
                            className={styles.recentActionBtn}
                            title="Restore"
                            onClick={() => void handleRestore(doc.id)}
                            style={{ background: 'rgb(22 101 52 / 0.85)' }}
                          >
                            ↩
                          </button>
                          <button
                            type="button"
                            className={styles.recentActionBtn}
                            title="Delete permanently"
                            onClick={() => void handlePermanentDelete(doc.id, doc.name)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <span className={styles.templateName} style={{ opacity: 0.6 }}>{doc.name}</span>
                      <span className={styles.templateDesc}>Deleted {formatDate(new Date(doc.deletedAt ?? 0))}</span>
                    </div>
                  ))}
                </div>
              )}
              {trashedDocs.length > 0 && (
                <div style={{ marginTop: 32, display: 'flex', gap: 12 }}>
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    onClick={async () => {
                      if (!window.confirm(`Permanently delete all ${trashedDocs.length} documents? This cannot be undone.`)) return;
                      for (const doc of trashedDocs) await permanentlyDeleteDocument(doc.id);
                      await refreshDocs();
                    }}
                    style={{ color: '#ff453a' }}
                  >
                    Empty Trash
                  </button>
                </div>
              )}
            </>
          )}

          {activeView === 'folder' && (
            <>
              {folderDocs.length === 0 ? (
                <div className={styles.emptyState}>
                  <p>This folder is empty.</p>
                  <p style={{ fontSize: '13px', color: 'var(--dash-text-muted)', marginTop: 8 }}>
                    Open a document and use the folder menu to move it here.
                  </p>
                </div>
              ) : (
                <div className={styles.recentsGrid}>
                  {folderDocs.map((doc) => (
                    <div key={doc.id} className={styles.recentCard} style={{ position: 'relative' }}>
                      <div className={styles.recentPreview}>
                        <div className={styles.recentPreviewLine} style={{ width: '65%' }} />
                        <div className={styles.recentPreviewLine} />
                        <div className={styles.recentPreviewLine} style={{ width: '80%' }} />
                        <div className={styles.recentActions}>
                          <button
                            type="button"
                            className={styles.recentActionBtn}
                            title="Open document"
                            onClick={() => navigate(`/doc/${doc.id}`)}
                          >
                            ↗
                          </button>
                          <button
                            type="button"
                            className={styles.recentActionBtn}
                            title="Move to All Documents (remove from folder)"
                            onClick={() => void handleMoveDocToFolder(doc.id, null)}
                          >
                            ↑
                          </button>
                        </div>
                      </div>
                      <span className={styles.templateName}>{doc.name}</span>
                      <span className={styles.templateDesc}>
                        {formatDate(new Date(doc.lastModified))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeView === 'home' && searchQuery && (
            <div className={styles.templateGrid}>
              {filteredTemplates.map((template) =>
                renderTemplateCard(template.id, template.name, template),
              )}
              {filteredDocs.map((doc) => (
                <Link to={`/doc/${doc.id}`} key={doc.id} className={styles.recentCard}>
                  <div className={styles.recentPreview}>
                    <FileText size={24} color="#c7c7cc" style={{ margin: 'auto' }} />
                  </div>
                  <span className={styles.templateName}>{doc.name}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {activeView === 'new' && (
          <footer className={styles.footerBar}>
            <div className={styles.footerLeft}>
              {showPopulateOption && (
                <label className={styles.populateToggle}>
                  <input
                    type="checkbox"
                    checked={populateSample}
                    onChange={(e) => setPopulateSample(e.target.checked)}
                  />
                  <span className={styles.populateLabel}>Fill with sample content</span>
                  <span className={styles.populateHint}>Skip the wizard — use realistic example text</span>
                </label>
              )}
              {selectedTemplate?.premium && !isPro && (
                <p className={styles.proLockHint}>
                  <Lock size={12} /> Pro template — upgrade to create, or choose a free template.
                </p>
              )}
              {selectedTemplate?.premium && selectedTemplate.features && (
                <p className={styles.selectedFeatures}>
                  Includes: {selectedTemplate.features.join(' · ')}
                </p>
              )}
            </div>
            <div className={styles.footerActions}>
              <button type="button" className={styles.cancelBtn} onClick={() => { setSelectedTemplateId('blank'); setPopulateSample(false); }}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.createBtn} ${styles.createBtnPrimary} ${selectedTemplate?.premium && !isPro ? styles.createBtnPro : ''}`}
                onClick={() => void handleCreate()}
              >
                {selectedTemplate?.premium && !isPro ? (
                  <><Sparkles size={14} /> Unlock with Pro</>
                ) : (
                  'Create'
                )}
              </button>
            </div>
          </footer>
        )}
      </main>

      {conversionOpen&&<ConvertDocumentModal onClose={()=>setConversionOpen(false)}/>}
      {safetyOpen&&<FileSafetyDialog onClose={()=>setSafetyOpen(false)}/>}
      {travelOpen&&<TravelModeDialog onClose={()=>setTravelOpen(false)}/>}
      {deviceCheckOpen&&<DeviceCheckDialog onClose={()=>setDeviceCheckOpen(false)}/>}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)}>
<dl aria-label="Installed version"><dt>Version</dt><dd>{import.meta.env.VITE_APP_VERSION??'development'}</dd><dt>Build number</dt><dd>{import.meta.env.VITE_BUILD_NUMBER??'development'}</dd><dt>Release ID</dt><dd style={{overflowWrap:'anywhere'}}>{import.meta.env.VITE_BUILD_ID??'development'}</dd></dl><NativeUpdateSettings/><AdvancedWritingSettings/><h3>Workspace & backups</h3>
          <div className={`kw-tools ${styles.workspaceActions}`}>
            <button title="Manage reusable company details, clients and saved templates" onClick={()=>{setIsSettingsOpen(false);setIsLibraryOpen(true);}}>Business library</button>
            <button data-kw-target="backup.workspace.export" onClick={()=>{setIsSettingsOpen(false);setProtectedBackup({});}}>Export protected backup</button>
            <button title="Unencrypted JSON backup: anyone with the file can read it" onClick={()=>void exportWorkspaceBackup().then(s=>setToolMessage(s?`Backup saved: ${describeBackup(s)}.`:'Save cancelled. No backup was saved.')).catch(e=>setToolMessage(e instanceof Error?e.message:String(e)))}>Download backup (unencrypted)</button>
            <button onClick={()=>restoreInput.current?.click()}>Restore backup</button>
            <button title="Check that KaiWriter works on this Mac, iPhone or computer, and save a report" data-kw-target="settings.deviceCheck" onClick={()=>{setIsSettingsOpen(false);setDeviceCheckOpen(true);}}>Device check</button>
            <input ref={restoreInput} hidden type="file" accept=".json,.kwbackup" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(file.name.toLowerCase().endsWith('.kwbackup')){setIsSettingsOpen(false);setProtectedBackup({file});e.target.value='';return;}try{const r=await restoreWorkspaceBackupDetailed(file);setToolMessage(`Restored ${r.documents} documents and ${r.presentations} presentations as new copies.${r.warnings.length?` Not restored: ${r.warnings.join('; ')}`:''}`);await reloadLibrary();setLibraryVersion(v=>v+1);}catch(error){setToolMessage(String(error));}e.target.value='';}}/>
            {user&&<button onClick={async()=>{try{const count=await importDeviceDocuments();setToolMessage(`Copied ${count} device documents into this workspace. Originals remain on this device.`);await reloadLibrary();}catch(error){setToolMessage(String(error));}}}>Copy guest documents into this account</button>}
          </div>
          <details className={styles.backupCoverage}><summary>What a backup includes</summary><p>Included: {BACKUP_COVERAGE.included.join(', ')}.</p><p><strong>Not included:</strong> {BACKUP_COVERAGE.excluded.join('; ')}.</p></details>
          <div className={styles.backupCoverage}><DataFlowsPanel/></div>
          <WorkspaceHealth onRestore={file=>{setIsSettingsOpen(false);setProtectedBackup({file});}}/><FileSupport/>

{toolMessage&&<p role="status">{toolMessage}</p>}
</SettingsModal>
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        defaultView={profileDefaultView}
      />
      {protectedBackup&&<ProtectedBackupModal file={protectedBackup.file} onClose={()=>setProtectedBackup(null)} onRestored={async()=>{await reloadLibrary();setLibraryVersion(v=>v+1);}}/>}
      {isLibraryOpen&&<BusinessLibraryModal onClose={()=>{setIsLibraryOpen(false);setLibraryVersion(v=>v+1);}}/>}
      <SearchPalette isOpen={isSearchOpen} onClose={closeSearch} />
      <ProUpgradeModal
        isOpen={isUpgradeOpen}
        onClose={() => { setIsUpgradeOpen(false); setUpgradeReason(undefined); }}
        reason={upgradeReason}
      />
      <TemplateWizardModal
        isOpen={Boolean(wizardTemplate)}
        template={wizardTemplate}
        displayName={user?.displayName}
        onClose={() => setWizardTemplate(null)}
        onSkip={handleWizardSkip}
        onComplete={(content, name) => void handleWizardComplete(content, name)}
      />
      <TemplatePreviewModal
        template={previewModalTemplate}
        onClose={() => setPreviewModalTemplate(null)}
      />
    </div>
  );
}
