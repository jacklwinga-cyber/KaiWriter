import type { PageLayoutOptions, Paper } from '../../../packages/kaidocs-engine/src/page-production/layout';
import type { Margins } from '../../../packages/kaidocs-engine/src/page-production/geometry';

export function PdfPageLayout({value,onChange,disabled}:{value:PageLayoutOptions;onChange:(options:PageLayoutOptions)=>void;disabled:boolean}){
  return <fieldset className="kw-page-layout" disabled={disabled}>
    <legend>Page setup for exported pages</legend>
    <p>Applied in order: crop, fit to paper, then visible text. Thumbnails show the original page content until export. Crop hides content; it does not remove or redact it.</p>
    <div className="kw-page-layout-grid">
      <section>
        <label className="kw-layout-toggle"><input type="checkbox" checked={!!value.crop} onChange={e=>onChange({...value,crop:e.target.checked?{top:0,right:0,bottom:0,left:0}:undefined})}/> Crop margins</label>
        {value.crop&&<div className="kw-layout-numbers">{(['top','right','bottom','left'] as (keyof Margins)[]).map(side=><label key={side}>{side[0].toUpperCase()+side.slice(1)} (mm)<input type="number" min={0} max={1000} step={0.5} value={value.crop![side]} onChange={e=>onChange({...value,crop:{...value.crop!,[side]:Number(e.target.value)}})}/></label>)}</div>}
      </section>
      <section>
        <label className="kw-layout-toggle"><input type="checkbox" checked={!!value.fit} onChange={e=>onChange({...value,fit:e.target.checked?{paper:'a4',orientation:'portrait',marginMm:10}:undefined})}/> Fit to paper</label>
        {value.fit&&<>
          <label>Paper size<select aria-label="Paper size" value={value.fit.paper} onChange={e=>onChange({...value,fit:{...value.fit!,paper:e.target.value as Paper}})}><option value="a4">A4</option><option value="a3">A3</option><option value="a5">A5</option><option value="letter">US Letter</option><option value="legal">US Legal</option></select></label>
          <label>Orientation<select aria-label="Paper orientation" value={value.fit.orientation} onChange={e=>onChange({...value,fit:{...value.fit!,orientation:e.target.value as 'portrait'|'landscape'}})}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
          <label>Fit margin (mm)<input type="number" min={0} max={50} step={1} value={value.fit.marginMm} onChange={e=>onChange({...value,fit:{...value.fit!,marginMm:Number(e.target.value)}})}/></label>
        </>}
      </section>
      <section>
        <label className="kw-layout-toggle"><input type="checkbox" checked={!!value.watermark} onChange={e=>onChange({...value,watermark:e.target.checked?{text:'DRAFT',opacity:0.2,size:48}:undefined})}/> Text watermark</label>
        {value.watermark&&<>
          <label>Watermark text<input maxLength={100} value={value.watermark.text} onChange={e=>onChange({...value,watermark:{...value.watermark!,text:e.target.value}})}/></label>
          <label>Font size (pt)<input type="number" min={8} max={96} value={value.watermark.size} onChange={e=>onChange({...value,watermark:{...value.watermark!,size:Number(e.target.value)}})}/></label>
          <label>Opacity (%)<input type="number" min={5} max={100} value={Math.round(value.watermark.opacity*100)} onChange={e=>onChange({...value,watermark:{...value.watermark!,opacity:Number(e.target.value)/100}})}/></label>
        </>}
      </section>
      <section>
        <label>Header text<input maxLength={100} placeholder="Optional header" value={value.header??''} onChange={e=>onChange({...value,header:e.target.value||undefined})}/></label>
        <label className="kw-layout-toggle"><input type="checkbox" checked={!!value.pageNumbers} onChange={e=>onChange({...value,pageNumbers:e.target.checked?{start:1,total:true}:undefined})}/> Page numbers</label>
        {value.pageNumbers&&<>
          <label>Start number<input type="number" min={1} max={9999} value={value.pageNumbers.start} onChange={e=>onChange({...value,pageNumbers:{...value.pageNumbers!,start:Number(e.target.value)}})}/></label>
          <label className="kw-layout-toggle"><input type="checkbox" checked={value.pageNumbers.total} onChange={e=>onChange({...value,pageNumbers:{...value.pageNumbers!,total:e.target.checked}})}/> Include last page number</label>
        </>}
      </section>
    </div>
    <small>Layout copies support simple PDFs up to 100 output pages. Interactive forms, links, annotations and tagged or signed documents are blocked to avoid losing their features. Added text may overlap existing content; check the exported copy.</small>
    <button type="button" onClick={()=>onChange({})}>Reset page setup</button>
  </fieldset>;
}
