/**
 * Find & Replace and Go To, as in Word: Ctrl/⌘+F finds, Ctrl/⌘+H replaces,
 * Ctrl/⌘+G (or F5) goes to a heading, table, picture or link. Every match is
 * highlighted with a count ("3 of 12"); options for match case, whole words
 * and regular expressions; Replace All is one undo step and follows track
 * changes.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTableNode } from '@lexical/table';
import {
  $createNodeSelection,
  $getNearestNodeFromDOMNode,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_LOW,
} from 'lexical';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { buildPlainTextMap, piecesForRanges } from '../../../lib/plainTextMap';
import { supportsHighlights } from '../proofreadHighlights';
import { DEFAULT_FIND_OPTIONS } from '../find/findCore';
import {
  $adjacentMatchIndex,
  $currentMatchIndex,
  $findMatches,
  $goToAdjacent,
  $replaceMatches,
  $selectMatch,
  GO_TO_KINDS,
  hasFindFormat,
  type DocMatch,
  type FindFormat,
  type GoToKind,
} from '../find/findLexical';
import { useDocumentStyles } from '../styles/useDocumentStyles';
import { OPEN_FIND_COMMAND, type FindPanelMode } from '../find/findCommands';
import { currentTrackingInfo } from '../trackChanges';
import { TOGGLE_FIND_REPLACE_COMMAND } from '../editorCommands';
import { smooth } from '../../../lib/ui/motion';

const HL_ALL = 'kw-find';
const HL_CURRENT = 'kw-find-current';

function domTextNode(element: HTMLElement | null): Text | null {
  let node: Node | null = element;
  while (node && node.nodeType !== Node.TEXT_NODE) node = node.firstChild;
  return node as Text | null;
}

/** Top-right of the document area (below the ribbon), in viewport coordinates. */
function panelAnchor(root: HTMLElement | null): { top: number; right: number } {
  let el: HTMLElement | null = root?.parentElement ?? null;
  while (el && el !== document.body) {
    const { overflowY } = getComputedStyle(el);
    if (overflowY === 'auto' || overflowY === 'scroll') break;
    el = el.parentElement;
  }
  const rect = (el && el !== document.body ? el : root)?.getBoundingClientRect();
  if (!rect) return { top: 16, right: 16 };
  return { top: Math.max(8, rect.top + 12), right: Math.max(8, window.innerWidth - rect.right + 16) };
}

function clearFindHighlights() {
  if (!supportsHighlights()) return;
  CSS.highlights.delete(HL_ALL);
  CSS.highlights.delete(HL_CURRENT);
}

export function FindReplacePlugin() {
  const [editor] = useLexicalComposerContext();
  const [mode, setMode] = useState<FindPanelMode | null>(null);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState(DEFAULT_FIND_OPTIONS);
  const [result, setResult] = useState<{ matches: DocMatch[]; current: number; error: string | null }>({ matches: [], current: -1, error: null });
  const [notice, setNotice] = useState<string | null>(null);
  const [goToKind, setGoToKind] = useState<GoToKind | 'page'>('page');
  const [anchor, setAnchor] = useState({ top: 16, right: 16 });
  const findInput = useRef<HTMLInputElement>(null);

  const findOptions = useMemo(() => ({ query, ...options }), [query, options]);
  const [format, setFormat] = useState<FindFormat>({});
  const [showFormat, setShowFormat] = useState(false);
  const [pageNumber, setPageNumber] = useState('1');
  const formatOn = hasFindFormat(format);
  const searching = Boolean(query) || formatOn;
  const { sheet: styleSheet } = useDocumentStyles(editor);

  // Open from shortcuts or the ribbon; start from the selected text, as Word does.
  useEffect(() => editor.registerCommand(
    OPEN_FIND_COMMAND,
    (next) => {
      const selected = editor.read(() => {
        const s = $getSelection();
        return $isRangeSelection(s) && !s.isCollapsed() ? s.getTextContent() : '';
      });
      if (selected && !selected.includes('\n') && selected.length <= 200 && next !== 'goto') setQuery(selected);
      setMode(next);
      setNotice(null);
      setAnchor(panelAnchor(editor.getRootElement()));
      requestAnimationFrame(() => {
        findInput.current?.focus();
        findInput.current?.select();
      });
      return true;
    },
    COMMAND_PRIORITY_LOW,
  ), [editor]);
  // Older entry points (Ctrl/⌘+F, Tell Me) still send the toggle command: open Find.
  useEffect(() => editor.registerCommand(
    TOGGLE_FIND_REPLACE_COMMAND,
    () => editor.dispatchCommand(OPEN_FIND_COMMAND, 'find'),
    COMMAND_PRIORITY_LOW,
  ), [editor]);

  // Recount and repaint matches whenever the search or the document changes.
  useEffect(() => {
    if (!mode || mode === 'goto') {
      clearFindHighlights();
      return;
    }
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = editor.read(() => {
          const found = $findMatches(findOptions, format);
          return { matches: found.matches, current: $currentMatchIndex(found.matches), error: found.error };
        });
        setResult(next);
        if (!supportsHighlights()) return;
        const all = new Highlight();
        const current = new Highlight();
        editor.read(() => {
          const pieces = piecesForRanges(buildPlainTextMap(), next.matches);
          pieces.forEach(({ range, pieces: parts }) => {
            const isCurrent = next.matches.indexOf(range) === next.current;
            for (const p of parts) {
              const text = domTextNode(editor.getElementByKey(p.key));
              if (!text || p.end > text.length) continue;
              (isCurrent ? current : all).add(new StaticRange({ startContainer: text, startOffset: p.start, endContainer: text, endOffset: p.end }));
            }
          });
        });
        CSS.highlights.set(HL_ALL, all);
        CSS.highlights.set(HL_CURRENT, current);
      });
    };
    refresh();
    const unregister = editor.registerUpdateListener(() => { refresh(); });
    return () => {
      cancelAnimationFrame(frame);
      unregister();
      clearFindHighlights();
    };
  }, [editor, mode, findOptions, format]);

  useEffect(() => {
    if (!mode) return;
    const onResize = () => setAnchor(panelAnchor(editor.getRootElement()));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [editor, mode]);

  const scrollToSelection = useCallback(() => {
    requestAnimationFrame(() => {
      const key = editor.read(() => {
        const s = $getSelection();
        return s ? s.getNodes()[0]?.getKey() ?? null : null;
      });
      editor.getElementByKey(key ?? '')?.scrollIntoView({ block: 'center', behavior: smooth() });
    });
  }, [editor]);

  const go = useCallback((direction: 'next' | 'previous') => {
    if (!result.matches.length) {
      setNotice(searching ? 'No results' : null);
      return;
    }
    editor.update(() => {
      const found = $findMatches(findOptions, format).matches;
      const i = $adjacentMatchIndex(found, direction);
      if (i >= 0) $selectMatch(found[i]);
    });
    setNotice(null);
    scrollToSelection();
  }, [editor, findOptions, format, searching, result.matches.length, scrollToSelection]);

  const trackInfo = () => currentTrackingInfo() ?? null;

  const replaceOne = () => {
    let replaced = 0;
    editor.update(() => {
      const found = $findMatches(findOptions, format).matches;
      const i = $currentMatchIndex(found);
      if (i < 0) {
        // Not on a match yet: go to the next one first, as Word does.
        const next = $adjacentMatchIndex(found, 'next');
        if (next >= 0) $selectMatch(found[next]);
        return;
      }
      replaced = $replaceMatches([found[i]], replacement, options, trackInfo());
      const after = $findMatches(findOptions, format).matches;
      const next = $adjacentMatchIndex(after, 'next');
      if (next >= 0) $selectMatch(after[next]);
    });
    if (replaced) setNotice('Replaced 1');
    scrollToSelection();
  };

  const replaceAll = () => {
    let count = 0;
    const track = trackInfo();
    editor.update(() => {
      count = $replaceMatches($findMatches(findOptions, format).matches, replacement, options, track);
    });
    setNotice(count ? `Replaced ${count} ${count === 1 ? 'match' : 'matches'}${track ? ' (tracked)' : ''}` : 'No results');
  };

  /** Go to a page: the first paragraph that starts on it. */
  const goToPage = () => {
    const root = editor.getRootElement();
    const n = Math.round(Number(pageNumber));
    if (!root || !Number.isFinite(n) || n < 1) { setNotice('Type a page number.'); return; }
    // Where each page starts, as the page view draws it (one editor per window).
    const pages = Number(document.querySelector<HTMLElement>('[data-page-count]')?.dataset.pageCount ?? 1);
    if (n > pages) { setNotice(`This document has ${pages} ${pages === 1 ? 'page' : 'pages'}.`); return; }
    const marker = document.querySelector<HTMLElement>(`[data-page="${n}"]`);
    const top = n === 1 || !marker ? -Infinity : marker.getBoundingClientRect().top;
    const children = Array.from(root.children);
    const block = children.find((el) => el.getBoundingClientRect().top >= top - 1)
      ?? children.find((el) => el.getBoundingClientRect().bottom > top + 1) ?? root.lastElementChild;
    editor.update(() => {
      const node = block ? $getNearestNodeFromDOMNode(block) : null;
      node?.selectStart();
    });
    setNotice(null);
    (n === 1 || !marker ? root : marker).scrollIntoView({ block: 'start', behavior: smooth() });
    editor.focus();
  };

  const goTo = (direction: 'next' | 'previous') => {
    if (goToKind === 'page') { goToPage(); return; }
    const kind = goToKind;
    let found = false;
    editor.update(() => {
      const node = $goToAdjacent(kind, direction);
      if (!node) return;
      found = true;
      if ($isTableNode(node)) {
        const first = node.getFirstDescendant();
        if (first) first.selectStart();
      } else if ($isElementNode(node)) {
        node.selectStart();
      } else {
        const sel = $createNodeSelection();
        sel.add(node.getKey());
        $setSelection(sel);
      }
    });
    const label = GO_TO_KINDS.find((k) => k.kind === kind)?.label.toLowerCase() ?? 'item';
    setNotice(found ? null : `This document has no ${label}s.`);
    if (found) scrollToSelection();
  };

  const close = () => {
    setMode(null);
    editor.focus();
  };

  if (!mode) return null;

  const count = result.matches.length;
  const status = mode === 'goto'
    ? notice ?? ''
    : result.error
    ? `Pattern error: ${result.error}`
    : notice ?? (searching ? (count ? `${result.current >= 0 ? result.current + 1 : '–'} of ${count}${count >= 10000 ? '+' : ''}` : 'No results') : '');

  const input: React.CSSProperties = { background: 'var(--bg-primary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', borderRadius: 4, padding: '6px 8px', fontSize: 12, width: '100%', boxSizing: 'border-box' };
  const btn: React.CSSProperties = { background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '5px 8px', borderRadius: 4, fontSize: 12, cursor: 'pointer' };
  const tab = (on: boolean): React.CSSProperties => ({ ...btn, flex: 1, borderColor: on ? 'var(--brand-primary)' : 'var(--border-color)', fontWeight: on ? 600 : 400 });

  return createPortal(
    <div
      role="dialog"
      aria-label={mode === 'goto' ? 'Go To' : mode === 'replace' ? 'Find and Replace' : 'Find'}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }}
      style={{
        position: 'fixed', top: anchor.top, right: anchor.right, zIndex: 950, width: 'min(320px, calc(100vw - 32px))', boxSizing: 'border-box', color: 'var(--text-primary)',
        background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
        padding: 14, boxShadow: '0 4px 12px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: 10,
      }}
    >
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button type="button" style={tab(mode === 'find')} aria-pressed={mode === 'find'} onClick={() => setMode('find')}>Find</button>
        <button type="button" style={tab(mode === 'replace')} aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>Replace</button>
        <button type="button" style={tab(mode === 'goto')} aria-pressed={mode === 'goto'} onClick={() => setMode('goto')}>Go To</button>
        <button type="button" aria-label="Close" onClick={close} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={16} /></button>
      </div>

      {mode === 'goto' ? (
        <>
          <label style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
            Go to what
            <select value={goToKind} onChange={(e) => { setGoToKind(e.target.value as GoToKind | 'page'); setNotice(null); }} style={input}>
              <option value="page">Page</option>
              {GO_TO_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
            </select>
          </label>
          {goToKind === 'page' ? (
            <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); goToPage(); }}>
              <input type="number" min={1} aria-label="Page number" value={pageNumber} onChange={(e) => setPageNumber(e.target.value)} style={{ ...input, flex: 1 }} autoFocus />
              <button type="submit" style={{ ...btn, background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>Go</button>
            </form>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={{ ...btn, flex: 1 }} onClick={() => goTo('previous')}>Previous</button>
              <button type="button" style={{ ...btn, flex: 1, background: 'var(--brand-primary)', color: '#fff', border: 'none' }} onClick={() => goTo('next')}>Next</button>
            </div>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={13} style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)' }} />
              <input
                ref={findInput}
                aria-label="Find what"
                placeholder="Find"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setNotice(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? 'previous' : 'next'); } }}
                style={{ ...input, paddingLeft: 26 }}
              />
            </div>
            <button type="button" style={btn} aria-label="Previous match (Shift+Enter)" title="Previous match (Shift+Enter)" onClick={() => go('previous')}><ChevronUp size={14} /></button>
            <button type="button" style={btn} aria-label="Next match (Enter)" title="Next match (Enter)" onClick={() => go('next')}><ChevronDown size={14} /></button>
          </div>
          {mode === 'replace' && (
            <input
              aria-label="Replace with"
              placeholder={options.regex ? 'Replace with ($1, $& …)' : 'Replace with'}
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } }}
              style={input}
            />
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
            {([
              ['matchCase', 'Match case'],
              ['wholeWord', 'Whole words only'],
              ['regex', 'Regular expression'],
            ] as const).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={options[key]} onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.checked }))} />
                {label}
              </label>
            ))}
          </div>
          <div style={{ fontSize: 12 }}>
            <button type="button" aria-expanded={showFormat} onClick={() => setShowFormat((v) => !v)}
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-primary)', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}>
              {showFormat ? '▾' : '▸'} Format{formatOn ? ' (on)' : ''}
            </button>
            {showFormat && (
              <div role="group" aria-label="Find formatting" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
                {([['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['highlight', 'Highlighted']] as const).map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="checkbox" checked={Boolean(format[key])} onChange={(e) => setFormat((f) => ({ ...f, [key]: e.target.checked || undefined }))} />
                    {label}
                  </label>
                ))}
                <select aria-label="Paragraph style" value={format.style ?? ''} onChange={(e) => setFormat((f) => ({ ...f, style: e.target.value || undefined }))} style={{ ...input, width: 'auto' }}>
                  <option value="">Any style</option>
                  {styleSheet.styles.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                </select>
                {formatOn && <button type="button" style={btn} onClick={() => setFormat({})}>No formatting</button>}
              </div>
            )}
          </div>
          {mode === 'replace' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={{ ...btn, flex: 1 }} onClick={replaceOne} disabled={!count}>Replace</button>
              <button type="button" style={{ ...btn, flex: 1 }} onClick={replaceAll} disabled={!count}>Replace All</button>
            </div>
          )}
        </>
      )}
      <div role="status" aria-live="polite" style={{ fontSize: 12, minHeight: 16, color: result.error ? 'var(--accent-error, #dc2626)' : 'var(--text-secondary)' }}>
        {status}
      </div>
    </div>,
    document.body,
  );
}
