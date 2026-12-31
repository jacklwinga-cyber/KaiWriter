import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { AuthoringDocument, AuthoringField, AuthoringSource, AuthoringWidget } from '../../../packages/kaidocs-engine/src';
import { createAuthoringField, emptyAuthoringDocument } from '../../../packages/kaidocs-engine/src/forms/author-model';
import { validateAuthoringDocument } from '../../../packages/kaidocs-engine/src/forms/author-validate';
import { AUTHOR_MAX_FIELDS, AUTHOR_MAX_OPTIONS_PER_FIELD } from '../../../packages/kaidocs-engine/src/forms/limits';
import { discoverPdfDesign, authorPdfForm } from '../../lib/kaiDocsFormsClient';
import { downloadBlob } from '../../lib/exportPlainText';
import { PdfPage } from './PdfView';
import { useReaderDialogFocus } from './useReaderDialogFocus';
import './pdfForms.css';

const types = { text: 'Text', checkbox: 'Checkbox', radio: 'Radio group', dropdown: 'Dropdown', option_list: 'List box' } as const;
const percent = (value: number) => Math.round(value * 1000) / 10;
const clamp = (number: number, max: number) => Math.max(0, Math.min(max, number));
const round = (number: number) => Math.round(number * 1000) / 1000;

function FieldSettings({ field, update, activeWidget, selectWidget, pageCount }: { field: AuthoringField; update: (patch: Partial<AuthoringField>) => void; activeWidget: number; selectWidget: (index: number) => void; pageCount: number }) {
  const widget = field.widgets[activeWidget]!;
  const patchWidget = (patch: Partial<AuthoringWidget>) => update({ widgets: field.widgets.map((w,i)=>i===activeWidget ? {...w,...patch} : w) });
  const options = field.type === 'radio' ? field.widgets.map(w=>w.exportValue ?? '') : field.options ?? [];
  const geometry = [
    ['Left (%)', 'x', widget.x], ['Top (%)', 'top', 1-widget.y-widget.height],
    ['Width (%)','width',widget.width], ['Height (%)','height',widget.height],
  ] as const;
  return <div className="kw-design-settings">
    <label>Field name<input value={field.name} maxLength={128} onChange={e=>update({name:e.target.value})}/></label>
    <label>Tooltip<input value={field.tooltip ?? ''} maxLength={200} onChange={e=>update({tooltip:e.target.value})}/></label>
    <div className="kw-design-flags">
      <label><input type="checkbox" checked={field.required} onChange={e=>update({required:e.target.checked})}/> Required</label>
      <label><input type="checkbox" checked={field.readOnly} onChange={e=>update({readOnly:e.target.checked})}/> Read-only</label>
    </div>
    {field.type === 'text' && <>
      <label>Initial text<textarea rows={2} value={typeof field.value === 'string' ? field.value : ''} onChange={e=>update({value:e.target.value || null})}/></label>
      <label>Maximum length<input type="number" min={1} max={2000} value={field.maxLength ?? ''} onChange={e=>update({maxLength:e.target.value === '' ? null : Number(e.target.value), ...(e.target.value === '' ? {comb:false} : {})})}/></label>
      <label>Alignment<select value={field.alignment ?? 'left'} onChange={e=>update({alignment:e.target.value as AuthoringField['alignment']})}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
      <div className="kw-design-flags"><label><input type="checkbox" checked={!!field.multiline} onChange={e=>update({multiline:e.target.checked, ...(e.target.checked ? {comb:false} : {})})}/> Multiline</label><label><input type="checkbox" checked={!!field.comb} disabled={!field.maxLength || !!field.multiline} onChange={e=>update({comb:e.target.checked})}/> Comb</label></div>
    </>}
    {field.type === 'checkbox' && <label className="kw-design-inline"><input type="checkbox" checked={field.value === true} onChange={e=>update({value:e.target.checked})}/> Initially checked</label>}
    {field.type === 'radio' && <>
      <label>Radio option<select value={activeWidget} onChange={e=>selectWidget(Number(e.target.value))}>{field.widgets.map((w,i)=><option value={i} key={i}>{`${i+1}. ${w.exportValue || '(unnamed)'}`}</option>)}</select></label>
      <label>Option value<input maxLength={200} value={widget.exportValue ?? ''} onChange={e=>update({widgets:field.widgets.map((w,i)=>i===activeWidget ? {...w,exportValue:e.target.value} : w),value:null})}/></label>
      <div className="kw-design-flags"><button type="button" disabled={field.widgets.length>=AUTHOR_MAX_OPTIONS_PER_FIELD} onClick={()=>{
        let n=field.widgets.length+1; while(options.includes(`Option ${n}`)) n++;
        update({widgets:[...field.widgets,{...widget,x:clamp(widget.x+widget.width+0.02,1-widget.width),exportValue:`Option ${n}`}]}); selectWidget(field.widgets.length);
      }}>Add option</button><button type="button" disabled={field.widgets.length<=2} onClick={()=>{update({widgets:field.widgets.filter((_,i)=>i!==activeWidget),value:null});selectWidget(0);}}>Remove option</button></div>
    </>}
    {(field.type === 'dropdown' || field.type === 'option_list') && <label>Options (one per line)<textarea rows={4} value={options.join('\n')} onChange={e=>update({options:e.target.value.split('\n'), value:field.type==='option_list'?[]:null})}/></label>}
    {field.type === 'option_list' && <label className="kw-design-inline"><input type="checkbox" checked={!!field.multiSelect} onChange={e=>update({multiSelect:e.target.checked,value:[]})}/> Allow multiple selections</label>}
    {(field.type === 'radio' || field.type === 'dropdown' || field.type === 'option_list') && <label>Initial selection<select multiple={field.type==='option_list' && !!field.multiSelect} value={field.type==='option_list' && field.multiSelect ? Array.isArray(field.value)?field.value:[] : Array.isArray(field.value)?field.value[0]??'':typeof field.value==='string'?field.value:''} onChange={e=>update({value:field.type==='option_list'?Array.from(e.target.selectedOptions,o=>o.value).filter(Boolean):e.target.value||null})}>
      {!(field.type==='option_list' && field.multiSelect) && <option value="">None</option>}
      {options.map((o,i)=><option key={i} value={o} disabled={!o}>{o || '(empty option)'}</option>)}
    </select></label>}
    <h3>Position and size</h3>
    <label>Field page<select aria-label="Field page" value={widget.pageIndex} onChange={e=>patchWidget({pageIndex:Number(e.target.value)})}>{Array.from({length:pageCount},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>
    <div className="kw-design-geometry">{geometry.map(([label,key,value])=><label key={key}>{label}<input type="number" step="0.1" min={key==='width'||key==='height'?1:0} max={100} value={percent(value)} onChange={e=>{
      const next=Number(e.target.value)/100;
      if (key==='top') patchWidget({y:round(1-next-widget.height)});
      else if (key==='height') patchWidget({height:next,y:round(widget.y+widget.height-next)});
      else patchWidget({[key]:next});
    }}/></label>)}</div>
  </div>;
}

/** Local-only form composition, using the same PDF.js renderer and file-saving path as the reader. */
export function PdfFormDesigner({file,pdf,initialPage,onClose}: {file:File;pdf:PDFDocumentProxy;initialPage:number;onClose:()=>void}) {
  const [source,setSource]=useState<AuthoringSource|null>(null);
  const [document,setDocument]=useState<AuthoringDocument>(()=>emptyAuthoringDocument(pdf.numPages));
  const [page,setPage]=useState(initialPage);
  const [selected,setSelected]=useState('');
  const [activeWidget,setActiveWidget]=useState(0);
  const [kind,setKind]=useState<AuthoringField['type']>('text');
  const [zoom,setZoom]=useState(0.7);
  const [rendered,setRendered]=useState('');
  const [previewError,setPreviewError]=useState('');
  const [busy,setBusy]=useState('Checking PDF locally…');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [saved,setSaved]=useState(JSON.stringify(document));
  const operation=useRef<AbortController|null>(null);
  const saving=useRef(false);
  const current=document.fields.find(f=>f.editorId===selected);
  const widget=current?.widgets[activeWidget];
  const previewKey=`${page}:${zoom}`;
  const pageCountMatches=source?.ok && source.pages.length===pdf.numPages;
  const ready=pageCountMatches && rendered===previewKey && !previewError;
  const validation=validateAuthoringDocument(document);
  const tooSmall=source?.ok && document.fields.some(f=>f.widgets.some(w=>{
    const box=source.pages[w.pageIndex];
    return box && (w.width*box.width<5 || w.height*box.height<5);
  }));
  const close=()=>{
    if(saving.current)return;
    if(JSON.stringify(document)!==saved && !window.confirm('Discard the unsaved form design?'))return;
    operation.current?.abort();onClose();
  };
  const root=useReaderDialogFocus(close);
  useEffect(()=>{
    const controller=new AbortController();operation.current=controller;
    void discoverPdfDesign(file,controller.signal).then(result=>{
      if(!controller.signal.aborted)setSource(result);
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Unable to inspect this PDF.');}).finally(()=>{if(!controller.signal.aborted){operation.current=null;setBusy('');}});
    return()=>{controller.abort();operation.current?.abort();};
  },[file]);
  const changePage=(n:number)=>{setPage(n);setPreviewError('');setRendered('');};
  const update=(patch:Partial<AuthoringField>)=>{
    setDocument(previous=>({...previous,fields:previous.fields.map(f=>f.editorId===selected?{...f,...patch}:f)}));
    const next=patch.widgets?.[activeWidget];if(next && next.pageIndex+1!==page)changePage(next.pageIndex+1);
    setMessage('');setError('');
  };
  const selectField=(f:AuthoringField,i=0)=>{setSelected(f.editorId);setActiveWidget(i);if(f.widgets[i]!.pageIndex+1!==page)changePage(f.widgets[i]!.pageIndex+1);};
  const add=()=>{
    if(document.fields.length>=AUTHOR_MAX_FIELDS)return;
    let n=1;while(document.fields.some(f=>f.name.toLowerCase()===`${kind}_${n}`))n++;
    const small=kind==='radio'||kind==='checkbox';
    const w:AuthoringWidget={pageIndex:page-1,x:0.12,y:0.75-((document.fields.length%8)*0.075),width:small?0.04:0.35,height:kind==='option_list'?0.12:0.045};
    const f=createAuthoringField({name:`${kind}_${n}`,type:kind,tabOrder:document.fields.length,widgets:kind==='radio'?[{...w,exportValue:'Yes'},{...w,x:0.23,exportValue:'No'}]:[w],readOnly:false,required:false,value:kind==='checkbox'?false:kind==='option_list'?[]:null,...(kind==='dropdown'||kind==='option_list'?{options:['Option 1','Option 2']}: {})});
    setDocument(previous=>({...previous,fields:[...previous.fields,f]}));selectField(f);setMessage('');setError('');
  };
  const move=(direction:number)=>{
    const fields=[...document.fields],index=fields.findIndex(f=>f.editorId===selected),next=index+direction;
    if(index<0||next<0||next>=fields.length)return;
    [fields[index],fields[next]]=[fields[next]!,fields[index]!];
    setDocument({...document,fields:fields.map((f,i)=>({...f,tabOrder:i}))});setMessage('');setError('');
  };
  const place=(e:MouseEvent<HTMLDivElement>)=>{
    if(!ready||!widget||busy)return;
    const rect=e.currentTarget.getBoundingClientRect();
    const x=clamp((e.clientX-rect.left)/rect.width,1-widget.width);
    const y=clamp(1-(e.clientY-rect.top)/rect.height-widget.height,1-widget.height);
    update({widgets:current!.widgets.map((w,i)=>i===activeWidget?{...w,pageIndex:page-1,x,y}:w)});
  };
  const save=async()=>{
    if(!source?.ok || !validation.ok || tooSmall || operation.current || !ready || saving.current)return;
    const controller=new AbortController();operation.current=controller;setBusy('Creating and verifying PDF…');setError('');setMessage('');
    try{
      const output=await authorPdfForm(file,document,controller.signal);controller.signal.throwIfAborted();
      saving.current=true;setBusy('Saving PDF copy…');
      const name=`${file.name.replace(/\.pdf$/i,'')} (fillable).pdf`;
      const accepted=await downloadBlob(new Blob([output.bytes as BlobPart],{type:'application/pdf'}),name);
      if(accepted){setSaved(JSON.stringify(document));setMessage(`Created ${output.fieldCount} interactive fields. The copy was sent to your save/download location. Reopen the copy in Fill PDF form to test it. Your original is unchanged.`);}
      else setMessage('Save cancelled. Your design and original are unchanged.');
    }catch(reason){if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Unable to create this form.');}
    finally{saving.current=false;if(operation.current===controller)operation.current=null;setBusy('');}
  };
  return <div ref={root} className="kw-pdf-forms kw-pdf-designer" role="dialog" aria-modal="true" aria-label="KaiDocs PDF form designer">
    <header><div><strong>KaiDocs · Design PDF form</strong><small>{file.name} · local only</small></div><button type="button" onClick={close} disabled={busy==='Saving PDF copy…'}>Close designer</button></header>
    <div className="kw-design-notices">
      {busy&&<p role="status">{busy}</p>}{error&&<p role="alert">{error} Your original is unchanged.</p>}{message&&<p role="status">{message}</p>}
      {source&&!source.ok&&<p role="alert">{source.message}</p>}
      {previewError&&<p role="alert">{previewError}</p>}
      {source?.ok&&!pageCountMatches&&<p role="alert">The reader and design engine disagree on page count. Export is blocked.</p>}
    </div>
    {source?.ok&&<div className="kw-design-workspace">
      <aside className="kw-design-panel"><fieldset disabled={!!busy}><legend>Fields</legend><div className="kw-design-add"><select aria-label="Field type" value={kind} onChange={e=>setKind(e.target.value as AuthoringField['type'])}>{Object.entries(types).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><button type="button" disabled={document.fields.length>=AUTHOR_MAX_FIELDS} onClick={add}>Add</button></div>
      <div className="kw-design-list">{document.fields.map(f=><button type="button" key={f.editorId} aria-pressed={f.editorId===selected} onClick={()=>selectField(f)}>{f.name||'(unnamed)'}<small>{types[f.type]}</small></button>)}</div>
      {current&&<><div className="kw-design-flags"><button type="button" disabled={current.tabOrder===0} onClick={()=>move(-1)}>Move up</button><button type="button" disabled={current.tabOrder===document.fields.length-1} onClick={()=>move(1)}>Move down</button></div><button type="button" onClick={()=>{setDocument(previous=>({...previous,fields:previous.fields.filter(f=>f.editorId!==selected).map((f,i)=>({...f,tabOrder:i}))}));setSelected('');setMessage('');}}>Remove selected field</button></>}</fieldset></aside>
      <main className="kw-design-preview"><div className="kw-design-toolbar"><label>Preview page <select aria-label="Preview page" value={page} onChange={e=>changePage(Number(e.target.value))} disabled={!!busy}>{source.pages.map((_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select> of {source.pages.length}</label><label>Zoom <select value={zoom} disabled={!!busy} onChange={e=>{setZoom(Number(e.target.value));setRendered('');setPreviewError('');}}><option value={0.45}>45%</option><option value={0.7}>70%</option><option value={1}>100%</option></select></label></div>
      <div className="kw-design-canvas"><PdfPage key={previewKey} pdf={pdf} page={page} zoom={zoom} rotation={0} query="" onRendering={()=>{}} onText={()=>{}} onError={()=>{setPreviewError('Could not render the selected page safely.');setRendered('');}} onViewport={viewport=>{
        const box=source.pages[page-1]!;
        const expected=[box.x,box.y,box.x+box.width,box.y+box.height];
        if(viewport.rotation!==0 || viewport.viewBox.some((v,i)=>Math.abs(v-expected[i]!)>0.00001)){setPreviewError('The displayed page geometry differs from the PDF. Export is blocked.');setRendered('');}
        else setRendered(previewKey);
      }}>
        {ready&&<div className="kw-design-overlay" onClick={place}>{document.fields.flatMap(f=>f.widgets.map((w,i)=>w.pageIndex===page-1?<button key={`${f.editorId}-${i}`} type="button" disabled={!!busy} aria-label={`Select ${f.name} widget ${i+1}`} aria-pressed={f.editorId===selected&&i===activeWidget} style={{left:`${w.x*100}%`,top:`${(1-w.y-w.height)*100}%`,width:`${w.width*100}%`,height:`${w.height*100}%`}} onClick={e=>{e.stopPropagation();selectField(f,i);}}>{f.type==='radio'?w.exportValue:f.name}</button>:null))}</div>}
      </PdfPage></div><small>Select a field, then click the page to place it. Use position and size for precise edits.</small></main>
      <aside className="kw-design-panel"><fieldset disabled={!!busy}><legend>Properties</legend>{current&&widget?<FieldSettings field={current} update={update} activeWidget={activeWidget} selectWidget={i=>{setActiveWidget(i);const w=current.widgets[i];if(w&&w.pageIndex+1!==page)changePage(w.pageIndex+1);}} pageCount={source.pages.length}/>:<p>Select or add a field to edit its properties.</p>}</fieldset></aside>
    </div>}
    <footer>{source?.ok&&document.fields.length>0&&!validation.ok&&<small role="status">{validation.message}</small>}{tooSmall&&<small role="status">Each field must be at least five PDF points wide and tall.</small>}<button type="button" disabled={!ready||!!busy||!validation.ok||!!tooSmall} onClick={()=>void save()}>Save fillable PDF copy</button></footer>
  </div>;
}
