import {exportReaderPage,type PageExportFormat} from '../../lib/readerPageExport';
import {EditOcrModal} from '../ui/EditOcrModal';
import {ConvertDocumentModal} from '../ui/ConvertDocumentModal';
import {shareFile} from '../../lib/shareFile';
import {localPdfRange} from '../../lib/pdfRange';
import {createPortal} from 'react-dom';
import {useReaderDialogFocus} from './useReaderDialogFocus';
import {useEffect,useRef,useState} from 'react';
import type * as pdfjs from 'pdfjs-dist';
import {loadPdfRuntime} from '../../lib/pdfRuntime';
import {readEbook,readComic,readerExtension,type ReadingSection} from '../../lib/readerFormats';
import {downloadBlob} from '../../lib/exportPlainText';
import './reader.css';
import {PdfPage,PdfSidebar} from './PdfView';
import {PdfOrganiser} from './PdfOrganiser';
import {PdfFormDialog} from './PdfFormDialog';
import {PdfFormDesigner} from './PdfFormDesigner';
import {usePdfMarkup} from './PdfMarkup';
import {usePdfSearch} from '../../lib/pdfSearch';
import {printReader} from '../../lib/printReader';

export function LocalReader({file,onClose}:{file:File;onClose:()=>void}) {
 const [editOcr,setEditOcr]=useState(false);const [organise,setOrganise]=useState(false);
 const [conversionOpen,setConversionOpen]=useState(false);
 const [formOpen,setFormOpen]=useState(false);
 const [designOpen,setDesignOpen]=useState(false);
 const ext=readerExtension(file.name);const isPdf=ext==='pdf';const isImage=['png','jpg','jpeg','webp','gif','bmp','avif','cbz'].includes(ext);
 const [pdf,setPdf]=useState<pdfjs.PDFDocumentProxy|null>(null);const [sections,setSections]=useState<ReadingSection[]>([]);const [images,setImages]=useState<string[]>([]);
 const [rendering,setRendering]=useState(false);
 const [page,setPage]=useState(1);const [zoom,setZoom]=useState(1);const [rotation,setRotation]=useState(0);const [font,setFont]=useState(19);const [error,setError]=useState('');const [busy,setBusy]=useState(true);const [text,setText]=useState('');const [showText,setShowText]=useState(false);
 const [query,setQuery]=useState('');const [find,setFind]=useState('');const [hits,setHits]=useState<{page:number;count:number}[]|null>(null);const [side,setSide]=useState(()=>window.innerWidth>900);const [pageSize,setPageSize]=useState<{width:number;height:number}|null>(null);
 const [password,setPassword]=useState<{update:(p:string)=>void;wrong:boolean}|null>(null);const [passwordText,setPasswordText]=useState('');
 const [printing,setPrinting]=useState(false);const [printProgress,setPrintProgress]=useState('');
 const print=async()=>{if(printing)return;setPrinting(true);setError('');try{await printReader({pdf,images,sections,title:file.name,onProgress:setPrintProgress});}catch(e){setError(e instanceof Error?e.message:'Could not print this file.');}finally{setPrinting(false);setPrintProgress('');}};
 const markup=usePdfMarkup(file,setError);
 // Highlights and notes live only in the reader until saved: ask before throwing them away.
 const close=()=>{if(markup.marks.length&&!markup.saved&&!window.confirm(`Close without saving your ${markup.marks.length===1?'highlight or note':`${markup.marks.length} highlights and notes`}? Choose Save with notes to keep them in a copy of the PDF.`))return;onClose();};
 const shell=useReaderDialogFocus(close,!conversionOpen&&!editOcr&&!organise&&!formOpen&&!designOpen);
 const content=useRef<HTMLElement>(null);const fitted=useRef(false);const findBox=useRef<HTMLInputElement>(null);const searchPdf=usePdfSearch(pdf);
 useEffect(()=>{
  let cancelled=false;let task:pdfjs.PDFDocumentLoadingTask|undefined;const urls:string[]=[];const deadline=setTimeout(()=>{if(!cancelled){cancelled=true;void task?.destroy();setError('Reading took too long. Close the reader and try a smaller or different edition.');setBusy(false);}},30000);
  void(async()=>{try{
   if(isPdf){const runtime=await loadPdfRuntime();if(cancelled)return;const range=await localPdfRange(runtime,file,error=>{if(!cancelled){setError(error instanceof Error?error.message:'Could not read PDF bytes.');setBusy(false);void task?.destroy();}});if(cancelled){range.abort();return;}task=runtime.getDocument({range,rangeChunkSize:65536,useSystemFonts:true,disableAutoFetch:true,disableStream:true});
    // Password-protected PDF: ask, then carry on (the 30-second limit does not count waiting for the password).
    task.onPassword=(update:(p:string)=>void,reason:number)=>{clearTimeout(deadline);if(!cancelled){setBusy(false);setPassword({update:(pw:string)=>{setPassword(null);setBusy(true);update(pw);},wrong:reason===2});}};
    const doc=await task.promise;if(!cancelled)setPdf(doc);}
   else if(isImage){const blobs=ext==='cbz'?await readComic(file):[file];if(cancelled)return;for(const blob of blobs)urls.push(URL.createObjectURL(blob));if(!cancelled)setImages([...urls]);}
   else {const chapters=await readEbook(file);if(!cancelled)setSections(chapters);}
  }catch(e){if(!cancelled)setError(e instanceof Error?e.message:'This file could not be read.');}finally{clearTimeout(deadline);if(!cancelled)setBusy(false);}})();
  return()=>{clearTimeout(deadline);cancelled=true;void task?.destroy();urls.forEach(URL.revokeObjectURL);};
 },[file,isPdf,isImage,ext]);
 const count=pdf?.numPages??(isImage?images.length:sections.length);
 const changePage=(next:number)=>{setPage(next);setText('');setError('');content.current?.scrollTo(0,0);};
 // Search every page; the first page with a match opens.
 const runFind=async(text:string)=>{const q=text.trim();setQuery(q);if(!q){setHits(null);return;}const found=await searchPdf(q);setHits(found);const next=found.find(h=>h.page>=page)??found[0];if(next&&next.page!==page)changePage(next.page);};
 const stepFind=(dir:1|-1)=>{if(!hits?.length)return;const order=dir>0?hits:[...hits].reverse();const next=order.find(h=>dir>0?h.page>page:h.page<page)??order[0];changePage(next.page);};
 const fit=(mode:'width'|'page')=>{const box=content.current;if(!box||!pageSize)return;const w=(box.clientWidth-40)/(pageSize.width*1.3);const h=(box.clientHeight-40)/(pageSize.height*1.3);setZoom(Math.max(.25,Math.min(4,Math.round((mode==='width'?w:Math.min(w,h))*100)/100)));};
 // Keyboard: arrows / Page Up / Page Down / Home / End turn pages, Ctrl+F finds, Ctrl+plus/minus zoom.
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(organise||editOcr||conversionOpen||formOpen||designOpen)return;
   const typing=e.target instanceof HTMLElement&&(e.target.closest('input,select,textarea,[contenteditable=true]')!==null);
   const total=pdf?.numPages??0;
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&pdf){e.preventDefault();setSide(true);findBox.current?.focus();findBox.current?.select();return;}
   if((e.ctrlKey||e.metaKey)&&(e.key==='='||e.key==='+')){e.preventDefault();setZoom(n=>Math.min(4,Math.round((n+.1)*100)/100));return;}
   if((e.ctrlKey||e.metaKey)&&e.key==='-'){e.preventDefault();setZoom(n=>Math.max(.25,Math.round((n-.1)*100)/100));return;}
   if(typing||!pdf||e.altKey||e.ctrlKey||e.metaKey)return;
   const go=(n:number)=>{e.preventDefault();if(n>=1&&n<=total&&n!==page)changePage(n);};
   if(e.key==='ArrowRight'||e.key==='PageDown')go(page+1);else if(e.key==='ArrowLeft'||e.key==='PageUp')go(page-1);else if(e.key==='Home')go(1);else if(e.key==='End')go(total);
  };
  document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 });
 const [exportFormat,setExportFormat]=useState<PageExportFormat>('pdf');
 const [exporting,setExporting]=useState(false);
 const savePage=async()=>{if(!pdf||exporting||rendering)return;setExporting(true);setError('');try{const copy=await exportReaderPage(file,pdf,page,exportFormat,rotation);await downloadBlob(copy,copy.name);}catch(e){setError(e instanceof Error?e.message:'Could not save this page.');}finally{setExporting(false);}};
 return createPortal(<div ref={shell} className="kw-reader" role="dialog" aria-modal="true" aria-label="Local file reader"><header inert={formOpen||designOpen}><div><strong>{file.name}</strong><small>Local reader · original file unchanged · reopen after closing or reloading</small></div><button disabled={busy||printing||!(pdf||images.length||sections.length)} onClick={()=>void print()}>{printing?'Preparing print…':'Print…'}</button><button onClick={()=>{void downloadBlob(file,file.name).catch(e=>setError(String(e)));}}>Save a copy</button><button onClick={()=>{void shareFile(file).then(result=>{if(result==='unavailable')setError('Device sharing is unavailable in this browser. Open KaiWriter directly in Safari. Save a copy is a separate action.');}).catch(()=>setError('The device blocked sharing. Open KaiWriter directly in Safari and press Share.'));}}>Share…</button><button onClick={()=>setConversionOpen(true)}>Convert…</button>{(isPdf||['png','jpg','jpeg','webp'].includes(ext))&&<button onClick={()=>setEditOcr(true)}>Edit / OCR</button>}<button onClick={close}>Close reader</button></header><nav aria-label="Reading controls" inert={formOpen||designOpen}><button disabled={page<=1||busy} onClick={()=>changePage(page-1)}>Previous</button><label>{isPdf||isImage?'Page':'Chapter'} <input aria-label="Go to page or chapter" type="number" min={1} max={count||1} value={page} onChange={e=>{const n=Number(e.target.value);if(n>=1&&n<=count)changePage(n);}}/> of {count||'—'}</label><button disabled={page>=count||busy} onClick={()=>changePage(page+1)}>Next</button>{isPdf||isImage?<><button aria-label="Reader zoom out" disabled={zoom<=.25} onClick={()=>setZoom(n=>Math.max(.25,Math.round((n-.1)*100)/100))}>−</button><label>Zoom <input aria-label="Reader zoom" type="range" min={25} max={400} step={5} value={Math.round(zoom*100)} onChange={e=>setZoom(Number(e.target.value)/100)}/><output>{Math.round(zoom*100)}%</output></label><button aria-label="Reader zoom in" disabled={zoom>=4} onClick={()=>setZoom(n=>Math.min(4,Math.round((n+.1)*100)/100))}>+</button>{pdf&&<><button onClick={()=>fit('width')}>Fit width</button><button onClick={()=>fit('page')}>Fit page</button></>}<button onClick={()=>setRotation(n=>(n+90)%360)}>Rotate</button></>:<><label>Text size <select value={font} onChange={e=>setFont(Number(e.target.value))}>{[16,19,22,26,30].map(n=><option key={n}>{n}</option>)}</select></label><select aria-label="Chapter" value={page} onChange={e=>changePage(Number(e.target.value))}>{sections.map((s,i)=><option key={i} value={i+1}>{i+1}. {s.title}</option>)}</select></>}{pdf&&<><button aria-pressed={side} onClick={()=>setSide(n=>!n)}>Pages panel</button><button onClick={()=>setOrganise(true)} data-kw-help="pdf-organise">Organise pages…</button><button disabled={!!markup.marks.length} title={markup.marks.length?'Save notes and reopen the copy before filling a form.':'Fill interactive PDF form fields locally'} onClick={()=>setFormOpen(true)}>Fill PDF form…</button><button disabled={!!markup.marks.length} title={markup.marks.length?'Save notes and reopen the copy before designing a form.':'Create interactive fields on a PDF without existing forms'} onClick={()=>setDesignOpen(true)}>Design PDF form…</button>{markup.toolbar(page)}<form role="search" className="kw-pdf-find" onSubmit={e=>{e.preventDefault();if(find.trim()===query&&hits?.length)stepFind(1);else void runFind(find);}}><input ref={findBox} type="search" aria-label="Find in PDF" placeholder="Find in PDF" value={find} onChange={e=>{setFind(e.target.value);if(!e.target.value){setQuery('');setHits(null);}}} onKeyDown={e=>{if(e.key==='Enter'&&e.shiftKey){e.preventDefault();stepFind(-1);}}}/><button type="submit">Find</button>{hits&&<><button type="button" aria-label="Previous match" disabled={!hits.length} onClick={()=>stepFind(-1)}>↑</button><button type="button" aria-label="Next match" disabled={!hits.length} onClick={()=>stepFind(1)}>↓</button><output aria-live="polite">{hits.length?`${hits.reduce((n,h)=>n+h.count,0)} matches on ${hits.length} ${hits.length===1?'page':'pages'}`:'No matches'}</output></>}</form><button onClick={()=>setShowText(n=>!n)}>{showText?'Show page':'Read / copy page text'}</button><label>Page format <select aria-label="Page export format" value={exportFormat} disabled={exporting} onChange={e=>setExportFormat(e.target.value as PageExportFormat)}><option value="pdf">PDF (.pdf)</option><option value="png">PNG image (.png)</option><option value="jpg">JPEG image (.jpg)</option><option value="webp">WebP image (.webp)</option><option value="txt">Plain text (.txt)</option></select></label><button disabled={busy||rendering||exporting} onClick={()=>void savePage()}>{exporting?'Saving page…':'Save page'}</button></>}</nav>{password&&<form className="kw-pdf-password" onSubmit={e=>{e.preventDefault();password.update(passwordText);setPasswordText('');}}><label>{password.wrong?'That password is not right. Try again:':'This PDF is protected. Enter its password:'} <input type="password" autoFocus autoComplete="off" value={passwordText} onChange={e=>setPasswordText(e.target.value)}/></label><button type="submit">Open</button><small>The password is used only on this device to open the file.</small></form>}<div className="kw-reader-body" inert={formOpen||designOpen}>{pdf&&side&&<PdfSidebar pdf={pdf} page={page} onPage={changePage} hits={hits}/>}<main ref={content}>{printing&&<p role="status">{printProgress||'Preparing print…'}</p>}{busy&&<p role="status">Reading file locally…</p>}{!busy&&rendering&&<p role="status">Drawing page {page}…</p>}{error&&<p role="alert">{error} Your original file has not changed.</p>}{markup.saved&&<p className="kw-notice" role="status">{markup.saved}</p>}{isPdf?<>{showText&&<article className="kw-reader-prose">{text||'No selectable text on this page. Scanned pages require OCR.'}</article>}{pdf&&!showText&&<PdfPage pdf={pdf} page={page} zoom={zoom} rotation={rotation} query={query} onRendering={setRendering} onText={setText} onError={setError} onSize={size=>{setPageSize(size);if(!fitted.current){fitted.current=true;const box=content.current;if(box&&window.innerWidth<900&&size.width*1.3>box.clientWidth-24)setZoom(Math.max(.25,Math.floor((box.clientWidth-24)/(size.width*1.3)*100)/100));}}} onViewport={markup.setViewport}>{markup.overlay(page)}</PdfPage>}</>:isImage?images[page-1]&&<img src={images[page-1]} alt={`${file.name}, page ${page}`} style={{width:`${zoom*75}%`,transform:`rotate(${rotation}deg)`}} onError={()=>setError('This image is damaged or unsupported.')}/>:sections[page-1]&&<article className="kw-reader-prose" style={{fontSize:font}} dangerouslySetInnerHTML={{__html:sections[page-1].html}}/>}</main></div><footer inert={formOpen||designOpen}>{isPdf?'Select text to copy it · Ctrl+F finds · arrow keys turn pages. Scanned pages have no text: use Edit / OCR for an editable copy.':isImage?'Image reader · use Share to save or send the original file.':'Reflowable text view · book styling, illustrations and internal links may be simplified. DRM-protected books are unsupported.'}</footer>{organise&&pdf&&<PdfOrganiser file={file} pdf={pdf} onClose={()=>setOrganise(false)}/>}{designOpen&&pdf&&<PdfFormDesigner file={file} pdf={pdf} initialPage={page} onClose={()=>setDesignOpen(false)}/>}{formOpen&&pdf&&<PdfFormDialog file={file} onClose={()=>setFormOpen(false)}/>}{editOcr&&<EditOcrModal initialFile={file} beforeNavigate={async()=>{onClose();}} onClose={()=>setEditOcr(false)}/>}{conversionOpen&&<ConvertDocumentModal beforeNavigate={async()=>{onClose();}} initialFile={file} onClose={()=>setConversionOpen(false)}/>}
</div>,document.body);
}
