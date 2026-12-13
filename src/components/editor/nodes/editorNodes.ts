import type { Klass, LexicalNode } from 'lexical';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import { ListItemNode, ListNode } from '@lexical/list';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { ImageNode } from './ImageNode';
import { PageBreakNode } from './PageBreakNode';
import { SectionBreakNode } from './SectionBreakNode';
import { ParagraphMarkNode, TrackedDeleteNode, TrackedFormatNode, TrackedInsertNode } from './TrackedChangeNodes';
import { EquationNode } from '../equations/EquationNode';
import { BookmarkNode, CaptionNumberNode, CrossRefNode, NoteNode, TocNode } from '../references/ReferenceNodes';

/** Every node type a KaiWriter document can contain. */
export const EDITOR_NODES: Array<Klass<LexicalNode>> = [
  HeadingNode, QuoteNode, ListNode, ListItemNode,
  LinkNode, AutoLinkNode, TableNode, TableCellNode, TableRowNode, ImageNode, PageBreakNode, SectionBreakNode,
  BookmarkNode, NoteNode, CaptionNumberNode, CrossRefNode, TocNode,
  TrackedInsertNode, TrackedDeleteNode, TrackedFormatNode, ParagraphMarkNode,
  MarkNode, HorizontalRuleNode, EquationNode,
];
