/** Footnotes and endnotes as HTML after the text, for PDF, print and HTML output (Word gets real notes). */
import type { LexicalEditor } from 'lexical';
import { getReferenceIndex } from './referenceStore';

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function withNotesHtml(html: string, editor: LexicalEditor): string {
  const notes = Array.from(getReferenceIndex(editor).notes.values());
  const block = (kind: 'footnote' | 'endnote', title: string) => {
    const list = notes.filter((n) => n.kind === kind);
    if (!list.length) return '';
    const rows = list.map((n) => `<p style="margin:0 0 2px;font-size:12px"><sup>${escape(n.mark)}</sup> ${escape(n.text)}</p>`).join('');
    return `<section data-notes="${kind}" style="margin-top:18px">${kind === 'footnote' ? '<hr style="width:33%;margin:0 0 6px;text-align:left">' : `<p style="font-weight:600;margin:0 0 4px">${title}</p>`}${rows}</section>`;
  };
  return html + block('footnote', 'Footnotes') + block('endnote', 'Endnotes');
}
