import { MailingsRibbon } from './mailings/MailingsRibbon';
import { DesignRibbon } from './ribbon/DesignRibbon';
import {MathematicsRibbon} from './ribbon/MathematicsRibbon';
import type {DocumentBranding} from '../../lib/branding';
import {DocumentToolsRibbon} from './ribbon/DocumentToolsRibbon';
import type {PageLayout} from '../../lib/pageLayout';
import { HomeRibbon } from './ribbon/HomeRibbon';
import { InsertRibbon } from './ribbon/InsertRibbon';
import { ReferencesRibbon } from './ribbon/ReferencesRibbon';
import { LayoutRibbon } from './ribbon/LayoutRibbon';
import { ReviewRibbon } from './ribbon/ReviewRibbon';
import { ViewRibbon } from './ribbon/ViewRibbon';
import { TableRibbon } from './ribbon/TableRibbon';
import { PictureRibbon } from './picture/PictureRibbon';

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
  return <><div hidden={!tools} style={activeTab==='References'?{display:'flex',alignItems:'stretch',overflowX:'auto'}:undefined}>{activeTab==='References'&&<ReferencesRibbon/>}{layoutOptions&&onLayoutOptionsChange&&<DocumentToolsRibbon branding={branding} documentName={documentName} tab={activeTab} layout={layoutOptions} onChange={onLayoutOptionsChange}/>}</div>{!tools&&standard()}</>;
}
