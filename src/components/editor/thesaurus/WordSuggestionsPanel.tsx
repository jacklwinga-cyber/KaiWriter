import { useEffect, useId, useRef, useState } from 'react';
import { suggestWords, type WordSuggestion } from '../../../lib/wordSuggestions';
import { loadCorrectionMemory, rememberCompletion } from '../../../lib/correctionMemory';
import { addonWords } from '../../../lib/advancedWriting';
import { loadWritingPreferences } from '../../../lib/writingPreferences';
import type { CatalogLanguage } from '../../../../packages/kaiproofread/src/catalog';

const normalized = (s: string) => s.trim().toLowerCase().replaceAll('’', "'");
export function WordSuggestionsPanel({ initialPrefix, language, onLookup, onReplace }: {
  initialPrefix: string; language: CatalogLanguage; onLookup: (word: string) => void; onReplace?: (word: string) => boolean | void;
}) {
  const uid = useId(), version = useRef(0);
  const [prefix, setPrefix] = useState(initialPrefix);
  const [previous, setPrevious] = useState('');
  const [following, setFollowing] = useState('');
  const [words, setWords] = useState<WordSuggestion[]>([]);
  const [status, setStatus] = useState('');
  const invalidate = () => { version.current++; setWords([]); setStatus(''); };
  useEffect(() => () => { version.current++; }, []);
  const submit = async () => {
    const id = ++version.current;
    setWords([]); setStatus('Finding words…');
    try {
      const result = await suggestWords(prefix, previous, language, loadWritingPreferences().words, addonWords(language), following);
      if (id !== version.current) return;
      setWords(result.words);
      setStatus(result.dictionaryUnavailable
        ? 'Dictionary files unavailable. Save the lexicon for offline use; any personal matches are shown.'
        : result.words.length ? '' : 'No supported suggestions for these words.');
    } catch (error) { if (id === version.current) setStatus(error instanceof Error ? error.message : 'Could not find words.'); }
  };
  const canReplace = !!onReplace && !!initialPrefix && normalized(prefix) === normalized(initialPrefix);
  return <details style={{ borderTop: '1px solid var(--border-color)', padding: '8px 0' }}>
    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Word suggestions</summary>
    <p style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '6px 0' }}>Find a completed word or a possible next word. Review suggestions before using them. Dictionary files work offline after saving.</p>
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} style={{ display: 'grid', gap: 5 }}>
      <label htmlFor={uid + '-prefix'}>Word beginning</label>
      <input id={uid + '-prefix'} value={prefix} maxLength={40} placeholder="e.g. sweeten" onChange={e => { invalidate(); setPrefix(e.target.value); }} />
      <label htmlFor={uid + '-previous'}>Previous word(s)</label>
      <input id={uid + '-previous'} value={previous} maxLength={120} placeholder="e.g. please send me" onChange={e => { invalidate(); setPrevious(e.target.value); }} />
      <label htmlFor={uid + '-following'}>Following word (optional)</label>
      <input id={uid + '-following'} value={following} maxLength={32} placeholder="e.g. quotation" onChange={e => { invalidate(); setFollowing(e.target.value); }} />
      <button type="submit">Find suggestions</button>
    </form>
    <div role="status" aria-live="polite" style={{ fontSize: 11, marginTop: 5 }}>{status}</div>
    {!!words.length && <ul style={{ listStyle: 'none', padding: 0, margin: '4px 0' }}>
      {words.map(({ word, personal, source, learned }) => <li key={word} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 0', flexWrap: 'wrap' }}>
        <span style={{ flex: 1, overflowWrap: 'anywhere' }}>{word}{personal && <small> · Your dictionary</small>}{source==='pack' && <small> · Dictionary pack</small>}{learned && <small> · Remembered</small>}</span>
        {canReplace && normalized(word) !== normalized(initialPrefix) && <button type="button" onClick={() => { if (onReplace?.(word) === true) rememberCompletion(word); }} aria-label={'Use ' + word}>Use</button>}
        {!learned && loadCorrectionMemory().learn && <button type="button" aria-label={'Remember ' + word} onClick={() => {
          rememberCompletion(word);
          if(loadCorrectionMemory().completions?.some(item=>item.word===normalized(word))){
            setWords(current=>current.map(item=>item.word===word?{...item,learned:true}:item));
            setStatus('Remembered locally for future suggestions.');
          }else setStatus('Could not remember this word. Check your learning settings and storage.');
        }}>Remember</button>}
        <button type="button" aria-label={'Look up ' + word} onClick={() => onLookup(word)}>Look up</button>
      </li>)}
    </ul>}
  </details>;
}
