import { lazy, Suspense, useEffect } from 'react';
// Home opens with the editor; the other tabs load the first time they are opened,
// and are fetched in the background once the editor is idle so switching stays instant.
const TAB_LOADERS = {
  MailingsRibbon: () => import('./mailings/MailingsRibbon'),
  DesignRibbon: () => import('./ribbon/DesignRibbon'),
  MathematicsRibbon: () => import('./ribbon/MathematicsRibbon'),
  InsertRibbon: () => import('./ribbon/InsertRibbon'),
  ReferencesRibbon: () => import('./ribbon/ReferencesRibbon'),
  LayoutRibbon: () => import('./ribbon/LayoutRibbon'),
  ReviewRibbon: () => import('./ribbon/ReviewRibbon'),
  ViewRibbon: () => import('./ribbon/ViewRibbon'),
  TableRibbon: () => import('./ribbon/TableRibbon'),
  PictureRibbon: () => import('./picture/PictureRibbon'),
};
const MailingsRibbon = lazy(() => TAB_LOADERS.MailingsRibbon().then((m) => ({ default: m.MailingsRibbon })));
const DesignRibbon = lazy(() => TAB_LOADERS.DesignRibbon().then((m) => ({ default: m.DesignRibbon })));
const MathematicsRibbon = lazy(() => TAB_LOADERS.MathematicsRibbon().then((m) => ({ default: m.MathematicsRibbon })));
const InsertRibbon = lazy(() => TAB_LOADERS.InsertRibbon().then((m) => ({ default: m.InsertRibbon })));
const ReferencesRibbon = lazy(() => TAB_LOADERS.ReferencesRibbon().then((m) => ({ default: m.ReferencesRibbon })));
const LayoutRibbon = lazy(() => TAB_LOADERS.LayoutRibbon().then((m) => ({ default: m.LayoutRibbon })));
const ReviewRibbon = lazy(() => TAB_LOADERS.ReviewRibbon().then((m) => ({ default: m.ReviewRibbon })));
const ViewRibbon = lazy(() => TAB_LOADERS.ViewRibbon().then((m) => ({ default: m.ViewRibbon })));
const TableRibbon = lazy(() => TAB_LOADERS.TableRibbon().then((m) => ({ default: m.TableRibbon })));
const PictureRibbon = lazy(() => TAB_LOADERS.PictureRibbon().then((m) => ({ default: m.PictureRibbon })));
import type {DocumentBranding} from '../../lib/branding';
import {DocumentToolsRibbon} from './ribbon/DocumentToolsRibbon';
import type {PageLayout} from '../../lib/pageLayout';
import { HomeRibbon } from './ribbon/HomeRibbon';

export interface ToolbarPluginProps {
  activeTab?: string;branding?:DocumentBranding;documentName?:string;
  layoutOptions?:PageLayout;onLayoutOptionsChange?:(s:PageLayout)=>void;
  onCheckDocument?:()=>void;
  onCompare?:()=>void;
  pageSize?: string;
  setPageSize?: (s: string) => void;
  orientation?: string;
  setOrientation?: (s: string) => void;
  margins?: string;
  setMargins?: (s: string) => void;
  onOpenStyles?: () => void;
  onOpenNavigation?: () => void;
  onOpenComments?: () => void;
  onOpenProofread?: () => void;
  onOpenWritingSuggestions?: () => void;
  onOpenKaiAssist?: () => void;
  onOpenBranding?: () => void;
  isPro?: boolean;
  onRequestUpgrade?: () => void;
  isFocusMode?: boolean;
  onToggleFocus?: () => void;
}

export function ToolbarPlugin({
  activeTab = 'Home',branding,documentName, layoutOptions,onLayoutOptionsChange,onCheckDocument,onCompare,
  pageSize = 'Letter',
  setPageSize = () => {},
  orientation = 'Portrait',
  setOrientation = () => {},
  margins = 'Normal',
  setMargins = () => {},
  onOpenStyles,
  onOpenNavigation,
  onOpenComments,
  onOpenProofread,
  onOpenWritingSuggestions,
  onOpenKaiAssist,
  onOpenBranding,
  isFocusMode,
  onToggleFocus,
}: ToolbarPluginProps) {
  useEffect(() => {
    const load = () => { for (const loader of Object.values(TAB_LOADERS)) void loader().catch(() => {}); };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const id = idle ? idle(load) : window.setTimeout(load, 1500);
    return () => { if (!idle) window.clearTimeout(id); };
  }, []);
  const standard=()=>{switch (activeTab) {
    case 'Table Design':
      return <TableRibbon part="design" />;
    case 'Table Layout':
      return <TableRibbon part="layout" />;
    case 'Picture Format':
      return <PictureRibbon />;
    case 'Mathematics':
      return <MathematicsRibbon/>;
    case 'Insert':
      return <InsertRibbon onComments={onOpenComments} layoutOptions={layoutOptions} onLayoutOptionsChange={onLayoutOptionsChange} />;
    case 'Layout':
      return (
        <LayoutRibbon
          pageSize={pageSize}
          setPageSize={setPageSize}
          orientation={orientation}
          setOrientation={setOrientation}
          margins={margins}
          setMargins={setMargins}
          onOpenBranding={onOpenBranding}
          layoutOptions={layoutOptions}
          onLayoutOptionsChange={onLayoutOptionsChange}
        />
      );
    case 'Review':
      return (
        <ReviewRibbon
          onProofread={onOpenProofread}
          onWritingSuggestions={onOpenWritingSuggestions}
          onKaiAssist={onOpenKaiAssist}
          onComments={onOpenComments}
          onCheckDocument={onCheckDocument}
          onCompare={onCompare}
        />
      );
    case 'View':
      return (
        <ViewRibbon
          layoutOptions={layoutOptions}
          onLayoutOptionsChange={onLayoutOptionsChange}
          onOpenNavigation={onOpenNavigation}
          onOpenComments={onOpenComments}
          onOpenProofread={onOpenProofread}
          isFocusMode={isFocusMode}
          onToggleFocus={onToggleFocus}
        />
      );
    case 'Mailings':
      return layoutOptions?<MailingsRibbon layout={layoutOptions} branding={branding} documentName={documentName}/>:null;
    case 'Design':
      return layoutOptions&&onLayoutOptionsChange?<DesignRibbon layout={layoutOptions} onChange={onLayoutOptionsChange}/>:null;
    case 'Home':
    default:
      return <HomeRibbon onOpenStyles={onOpenStyles} />;
  }};
  const tools=activeTab==='References';
  return <Suspense fallback={<div className="kw-ribbon-loading" role="status" aria-label="Loading tab" style={{minHeight:72}}/>}><div hidden={!tools} style={activeTab==='References'?{display:'flex',alignItems:'stretch',overflowX:'auto'}:undefined}>{activeTab==='References'&&<ReferencesRibbon/>}{layoutOptions&&onLayoutOptionsChange&&<DocumentToolsRibbon branding={branding} documentName={documentName} tab={activeTab} layout={layoutOptions} onChange={onLayoutOptionsChange}/>}</div>{!tools&&standard()}</Suspense>;
}
