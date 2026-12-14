import { getStorageOwner } from '../../lib/idb';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Download } from 'lucide-react';
import { calendarToIcs, loadCalendar, localDate, saveCalendar, type CalendarEvent } from '../../lib/calendar';
import { downloadBlob } from '../../lib/exportPlainText';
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
    <p className="kw-muted">Times use this device’s local time zone. Events stay on this device; export to use them in another calendar.</p>
    {error&&<p role="alert">{error}</p>}<div className="kw-tools"><button className="kw-primary" type="submit">Save event</button><button type="button" onClick={onClose}>Cancel</button></div>
  </form></div></div>;
}
export function CalendarPanel() {
  const [scope]=useState(getStorageOwner);
  const [events,setEvents]=useState<CalendarEvent[]>(()=>{try{return loadCalendar(scope);}catch{return [];}});
  const [message,setMessage]=useState(()=>{try{loadCalendar(scope);return '';}catch{return 'Calendar data could not be read. Restore a backup before adding events.';}});
  const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [selected,setSelected]=useState(()=>localDate(new Date())); const [draft,setDraft]=useState<CalendarEvent|null>(null);
  const [deleted,setDeleted]=useState<CalendarEvent|null>(null);
  const commit=(next:CalendarEvent[])=>{loadCalendar(scope);saveCalendar(next,scope);setEvents(next);};
  const create=(day=selected)=>setDraft({id:crypto.randomUUID(),title:'',start:`${day}T09:00`,end:`${day}T10:00`,location:'',notes:'',allDay:false});
  const first=new Date(month);first.setDate(1-first.getDay());
  const days=Array.from({length:42},(_,i)=>{const d=new Date(first);d.setDate(first.getDate()+i);return d;});
  const dayEvents=events.filter(e=>e.start.slice(0,10)<=selected&&e.end.slice(0,10)>=selected).sort((a,b)=>a.start.localeCompare(b.start));
  const remove=(event:CalendarEvent)=>{try{commit(events.filter(e=>e.id!==event.id));setDeleted(event);}catch(e){setMessage(String(e));}};
  return <section aria-label="Calendar">
    <div className={styles.toolbar}><div className={styles.monthNav}><button aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={20}/></button><h2>{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><button aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={20}/></button></div><div className="kw-tools"><button onClick={()=>{const now=new Date();setMonth(new Date(now.getFullYear(),now.getMonth(),1));setSelected(localDate(now));}}>Today</button><button onClick={()=>void downloadBlob(new Blob([calendarToIcs(events)],{type:'text/calendar;charset=utf-8'}),'KaiWriter-calendar.ics').catch(e=>setMessage(String(e)))}><Download size={16}/> Export calendar</button><button className="kw-primary" onClick={()=>create()}><Plus size={16}/> New event</button></div></div>
    {message&&<p role="status">{message}</p>}{deleted&&<div className="kw-notice" role="status">Event removed. <button onClick={()=>{try{commit([...events,deleted]);setDeleted(null);}catch(e){setMessage(String(e));}}}>Undo</button></div>}
    <div className={styles.layout}><div className={styles.month}><div className={styles.weekdays}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}</div><div className={styles.grid}>{days.map(day=>{const key=localDate(day);const items=events.filter(e=>e.start.slice(0,10)<=key&&e.end.slice(0,10)>=key);return <button key={key} aria-label={`${day.toLocaleDateString('en-GB',{dateStyle:'full'})}, ${items.length} events`} aria-pressed={selected===key} className={`${styles.day} ${day.getMonth()!==month.getMonth()?styles.outside:''} ${selected===key?styles.selected:''}`} onClick={()=>setSelected(key)}><span className={key===localDate(new Date())?styles.today:''}>{day.getDate()}</span>{items.slice(0,2).map(e=><span className={styles.eventChip} key={e.id}>{e.title}</span>)}{items.length>2&&<small>+{items.length-2} more</small>}</button>;})}</div></div>
    <aside className={styles.agenda}><CalendarDays size={24}/><h3>{new Date(`${selected}T12:00`).toLocaleDateString('en-GB',{weekday:'long',month:'long',day:'numeric'})}</h3>{dayEvents.length===0?<p>No events planned. Select New event to add an appointment.</p>:dayEvents.map(e=><article className={styles.event} key={e.id}><strong>{e.title}</strong><p>{e.allDay?'All day':`${new Date(e.start).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})} – ${new Date(e.end).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}`}</p>{e.location&&<p>{e.location}</p>}{e.notes&&<p className={styles.notes}>{e.notes}</p>}<div className="kw-tools"><button onClick={()=>setDraft(e)}>Edit</button><button onClick={()=>remove(e)}>Remove</button></div></article>)}</aside></div>
    {draft&&<EventForm initial={draft} onClose={()=>setDraft(null)} onSave={e=>{commit([...events.filter(v=>v.id!==e.id),e]);setDraft(null);}}/>}
  </section>;
}
