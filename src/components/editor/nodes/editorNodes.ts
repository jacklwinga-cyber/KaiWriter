import type { Klass, LexicalNode } from 'lexical';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import { ListItemNode, ListNode } from '@lexical/list';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { ImageNode } from './ImageNode';
import { PageBreakNode } from './PageBreakNode';
import { ColumnBreakNode, SectionBreakNode } from './SectionBreakNode';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { ParagraphMarkNode, TrackedDeleteNode, TrackedFormatNode, TrackedInsertNode } from './TrackedChangeNodes';
import { EquationNode } from '../insert/EquationNode';
import { DateFieldNode } from '../insert/DateFieldNode';
import { BookmarkNode, CaptionNumberNode, CrossRefNode, NoteNode, TocNode } from '../references/ReferenceNodes';

/** Every node type a KaiWriter document can contain. */
export const EDITOR_NODES: Array<Klass<LexicalNode>> = [
  HeadingNode, QuoteNode, ListNode, ListItemNode,
  LinkNode, AutoLinkNode, TableNode, TableCellNode, TableRowNode, ImageNode, PageBreakNode, SectionBreakNode, ColumnBreakNode, HorizontalRuleNode,
  TrackedInsertNode, TrackedDeleteNode, TrackedFormatNode, ParagraphMarkNode,
  BookmarkNode, NoteNode, CaptionNumberNode, CrossRefNode, TocNode,
  EquationNode, DateFieldNode,
  MarkNode,
];
