import { $createParagraphNode, $insertNodes } from 'lexical';
import { $createSectionBreakNode } from '../nodes/SectionBreakNode';
import type { SectionStart } from '../../../lib/sections';

/** Opens Layout ▸ Breaks ▸ Section Settings for the section the cursor is in. */
export const OPEN_SECTION_SETTINGS_EVENT = 'kaiwriter-open-section-settings';
export const openSectionSettings = () => window.dispatchEvent(new Event(OPEN_SECTION_SETTINGS_EVENT));

/** Insert a section break at the cursor; the new section starts like the one before. */
export function $insertSectionBreak(start: SectionStart): void {
  $insertNodes([$createSectionBreakNode(start, {}), $createParagraphNode()]);
}
