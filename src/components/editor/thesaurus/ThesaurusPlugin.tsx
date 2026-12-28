/**
 * The Thesaurus pane (Review ▸ Thesaurus, Shift+F7): words with a similar meaning for the
 * selected word, grouped by meaning, from KaiWriter's offline thesaurus. Click a word to put it
 * in the document in place of the selected word; the arrow beside it looks that word up instead.
 */
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, $isRangeSelection, COMMAND_PRIORITY_LOW, KEY_DOWN_COMMAND } from 'lexical';
import { ArrowRight, BookA, X } from 'lucide-react';
import { lookUpWithContext, POS_LABELS, type ThesaurusEntry } from '../../../lib/thesaurus';
import { $wordAtSelection, $contextForTarget, replaceTarget, type Target } from './thesaurusSelection';
import { closeThesaurus, openThesaurus, useThesaurusPane } from './thesaurusPane';

export function ThesaurusPlugin() {
  const [editor] = useLexicalComposerContext();
  const { open, request } = useThesaurusPane();
  const [query, setQuery] = useState('');
  const [entry, setEntry] = useState<ThesaurusEntry | null>(null);
  const [status, setStatus] = useState('');
  const [contextMatch, setContextMatch] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const lookups = useRef(0);
  // The word at the caret, remembered as the person edits: by the time the pane opens, focus may
  // already have moved to its search box and the editor no longer has a selection.
  const lastWord = useRef<Target | null>(null);
  useEffect(() => editor.registerUpdateListener(({ editorState }) => editorState.read(() => {
    if ($isRangeSelection($getSelection())) lastWord.current = $wordAtSelection();
  })), [editor]);

  // Shift+F7 opens the pane on the word at the caret, as in Word.
  useEffect(() => editor.registerCommand(KEY_DOWN_COMMAND, (e: KeyboardEvent) => {
    if (e.key !== 'F7' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    e.preventDefault();
    openThesaurus();
    return true;
  }, COMMAND_PRIORITY_LOW), [editor]);

  const search = (word: string, context = '') => {
    const id = ++lookups.current;
    setQuery(word);
    setContextMatch(false);
    if (!word.trim()) { setEntry(null); setStatus('Type a word to look it up.'); return; }
    setStatus('Looking up…');
    lookUpWithContext(word, context).then(({entry:found, contextMatch:matched}) => {
      if (id !== lookups.current) return;
      setEntry(found);
      setContextMatch(matched);
      setStatus(found ? '' : `No entries for “${word.trim()}”. Check the spelling or try another form of the word.`);
    }).catch(() => { if (id === lookups.current) setStatus('The thesaurus could not be loaded. Check your connection; once loaded it also works offline.'); });
  };

  useEffect(() => {
    if (!open) return;
    // Each opening (a new request from the ribbon, Shift+F7 or Tell Me) picks up the word at the caret.
    const {picked, context} = editor.getEditorState().read(() => {
      const picked = $isRangeSelection($getSelection()) ? $wordAtSelection() : lastWord.current;
      return {picked, context:$contextForTarget(picked)};
    });
    setTarget(picked);
    search(picked?.text ?? '', context);
  }, [open, request, editor]);

  if (!open) return null;
  const canReplace = !!target && editor.isEditable();
  const use = (word: string) => {
    if (!target) return;
    const next = replaceTarget(editor, target, word);
    if (next) { setTarget(next); setStatus(`Replaced with “${next.text}”. Ctrl+Z undoes it.`); }
    else setStatus('The word in the document has changed. Select it again and reopen the thesaurus.');
  };
  const wordButton = (word: string) => (
    <li key={word} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button type="button" disabled={!canReplace} onClick={() => use(word)} title={canReplace ? `Replace “${target?.text}” with “${word}”` : 'Select a word in the document to replace it'}
        style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', color: 'inherit', cursor: canReplace ? 'pointer' : 'default', padding: '3px 4px', borderRadius: 4, font: 'inherit' }}>{word}</button>
      {!word.includes(' ') && <button type="button" aria-label={`Look up ${word}`} title={`Look up “${word}”`} onClick={() => search(word)}
        style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2 }}><ArrowRight size={13} aria-hidden /></button>}
    </li>
  );
  const list = (label: string, words: string[]) => words.length > 0 && (
    <div><div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{label}</div><ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{words.map(wordButton)}</ul></div>
  );

  return (
    <aside role="complementary" aria-label="Thesaurus"
      style={{ position: 'fixed', right: 16, top: 150, width: 300, maxHeight: 'calc(100vh - 190px)', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, boxShadow: '0 8px 30px rgba(0,0,0,0.18)', zIndex: 60, fontSize: 13 }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeThesaurus(); editor.focus(); } }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}><BookA size={16} aria-hidden /> Thesaurus</strong>
        <button type="button" aria-label="Close thesaurus" onClick={() => { closeThesaurus(); editor.focus(); }} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}><X size={16} /></button>
      </div>
      <form style={{ padding: '8px 12px', display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); search(query); }}>
        <input aria-label="Word to look up" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus
          style={{ flex: 1, minWidth: 0, padding: '5px 8px', border: '1px solid var(--border-color)', borderRadius: 6, background: 'var(--bg-primary)', color: 'inherit', font: 'inherit' }} />
        <button type="submit" style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit', cursor: 'pointer' }}>Look up</button>
      </form>
      <div aria-live="polite" style={{ padding: status ? '0 12px 8px' : 0, color: 'var(--text-secondary)' }}>{status}</div>
      <div style={{ overflow: 'auto', padding: '0 12px 12px' }}>
        {entry?.senses.map((sense, i) => (
          <section key={i} style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 8, marginBottom: 6, background: 'var(--bg-primary)' }}>
            <div style={{ fontSize: 12 }}><em>{POS_LABELS[sense.pos]}</em> · {sense.gloss}</div>
            {i === 0 && contextMatch && <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>Context match</div>}
            {list('Similar', sense.synonyms)}
            {list('Opposite', sense.antonyms)}
            {list('More general', sense.broader)}
          </section>
        ))}
        {entry && <p style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '6px 0 0' }}>From WordNet 3.1 (Princeton University). Works offline once loaded.</p>}
      </div>
    </aside>
  );
}
