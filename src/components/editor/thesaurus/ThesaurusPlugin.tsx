/**
 * The Thesaurus pane (Review ▸ Thesaurus, Shift+F7): words with a similar meaning for the
 * selected word, grouped by meaning, from KaiWriter's offline thesaurus. Click a word to put it
 * in the document in place of the selected word; the arrow beside it looks that word up instead.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, $isRangeSelection, COMMAND_PRIORITY_LOW, KEY_DOWN_COMMAND } from 'lexical';
import { ArrowRight, BookA, X } from 'lucide-react';
import { lookUpWithContext, POS_LABELS, type ThesaurusEntry } from '../../../lib/thesaurus';
import { listProfessionalPacks, lookupProfessional, searchProfessional, contextualProfessional, type ProfessionalEntry, type ProfessionalPackId } from '../../../../packages/kaiproofread/src/professional';
import { $wordAtSelection, $contextForTarget, replaceTarget, type Target } from './thesaurusSelection';
import { DictionaryConnectPanel } from './DictionaryConnectPanel';
import { WordSuggestionsPanel } from './WordSuggestionsPanel';
import { addonAlternatives } from '../../../lib/advancedWriting';
import { useEditorPreferencesOptional } from '../../../contexts/useEditorPreferences';
import { OfflineLexiconPanel } from '../../ui/OfflineLexiconPanel';
import { closeThesaurus, openThesaurus, useThesaurusPane } from './thesaurusPane';
import type { InflectedAlternatives } from '../../../../packages/kaiproofread/src/thesaurusInflections';

const professionalPacks = listProfessionalPacks();

export function ThesaurusPlugin() {
  const [editor] = useLexicalComposerContext();
  const locale = useEditorPreferencesOptional()?.localeId ?? 'en-GB';
  const suggestionLanguage = locale === 'en' || /^en-(gb|au|nz|ie|za|in)/i.test(locale) ? 'en-GB' : 'en-US';
  const { open, request } = useThesaurusPane();
  const [query, setQuery] = useState('');
  const [searchedTerm, setSearchedTerm] = useState('');
  const dictionaryAlternatives = addonAlternatives(searchedTerm.trim(),suggestionLanguage);
  const [pack, setPack] = useState<ProfessionalPackId | ''>('');
  const [professionalContext, setProfessionalContext] = useState<string[]>([]);
  const [professional, setProfessional] = useState<ProfessionalEntry[]>([]);
  const [entry, setEntry] = useState<ThesaurusEntry | null>(null);
  const [status, setStatus] = useState('');
  const [contextMatch, setContextMatch] = useState(false);
  const [inflected, setInflected] = useState<InflectedAlternatives[]>([]);
  const [lookupContext,setLookupContext] = useState('');
  const [senseEvidence, setSenseEvidence] = useState<string[]>([]);
  const [usedAs, setUsedAs] = useState<{ pos: 'n' | 'v'; cue: string } | null>(null);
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

  const search = useCallback((word: string, context = '', selectedPack: ProfessionalPackId | '' = '', at?: number) => {
    const id = ++lookups.current;
    setQuery(word);
    setSearchedTerm(word);
    setContextMatch(false);
    setInflected([]);
    setLookupContext(context);
    setSenseEvidence([]);
    setUsedAs(null);
    setEntry(null);
    const options = {pack:selectedPack || undefined};
    const exact = lookupProfessional(word, options);
    const contextual = !selectedPack && !exact.length ? contextualProfessional(word,context) : null;
    const useContext = contextual?.mode === 'context-supported' && contextual.entries.length > 0;
    const terms = exact.length ? exact : useContext ? contextual.entries : searchProfessional(word, {...options,limit:selectedPack ? 50 : 12});
    setProfessionalContext(useContext ? contextual.evidence : []);
    setProfessional(terms);
    if (selectedPack) {
      setStatus(terms.length ? '' : 'No matching professional terms in this pack.');
      return;
    }
    if (!word.trim()) { setStatus('Type a word or professional phrase, or choose a pack to browse.'); return; }
    setStatus('Looking up…');
    lookUpWithContext(word, context, at, suggestionLanguage).then(({entry:found, contextMatch:matched, contextEvidence, usedAs:as, inflectedAlternatives}) => {
      if (id !== lookups.current) return;
      setEntry(found);
      setInflected(inflectedAlternatives ?? []);
      setContextMatch(matched);
      setSenseEvidence(contextEvidence ?? []);
      setUsedAs(as ?? null);
      setStatus(found || terms.length ? '' : `No general or professional entries for “${word.trim()}”. Check local glossaries below.`);
    }).catch(() => { if (id === lookups.current) setStatus(terms.length ? 'General thesaurus unavailable; professional reference remains available offline.' : 'The thesaurus could not be loaded with no connection. Save it for offline use below when you are next connected.'); });
  }, [suggestionLanguage]);

  useEffect(() => {
    if (!open) return;
    // Each opening (a new request from the ribbon, Shift+F7 or Tell Me) picks up the word at the caret.
    const {picked, context} = editor.getEditorState().read(() => {
      const picked = $isRangeSelection($getSelection()) ? $wordAtSelection() : lastWord.current;
      return {picked, context:$contextForTarget(picked)};
    });
    setTarget(picked);
    setPack('');
    // Where the word starts in the context text, so the word before it can say noun or verb.
    search(picked?.text ?? '', context, '', picked && context ? Math.min(160, picked.start) : undefined);
  }, [open, request, editor, search]);

  if (!open) return null;
  const canReplace = !!target && !/\s/.test(target.text) && editor.isEditable();
  const sameLookup = !!target && searchedTerm.trim().toLowerCase() === target.text.toLowerCase();
  const baseForm = !!entry && entry.word.toLowerCase()!==searchedTerm.trim().toLowerCase();
  const use = (word: string) => {
    if (!target || !canReplace) return false;
    if(lookupContext && editor.getEditorState().read(()=>$contextForTarget(target))!==lookupContext){
      setStatus('The surrounding text has changed. Reopen the thesaurus to review the new context.');
      return false;
    }
    const next = replaceTarget(editor, target, word);
    if (next) { setTarget(next); setStatus(`Replaced with “${next.text}”. Ctrl+Z undoes it.`); }
    else setStatus('The word in the document has changed. Select it again and reopen the thesaurus.');
    return !!next;
  };
  const wordButton = (word: string, replaceAllowed: boolean) => (
    <li key={word} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button type="button" disabled={!canReplace || !replaceAllowed} onClick={() => replaceAllowed && use(word)} title={canReplace && replaceAllowed ? `Replace “${target?.text}” with “${word}”` : 'Reference only; use the lookup arrow to explore this word'}
        style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', color: 'inherit', cursor: canReplace && replaceAllowed ? 'pointer' : 'default', padding: '3px 4px', borderRadius: 4, font: 'inherit' }}>{word}</button>
      {!word.includes(' ') && <button type="button" aria-label={`Look up ${word}`} title={`Look up “${word}”`} onClick={() => search(word)}
        style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2 }}><ArrowRight size={13} aria-hidden /></button>}
    </li>
  );
  const list = (label: string, words: string[], replaceAllowed = false) => words.length > 0 && (
    <div><div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{label}</div><ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{words.map(word => wordButton(word,replaceAllowed))}</ul></div>
  );

  return (
    <aside role="complementary" aria-label="Thesaurus"
      style={{ position: 'fixed', right: 16, top: 150, width: 300, maxHeight: 'calc(100vh - 190px)', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, boxShadow: '0 8px 30px rgba(0,0,0,0.18)', zIndex: 60, fontSize: 13 }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeThesaurus(); editor.focus(); } }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}><BookA size={16} aria-hidden /> Thesaurus &amp; dictionary</strong>
        <button type="button" aria-label="Close thesaurus" onClick={() => { closeThesaurus(); editor.focus(); }} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}><X size={16} /></button>
      </div>
      <form style={{ padding: '8px 12px', display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); search(query, '', pack); }}>
        <input aria-label="Word or professional term to look up" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus
          style={{ flex: 1, minWidth: 0, padding: '5px 8px', border: '1px solid var(--border-color)', borderRadius: 6, background: 'var(--bg-primary)', color: 'inherit', font: 'inherit' }} />
        <button type="submit" style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit', cursor: 'pointer' }}>Look up</button>
      </form>
      <div style={{ padding: '0 12px 8px' }}>
        <label style={{ display: 'block', fontSize: 11, marginBottom: 3, color: 'var(--text-secondary)' }} htmlFor="professional-pack">Reference pack</label>
        <select id="professional-pack" value={pack} onChange={e => {
          const selected = e.target.value as ProfessionalPackId | '';
          setPack(selected); search(selected ? '' : query, '', selected);
        }} style={{ width: '100%', padding: '5px 6px', border: '1px solid var(--border-color)', borderRadius: 6, background: 'var(--bg-primary)', color: 'inherit', font: 'inherit' }}>
          <option value="">General + professional terms</option>
          {professionalPacks.map(p => <option key={p.id} value={p.id}>{p.name} ({p.terms})</option>)}
        </select>
      </div>
      <div aria-live="polite" style={{ padding: status ? '0 12px 8px' : 0, color: 'var(--text-secondary)' }}>{status}</div>
      <div style={{ overflow: 'auto', padding: '0 12px 12px' }}>
        {professional.length > 0 && <section aria-label="Professional terminology">
          <strong style={{ display: 'block', marginBottom: 5 }}>Professional terminology</strong>
          {professionalContext.length > 0 && <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 5 }}>Context match: {professionalContext.slice(0,4).join(', ')}</div>}
          {professional.map(term => <div key={term.pack + ':' + term.term} style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 8, marginBottom: 6, background: 'var(--bg-primary)' }}>
            <strong>{term.term}</strong>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4 }}>{professionalPacks.find(p => p.id === term.pack)?.name}{term.locale !== 'shared' ? ' · ' + term.locale : ''}</div>
            <div>{term.definition}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{term.evidence.oewnExactSenses || term.evidence.catalogSources.length ? 'Curated gloss · lexical match in ' + [term.evidence.oewnExactSenses ? 'Open English WordNet' : '', term.evidence.catalogSources.length ? 'KaiLexicon' : ''].filter(Boolean).join(' and ') : 'Curated reference'}</div>
          </div>)}
          <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Writing reference only; no automatic substitutions or technical guidance.</p>
        </section>}
        {entry && entry.word.toLowerCase()!==searchedTerm.toLowerCase().trim() && <p style={{fontSize:11,color:'var(--text-secondary)'}}>Dictionary base form: {entry.word}. Base-form words are reference only. Use spelling-verified inflected alternatives below where available.</p>}
        {entry?.senses.map((sense, i) => (
          <section key={i} style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 8, marginBottom: 6, background: 'var(--bg-primary)' }}>
            <div style={{ fontSize: 12 }}><em>{POS_LABELS[sense.pos]}</em> · {sense.gloss}</div>
            {i === 0 && usedAs && sense.pos === usedAs.pos && <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>Used here as a {usedAs.pos === 'v' ? 'verb' : 'noun'} (after “{usedAs.cue}”)</div>}
            {i === 0 && contextMatch && <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>Context match{senseEvidence.length > 0 ? ": " + senseEvidence.slice(0,4).join(', ') : ""}</div>}
            {sense.contextualAlternative && <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>Phrase-frequency match: {sense.contextualAlternative}. Review meaning before replacing.</div>}
            {inflected.filter(group=>group.senseIndex===i).map(group=><div key={group.form}>
              {list('Same word form · review before replacing',group.words,sameLookup)}
              <p style={{fontSize:11,color:'var(--text-secondary)',marginTop:2}}>Verified in the active spelling dictionary; review meaning and grammar.</p>
            </div>)}
            {list('Similar', sense.synonyms,sameLookup && !baseForm)}
            {list('Opposite', sense.antonyms)}
            {list('More general', sense.broader)}
          </section>
        ))}
        {!pack && dictionaryAlternatives.length > 0 && <section style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 8, marginBottom: 6 }}><strong>Your dictionary alternatives</strong>{list('From enabled dictionary packs', dictionaryAlternatives,sameLookup&&!baseForm)}<p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Review your preferred wording before replacing.</p></section>}
        {entry && <p style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '6px 0 0' }}>From WordNet 3.1 (Princeton University). Works offline once loaded.</p>}
        {/^en(?:-|$)/i.test(locale) && <WordSuggestionsPanel key={request + ':' + (target?.key ?? '') + ':' + (target?.text ?? '') + ':' + suggestionLanguage}
          initialPrefix={target?.text && /^[a-z'-]+$/i.test(target.text) ? target.text : ''} language={suggestionLanguage}
          onLookup={word => search(word)} onReplace={canReplace ? use : undefined} />}
        <OfflineLexiconPanel compact />
        <DictionaryConnectPanel query={searchedTerm} />
      </div>
    </aside>
  );
}
