import { createElement, type ReactNode } from 'react';
import {
  $applyNodeReplacement,
  createCommand,
  DecoratorNode,
  type DOMConversionMap,
  type DOMExportOutput,
  type LexicalCommand,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import { PageBreakComponent } from './PageBreakComponent';
import {
  COLUMN_BREAK_TYPE,
  normalizeSectionSettings,
  SECTION_BREAK_TYPE,
  sectionBreakLabel,
  type SectionSettings,
  type SectionStart,
} from '../../../lib/sections';

export type SerializedSectionBreakNode = Spread<{ start: SectionStart; settings: SectionSettings }, SerializedLexicalNode>;

export const INSERT_SECTION_BREAK_COMMAND: LexicalCommand<SectionStart> = createCommand('INSERT_SECTION_BREAK_COMMAND');
export const INSERT_COLUMN_BREAK_COMMAND: LexicalCommand<void> = createCommand('INSERT_COLUMN_BREAK_COMMAND');

/**
 * A section break: the section after it starts on a new page or on the same
 * page, with the settings held here (what's left out carries on).
 */
export class SectionBreakNode extends DecoratorNode<ReactNode> {
  __start: SectionStart;
  __settings: SectionSettings;

  static getType(): string {
    return SECTION_BREAK_TYPE;
  }

  static clone(node: SectionBreakNode): SectionBreakNode {
    return new SectionBreakNode(node.__start, node.__settings, node.__key);
  }

  constructor(start: SectionStart = 'nextPage', settings: SectionSettings = {}, key?: NodeKey) {
    super(key);
    this.__start = start;
    this.__settings = settings;
  }

  static importJSON(json: SerializedSectionBreakNode): SectionBreakNode {
    return $createSectionBreakNode(json.start === 'continuous' ? 'continuous' : 'nextPage', normalizeSectionSettings(json.settings));
  }

  exportJSON(): SerializedSectionBreakNode {
    return { ...super.exportJSON(), type: SECTION_BREAK_TYPE, version: 1, start: this.__start, settings: this.__settings };
  }

  static importDOM(): DOMConversionMap | null {
    const match = (el: HTMLElement) => (el.hasAttribute('data-section-break') ? {
      conversion: () => {
        let settings: SectionSettings = {};
        try { settings = normalizeSectionSettings(JSON.parse(el.getAttribute('data-section') ?? '{}')); } catch { /* keep the defaults */ }
        return { node: $createSectionBreakNode(el.getAttribute('data-section-break') === 'continuous' ? 'continuous' : 'nextPage', settings) };
      },
      priority: 4 as const,
    } : null);
    return { hr: match, figure: match, div: match };
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('hr');
    element.setAttribute('data-section-break', this.__start);
    element.setAttribute('data-section', JSON.stringify(this.__settings));
    if (this.__start === 'nextPage') element.style.breakAfter = 'page';
    return { element };
  }

  createDOM(): HTMLElement {
    const element = document.createElement('figure');
    element.setAttribute('data-section-break', this.__start);
    element.style.margin = '0';
    return element;
  }

  updateDOM(prev: SectionBreakNode, dom: HTMLElement): boolean {
    if (prev.__start !== this.__start) dom.setAttribute('data-section-break', this.__start);
    return false;
  }

  getStart(): SectionStart {
    return this.getLatest().__start;
  }

  getSettings(): SectionSettings {
    return this.getLatest().__settings;
  }

  setSettings(settings: SectionSettings): this {
    const writable = this.getWritable();
    writable.__settings = normalizeSectionSettings(settings);
    return writable;
  }

  setStart(start: SectionStart): this {
    const writable = this.getWritable();
    writable.__start = start;
    return writable;
  }

  getTextContent(): string {
    return '\n';
  }

  isInline(): false {
    return false;
  }

  isKeyboardSelectable(): boolean {
    return true;
  }

  decorate(): ReactNode {
    const label = sectionBreakLabel(this.__start, this.__settings);
    return createElement(PageBreakComponent, { nodeKey: this.__key, label, title: `${label}. The settings after this break apply to the next section.` });
  }
}

export function $createSectionBreakNode(start: SectionStart = 'nextPage', settings: SectionSettings = {}): SectionBreakNode {
  return $applyNodeReplacement(new SectionBreakNode(start, settings));
}

export function $isSectionBreakNode(node: LexicalNode | null | undefined): node is SectionBreakNode {
  return node instanceof SectionBreakNode;
}

/** A column break: text after it starts at the top of the next column. */
export class ColumnBreakNode extends DecoratorNode<ReactNode> {
  static getType(): string {
    return COLUMN_BREAK_TYPE;
  }

  static clone(node: ColumnBreakNode): ColumnBreakNode {
    return new ColumnBreakNode(node.__key);
  }

  static importJSON(): ColumnBreakNode {
    return $createColumnBreakNode();
  }

  exportJSON(): SerializedLexicalNode {
    return { ...super.exportJSON(), type: COLUMN_BREAK_TYPE, version: 1 };
  }

  static importDOM(): DOMConversionMap | null {
    const match = (el: HTMLElement) => (el.hasAttribute('data-column-break') || el.style.breakAfter === 'column'
      ? { conversion: () => ({ node: $createColumnBreakNode() }), priority: 4 as const }
      : null);
    return { hr: match, figure: match, div: match };
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('hr');
    element.setAttribute('data-column-break', 'true');
    element.style.breakAfter = 'column';
    return { element };
  }

  createDOM(): HTMLElement {
    const element = document.createElement('figure');
    element.setAttribute('data-column-break', 'true');
    element.style.margin = '0';
    return element;
  }

  updateDOM(): false {
    return false;
  }

  getTextContent(): string {
    return '\n';
  }

  isInline(): false {
    return false;
  }

  isKeyboardSelectable(): boolean {
    return true;
  }

  decorate(): ReactNode {
    return createElement(PageBreakComponent, { nodeKey: this.__key, label: 'Column break', compact: true });
  }
}

export function $createColumnBreakNode(): ColumnBreakNode {
  return $applyNodeReplacement(new ColumnBreakNode());
}

export function $isColumnBreakNode(node: LexicalNode | null | undefined): node is ColumnBreakNode {
  return node instanceof ColumnBreakNode;
}
