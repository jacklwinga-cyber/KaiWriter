/**
 * The document as the simpler export formats (web page, Markdown, plain text) should show it:
 * every tracked change accepted (KaiWriter's own and those from Word files), caption numbers
 * and cross-references as text, footnotes and endnotes numbered, and optionally merged table
 * cells split so the columns of formats without merged cells still line up.
 */
interface N { type: string; children?: N[]; text?: string; $?: Record<string, unknown>; [key: string]: unknown }

export interface ExportNote { mark: string; kind: 'footnote' | 'endnote'; text: string }

export interface ExportViewOptions {
  /** Replace each footnote or endnote with this marker text; leave them as they are when absent. */
  noteMarker?: (mark: string) => string;
  /** Split merged table cells into separate cells. */
  unmergeTables?: boolean;
}

const ROMAN: Array<[number, string]> = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const roman = (n: number) => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; };
const textNode = (text: string): N => ({ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 });

function isDeleted(n: N): boolean {
  if (n.type === 'tracked-delete' || n.type === 'para-mark') return true;
  const rev = n.$?.wordRevision as { kind?: string } | undefined;
  return rev?.kind === 'delete';
}

/** True when the document has tracked deletions that an export would otherwise include. */
export function hasTrackedDeletions(json: unknown): boolean {
  const walk = (n: N): boolean => isDeleted(n) || (n.children ?? []).some(walk);
  const root = (json as { root?: N })?.root;
  return root ? walk(root) : false;
}

function emptyCellLike(cell: N): N {
  const copy: N = { ...cell, colSpan: 1, rowSpan: 1 };
  delete copy.$;
  copy.children = [{ type: 'paragraph', children: [], direction: null, format: '', indent: 0, version: 1, textFormat: 0, textStyle: '' }];
  return copy;
}

function unmerge(table: N): void {
  const pending = new Map<number, { left: number; like: N }>();
  for (const row of table.children ?? []) {
    if (row.type !== 'tablerow') continue;
    const out: N[] = [];
    let col = 0;
    const fill = () => {
      for (let p = pending.get(col); p && p.left > 0; p = pending.get(col)) {
        out.push(emptyCellLike(p.like));
        p.left--;
        if (!p.left) pending.delete(col);
        col++;
      }
    };
    for (const cell of row.children ?? []) {
      fill();
      const span = Math.max(1, Number(cell.colSpan) || 1), rows = Math.max(1, Number(cell.rowSpan) || 1);
      out.push({ ...cell, colSpan: 1, rowSpan: 1 });
      for (let k = 0; k < span; k++) {
        if (k > 0) out.push(emptyCellLike(cell));
        if (rows > 1) pending.set(col + k, { left: rows - 1, like: cell });
      }
      col += span;
    }
    // Cells still covered by a merge from above, to the right of this row's own cells.
    const later = [...pending.keys()].filter((c) => c >= col);
    if (later.length && row.children?.length) {
      const last = Math.max(...later);
      while (col <= last) { if (pending.has(col)) fill(); else { out.push(emptyCellLike(row.children[0])); col++; } }
    }
    row.children = out;
  }
}

export function exportView(json: unknown, options: ExportViewOptions = {}): { state: { root: N }; notes: ExportNote[] } {
  const state = structuredClone(json) as { root: N };
  const notes: ExportNote[] = [];
  const captions = new Map<string, number>();
  let footnotes = 0, endnotes = 0;
  const walk = (n: N) => {
    if (!n.children) return;
    n.children = n.children.flatMap((c): N[] => {
      if (isDeleted(c)) return [];
      if (c.$?.wordRevision) { c.$ = { ...c.$ }; delete c.$.wordRevision; if (!Object.keys(c.$).length) delete c.$; }
      if (c.type === 'caption-number') {
        const label = String(c.label ?? 'Figure'), next = (captions.get(label) ?? 0) + 1;
        captions.set(label, next);
        return [textNode(String(next))];
      }
      if (c.type === 'cross-ref') return c.cached ? [textNode(String(c.cached))] : [];
      if (c.type === 'note' && options.noteMarker) {
        const kind = c.kind === 'endnote' ? 'endnote' : 'footnote';
        const mark = kind === 'endnote' ? roman(++endnotes) : String(++footnotes);
        notes.push({ mark, kind, text: String(c.text ?? '') });
        return [textNode(options.noteMarker(mark))];
      }
      walk(c);
      if (c.type === 'table' && options.unmergeTables) unmerge(c);
      return c.type === 'tracked-insert' || c.type === 'tracked-format' ? c.children ?? [] : [c];
    });
  };
  if (state?.root) walk(state.root);
  // Footnotes first, then endnotes, as they appear at the end of a Word document.
  notes.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'footnote' ? -1 : 1));
  return { state, notes };
}
