/**
 * Review ▸ Word Count, as in Word: pages, words, characters with and without
 * spaces and paragraphs, for the selection when there is one, with Word's
 * readability statistics (reading ease, grade level, sentence length and
 * reading time). Worked out on the device; nothing is sent anywhere.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $getSelection, $isRangeSelection } from 'lexical';
import { Shell } from '../dialogShell';
import { countText, type CountStats } from '../../../lib/wordCount';
import { OPEN_WORD_COUNT_EVENT } from './wordCountEvents';

const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 16, padding: '3px 0', borderBottom: '1px solid var(--border-color)' };
const fmt = (n: number) => n.toLocaleString('en-GB');

function Stats({ stats }: { stats: CountStats }) {
  const r = stats.readability;
  const rows: Array<[string, string]> = [
    ...(stats.pages !== null ? [['Pages', fmt(stats.pages)] as [string, string]] : []),
    ['Words', fmt(r.words)],
    ['Characters (no spaces)', fmt(stats.charactersNoSpaces)],
    ['Characters (with spaces)', fmt(stats.characters)],
    ['Paragraphs', fmt(r.paragraphs)],
    ['Sentences', fmt(r.sentences)],
  ];
  const read: Array<[string, string]> = [
    ['Words per sentence', r.sentences ? r.avgWordsPerSentence.toFixed(1) : '–'],
    ['Long sentences (25+ words)', fmt(r.longSentences)],
    ['Flesch Reading Ease', r.readingEase === null ? 'Too little text' : `${r.readingEase.toFixed(1)}${r.band ? ` · ${r.band}` : ''}`],
    ['Flesch–Kincaid Grade Level', r.gradeLevel === null ? 'Too little text' : r.gradeLevel.toFixed(1)],
    ['Reading time', r.words ? `About ${r.readingMinutes} min` : '–'],
  ];
  return (
    <>
      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12 }}>{stats.scope === 'selection' ? 'For the selected text.' : 'For the whole document.'}</p>
      <div role="table" aria-label="Statistics">{rows.map(([k, v]) => <div key={k} role="row" style={row}><span role="rowheader">{k}</span><strong role="cell">{v}</strong></div>)}</div>
      <h3 style={{ margin: '6px 0 0', fontSize: 14 }}>Readability</h3>
      <div role="table" aria-label="Readability">{read.map(([k, v]) => <div key={k} role="row" style={row}><span role="rowheader">{k}</span><strong role="cell">{v}</strong></div>)}</div>
      <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)' }}>Reading ease runs from 0 to 100; higher is easier (60–70 is plain English). Scores are for English text.</p>
    </>
  );
}

export function WordCountPlugin() {
  const [editor] = useLexicalComposerContext();
  const [stats, setStats] = useState<CountStats | null>(null);
  useEffect(() => {
    const open = () => {
      const { text, scope } = editor.getEditorState().read(() => {
        const sel = $getSelection();
        if ($isRangeSelection(sel) && !sel.isCollapsed()) {
          const t = sel.getTextContent();
          if (t.trim()) return { text: t, scope: 'selection' as const };
        }
        return { text: $getRoot().getTextContent(), scope: 'document' as const };
      });
      const total = Number(editor.getRootElement()?.dataset.kwPages);
      setStats({ scope, pages: scope === 'document' && total > 0 ? total : null, ...countText(text) });
    };
    window.addEventListener(OPEN_WORD_COUNT_EVENT, open);
    return () => window.removeEventListener(OPEN_WORD_COUNT_EVENT, open);
  }, [editor]);
  if (!stats) return null;
  const close = () => { setStats(null); editor.focus(); };
  return (
    <Shell title="Word Count" onClose={close} width={400}>
      <Stats stats={stats} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="kw-button kw-button-primary" autoFocus onClick={close}>Close</button></div>
    </Shell>
  );
}
