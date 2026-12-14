/**
 * Layout ▸ Breaks ▸ Section Breaks. The break holds the settings of the
 * section after it (see lib/sections.ts). It shows as a dotted line with
 * Word's label; in Print Layout a "Next Page" break starts a new page.
 */
import { DecoratorNode, type DOMConversionMap, type DOMExportOutput, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread } from 'lexical';
import { normalizeSectionSettings, normalizeSectionStart, sectionBreakLabel, type SectionSettings, type SectionStart } from '../../../lib/sections';

export type SerializedSectionBreakNode = Spread<{ start: SectionStart; settings: SectionSettings }, SerializedLexicalNode>;

export class SectionBreakNode extends DecoratorNode<null> {
  __start: SectionStart;
  __settings: SectionSettings;
  static getType() { return 'sectionbreak'; }
  static clone(node: SectionBreakNode) { return new SectionBreakNode(node.__start, node.__settings, node.__key); }
  constructor(start: SectionStart = 'nextPage', settings: SectionSettings = {}, key?: NodeKey) {
    super(key);
    this.__start = start;
    this.__settings = settings;
  }
  static importJSON(json: SerializedSectionBreakNode) {
    return new SectionBreakNode(normalizeSectionStart(json.start), normalizeSectionSettings(json.settings));
  }
  exportJSON(): SerializedSectionBreakNode {
    return { type: 'sectionbreak', version: 1, start: this.__start, settings: this.__settings };
  }
  static importDOM(): DOMConversionMap {
    return {
      div: (el: HTMLElement) => el.hasAttribute('data-section-break') ? {
        conversion: () => {
          let settings: SectionSettings = {};
          try { settings = normalizeSectionSettings(JSON.parse(el.getAttribute('data-section') ?? '{}')); } catch { /* none */ }
          return { node: new SectionBreakNode(normalizeSectionStart(el.getAttribute('data-section-break')), settings) };
        },
        priority: 1,
      } : null,
    };
  }
  getStart() { return this.getLatest().__start; }
  getSettings() { return this.getLatest().__settings; }
  setSection(start: SectionStart, settings: SectionSettings) {
    const w = this.getWritable();
    w.__start = start;
    w.__settings = normalizeSectionSettings(settings);
    return w;
  }
  private paint(div: HTMLElement) {
    div.setAttribute('data-section-break', this.__start);
    div.setAttribute('data-section', JSON.stringify(this.__settings));
    div.setAttribute('data-label', sectionBreakLabel(this.__start, this.__settings));
    div.setAttribute('aria-label', sectionBreakLabel(this.__start, this.__settings));
  }
  createDOM() {
    const div = document.createElement('div');
    div.className = 'kw-section-break';
    div.contentEditable = 'false';
    this.paint(div);
    return div;
  }
  updateDOM(prev: SectionBreakNode, dom: HTMLElement) {
    if (prev.__start !== this.__start || prev.__settings !== this.__settings) this.paint(dom);
    return false;
  }
  decorate() { return null; }
  isInline() { return false; }
  exportDOM(): DOMExportOutput {
    const div = document.createElement('div');
    div.setAttribute('data-section-break', this.__start);
    div.setAttribute('data-section', JSON.stringify(this.__settings));
    if (this.__start === 'nextPage') div.style.breakAfter = 'page';
    return { element: div };
  }
}

export function $createSectionBreakNode(start: SectionStart = 'nextPage', settings: SectionSettings = {}) {
  return new SectionBreakNode(start, settings);
}
export function $isSectionBreakNode(node: LexicalNode | null | undefined): node is SectionBreakNode {
  return node instanceof SectionBreakNode;
}
