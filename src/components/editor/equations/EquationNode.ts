/** An equation, written in LaTeX and drawn with KaTeX; Word gets a real equation. */
import { createElement, type ReactNode } from 'react';
import {
  $applyNodeReplacement, createCommand, DecoratorNode,
  type DOMExportOutput, type LexicalCommand, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread,
} from 'lexical';
import { EquationView } from './EquationView';

export const EQUATION_TYPE = 'equation';
export const MAX_LATEX = 4000;

export const INSERT_EQUATION_COMMAND: LexicalCommand<{ latex: string; display: boolean }> = createCommand('INSERT_EQUATION_COMMAND');

export type SerializedEquationNode = Spread<{ latex: string; display: boolean }, SerializedLexicalNode>;

export class EquationNode extends DecoratorNode<ReactNode> {
  __latex: string;
  __display: boolean;

  static getType(): string { return EQUATION_TYPE; }
  static clone(node: EquationNode): EquationNode { return new EquationNode(node.__latex, node.__display, node.__key); }
  /** Copy and paste inside KaiWriter keeps equations through the editor clipboard; pasted web HTML has none. */
  static importDOM(): null { return null; }
  static importJSON(json: SerializedEquationNode): EquationNode {
    return $createEquationNode(typeof json.latex === 'string' ? json.latex.slice(0, MAX_LATEX) : '', json.display === true);
  }

  constructor(latex = '', display = false, key?: NodeKey) {
    super(key);
    this.__latex = latex;
    this.__display = display;
  }

  exportJSON(): SerializedEquationNode { return { ...super.exportJSON(), type: EQUATION_TYPE, version: 1, latex: this.__latex, display: this.__display }; }
  /** HTML (print, PDF, copy): the LaTeX, drawn by KaTeX when the page is laid out. */
  exportDOM(): DOMExportOutput {
    const el = document.createElement('span');
    el.setAttribute('data-equation', this.__display ? 'display' : 'inline');
    el.setAttribute('data-latex', this.__latex);
    if (this.__display) el.style.display = 'block';
    el.textContent = this.__latex;
    return { element: el };
  }
  createDOM(): HTMLElement {
    const el = document.createElement('span');
    el.setAttribute('data-equation', this.__display ? 'display' : 'inline');
    if (this.__display) el.style.display = 'block';
    return el;
  }
  updateDOM(prev: EquationNode, dom: HTMLElement): boolean {
    if (prev.__display !== this.__display) { dom.style.display = this.__display ? 'block' : ''; dom.setAttribute('data-equation', this.__display ? 'display' : 'inline'); }
    return false;
  }
  isInline(): true { return true; }
  getTextContent(): string { return this.__latex; }
  getLatex(): string { return this.getLatest().__latex; }
  isDisplay(): boolean { return this.getLatest().__display; }
  setLatex(latex: string): this { const w = this.getWritable(); w.__latex = latex.slice(0, MAX_LATEX); return w; }
  setDisplay(display: boolean): this { const w = this.getWritable(); w.__display = display; return w; }
  decorate(): ReactNode {
    return createElement(EquationView, { nodeKey: this.getKey(), latex: this.__latex, display: this.__display });
  }
}

export function $createEquationNode(latex = '', display = false): EquationNode {
  return $applyNodeReplacement(new EquationNode(latex, display));
}
export function $isEquationNode(node: LexicalNode | null | undefined): node is EquationNode {
  return node instanceof EquationNode;
}
