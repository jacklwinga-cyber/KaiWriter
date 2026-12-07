import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, $getRoot, $getSelection, $isRangeSelection, $isNodeSelection, type LexicalEditor } from 'lexical';
import { $isSectionBreakNode } from '../nodes/SectionBreakNode';
import { sectionSetups, type SectionBreakInfo, type SectionSettings } from '../../../lib/sections';
import type { PageSetup } from '../../../lib/pageSetup';

export interface SectionBreakEntry extends SectionBreakInfo { key: string }

/** Settings that belong to a section; everything else (page colour, watermark…) is for the whole document. */
export const SECTION_KEYS = ['pageSize', 'orientation', 'margins', 'customMargins', 'columns', 'headerFooters', 'differentFirstPage', 'pageNumberFormat', 'pageNumberStart'] as const;

interface SectionState { breaks: SectionBreakEntry[]; current: number }

function readSections(editor: LexicalEditor): SectionState {
  return editor.getEditorState().read(() => {
    const breaks: SectionBreakEntry[] = [];
    const children = $getRoot().getChildren();
    const breakIndex: number[] = [];
    children.forEach((child, i) => {
      if ($isSectionBreakNode(child)) { breaks.push({ key: child.getKey(), start: child.getStart(), settings: child.getSettings() }); breakIndex.push(i); }
    });
    let current = 0;
    const selection = $getSelection();
    const node = $isRangeSelection(selection) ? selection.anchor.getNode() : $isNodeSelection(selection) ? selection.getNodes()[0] : null;
    const top = node ? (node.getParent() === null ? node : node.getTopLevelElement()) : null;
    if (top) {
      const at = top.getIndexWithinParent();
      // A section break itself belongs to the section it ends.
      current = breakIndex.filter((b) => b < at).length;
    }
    return { breaks, current };
  });
}

/** The document's section breaks and the section the caret is in, kept up to date. */
export function useSections(): SectionState {
  const [editor] = useLexicalComposerContext();
  const [state, setState] = useState<SectionState>(() => readSections(editor));
  useEffect(() => editor.registerUpdateListener(() => {
    const next = readSections(editor);
    setState((prev) => (prev.current === next.current && JSON.stringify(prev.breaks) === JSON.stringify(next.breaks) ? prev : next));
  }), [editor]);
  return state;
}

/**
 * The page setup of the section the caret is in, and a change function that
 * puts section settings on that section (the document's page setup for the
 * first section, the section break before it otherwise).
 */
export function useCurrentSectionSetup(pageSetup: PageSetup | undefined, onPageSetupChange: ((patch: Partial<PageSetup>) => void) | undefined) {
  const [editor] = useLexicalComposerContext();
  const { breaks, current } = useSections();
  const setups = useMemo(() => (pageSetup ? sectionSetups(pageSetup, breaks) : []), [pageSetup, breaks]);
  const breakKey = current > 0 ? breaks[current - 1]?.key : undefined;
  const onChange = useCallback((patch: Partial<PageSetup>) => {
    if (!onPageSetupChange) return;
    if (!breakKey) { onPageSetupChange(patch); return; }
    const own: Partial<SectionSettings> = {};
    const shared: Partial<PageSetup> = {};
    for (const [k, v] of Object.entries(patch)) {
      if ((SECTION_KEYS as readonly string[]).includes(k)) (own as Record<string, unknown>)[k] = v;
      // Older single-text header fields only describe the first section.
      else if (k !== 'headerText' && k !== 'footerText' && k !== 'pageNumbers') (shared as Record<string, unknown>)[k] = v;
    }
    if (Object.keys(own).length) {
      editor.update(() => {
        const node = $getNodeByKey(breakKey);
        if ($isSectionBreakNode(node)) {
          const next = { ...node.getSettings(), ...own } as SectionSettings;
          if ('columns' in own && !own.columns) next.columns = { count: 1 };
          if ('pageNumberStart' in own && own.pageNumberStart === undefined) delete next.pageNumberStart;
          node.setSettings(next);
        }
      });
    }
    if (Object.keys(shared).length) onPageSetupChange(shared);
  }, [editor, breakKey, onPageSetupChange]);
  return { setup: setups[current] ?? pageSetup, onChange, section: current, sections: breaks.length + 1, breakKey };
}

/** Whether the header/footer of a section is linked to the section before (not set on its own). */
export function useSectionHeaderLink() {
  const [editor] = useLexicalComposerContext();
  const { breaks, current } = useSections();
  const entry = current > 0 ? breaks[current - 1] : undefined;
  const setLinked = useCallback((linked: boolean, own?: SectionSettings['headerFooters']) => {
    if (!entry) return;
    editor.update(() => {
      const node = $getNodeByKey(entry.key);
      if (!$isSectionBreakNode(node)) return;
      const next = { ...node.getSettings() };
      if (linked) delete next.headerFooters;
      else if (own) next.headerFooters = own;
      node.setSettings(next);
    });
  }, [editor, entry]);
  return { section: current, linked: entry ? !entry.settings.headerFooters : false, setLinked };
}
