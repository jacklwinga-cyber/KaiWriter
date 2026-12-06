/**
 * Word comments → KaiWriter comment threads.
 *
 * mammoth drops comments, so before it runs each comment's range start and
 * end become invisible marker runs in document.xml. After conversion the text
 * between them is wrapped in comment marks, and comments.xml (with
 * commentsExtended.xml for replies and resolved state) gives the threads.
 */

const MARK = '\u2063';
const marker = (kind: 'cs' | 'ce', id: string) => `<w:r><w:t xml:space="preserve">${MARK}KWR|${kind}|${id}${MARK}</w:t></w:r>`;
const COMMENT_MARK_RE = /\u2063KWR\|(cs|ce)\|(\d+)\u2063/g;

const unescapeXml = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export interface ImportedComment {
  id: string;
  authorName: string;
  body: string;
  createdAt: number;
  resolved: boolean;
  parentId?: string;
  quote?: string;
}

/** document.xml with comment ranges as markers and comment reference marks removed; null when it has none. */
export function markComments(documentXml: string): string | null {
  if (!/<w:comment(RangeStart|RangeEnd|Reference)\b/.test(documentXml)) return null;
  return documentXml
    .replace(/<w:commentRangeStart\b[^>]*?w:id="(\d+)"[^>]*\/>/g, (_m, id: string) => marker('cs', id))
    .replace(/<w:commentRangeEnd\b[^>]*?w:id="(\d+)"[^>]*\/>/g, (_m, id: string) => marker('ce', id))
    // The comment's mark in the text (a run holding only the reference).
    .replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:commentReference\b[^>]*\/>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, '');
}

interface WordComment { wordId: string; author: string; date: number; text: string; paraId: string | null }

/** The comments in comments.xml, with replies and resolved state from commentsExtended.xml. */
export function readWordComments(commentsXml: string, extendedXml: string | null): Array<WordComment & { parentWordId: string | null; done: boolean }> {
  const comments: WordComment[] = [];
  for (const m of commentsXml.matchAll(/<w:comment\b([^>]*)>([\s\S]*?)<\/w:comment>/g)) {
    const attr = (name: string) => unescapeXml(new RegExp(`w:${name}="([^"]*)"`).exec(m[1])?.[1] ?? '');
    const paragraphs = [...m[2].matchAll(/<w:p\b([^>]*)>([\s\S]*?)<\/w:p>|<w:p\b([^>]*)\/>/g)];
    const text = paragraphs
      .map((p) => [...(p[2] ?? '').matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g)].map((t) => (t[2] === 'tab' ? '\t' : t[2] === 'br' ? '\n' : unescapeXml(t[1]))).join(''))
      .join('\n')
      .trim();
    const last = paragraphs[paragraphs.length - 1];
    const paraId = last ? /w14:paraId="([0-9A-Fa-f]+)"/.exec(last[1] ?? last[3] ?? '')?.[1] ?? null : null;
    const date = Date.parse(attr('date'));
    comments.push({ wordId: attr('id'), author: attr('author') || 'Unknown', date: Number.isFinite(date) ? date : Date.now(), text, paraId });
  }
  const extended = new Map<string, { parent: string | null; done: boolean }>();
  for (const m of (extendedXml ?? '').matchAll(/<w15:commentEx\b([^>]*)\/>/g)) {
    const id = /w15:paraId="([0-9A-Fa-f]+)"/.exec(m[1])?.[1];
    if (id) extended.set(id.toUpperCase(), { parent: /w15:paraIdParent="([0-9A-Fa-f]+)"/.exec(m[1])?.[1]?.toUpperCase() ?? null, done: /w15:done="(1|true)"/.test(m[1]) });
  }
  const byPara = new Map(comments.filter((c) => c.paraId).map((c) => [c.paraId!.toUpperCase(), c.wordId]));
  return comments.map((c) => {
    const ext = c.paraId ? extended.get(c.paraId.toUpperCase()) : undefined;
    return { ...c, parentWordId: ext?.parent ? byPara.get(ext.parent) ?? null : null, done: ext?.done ?? false };
  });
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; ids?: string[]; [key: string]: unknown }
const WRAPPABLE = new Set(['text', 'tab', 'linebreak']);

/**
 * Wrap commented text in comment marks (ranges may cross paragraphs) and
 * return the threads. Comments whose range was lost are kept, not tied to text.
 */
export function applyCommentMarkers(stateJson: string, word: ReturnType<typeof readWordComments>, newId: () => string = () => crypto.randomUUID()): { content: string; comments: ImportedComment[] } {
  const ids = new Map(word.map((c) => [c.wordId, newId()]));
  // Replies take their thread's marks: only first comments need ranges.
  const byId = new Map(word.map((c) => [c.wordId, c]));
  const rootOf = (wordId: string): string => {
    let id = wordId;
    const seen = new Set<string>();
    for (;;) {
      const parent = byId.get(id)?.parentWordId;
      if (!parent || seen.has(id) || !byId.has(parent)) return id;
      seen.add(id);
      id = parent;
    }
  };
  const quotes = new Map<string, string>();
  let content = stateJson;
  if (stateJson.includes('KWR|c')) {
    const state = JSON.parse(stateJson) as { root: JsonNode };
    const open: string[] = [];
    const process = (children: JsonNode[]): JsonNode[] => {
      const out: JsonNode[] = [];
      const push = (n: JsonNode) => {
        const active = open.filter((w) => ids.has(w) && rootOf(w) === w).map((w) => ids.get(w)!);
        if (!active.length || !WRAPPABLE.has(n.type)) { out.push(n); return; }
        for (const id of active) quotes.set(id, (quotes.get(id) ?? '') + (n.type === 'text' ? n.text ?? '' : ' '));
        const prev = out[out.length - 1];
        if (prev?.type === 'mark' && prev.ids?.join() === active.join()) prev.children!.push(n);
        else out.push({ type: 'mark', version: 1, ids: active, children: [n] });
      };
      for (const child of children) {
        if (child.type === 'text' && child.text?.includes(MARK)) {
          let last = 0;
          const text = child.text;
          for (const m of text.matchAll(COMMENT_MARK_RE)) {
            if (m.index! > last) push({ ...child, text: text.slice(last, m.index) });
            if (m[1] === 'cs') open.push(m[2]);
            else { const at = open.indexOf(m[2]); if (at >= 0) open.splice(at, 1); }
            last = m.index! + m[0].length;
          }
          if (last < text.length) push({ ...child, text: text.slice(last) });
        } else if (child.children) {
          child.children = process(child.children);
          out.push(child);
        } else push(child);
      }
      return out;
    };
    state.root.children = process(state.root.children ?? []);
    content = JSON.stringify(state);
  }
  const comments: ImportedComment[] = word.map((c) => {
    const id = ids.get(c.wordId)!;
    const root = rootOf(c.wordId);
    const quote = quotes.get(id)?.replace(/\s+/g, ' ').trim();
    return {
      id,
      authorName: c.author,
      body: c.text,
      createdAt: c.date,
      resolved: word.find((x) => x.wordId === root)?.done ?? c.done,
      ...(root !== c.wordId ? { parentId: ids.get(root)! } : {}),
      ...(quote ? { quote: quote.slice(0, 500) } : {}),
    };
  });
  return { content, comments };
}
