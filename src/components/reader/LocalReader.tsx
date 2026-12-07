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
import {printReader} from '../../lib/printReader';

export function LocalReader({file,onClose}:{file:File;onClose:()=>void}) {
 const [editOcr,setEditOcr]=useState(false);
 const [conversionOpen,setConversionOpen]=useState(false);
 const ext=readerExtension(file.name);const isPdf=ext==='pdf';const isImage=['png','jpg','jpeg','webp','gif','cbz'].includes(ext);
 const [pdf,setPdf]=useState<pdfjs.PDFDocumentProxy|null>(null);const [sections,setSections]=useState<ReadingSection[]>([]);const [images,setImages]=useState<string[]>([]);
 const [rendering,setRendering]=useState(false);
 const [page,setPage]=useState(1);const [zoom,setZoom]=useState(1);const [rotation,setRotation]=useState(0);const [font,setFont]=useState(19);const [error,setError]=useState('');const [busy,setBusy]=useState(true);const [text,setText]=useState('');const [showText,setShowText]=useState(false);
 const [printing,setPrinting]=useState(false);const [printProgress,setPrintProgress]=useState('');
 const print=async()=>{if(printing)return;setPrinting(true);setError('');try{await printReader({pdf,images,sections,title:file.name,onProgress:setPrintProgress});}catch(e){setError(e instanceof Error?e.message:'Could not print this file.');}finally{setPrinting(false);setPrintProgress('');}};
 const shell=useReaderDialogFocus(onClose,!conversionOpen&&!editOcr);
 const canvas=useRef<HTMLCanvasElement>(null);const content=useRef<HTMLElement>(null);
 useEffect(()=>{
  let cancelled=false;let task:pdfjs.PDFDocumentLoadingTask|undefined;const urls:string[]=[];const deadline=setTimeout(()=>{if(!cancelled){cancelled=true;void task?.destroy();setError('Reading took too long. Close the reader and try a smaller or different edition.');setBusy(false);}},30000);
  void(async()=>{try{
   if(isPdf){const runtime=await loadPdfRuntime();if(cancelled)return;const range=await localPdfRange(runtime,file,error=>{if(!cancelled){setError(error instanceof Error?error.message:'Could not read PDF bytes.');setBusy(false);void task?.destroy();}});if(cancelled){range.abort();return;}task=runtime.getDocument({range,rangeChunkSize:65536,useSystemFonts:true,disableAutoFetch:true,disableStream:true});const doc=await task.promise;if(!cancelled)setPdf(doc);}
   else if(isImage){const blobs=ext==='cbz'?await readComic(file):[file];if(cancelled)return;for(const blob of blobs)urls.push(URL.createObjectURL(blob));if(!cancelled)setImages([...urls]);}
   else {const chapters=await readEbook(file);if(!cancelled)setSections(chapters);}
  }catch(e){if(!cancelled)setError(e instanceof Error?e.message:'This file could not be read.');}finally{clearTimeout(deadline);if(!cancelled)setBusy(false);}})();
  return()=>{clearTimeout(deadline);cancelled=true;void task?.destroy();urls.forEach(URL.revokeObjectURL);};
 },[file,isPdf,isImage,ext]);
 useEffect(()=>{
  if(!pdf||!canvas.current)return;setRendering(true);let cancelled=false;let render:pdfjs.RenderTask|undefined;
  void(async()=>{try{
   const p=await pdf.getPage(page);if(cancelled)return;const viewport=p.getViewport({scale:zoom*1.3,rotation:(p.rotate+rotation)%360});
   if(viewport.width*viewport.height>24_000_000)throw new Error('Page is too large at this zoom. Reduce zoom.');
   const target=canvas.current!;target.width=viewport.width;target.height=viewport.height;
   render=p.render({canvas:target,viewport});await render.promise;if(!cancelled)setRendering(false);
   const strings=await p.getTextContent();if(!cancelled)setText(strings.items.map(i=>'str'in i?i.str:'').join(' '));
  }catch(e){if(!cancelled){setRendering(false);setError(e instanceof Error?e.message:'Could not render this page.');}}})();
  return()=>{cancelled=true;render?.cancel();};
 },[pdf,page,zoom,rotation]);
 const count=pdf?.numPages??(isImage?images.length:sections.length);
 const changePage=(next:number)=>{setPage(next);setText('');setError('');content.current?.scrollTo(0,0);};
 const [exportFormat,setExportFormat]=useState<PageExportFormat>('pdf');
 const [exporting,setExporting]=useState(false);
 const savePage=async()=>{if(!pdf||exporting||rendering)return;setExporting(true);setError('');try{const copy=await exportReaderPage(file,pdf,page,exportFormat,rotation);await downloadBlob(copy,copy.name);}catch(e){setError(e instanceof Error?e.message:'Could not save this page.');}finally{setExporting(false);}};
 return createPortal(<div ref={shell} className="kw-reader" role="dialog" aria-modal="true" aria-label="Local file reader"><header><div><strong>{file.name}</strong><small>Local reader · original file unchanged · reopen after closing or reloading</small></div><button disabled={busy||printing||!(pdf||images.length||sections.length)} onClick={()=>void print()}>{printing?'Preparing print…':'Print…'}</button><button onClick={()=>{void downloadBlob(file,file.name).catch(e=>setError(String(e)));}}>Save a copy</button><button onClick={()=>{void shareFile(file).then(result=>{if(result==='unavailable')setError('Device sharing is unavailable in this browser. Open KaiWriter directly in Safari. Save a copy is a separate action.');}).catch(()=>setError('The device blocked sharing. Open KaiWriter directly in Safari and press Share.'));}}>Share…</button><button onClick={()=>setConversionOpen(true)}>Convert…</button>{(isPdf||['png','jpg','jpeg','webp'].includes(ext))&&<button onClick={()=>setEditOcr(true)}>Edit / OCR</button>}<button onClick={onClose}>Close reader</button></header><nav aria-label="Reading controls"><button disabled={page<=1||busy} onClick={()=>changePage(page-1)}>Previous</button><label>{isPdf||isImage?'Page':'Chapter'} <input aria-label="Go to page or chapter" type="number" min={1} max={count||1} value={page} onChange={e=>{const n=Number(e.target.value);if(n>=1&&n<=count)changePage(n);}}/> of {count||'—'}</label><button disabled={page>=count||busy} onClick={()=>changePage(page+1)}>Next</button>{isPdf||isImage?<><button aria-label="Reader zoom out" disabled={zoom<=.5} onClick={()=>setZoom(n=>Math.max(.5,Math.round((n-.05)*100)/100))}>−</button><label>Zoom <input aria-label="Reader zoom" type="range" min={50} max={200} step={5} value={Math.round(zoom*100)} onChange={e=>setZoom(Number(e.target.value)/100)}/><output>{Math.round(zoom*100)}%</output></label><button aria-label="Reader zoom in" disabled={zoom>=2} onClick={()=>setZoom(n=>Math.min(2,Math.round((n+.05)*100)/100))}>+</button><button onClick={()=>setRotation(n=>(n+90)%360)}>Rotate</button></>:<><label>Text size <select value={font} onChange={e=>setFont(Number(e.target.value))}>{[16,19,22,26,30].map(n=><option key={n}>{n}</option>)}</select></label><select aria-label="Chapter" value={page} onChange={e=>changePage(Number(e.target.value))}>{sections.map((s,i)=><option key={i} value={i+1}>{i+1}. {s.title}</option>)}</select></>}{pdf&&<><button onClick={()=>setShowText(n=>!n)}>{showText?'Show page':'Read / copy page text'}</button><label>Page format <select aria-label="Page export format" value={exportFormat} disabled={exporting} onChange={e=>setExportFormat(e.target.value as PageExportFormat)}><option value="pdf">PDF (.pdf)</option><option value="png">PNG image (.png)</option><option value="jpg">JPEG image (.jpg)</option><option value="webp">WebP image (.webp)</option><option value="txt">Plain text (.txt)</option></select></label><button disabled={busy||rendering||exporting} onClick={()=>void savePage()}>{exporting?'Saving page…':'Save page'}</button></>}</nav><main ref={content}>{printing&&<p role="status">{printProgress||'Preparing print…'}</p>}{busy&&<p role="status">Reading file locally…</p>}{!busy&&rendering&&<p role="status">Drawing page {page}…</p>}{error&&<p role="alert">{error} Your original file has not changed.</p>}{isPdf?<>{showText&&<article className="kw-reader-prose">{text||'No selectable text on this page. Scanned pages require OCR.'}</article>}<canvas ref={canvas} hidden={showText} aria-label={`PDF page ${page}`}/></>:isImage?images[page-1]&&<img src={images[page-1]} alt={`${file.name}, page ${page}`} style={{width:`${zoom*75}%`,transform:`rotate(${rotation}deg)`}} onError={()=>setError('This image is damaged or unsupported.')}/>:sections[page-1]&&<article className="kw-reader-prose" style={{fontSize:font}} dangerouslySetInnerHTML={{__html:sections[page-1].html}}/>}</main><footer>{isPdf?'PDF reading preserves the page appearance. Use Edit / OCR to create an editable text copy.':isImage?'Image reader · use Share to save or send the original file.':'Reflowable text view · book styling, illustrations and internal links may be simplified. DRM-protected books are unsupported.'}</footer>{editOcr&&<EditOcrModal initialFile={file} beforeNavigate={async()=>{onClose();}} onClose={()=>setEditOcr(false)}/>}{conversionOpen&&<ConvertDocumentModal beforeNavigate={async()=>{onClose();}} initialFile={file} onClose={()=>setConversionOpen(false)}/>}
</div>,document.body);
}
