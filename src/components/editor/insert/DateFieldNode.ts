/** A date or time that updates itself (Word's DATE field with "Update automatically"). */
import { createElement, type ReactNode } from 'react';
import {
  $applyNodeReplacement,
  DecoratorNode,
  type DOMExportOutput,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import { UK_DATE, formatWordDate, normalizeDatePicture } from '../../../lib/dateFormat';
import { DateFieldView } from './DateFieldView';

export const DATE_FIELD_TYPE = 'date-field';

export type SerializedDateFieldNode = Spread<{ format: string }, SerializedLexicalNode>;

export class DateFieldNode extends DecoratorNode<ReactNode> {
  __format: string;

  static getType(): string { return DATE_FIELD_TYPE; }
  static clone(node: DateFieldNode): DateFieldNode { return new DateFieldNode(node.__format, node.__key); }
  /** Copy and paste inside KaiWriter keeps the field through the editor clipboard; pasted web HTML has none. */
  static importDOM(): null { return null; }
  static importJSON(json: SerializedDateFieldNode): DateFieldNode { return $createDateFieldNode(normalizeDatePicture(json.format)); }

  constructor(format = UK_DATE, key?: NodeKey) {
    super(key);
    this.__format = format;
  }

  exportJSON(): SerializedDateFieldNode { return { ...super.exportJSON(), type: DATE_FIELD_TYPE, version: 1, format: this.__format }; }
  exportDOM(): DOMExportOutput {
    const el = document.createElement('span');
    el.textContent = formatWordDate(new Date(), this.__format);
    return { element: el };
  }
  createDOM(): HTMLElement { const el = document.createElement('span'); el.setAttribute('data-date-field', ''); return el; }
  updateDOM(): boolean { return false; }
  isInline(): true { return true; }
  getTextContent(): string { return formatWordDate(new Date(), this.__format); }
  getFormat(): string { return this.getLatest().__format; }
  decorate(): ReactNode { return createElement(DateFieldView, { format: this.__format }); }
}

export function $createDateFieldNode(format: string): DateFieldNode { return $applyNodeReplacement(new DateFieldNode(format)); }
export function $isDateFieldNode(node: LexicalNode | null | undefined): node is DateFieldNode { return node instanceof DateFieldNode; }
