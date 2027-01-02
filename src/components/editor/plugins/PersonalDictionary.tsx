import { useEffect, useRef, useState } from 'react';
import { clearCorrectionMemory, forgetChoice, forgetKept, forgetCompletion, loadCorrectionMemory, setLearning, setTypedLearning } from '../../../lib/correctionMemory';
import { loadWritingPreferences, saveWritingPreferences, type WritingPreferences } from '../../../lib/writingPreferences';
import { addWords, exportWordList, MAX_PERSONAL_WORDS, parseWordList, renameWord, searchWords } from '../../../lib/personalVocabulary';

/**
 * Personal dictionary: the words this person told KaiWriter are right. Search, add, edit,
 * remove, clear, and save or load the list as a file. Nothing is learned without being asked,
 * and the list stays on this device (it is also in the workspace backup).
 */
export function PersonalDictionary({ preferences, onSaved }: { preferences: WritingPreferences; onSaved: (next: WritingPreferences) => void }) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState('');
  const [editing, setEditing] = useState<{ from: string; to: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [memory, setMemory] = useState(loadCorrectionMemory);
  useEffect(() => {
    const update = () => setMemory(loadCorrectionMemory());
    window.addEventListener('kaiwriter-correction-memory-changed', update);
    return () => window.removeEventListener('kaiwriter-correction-memory-changed', update);
  }, []);
  const keptWords = Object.entries(memory.kept).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  const save = (words: string[], note: string) => {
    try { const next = { ...loadWritingPreferences(), words }; saveWritingPreferences(next); onSaved(next); setMessage(note); }
    catch { setMessage('Could not save your dictionary. Check available storage.'); }
  };
  const add = (list: string[], source: string, skipped = 0) => {
    const r = addWords(preferences.words, list);
    const parts = [`${r.added} ${r.added === 1 ? 'word' : 'words'} added${source}`];
    if (r.already) parts.push(`${r.already} already there`);
    if (skipped) parts.push(`${skipped} skipped (not single words)`);
    if (r.overLimit) parts.push(`${r.overLimit} not added: the dictionary holds up to ${MAX_PERSONAL_WORDS.toLocaleString('en-GB')} words`);
    save(r.words, parts.join(', ') + '.');
  };
  const shown = searchWords(preferences.words, query);
  return <details>
    <summary>Personal dictionary · {preferences.words.length} words</summary>
    <p>Words you have told KaiWriter are right. It never adds a word by itself. Kept on this device and in the workspace backup.</p>
    <label>Add names or specialist words<textarea aria-label="Personal dictionary words" value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="One word per line" rows={2} style={{ width: '100%', boxSizing: 'border-box' }} /></label>
    <button type="button" onClick={() => { const { words, skipped } = parseWordList(adding); if (!words.length) { setMessage('Enter words using letters, apostrophes or hyphens.'); return; } add(words, '', skipped); setAdding(''); }}>Add words</button>
    {preferences.words.length > 0 && <>
      <input aria-label="Search your dictionary" placeholder="Search your words" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginTop: 6 }} />
      <ul aria-label="Your words" style={{ listStyle: 'none', padding: 0, margin: '6px 0', maxHeight: 220, overflowY: 'auto' }}>
        {shown.map((word) => <li key={word} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '2px 0' }}>
          {editing?.from === word
            ? <form style={{ display: 'flex', gap: 4, flex: 1 }} onSubmit={(e) => { e.preventDefault(); const next = renameWord(preferences.words, word, editing.to); if (!next) { setMessage('That is not a single word, or it is already in your dictionary.'); return; } save(next, `Changed “${word}” to “${editing.to.trim()}”.`); setEditing(null); }}>
                <input aria-label={`New spelling for ${word}`} value={editing.to} autoFocus onChange={(e) => setEditing({ from: word, to: e.target.value })} style={{ flex: 1, minWidth: 0 }} />
                <button type="submit" aria-label={`Save new spelling for ${word}`}>Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            : <><span style={{ flex: 1 }}>{word}</span>
                <button type="button" aria-label={`Edit ${word}`} onClick={() => setEditing({ from: word, to: word })}>Edit</button>
                <button type="button" aria-label={`Remove ${word} from dictionary`} onClick={() => save(preferences.words.filter((w) => w !== word), `Removed “${word}”.`)}>Remove</button></>}
        </li>)}
        {!shown.length && <li>No words match “{query}”.</li>}
      </ul>
    </>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      <button type="button" disabled={!preferences.words.length} onClick={() => {
        const url = URL.createObjectURL(new Blob([exportWordList(preferences.words)], { type: 'text/plain' }));
        const a = document.createElement('a'); a.href = url; a.download = 'kaiwriter-dictionary.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage(`Saved ${preferences.words.length} words to kaiwriter-dictionary.txt.`);
      }}>Save list as a file</button>
      <button type="button" onClick={() => file.current?.click()}>Add words from a file…</button>
      <input ref={file} type="file" accept=".txt,.dic,text/plain" aria-label="Word list file" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        if (f.size > 500_000) { setMessage('That file is too large for a word list (over 500 KB).'); return; }
        const { words, skipped } = parseWordList(await f.text());
        if (!words.length) { setMessage(`No words found in ${f.name}.`); return; }
        add(words, ` from ${f.name}`, skipped);
      }} />
      {preferences.words.length > 0 && (confirmClear
        ? <><button type="button" onClick={() => { save([], 'Your personal dictionary is empty. Undo is not possible, but a saved file can be added back.'); setConfirmClear(false); }}>Yes, remove all {preferences.words.length} words</button><button type="button" onClick={() => setConfirmClear(false)}>Keep them</button></>
        : <button type="button" onClick={() => setConfirmClear(true)}>Clear all…</button>)}
    </div>
    <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 6, margin: '10px 0 0', padding: '6px 8px' }}>
      <legend>What KaiWriter remembers</legend>
      <label><input type="checkbox" checked={memory.learn} onChange={(e) => setLearning(e.target.checked)} /> Remember the corrections and word suggestions I choose</label>
      <label style={{display:'block'}}><input type="checkbox" checked={!!memory.learnTyped && memory.learn} disabled={!memory.learn} onChange={e=>setTypedLearning(e.target.checked)} /> Also remember accepted words as I type (optional)</label>
      <p style={{margin:'4px 0'}}>Off by default. Only completed, dictionary-verified English words of 6–30 letters are remembered locally; no sentences, links or rejected words are stored; bulk paste does not trigger learning. You can turn this off or forget words at any time.</p>
      <p style={{ margin: '4px 0' }}>When you choose a spelling correction, KaiWriter remembers the replacement for future checks and word suggestions. It still checks the active dictionary before offering it. You can forget a correction or a remembered word separately. No sentences or typed context are stored, and learning stays on this device.</p>
      {memory.choices.length > 0 && <ul aria-label="Remembered corrections" style={{ listStyle: 'none', padding: 0, margin: '4px 0', maxHeight: 160, overflowY: 'auto' }}>
        {memory.choices.map((c) => <li key={`${c.typo}>${c.word}`} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span style={{ flex: 1 }}>{c.typo} → {c.word}{c.times > 1 ? ` (${c.times} times)` : ''}</span>
          <button type="button" aria-label={`Forget ${c.typo} to ${c.word}`} onClick={() => forgetChoice(c.typo, c.word)}>Forget</button>
        </li>)}
      </ul>}
      {!!memory.completions?.length && <ul aria-label="Remembered word suggestions" style={{listStyle:'none',padding:0,margin:'4px 0',maxHeight:160,overflowY:'auto'}}>
        {memory.completions.map(c=><li key={c.word} style={{display:'flex',gap:4,alignItems:'center'}}>
          <span style={{flex:1}}>{c.word}{c.typed?' · Typed':''}{c.times>1?` (${c.times} times)`:''}</span>
          <button type="button" aria-label={`Forget word ${c.word}`} onClick={()=>forgetCompletion(c.word)}>Forget</button>
        </li>)}
      </ul>}
      {keptWords.length > 0 && <>
        <p style={{ margin: '4px 0' }}>Words you keep as written. Add one so it is not flagged again:</p>
        <ul aria-label="Words you keep" style={{ listStyle: 'none', padding: 0, margin: '4px 0' }}>
          {keptWords.map(([w, n]) => <li key={w} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span style={{ flex: 1 }}>{w} (kept {n} times)</span>
            <button type="button" aria-label={`Add ${w} to dictionary`} onClick={() => { forgetKept(w); add([w], ''); }}>Add</button>
            <button type="button" aria-label={`Stop suggesting ${w}`} onClick={() => forgetKept(w)}>Not now</button>
          </li>)}
        </ul>
      </>}
      {(memory.choices.length > 0 || !!memory.completions?.length || Object.keys(memory.kept).length > 0) && <button type="button" onClick={() => { clearCorrectionMemory(); setMessage('KaiWriter has forgotten the corrections, word suggestions and words you kept. Your dictionary is unchanged.'); }}>Forget all of this</button>}
    </fieldset>
    {message && <p role="status">{message}</p>}
  </details>;
}
