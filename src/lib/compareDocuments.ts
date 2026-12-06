/**
 * Compare and Combine: the differences between two documents, as tracked changes.
 *
 * Compare: the result is the revised document, with what the original had
 * and the revision removed shown as deletions, and what the revision added
 * shown as insertions (formatting differences as formatting changes).
 *
 * Combine: the result is this document, keeping its own pending tracked
 * changes and comments, with another copy's differences added as tracked
 * changes by that copy's reviser.
 *
 * Paragraphs are lined up first (identical ones match; changed ones pair
 * with the most similar paragraph nearby), then each changed pair is
 * compared word by word. Lists and same-shaped tables are compared inside.
 */

export interface JsonNode {
  type: string;
  text?: string;
  format?: number | string;
  style?: string;
  children?: JsonNode[];
  [key: string]: unknown;
}

export interface CompareOptions {
  /** Who the differences are attributed to. */
  author: string;
  date: number;
  /** 'compare' (default) or 'combine'. */
  mode?: 'compare' | 'combine';
}

export interface CompareResult {
  /** The result as an editor state JSON string. */
  content: string;
  /** Tracked changes added. */
  changes: number;
  /** Differences that can't be shown as tracked changes (the revised version is used). */
  notices: string[];
}

const TEXT_BLOCKS = new Set(['paragraph', 'heading', 'quote', 'listitem']);
const BLOCK_TYPES = new Set(['paragraph', 'heading', 'quote', 'list', 'listitem', 'table', 'tablerow', 'tablecell', 'page-break', 'section-break', 'column-break', 'horizontalrule', 'toc']);
const WRAPPERS = new Set(['link', 'autolink', 'mark', 'tracked-insert', 'tracked-format']);
const TRACKED = new Set(['tracked-insert', 'tracked-delete', 'tracked-format']);
/** Larger comparisons than this (tokens × tokens) are shown as replaced, not compared. */
const MAX_CELLS = 4_000_000;

const isTextBlock = (n: JsonNode) => TEXT_BLOCKS.has(n.type) && !(n.children ?? []).some((c) => BLOCK_TYPES.has(c.type));

/** The document as it reads with every pending change accepted (and comment marks removed). */
export function acceptedView(nodes: JsonNode[]): JsonNode[] {
  const out: JsonNode[] = [];
  for (const n of nodes) {
    if (n.type === 'tracked-delete' || n.type === 'para-mark') continue;
    if (n.type === 'tracked-insert' || n.type === 'tracked-format' || n.type === 'mark') { out.push(...acceptedView(n.children ?? [])); continue; }
    out.push(n.children ? { ...n, children: acceptedView(n.children) } : n);
  }
  return out;
}

// ── Sequence diff ────────────────────────────────────────────────────────────

type Op = { op: 'eq'; a: number; b: number } | { op: 'del'; a: number } | { op: 'ins'; b: number };

/** Longest-common-subsequence diff of two key lists. */
export function diffKeys(a: string[], b: string[]): Op[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const ops: Op[] = [];
  for (let i = 0; i < start; i++) ops.push({ op: 'eq', a: i, b: i });
  const n = endA - start;
  const m = endB - start;
  if (n * m > MAX_CELLS) {
    for (let i = start; i < endA; i++) ops.push({ op: 'del', a: i });
    for (let j = start; j < endB; j++) ops.push({ op: 'ins', b: j });
  } else if (n || m) {
    // table[i][j] = LCS length of a[start+i..] and b[start+j..]
    const w = m + 1;
    const table = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        table[i * w + j] = a[start + i] === b[start + j] ? table[(i + 1) * w + j + 1] + 1 : Math.max(table[(i + 1) * w + j], table[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[start + i] === b[start + j]) { ops.push({ op: 'eq', a: start + i, b: start + j }); i++; j++; }
      else if (j < m && (i === n || table[i * w + j + 1] > table[(i + 1) * w + j])) { ops.push({ op: 'ins', b: start + j }); j++; }
      else { ops.push({ op: 'del', a: start + i }); i++; }
    }
  }
  for (let k = 0; k < a.length - endA; k++) ops.push({ op: 'eq', a: endA + k, b: endB + k });
  return ops;
}

// ── Inline tokens ────────────────────────────────────────────────────────────

interface Token {
  key: string;
  node: JsonNode;
  /** Inline wrappers (link, comment mark, kept tracked changes), outermost first; shared objects group tokens. */
  wraps: JsonNode[];
}

/** A paragraph's inline content as words, spaces, punctuation and objects; kept pending deletions ride along as `raw`. */
function tokenize(children: JsonNode[], keepChanges: boolean): Array<Token & { raw?: boolean }> {
  const out: Array<Token & { raw?: boolean }> = [];
  const walk = (nodes: JsonNode[], wraps: JsonNode[]) => {
    for (const n of nodes) {
      // Combine compares with this copy's original text: its own pending insertions ride along untouched.
      if (keepChanges && (n.type === 'tracked-insert' || (TRACKED.has(n.type) && n.children?.some((c) => c.type === 'para-mark')))) {
        out.push({ key: '', node: n, wraps, raw: true });
      } else if (n.type === 'text') {
        for (const piece of (n.text ?? '').match(/\s+|[\p{L}\p{N}_'’]+|[^\s\p{L}\p{N}_'’]/gu) ?? []) {
          out.push({ key: `t:${piece}`, node: { ...n, text: piece }, wraps });
        }
      } else if ((WRAPPERS.has(n.type) || (keepChanges && n.type === 'tracked-delete')) && n.children) {
        const { children, ...wrapper } = n;
        walk(children, [...wraps, wrapper as JsonNode]);
      } else {
        out.push({ key: `a:${JSON.stringify(n)}`, node: n, wraps });
      }
    }
  };
  walk(children, []);
  return out;
}

type Status = 'eq' | 'del' | 'ins';
interface Item { status: Status; node: JsonNode; wraps: JsonNode[] }

const sameRun = (x: JsonNode, y: JsonNode) => {
  const { text: _a, ...restX } = x;
  const { text: _b, ...restY } = y;
  void _a; void _b;
  return JSON.stringify(restX) === JSON.stringify(restY);
};

/** Inline nodes from items: wrappers regrouped, neighbouring text runs merged. */
function buildInline(items: Item[], depth = 0): JsonNode[] {
  const out: JsonNode[] = [];
  let i = 0;
  while (i < items.length) {
    const wrapper = items[i].wraps[depth];
    if (!wrapper) {
      const node = items[i].node;
      const prev = out[out.length - 1];
      if (node.type === 'text' && prev?.type === 'text' && sameRun(prev, node)) out[out.length - 1] = { ...prev, text: (prev.text ?? '') + (node.text ?? '') };
      else out.push(node.type === 'text' ? { ...node } : node);
      i++;
      continue;
    }
    let j = i;
    while (j < items.length && items[j].wraps[depth] === wrapper) j++;
    out.push({ ...wrapper, children: buildInline(items.slice(i, j), depth + 1) });
    i = j;
  }
  return out;
}

// ── Building the result ──────────────────────────────────────────────────────

class Builder {
  changes = 0;
  notices: string[] = [];
  private info: { author: string; date: number };
  private combine: boolean;
  constructor(info: { author: string; date: number }, combine: boolean) {
    this.info = info;
    this.combine = combine;
  }

  private change(type: 'tracked-insert' | 'tracked-delete', children: JsonNode[]): JsonNode {
    this.changes++;
    return { type, version: 1, author: this.info.author, date: this.info.date, direction: null, format: '', indent: 0, children };
  }

  private paraMark(type: 'tracked-insert' | 'tracked-delete'): JsonNode {
    return this.change(type, [{ type: 'para-mark', version: 1 }]);
  }

  /** Inline children from a sequence of items, with deletions and insertions wrapped. */
  private inline(items: Item[]): JsonNode[] {
    const out: JsonNode[] = [];
    let i = 0;
    while (i < items.length) {
      const status = items[i].status;
      let j = i;
      while (j < items.length && items[j].status === status) j++;
      const group = items.slice(i, j);
      if (status === 'eq') out.push(...buildInline(group));
      else {
        // A difference can't sit inside another tracked change: those wrappers go.
        const plain = group.map((it) => ({ ...it, wraps: it.wraps.filter((w) => !TRACKED.has(w.type)) }));
        out.push(this.change(status === 'del' ? 'tracked-delete' : 'tracked-insert', buildInline(plain)));
      }
      i = j;
    }
    return out;
  }

  /** A whole block that only the original has. */
  deletedBlock(block: JsonNode): JsonNode | null {
    if (isTextBlock(block)) {
      const content = block.children?.length ? [this.change('tracked-delete', acceptedView(block.children))] : [];
      return { ...block, children: [...content, this.paraMark('tracked-delete')] };
    }
    if (block.children && (block.type === 'list' || block.type === 'quote')) {
      return { ...block, children: block.children.map((c) => this.deletedBlock(c)).filter((c): c is JsonNode => !!c) };
    }
    this.notices.push(`A ${describe(block)} was removed; it can't be shown as a tracked deletion.`);
    return null;
  }

  /** A whole block that only the revision has. */
  insertedBlock(block: JsonNode): JsonNode {
    if (isTextBlock(block)) {
      const content = block.children?.length ? [this.change('tracked-insert', acceptedView(block.children))] : [];
      return { ...block, children: [...content, this.paraMark('tracked-insert')] };
    }
    if (block.children && (block.type === 'list' || block.type === 'quote')) {
      return { ...block, children: block.children.map((c) => this.insertedBlock(c)) };
    }
    this.notices.push(`A ${describe(block)} was added; it isn't marked as a tracked insertion.`);
    return block;
  }

  /** Two versions of one paragraph, compared word by word. */
  textBlock(a: JsonNode, b: JsonNode): JsonNode {
    const ta = tokenize(this.combine ? a.children ?? [] : acceptedView(a.children ?? []), this.combine);
    const tb = tokenize(acceptedView(b.children ?? []), false);
    const real = ta.filter((t) => !t.raw);
    const ops = diffKeys(real.map((t) => t.key), tb.map((t) => t.key));
    // Raw items (this copy's own pending insertions) go back just before the token that followed them.
    const rawBefore = new Map<Token, Token[]>();
    let pending: Token[] = [];
    for (const t of ta) {
      if (t.raw) { pending.push(t); continue; }
      if (pending.length) { rawBefore.set(t, pending); pending = []; }
    }
    const trailing = pending;
    const items: Item[] = [];
    const pushRaw = (list: Token[]) => { for (const r of list) items.push({ status: 'eq', node: r.node, wraps: r.wraps }); };
    let formatWrap: JsonNode | null = null;
    for (const op of ops) {
      if (op.op !== 'ins') {
        const before = rawBefore.get(real[op.a]);
        if (before) pushRaw(before);
      }
      if (op.op === 'del') {
        const gone = real[op.a];
        // Already a pending deletion here: it stays as it is.
        items.push({ status: gone.wraps.some((w) => w.type === 'tracked-delete') ? 'eq' : 'del', node: gone.node, wraps: gone.wraps });
        formatWrap = null;
        continue;
      }
      if (op.op === 'ins') { items.push({ status: 'ins', node: tb[op.b].node, wraps: tb[op.b].wraps }); formatWrap = null; continue; }
      const old = real[op.a];
      const now = tb[op.b];
      const formatChanged = old.node.type === 'text' && ((old.node.format ?? 0) !== (now.node.format ?? 0) || (old.node.style ?? '') !== (now.node.style ?? ''));
      if (!formatChanged || old.wraps.some((w) => TRACKED.has(w.type))) {
        // Same text, same look: Compare shows the revision's run; Combine keeps this document's.
        const keep = this.combine ? old : now;
        items.push({ status: 'eq', node: keep.node, wraps: keep.wraps });
        formatWrap = null;
        continue;
      }
      const oldFormat = Number(old.node.format ?? 0);
      const oldStyle = String(old.node.style ?? '');
      if (!formatWrap || formatWrap.oldFormat !== oldFormat || formatWrap.oldStyle !== oldStyle) {
        formatWrap = { type: 'tracked-format', version: 1, author: this.info.author, date: this.info.date, oldFormat, oldStyle, direction: null, format: '', indent: 0 };
        this.changes++;
      }
      const base = this.combine ? old.wraps : now.wraps;
      items.push({ status: 'eq', node: now.node, wraps: [...base, formatWrap] });
    }
    pushRaw(trailing);
    const { children: _c, ...rest } = this.combine ? a : b;
    void _c;
    return { ...rest, children: this.inline(items) } as JsonNode;
  }

  /** Line up two lists of blocks and compare them. */
  blocks(a: JsonNode[], b: JsonNode[]): JsonNode[] {
    const keyOf = (n: JsonNode) => JSON.stringify(this.combine ? n : stripChanges(n));
    const ops = diffKeys(a.map(keyOf), b.map((n) => JSON.stringify(stripChanges(n))));
    const out: JsonNode[] = [];
    let k = 0;
    while (k < ops.length) {
      const op = ops[k];
      if (op.op === 'eq') { out.push(this.combine ? a[op.a] : stripChanges(b[op.b])); k++; continue; }
      // A run of differences: pair changed blocks with similar ones.
      const dels: number[] = [];
      const inss: number[] = [];
      while (k < ops.length && ops[k].op !== 'eq') {
        const o = ops[k];
        if (o.op === 'del') dels.push(o.a); else if (o.op === 'ins') inss.push(o.b);
        k++;
      }
      out.push(...this.gap(dels.map((i) => a[i]), inss.map((j) => b[j])));
    }
    return out;
  }

  private gap(dels: JsonNode[], inss: JsonNode[]): JsonNode[] {
    const out: JsonNode[] = [];
    let j = 0;
    for (const d of dels) {
      let match = -1;
      for (let x = j; x < inss.length && x < j + 8; x++) {
        if (compatible(d, inss[x]) && similarity(d, inss[x]) >= 0.35) { match = x; break; }
      }
      if (match < 0) {
        const del = this.deletedBlock(d);
        if (del) out.push(del);
        continue;
      }
      for (; j < match; j++) out.push(this.insertedBlock(inss[j]));
      out.push(this.pair(d, inss[match]));
      j = match + 1;
    }
    for (; j < inss.length; j++) out.push(this.insertedBlock(inss[j]));
    return out;
  }

  private pair(a: JsonNode, b: JsonNode): JsonNode {
    if (isTextBlock(a) && isTextBlock(b)) return this.textBlock(a, b);
    if (a.type === 'list' || a.type === 'quote' || (a.type === 'listitem' && b.type === 'listitem')) {
      const { children: _c, ...rest } = this.combine ? a : b;
      void _c;
      return { ...rest, children: this.blocks(a.children ?? [], b.children ?? []) } as JsonNode;
    }
    if (a.type === 'table' && sameShape(a, b)) {
      const { children: _c, ...rest } = this.combine ? a : b;
      void _c;
      return {
        ...rest,
        children: (a.children ?? []).map((row, r) => {
          const other = b.children![r];
          const { children: _rc, ...rowRest } = this.combine ? row : other;
          void _rc;
          return {
            ...rowRest,
            children: (row.children ?? []).map((cell, c) => {
              const otherCell = other.children![c];
              const { children: _cc, ...cellRest } = this.combine ? cell : otherCell;
              void _cc;
              return { ...cellRest, children: this.blocks(cell.children ?? [], otherCell.children ?? []) } as JsonNode;
            }),
          } as JsonNode;
        }),
      } as JsonNode;
    }
    this.notices.push(`A ${describe(b)} changed in ways that can't be tracked (such as added rows or columns); the ${this.combine ? 'other copy’s' : 'revised'} version is used.`);
    return this.combine ? a : stripChanges(b);
  }
}

function stripChanges(n: JsonNode): JsonNode {
  return n.children ? { ...n, children: acceptedView(n.children) } : n;
}

function compatible(a: JsonNode, b: JsonNode): boolean {
  if (isTextBlock(a) && isTextBlock(b)) return true;
  if (a.type !== b.type) return false;
  return a.type !== 'list' || a.listType === b.listType;
}

function sameShape(a: JsonNode, b: JsonNode): boolean {
  const rows = (t: JsonNode) => (t.children ?? []).map((r) => (r.children ?? []).length).join(',');
  return rows(a) === rows(b);
}

function plainText(n: JsonNode): string {
  if (n.type === 'text') return n.text ?? '';
  return (n.children ?? []).map(plainText).join(n.type === 'list' || n.type === 'tablerow' || n.type === 'table' ? ' ' : '');
}

/** Shared words ÷ all words (0–1). */
function similarity(a: JsonNode, b: JsonNode): number {
  const words = (n: JsonNode) => plainText(n).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const wa = words(a);
  const wb = words(b);
  if (!wa.length && !wb.length) return a.type === b.type ? 1 : 0;
  const counts = new Map<string, number>();
  for (const w of wa) counts.set(w, (counts.get(w) ?? 0) + 1);
  let shared = 0;
  for (const w of wb) {
    const c = counts.get(w);
    if (c) { shared++; counts.set(w, c - 1); }
  }
  return (2 * shared) / (wa.length + wb.length);
}

function describe(n: JsonNode): string {
  switch (n.type) {
    case 'table': return 'table';
    case 'horizontalrule': return 'horizontal line';
    case 'page-break': return 'page break';
    case 'section-break': return 'section break';
    case 'column-break': return 'column break';
    case 'toc': return 'table of contents';
    default: return n.type.replace(/-/g, ' ');
  }
}

/**
 * Compare `original` with `revised` (Compare), or add `other`'s differences
 * to `base` (Combine). Both are editor state JSON strings.
 */
export function compareDocuments(original: string, revised: string, options: CompareOptions): CompareResult {
  const a = JSON.parse(original) as { root: JsonNode };
  const b = JSON.parse(revised) as { root: JsonNode };
  const combine = options.mode === 'combine';
  const builder = new Builder({ author: options.author || 'Unknown', date: options.date }, combine);
  // Empty paragraphs at the end of the other copy (common in imported files) aren't differences worth showing.
  const trim = (blocks: JsonNode[]) => {
    let end = blocks.length;
    while (end > 1 && blocks[end - 1].type === 'paragraph' && !(blocks[end - 1].children ?? []).length) end--;
    return blocks.slice(0, end);
  };
  const children = builder.blocks(combine ? a.root.children ?? [] : trim(a.root.children ?? []), combine ? trim(b.root.children ?? []) : b.root.children ?? []);
  const root = { ...(combine ? a.root : b.root), children: children.length ? children : [{ type: 'paragraph', version: 1, direction: null, format: '', indent: 0, children: [] }] };
  return { content: JSON.stringify({ ...(combine ? a : b), root }), changes: builder.changes, notices: [...new Set(builder.notices)] };
}

/** Comment ids used by the comment marks in a document. */
export function commentMarkIds(content: string): Set<string> {
  const ids = new Set<string>();
  const walk = (n: JsonNode) => {
    if (n.type === 'mark' && Array.isArray(n.ids)) for (const id of n.ids as string[]) ids.add(id);
    n.children?.forEach(walk);
  };
  walk((JSON.parse(content) as { root: JsonNode }).root);
  return ids;
}

/** The document with its comment marks pointing at new comment ids. */
export function remapCommentMarks(content: string, ids: Map<string, string>): string {
  const walk = (n: JsonNode): JsonNode => {
    const next = n.type === 'mark' && Array.isArray(n.ids) ? { ...n, ids: (n.ids as string[]).map((id) => ids.get(id) ?? id) } : n;
    return next.children ? { ...next, children: next.children.map(walk) } : next;
  };
  const state = JSON.parse(content) as { root: JsonNode };
  return JSON.stringify({ ...state, root: walk(state.root) });
}
