/** Bookmark, Caption and Cross-reference dialogs, as in Word. */
import { useMemo, useState, type ReactNode } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey } from 'lexical';
import { $isHeadingNode } from '@lexical/rich-text';
import { X } from 'lucide-react';
import { CAPTION_LABELS, normalizeBookmarkName, type CaptionLabel, type CrossRefShow, type CrossRefTarget } from '../../../lib/references';
import { $ensureHeadingAnchor, $listHeadings } from '../links/linkUtils';
import { targetKey, useReferenceIndex } from './referenceStore';
import { goToNode } from './goTo';
import { INSERT_BOOKMARK_COMMAND, INSERT_CAPTION_COMMAND, INSERT_CROSS_REF_COMMAND } from './ReferenceNodes';

const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
const button: React.CSSProperties = { ...field, cursor: 'pointer' };
const primary: React.CSSProperties = { ...button, background: 'var(--brand-primary)', color: '#fff', border: 0 };

function Shell({ title, onClose, children, width = 380 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        style={{ width, maxWidth: '100%', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 12, padding: 20, boxShadow: '0 12px 40px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function BookmarkDialog({ onClose }: { onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const names = [...index.bookmarks.keys()].sort((a, b) => a.localeCompare(b));
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const valid = normalizeBookmarkName(name);
  const add = () => {
    if (!valid || valid !== name.trim()) {
      setError('Bookmark names start with a letter and use only letters, numbers and underscores (up to 40).');
      if (valid) setName(valid);
      return;
    }
    editor.dispatchCommand(INSERT_BOOKMARK_COMMAND, valid);
    onClose();
  };
  const key = (n: string) => index.keys.get(targetKey('bookmark', n));
  return (
    <Shell title="Bookmark" onClose={onClose}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Bookmark name
        <input autoFocus style={field} value={name} maxLength={40} aria-label="Bookmark name"
          onChange={(e) => { setName(e.target.value); setError(null); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
      </label>
      {error && <div role="alert" style={{ color: '#b42318', fontSize: 12 }}>{error}</div>}
      <div role="listbox" aria-label="Bookmarks" style={{ border: '1px solid var(--border-color)', borderRadius: 6, minHeight: 90, maxHeight: 180, overflowY: 'auto' }}>
        {names.length === 0 && <div style={{ padding: 8, opacity: 0.7 }}>No bookmarks yet.</div>}
        {names.map((n) => (
          <div key={n} role="option" aria-selected={n === name} onClick={() => setName(n)} onDoubleClick={() => { const k = key(n); if (k) { goToNode(editor, k); onClose(); } }}
            style={{ padding: '4px 8px', cursor: 'pointer', background: n === name ? 'var(--bg-hover)' : undefined }}>{n}</div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} disabled={!index.bookmarks.has(name)} onClick={() => {
          const k = key(name);
          if (k) editor.update(() => { $getNodeByKey(k)?.remove(); });
          setName('');
        }}>Delete</button>
        <button type="button" style={button} disabled={!index.bookmarks.has(name)} onClick={() => { const k = key(name); if (k) { goToNode(editor, k); onClose(); } }}>Go To</button>
        <button type="button" style={primary} onClick={add}>Add</button>
      </div>
    </Shell>
  );
}

export function CaptionDialog({ onClose }: { onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [label, setLabel] = useState<CaptionLabel>('Figure');
  const [text, setText] = useState('');
  const [below, setBelow] = useState(true);
  const insert = () => { editor.dispatchCommand(INSERT_CAPTION_COMMAND, { label, text, below }); onClose(); };
  return (
    <Shell title="Caption" onClose={onClose}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Caption
        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ whiteSpace: 'nowrap' }}>{label} #:</span>
          <input autoFocus style={{ ...field, flex: 1 }} value={text} aria-label="Caption text" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') insert(); }} />
        </span>
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        Label
        <select style={field} value={label} aria-label="Label" onChange={(e) => setLabel(e.target.value as CaptionLabel)}>
          {CAPTION_LABELS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        Position
        <select style={field} value={below ? 'below' : 'above'} aria-label="Position" onChange={(e) => setBelow(e.target.value === 'below')}>
          <option value="below">Below selected item</option>
          <option value="above">Above selected item</option>
        </select>
      </label>
      <div style={{ fontSize: 12, opacity: 0.75 }}>Numbers update by themselves as captions are added, moved or deleted.</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} onClick={onClose}>Cancel</button>
        <button type="button" style={primary} onClick={insert}>OK</button>
      </div>
    </Shell>
  );
}

type RefType = 'heading' | 'bookmark' | CaptionLabel | 'footnote' | 'endnote';
const REF_TYPES: Array<[RefType, string]> = [['heading', 'Heading'], ['bookmark', 'Bookmark'], ['Figure', 'Figure'], ['Table', 'Table'], ['Equation', 'Equation'], ['footnote', 'Footnote'], ['endnote', 'Endnote']];

function showOptions(type: RefType): Array<[CrossRefShow, string]> {
  if (type === 'heading') return [['text', 'Heading text'], ['page', 'Page number']];
  if (type === 'bookmark') return [['text', 'Bookmark text'], ['page', 'Page number']];
  if (type === 'footnote' || type === 'endnote') return [['number', `${type === 'footnote' ? 'Footnote' : 'Endnote'} number`], ['page', 'Page number']];
  return [['text', 'Entire caption'], ['labelNumber', 'Only label and number'], ['number', 'Only the number'], ['page', 'Page number']];
}

export function CrossRefDialog({ onClose }: { onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const [type, setType] = useState<RefType>('heading');
  const [show, setShow] = useState<CrossRefShow>('text');
  const [chosen, setChosen] = useState<string | null>(null);

  const headings = useMemo(() => editor.getEditorState().read(() => $listHeadings()).filter((h) => h.text), [editor]);
  const items: Array<{ id: string; label: string }> = useMemo(() => {
    if (type === 'heading') return headings.map((h) => ({ id: h.key, label: `${' '.repeat(h.level - 1)}${h.text}` }));
    if (type === 'bookmark') return [...index.bookmarks.keys()].map((n) => ({ id: n, label: n }));
    if (type === 'footnote' || type === 'endnote') {
      return [...index.notes].filter(([, n]) => n.kind === type).map(([id, n]) => ({ id, label: `${n.mark} ${n.text}`.slice(0, 80) }));
    }
    return [...index.captions].filter(([, c]) => c.label === type).map(([id, c]) => ({ id, label: c.text }));
  }, [type, headings, index]);

  const pickType = (t: RefType) => { setType(t); setShow(showOptions(t)[0][0]); setChosen(null); };
  const insert = () => {
    if (!chosen) return;
    let target: CrossRefTarget | null = null;
    if (type === 'heading') {
      editor.update(() => {
        const node = $getNodeByKey(chosen);
        if ($isHeadingNode(node)) target = { kind: 'heading', id: $ensureHeadingAnchor(node) };
      }, { discrete: true });
    } else if (type === 'bookmark') target = { kind: 'bookmark', id: chosen };
    else if (type === 'footnote' || type === 'endnote') target = { kind: 'note', id: chosen };
    else target = { kind: 'caption', id: chosen };
    if (target) editor.dispatchCommand(INSERT_CROSS_REF_COMMAND, { target, show });
    onClose();
  };

  return (
    <Shell title="Cross-reference" onClose={onClose} width={460}>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          Reference type
          <select style={field} value={type} aria-label="Reference type" onChange={(e) => pickType(e.target.value as RefType)}>
            {REF_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          Insert reference to
          <select style={field} value={show} aria-label="Insert reference to" onChange={(e) => setShow(e.target.value as CrossRefShow)}>
            {showOptions(type).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div role="listbox" aria-label={`For which ${type}`} style={{ border: '1px solid var(--border-color)', borderRadius: 6, height: 180, overflowY: 'auto' }}>
        {items.length === 0 && <div style={{ padding: 8, opacity: 0.7 }}>Nothing of this type in the document yet.</div>}
        {items.map((it) => (
          <div key={it.id} role="option" aria-selected={chosen === it.id} onClick={() => setChosen(it.id)} onDoubleClick={() => { setChosen(it.id); }}
            style={{ padding: '4px 8px', cursor: 'pointer', whiteSpace: 'pre', overflow: 'hidden', textOverflow: 'ellipsis', background: chosen === it.id ? 'var(--bg-hover)' : undefined }}>{it.label}</div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} onClick={onClose}>Cancel</button>
        <button type="button" style={primary} disabled={!chosen} onClick={insert}>Insert</button>
      </div>
    </Shell>
  );
}
