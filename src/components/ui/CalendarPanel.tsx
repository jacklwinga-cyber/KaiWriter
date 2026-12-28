import { getStorageOwner } from '../../lib/idb';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Download, Upload } from 'lucide-react';
import { calendarToIcs, loadCalendar, localDate, mergeImported, saveCalendar, type CalendarEvent, type IcsImport } from '../../lib/calendar';
import { downloadBlob } from '../../lib/exportPlainText';
import { readCalendarFile } from '../../lib/calendarFile';
import styles from './CalendarPanel.module.css';
import { useDialogFocus } from './useDialogFocus';

function EventForm({ initial, onSave, onClose }: {initial:CalendarEvent;onSave:(e:CalendarEvent)=>void;onClose:()=>void}) {
  useDialogFocus(onClose);
  const [event,setEvent]=useState(initial); const [error,setError]=useState('');
  const field=(key:keyof CalendarEvent,value:string|boolean)=>setEvent(e=>({...e,[key]:value}));
  return <div className="kw-overlay"><div className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="event-title"><form onSubmit={e=>{e.preventDefault();try{onSave(event);}catch(err){setError(String(err));}}}>
    <header><h2 id="event-title">{initial.title?'Edit event':'New event'}</h2><button type="button" aria-label="Close event" onClick={onClose}>×</button></header>
    <label className="kw-field">Event title<input autoFocus required maxLength={200} value={event.title} onChange={e=>field('title',e.target.value)}/></label>
    <label><input type="checkbox" checked={event.allDay} onChange={e=>setEvent(v=>({...v,allDay:e.target.checked,start:e.target.checked?v.start.slice(0,10):`${v.start.slice(0,10)}T09:00`,end:e.target.checked?v.end.slice(0,10):`${v.end.slice(0,10)}T10:00`}))}/> All day</label>
    <div className="kw-grid">{(['start','end'] as const).map(key=><label key={key} className="kw-field">{key==='start'?'Starts':'Ends'}<input required type={event.allDay?'date':'datetime-local'} value={event[key]} min={key==='end'?event.start:undefined} onChange={e=>field(key,e.target.value)}/></label>)}</div>
    <label className="kw-field">Location<input maxLength={300} value={event.location} onChange={e=>field('location',e.target.value)}/></label>
    <label className="kw-field">Notes<textarea maxLength={5000} value={event.notes} onChange={e=>field('notes',e.target.value)}/></label>
    <p className="kw-muted">Times use this device’s local time zone. Events stay on this device. Use Import calendar file and Export .ics to move events to and from Google, Apple, Outlook and other calendars.</p>
    {error&&<p role="alert">{error}</p>}<div className="kw-tools"><button className="kw-primary" type="submit">Save event</button><button type="button" onClick={onClose}>Cancel</button></div>
  </form></div></div>;
}
/** Shows what an .ics file holds before anything is added. */
function ImportPreview({ name, result, existing, onImport, onClose }: { name: string; result: IcsImport; existing: CalendarEvent[]; onImport: () => void; onClose: () => void }) {
  useDialogFocus(onClose);
  const ids = new Set(existing.map((e) => e.id));
  const updated = result.events.filter((e) => ids.has(e.id)).length;
  const added = result.events.length - updated;
  const sorted = [...result.events].sort((a, b) => a.start.localeCompare(b.start));
  const when = (e: CalendarEvent) => e.allDay ? new Date(`${e.start}T12:00`).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : new Date(e.start).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return <div className="kw-overlay"><div className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="ics-title">
    <header><h2 id="ics-title">Import calendar</h2><button type="button" aria-label="Close import" onClick={onClose}>×</button></header>
    <p><b>{name}</b> has {result.events.length} event{result.events.length === 1 ? '' : 's'}: {added} new{updated ? ` and ${updated} already in KaiWriter, which will be updated` : ''}.</p>
    <ul className="kw-muted">
      {result.repeating > 0 && <li>{result.repeating} repeating event{result.repeating === 1 ? ' was' : 's were'} added as separate dates, up to two years ahead.</li>}
      {result.truncated > 0 && <li>{result.truncated} later repeat{result.truncated === 1 ? '' : 's'} beyond that will not be added.</li>}
      {result.skipped > 0 && <li>Left out: {result.skippedReasons.join(', ')}.</li>}
      {result.zoneGuessed > 0 && <li>{result.zoneGuessed} event{result.zoneGuessed === 1 ? ' uses a time zone' : 's use time zones'} KaiWriter does not recognise, so the time is shown as written. Check {result.zoneGuessed === 1 ? 'it' : 'them'}.</li>}
      <li>Times are shown in this device’s time zone. Reminders and invited guests are not imported.</li>
    </ul>
    {sorted.length > 0 && <ul className="kw-ics-preview" aria-label="Events in the file">{sorted.slice(0, 8).map((e) => <li key={e.id}><b>{e.title}</b> · {when(e)}</li>)}{sorted.length > 8 && <li>and {sorted.length - 8} more</li>}</ul>}
    <div className="kw-tools"><button className="kw-primary" type="button" disabled={!result.events.length} onClick={onImport}>Import {result.events.length} event{result.events.length === 1 ? '' : 's'}</button><button type="button" onClick={onClose}>Cancel</button></div>
  </div></div>;
}

/** Step-by-step: where the calendar file comes from, and how to send KaiWriter's events back. */
function CalendarFileHelp() {
  return <details className={styles.help}>
    <summary>Where do I get the file? (Google, Apple, Outlook)</summary>
    <p>KaiWriter does not connect to your other calendars. Instead you save a calendar file from them and import it here. Nothing is sent anywhere. Do it again whenever you want an up-to-date copy: events already imported are updated, not doubled.</p>
    <h3>Google Calendar (on a computer)</h3>
    <ol><li>Open calendar.google.com and sign in.</li><li>Select the gear ⚙ at the top right, then <b>Settings</b>.</li><li>On the left, select <b>Import &amp; export</b>, then <b>Export</b>. A .zip file downloads.</li><li>Here, select <b>Import calendar file</b> and choose that .zip. You do not need to unzip it.</li></ol>
    <p className="kw-muted">The Google Calendar phone app cannot export. Use a computer, or the browser on your phone in desktop mode.</p>
    <h3>Apple Calendar (Mac)</h3>
    <ol><li>Open Calendar and select one calendar in the list on the left.</li><li>Choose <b>File ▸ Export ▸ Export…</b> and save the .ics file.</li><li>Here, select <b>Import calendar file</b> and choose it. Repeat for each calendar.</li></ol>
    <p className="kw-muted">On an iPhone or iPad, Calendar cannot export. If your events are in iCloud, use the Mac steps or export them from Google or Outlook if they are synced there.</p>
    <h3>Outlook</h3>
    <ol><li><b>Outlook on Windows (classic):</b> go to the calendar, choose <b>File ▸ Save Calendar</b>, pick a date range under <b>More options</b>, and save the .ics file.</li><li><b>Outlook.com or new Outlook:</b> open <b>Settings ▸ Calendar ▸ Shared calendars</b>, under <b>Publish a calendar</b> choose a calendar and <b>Can view all details</b>, select <b>Publish</b>, then open the <b>ICS</b> link to download the file.</li><li>Here, select <b>Import calendar file</b> and choose it.</li></ol>
    <h3>Sending KaiWriter events to another calendar</h3>
    <ol><li>Select <b>Export .ics</b> here. KaiWriter-calendar.ics is saved.</li><li><b>Google:</b> Settings ▸ Import &amp; export ▸ Import ▸ choose the file. <b>Apple (Mac):</b> File ▸ Import. <b>iPhone:</b> open the file from Files or Mail and tap <b>Add All</b>. <b>Outlook.com:</b> Add calendar ▸ Upload from file. <b>Outlook on Windows:</b> File ▸ Open &amp; Export ▸ Import/Export ▸ Import an iCalendar (.ics).</li></ol>
  </details>;
}

export function CalendarPanel() {
  const [scope]=useState(getStorageOwner);
  const [events,setEvents]=useState<CalendarEvent[]>(()=>{try{return loadCalendar(scope);}catch{return [];}});
  const [message,setMessage]=useState(()=>{try{loadCalendar(scope);return '';}catch{return 'Calendar data could not be read. Restore a backup before adding events.';}});
  const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [selected,setSelected]=useState(()=>localDate(new Date())); const [draft,setDraft]=useState<CalendarEvent|null>(null);
  const [deleted,setDeleted]=useState<CalendarEvent|null>(null);
  const [pending,setPending]=useState<{name:string;result:IcsImport}|null>(null);
  const [beforeImport,setBeforeImport]=useState<CalendarEvent[]|null>(null);
  const readIcs=async(file:File)=>{
    try{ setPending({name:file.name,result:await readCalendarFile(file)}); setMessage(''); }
    catch(e){ setMessage(e instanceof Error?e.message:'That calendar file could not be read.'); }
  };
  const doImport=()=>{
    if(!pending)return;
    try{ const {events:next,added,updated}=mergeImported(events,pending.result.events); const before=events; commit(next); setBeforeImport(before); setPending(null);
      setMessage(`Imported ${added} new event${added===1?'':'s'}${updated?` and updated ${updated}`:''} from ${pending.name}.`); }
    catch(e){ setMessage(e instanceof Error?e.message:String(e)); }
  };
  const commit=(next:CalendarEvent[])=>{loadCalendar(scope);saveCalendar(next,scope);setEvents(next);};
  const create=(day=selected)=>setDraft({id:crypto.randomUUID(),title:'',start:`${day}T09:00`,end:`${day}T10:00`,location:'',notes:'',allDay:false});
  const first=new Date(month);first.setDate(1-first.getDay());
  const days=Array.from({length:42},(_,i)=>{const d=new Date(first);d.setDate(first.getDate()+i);return d;});
  const dayEvents=events.filter(e=>e.start.slice(0,10)<=selected&&e.end.slice(0,10)>=selected).sort((a,b)=>a.start.localeCompare(b.start));
  const remove=(event:CalendarEvent)=>{try{commit(events.filter(e=>e.id!==event.id));setDeleted(event);}catch(e){setMessage(String(e));}};
  return <section aria-label="Calendar">
    <div className={styles.toolbar}><div className={styles.monthNav}><button aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={20}/></button><h2>{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><button aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={20}/></button></div><div className="kw-tools"><button onClick={()=>{const now=new Date();setMonth(new Date(now.getFullYear(),now.getMonth(),1));setSelected(localDate(now));}}>Today</button><label className={styles.fileBtn}><Upload size={16}/> Import calendar file<input type="file" accept=".ics,.zip,text/calendar,application/zip" aria-label="Import a calendar file (.ics or Google .zip)" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void readIcs(f);}}/></label><button onClick={()=>void downloadBlob(new Blob([calendarToIcs(events)],{type:'text/calendar;charset=utf-8'}),'KaiWriter-calendar.ics').then(()=>setMessage('Saved KaiWriter-calendar.ics. To add it to another calendar, see “Where do I get the file?” below.')).catch(e=>setMessage(String(e)))}><Download size={16}/> Export .ics</button><button className="kw-primary" onClick={()=>create()}><Plus size={16}/> New event</button></div></div>
    {message&&<p role="status">{message}{beforeImport&&<> <button onClick={()=>{try{commit(beforeImport);setBeforeImport(null);setMessage('Import undone.');}catch(e){setMessage(String(e));}}}>Undo import</button></>}</p>}{deleted&&<div className="kw-notice" role="status">Event removed. <button onClick={()=>{try{commit([...events,deleted]);setDeleted(null);}catch(e){setMessage(String(e));}}}>Undo</button></div>}
    <div className={styles.layout}><div className={styles.month}><div className={styles.weekdays}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}</div><div className={styles.grid}>{days.map(day=>{const key=localDate(day);const items=events.filter(e=>e.start.slice(0,10)<=key&&e.end.slice(0,10)>=key);return <button key={key} aria-label={`${day.toLocaleDateString('en-GB',{dateStyle:'full'})}, ${items.length} events`} aria-pressed={selected===key} className={`${styles.day} ${day.getMonth()!==month.getMonth()?styles.outside:''} ${selected===key?styles.selected:''}`} onClick={()=>setSelected(key)}><span className={key===localDate(new Date())?styles.today:''}>{day.getDate()}</span>{items.slice(0,2).map(e=><span className={styles.eventChip} key={e.id}>{e.title}</span>)}{items.length>2&&<small>+{items.length-2} more</small>}</button>;})}</div></div>
    <aside className={styles.agenda}><CalendarDays size={24}/><h3>{new Date(`${selected}T12:00`).toLocaleDateString('en-GB',{weekday:'long',month:'long',day:'numeric'})}</h3>{dayEvents.length===0?<p>No events planned. Select New event to add an appointment.</p>:dayEvents.map(e=><article className={styles.event} key={e.id}><strong>{e.title}</strong><p>{e.allDay?'All day':`${new Date(e.start).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})} – ${new Date(e.end).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}`}</p>{e.location&&<p>{e.location}</p>}{e.notes&&<p className={styles.notes}>{e.notes}</p>}<div className="kw-tools"><button onClick={()=>setDraft(e)}>Edit</button><button onClick={()=>remove(e)}>Remove</button></div></article>)}</aside></div>
    <CalendarFileHelp/>
    {pending&&<ImportPreview name={pending.name} result={pending.result} existing={events} onImport={doImport} onClose={()=>setPending(null)}/>}
    {draft&&<EventForm initial={draft} onClose={()=>setDraft(null)} onSave={e=>{commit([...events.filter(v=>v.id!==e.id),e]);setDraft(null);}}/>}
  </section>;
}
