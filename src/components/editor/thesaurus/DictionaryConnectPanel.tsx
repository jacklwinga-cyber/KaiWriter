import { useId, useState, type ChangeEvent } from 'react';
import { GLOSSARY_LIMITS, listDictionarySources, lookupGlossaries, parseDictionaryGlossary, type DictionaryGlossary } from '../../../../packages/kaiproofread/src/dictionaryConnect';
import { readLocalGlossaries, saveLocalGlossaries } from '../../../lib/localDictionaryGlossaries';

const sites = listDictionarySources().filter(source => source.access === 'manual-site');
const example = {
  format:'kailexicon-glossary', schema:1, id:'my-trade-notes', title:'My trade notes',
  author:'Your name', rights:'original', rightsNote:'I wrote these definitions.',
  entries:[{term:'project handover',definition:'Our final check and document delivery before closing a job.',locale:'en-GB',synonyms:['job closeout']}],
};
const muted = {fontSize:11,color:'var(--text-secondary)'};
const card = {border:'1px solid var(--border-color)',borderRadius:8,padding:8,marginBottom:6,overflowWrap:'anywhere' as const};
const control = {background:'var(--bg-primary)',color:'inherit',border:'1px solid var(--border-color)',borderRadius:6,padding:'5px 8px',cursor:'pointer',font:'inherit'};

export function DictionaryConnectPanel({query}: {query:string}) {
  const inputId = useId();
  const [initial] = useState(() => {
    try { return {packs:readLocalGlossaries(window.localStorage),error:''}; }
    catch { return {packs:[] as DictionaryGlossary[],error:'Local glossaries could not be read. Existing data was not changed.'}; }
  });
  const [packs,setPacks] = useState(initial.packs);
  const [message,setMessage] = useState(initial.error);
  const [authorised,setAuthorised] = useState(false);
  const [busy,setBusy] = useState(false);
  const [blocked] = useState(!!initial.error);
  const results = lookupGlossaries(packs,query);
  const importFile = async (event:ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || busy || !authorised || blocked) return;
    setBusy(true);
    try {
      if (file.size > GLOSSARY_LIMITS.fileBytes) throw new Error('Glossary file exceeds size limit');
      const pack = parseDictionaryGlossary(await file.text());
      // Read current persisted data before modifying it. Invalid data is never replaced silently.
      const current = readLocalGlossaries(window.localStorage);
      const next = saveLocalGlossaries(window.localStorage,[...current,pack]);
      setPacks(next); setAuthorised(false); setMessage('Glossary added to this browser.');
    } catch {
      setMessage('Import failed. Check the JSON format, rights declaration, size and duplicate ID, or available browser storage.');
    } finally { setBusy(false); }
  };
  const remove = (id:string) => {
    try {
      setPacks(saveLocalGlossaries(window.localStorage,readLocalGlossaries(window.localStorage).filter(p=>p.id !== id)));
      setMessage('Glossary removed from this browser.');
    } catch { setMessage('Glossary could not be removed. Existing data was not changed.'); }
  };
  return <section aria-label="Dictionary Connect" style={{borderTop:'1px solid var(--border-color)',marginTop:10,paddingTop:10}}>
    <strong>Dictionary Connect</strong>
    {results.length > 0 && <section aria-label="Local glossary matches" style={{marginTop:6}}>
      {results.map(({source,entry}) => <div key={source.id + ':' + entry.term} style={card}>
        <strong>{entry.term}</strong>
        <div style={muted}>{source.title} · {source.author}{entry.locale ? ' · '+entry.locale : ''}</div>
        <div>{entry.definition}</div>
        {!!entry.synonyms?.length && <div>Similar: {entry.synonyms.join(', ')}</div>}
        {!!entry.antonyms?.length && <div>Opposite: {entry.antonyms.join(', ')}</div>}
        {entry.examples?.map((example,i)=><div key={i} style={muted}>Example: {example}</div>)}
        <div style={muted}>User-declared rights: {source.rightsNote}. Reference only.</div>
      </div>)}
    </section>}
    <details style={{marginTop:6}}>
      <summary style={{cursor:'pointer'}}>Official online dictionaries</summary>
      <p style={muted}>Open a dictionary and type your term there. KaiWriter does not send your term or document. Commercial API access is not activated.</p>
      <ul style={{paddingLeft:18}}>
        {sites.map(source=><li key={source.id}><a href={source.website} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" style={{color:'inherit'}}>{source.name}</a></li>)}
      </ul>
    </details>
    <details style={{marginTop:6}}>
      <summary style={{cursor:'pointer'}}>Manage local glossaries ({packs.length}/{GLOSSARY_LIMITS.packs})</summary>
      <p style={muted}>Store your own or authorised definitions in this browser only. They are not synced or used to accept spelling or rewrite text.</p>
      {packs.map(pack=><div key={pack.id} style={card}>
        <strong>{pack.title}</strong>
        <div style={muted}>{pack.author} · {pack.entries.length} entries · {pack.rights} (user-declared)</div>
        <button type="button" style={control} disabled={busy || blocked} onClick={()=>remove(pack.id)} aria-label={'Remove '+pack.title}>Remove</button>
      </div>)}
      <label style={{display:'flex',gap:5,alignItems:'flex-start',marginBottom:6}}>
        <input type="checkbox" checked={authorised} disabled={blocked || busy} onChange={e=>setAuthorised(e.target.checked)}/>
        <span>I wrote these entries or have permission for local storage and display.</span>
      </label>
      <label htmlFor={inputId} style={{display:'block',...muted}}>Import glossary JSON</label>
      <input id={inputId} type="file" accept=".json,application/json" disabled={!authorised || busy || blocked || packs.length >= GLOSSARY_LIMITS.packs} onChange={importFile} style={{maxWidth:'100%'}}/>
      <details style={{marginTop:6}}>
        <summary style={{cursor:'pointer'}}>Example JSON format</summary>
        <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:11}}>{JSON.stringify(example,null,2)}</pre>
      </details>
    </details>
    {!!message && <p role="status" style={muted}>{message}</p>}
  </section>;
}
