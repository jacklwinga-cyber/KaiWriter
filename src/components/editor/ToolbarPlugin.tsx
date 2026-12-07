import { HomeRibbon } from './ribbon/HomeRibbon';
import { InsertRibbon } from './ribbon/InsertRibbon';
import { LayoutRibbon } from './ribbon/LayoutRibbon';
import { useCurrentSectionSetup } from './sections/useSections';
import { PictureRibbon } from './ribbon/PictureRibbon';
import { DesignRibbon } from './ribbon/DesignRibbon';
import { TableRibbon } from './ribbon/TableRibbon';
import { ReviewRibbon } from './ribbon/ReviewRibbon';
import { ViewRibbon } from './ribbon/ViewRibbon';
import { ReferencesRibbon } from './ribbon/ReferencesRibbon';
import type { PageSetup } from '../../lib/pageSetup';

export interface ToolbarPluginProps {
  activeTab?: string;
  /** The selected picture, for the Picture Format tab. */
  pictureKey?: string | null;
  pageSize?: string;
  setPageSize?: (s: string) => void;
  orientation?: string;
  setOrientation?: (s: string) => void;
  margins?: string;
  setMargins?: (s: string) => void;
  pageSetup?: PageSetup;
  onPageSetupChange?: (patch: Partial<PageSetup>) => void;
  onOpenStyles?: () => void;
  onOpenNavigation?: () => void;
  onOpenComments?: () => void;
  onOpenCompare?: () => void;
  onOpenProofread?: () => void;
  onOpenWritingSuggestions?: () => void;
  onOpenRewrite?: () => void;
  onOpenKaiAssist?: () => void;
  onOpenBranding?: () => void;
  onOpenHeaderFooter?: () => void;
  trackChanges?: boolean;
  onToggleTrackChanges?: () => void;
  changeCount?: number;
  liveProofreading?: boolean;
  onToggleLiveProofreading?: () => void;
  isPro?: boolean;
  onRequestUpgrade?: () => void;
  isFocusMode?: boolean;
  onToggleFocus?: () => void;
}

export function ToolbarPlugin({
  activeTab = 'Home',
  pictureKey = null,
  pageSize = 'Letter',
  setPageSize = () => {},
  orientation = 'Portrait',
  setOrientation = () => {},
  margins = 'Normal',
  setMargins = () => {},
  pageSetup,
  onPageSetupChange,
  onOpenStyles,
  onOpenNavigation,
  onOpenComments,
  onOpenCompare,
  onOpenProofread,
  onOpenWritingSuggestions,
  onOpenRewrite,
  onOpenKaiAssist,
  onOpenBranding,
  onOpenHeaderFooter,
  trackChanges,
  onToggleTrackChanges,
  changeCount,
  liveProofreading,
  onToggleLiveProofreading,
  isPro,
  onRequestUpgrade,
  isFocusMode,
  onToggleFocus,
}: ToolbarPluginProps) {
  switch (activeTab) {
    case 'Table Design':
      return <TableRibbon trackChanges={trackChanges} part="design" />;
    case 'Table Layout':
      return <TableRibbon trackChanges={trackChanges} part="layout" />;
    case 'Picture Format':
      return <PictureRibbon imageKey={pictureKey} />;
    case 'Insert':
      return <InsertRibbon onOpenHeaderFooter={onOpenHeaderFooter} />;
    case 'Design':
      return (
        <DesignRibbon pageSetup={pageSetup} onPageSetupChange={onPageSetupChange} onOpenBranding={onOpenBranding}
          onOpenStyles={onOpenStyles} isPro={isPro} onRequestUpgrade={onRequestUpgrade} />
      );
    case 'Layout':
      return (
        <SectionLayoutRibbon
          pageSetup={pageSetup}
          onPageSetupChange={onPageSetupChange}
          fallback={{ pageSize, setPageSize, orientation, setOrientation, margins, setMargins }}
          onOpenBranding={onOpenBranding}
          isPro={isPro}
          onRequestUpgrade={onRequestUpgrade}
        />
      );
    case 'References':
      return <ReferencesRibbon />;
    case 'Review':
      return (
        <ReviewRibbon
          onProofread={onOpenProofread}
          onWritingSuggestions={onOpenWritingSuggestions}
          onRewrite={onOpenRewrite}
          onKaiAssist={onOpenKaiAssist}
          trackChanges={trackChanges}
          onToggleTrackChanges={onToggleTrackChanges}
          changeCount={changeCount}
          liveProofreading={liveProofreading}
          onToggleLiveProofreading={onToggleLiveProofreading}
          onShowComments={onOpenComments}
          onCompare={onOpenCompare}
        />
      );
    case 'View':
      return (
        <ViewRibbon
          onOpenNavigation={onOpenNavigation}
          onOpenComments={onOpenComments}
          onOpenProofread={onOpenProofread}
          isFocusMode={isFocusMode}
          onToggleFocus={onToggleFocus}
        />
      );
    case 'Home':
    default:
      return <HomeRibbon onOpenStyles={onOpenStyles} />;
  }
}

/** The Layout ribbon for the section the cursor is in (the whole document when there's one section). */
function SectionLayoutRibbon({ pageSetup, onPageSetupChange, fallback, onOpenBranding, isPro, onRequestUpgrade }: {
  pageSetup?: PageSetup;
  onPageSetupChange?: (patch: Partial<PageSetup>) => void;
  fallback: { pageSize: string; setPageSize: (s: string) => void; orientation: string; setOrientation: (s: string) => void; margins: string; setMargins: (s: string) => void };
  onOpenBranding?: () => void;
  isPro?: boolean;
  onRequestUpgrade?: () => void;
}) {
  const { setup, onChange, section, sections } = useCurrentSectionSetup(pageSetup, onPageSetupChange);
  const sectioned = Boolean(setup && onPageSetupChange);
  return (
    <LayoutRibbon
      pageSize={sectioned ? setup!.pageSize : fallback.pageSize}
      setPageSize={sectioned ? (v) => onChange({ pageSize: v as PageSetup['pageSize'] }) : fallback.setPageSize}
      orientation={sectioned ? setup!.orientation : fallback.orientation}
      setOrientation={sectioned ? (v) => onChange({ orientation: v as PageSetup['orientation'] }) : fallback.setOrientation}
      margins={sectioned ? setup!.margins : fallback.margins}
      setMargins={sectioned ? (v) => onChange({ margins: v as PageSetup['margins'] }) : fallback.setMargins}
      pageSetup={setup}
      onPageSetupChange={onPageSetupChange ? onChange : undefined}
      documentSetup={pageSetup}
      onDocumentSetupChange={onPageSetupChange}
      section={section}
      sections={sections}
      onOpenBranding={onOpenBranding}
      isPro={isPro}
      onRequestUpgrade={onRequestUpgrade}
    />
  );
}
