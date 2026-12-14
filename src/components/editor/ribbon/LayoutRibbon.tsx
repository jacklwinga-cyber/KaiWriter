import {ArrowDownToLine, ArrowUpToLine, Columns2, ListIndentDecrease, ListIndentIncrease, ListOrdered, RectangleHorizontal, RectangleVertical, Scaling, SeparatorHorizontal, WholeWord, X} from 'lucide-react';
import './layoutRibbon.css';
import {RibbonIconButton} from './RibbonIconButton';
import {ArrangeGroup} from './ArrangeGroup';
import {Dropdown} from './RibbonDropdown';
import {getParagraphStyle,setParagraphFormat,paragraphTarget} from '../../../lib/paragraphStyleState';
import {useEffect,useRef,useState} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {$createLineBreakNode,$createParagraphNode,$getSelection,$insertNodes,$isRangeSelection,$isElementNode,$setSelection,type RangeSelection} from 'lexical';
import {parseParagraphStyle,DEFAULT_PARAGRAPH_FORMAT,type ParagraphFormat} from '../../../lib/paragraphFormat';
import {MARGIN_PRESETS,PAGE_SIZES,pageMargins,type PageLayout,type PageMargins,type LineNumbering} from '../../../lib/pageLayout';
import {$createPageBreakNode} from '../nodes/PageBreakNode';
import {$insertSectionBreak,openSectionSettings} from '../sections/sectionEvents';
import {showEditorNotice} from '../editorNotice';
import styles from '../../layout/MainLayout.module.css';

interface Props {pageSize:string;setPageSize:(s:string)=>void;orientation:string;setOrientation:(s:string)=>void;margins:string;setMargins:(s:string)=>void;onOpenBranding?:()=>void;layoutOptions?:PageLayout;onLayoutOptionsChange?:(layout:PageLayout)=>void;}

const menuItem:React.CSSProperties={display:'flex',alignItems:'center',gap:10,width:'100%',textAlign:'left',padding:'6px 8px',border:'none',borderRadius:4,background:'transparent',color:'inherit',cursor:'pointer',fontSize:13};
const hint:React.CSSProperties={display:'block',fontSize:11,color:'var(--text-secondary)'};
const picked=(on:boolean):React.CSSProperties=>({...menuItem,background:on?'var(--bg-hover)':'transparent',fontWeight:on?600:400});
const cm=(twips:number)=>Math.round(twips/1440*2.54*100)/100;

/** A tiny page with its text area, as in Word's Margins gallery. */
function MarginIcon({m}:{m:PageMargins}){
 const w=28,h=36,s=w/12240;
 return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{flexShrink:0}}><rect x=".5" y=".5" width={w-1} height={h-1} fill="var(--bg-paper,#fff)" stroke="currentColor" strokeOpacity=".5"/><rect x={m.left*s} y={m.top*s} width={w-(m.left+m.right)*s} height={h-(m.top+m.bottom)*s} fill="var(--accent-primary)" fillOpacity=".25" stroke="var(--accent-primary)" strokeDasharray="2 1"/></svg>;
}

/** Layout ▸ Margins ▸ Custom Margins…: each side in centimetres. */
function CustomMarginsDialog({initial,onApply,onClose}:{initial:PageMargins;onApply:(m:PageMargins)=>void;onClose:()=>void}){
 const [values,setValues]=useState<Record<keyof PageMargins,string>>(()=>({top:String(cm(initial.top)),right:String(cm(initial.right)),bottom:String(cm(initial.bottom)),left:String(cm(initial.left))}));
 const [error,setError]=useState('');
 const apply=()=>{const twips=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Math.round(Number(v)/2.54*1440)])) as unknown as PageMargins;
  if(Object.values(twips).some(v=>!Number.isFinite(v)||v<0||v>5760)){setError('Each margin must be from 0 to 10.16 cm.');return;}onApply(twips);onClose();};
 const field:React.CSSProperties={padding:'6px 8px',borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-primary)',color:'var(--text-primary)',fontSize:13,width:90};
 return <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.45)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center'}} onMouseDown={onClose}>
  <div role="dialog" aria-modal="true" aria-label="Custom margins" onMouseDown={e=>e.stopPropagation()}
   style={{width:'min(340px,calc(100vw - 32px))',background:'var(--bg-surface)',color:'var(--text-primary)',borderRadius:10,padding:20,boxShadow:'0 10px 40px rgba(0,0,0,.3)',fontSize:13}}>
  <form onKeyDown={e=>{if(e.key==='Escape')onClose();if(e.key==='Enter'){e.preventDefault();apply();}}} onSubmit={e=>e.preventDefault()} style={{display:'flex',flexDirection:'column',gap:12}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2 style={{margin:0,fontSize:16}}>Custom margins</h2><button type="button" onClick={onClose} aria-label="Close" style={{background:'none',border:'none',cursor:'pointer',color:'inherit'}}><X size={18}/></button></div>
   <div style={{display:'grid',gridTemplateColumns:'auto auto auto',gap:8,alignItems:'center',justifyContent:'start'}}>
    {(['top','bottom','left','right'] as const).map((side,i)=><label key={side} style={{display:'contents'}}><span style={{textTransform:'capitalize'}}>{side}</span><input autoFocus={i===0} type="number" step={0.1} min={0} value={values[side]} style={field} onChange={e=>{setValues(v=>({...v,[side]:e.target.value}));setError('');}}/><span>cm</span></label>)}
   </div>
   {error&&<p role="alert" style={{margin:0,color:'var(--accent-error,#dc2626)'}}>{error}</p>}
   <div style={{display:'flex',justifyContent:'flex-end',gap:8}}><button type="button" onClick={onClose} style={{...field,width:'auto',cursor:'pointer'}}>Cancel</button><button type="button" onClick={apply} style={{...field,width:'auto',cursor:'pointer',background:'var(--accent-primary)',color:'#fff',border:'none'}}>OK</button></div>
  </form></div>
 </div>;
}

export function LayoutRibbon({pageSize,setPageSize,orientation,setOrientation,margins,setMargins,onOpenBranding,layoutOptions,onLayoutOptionsChange}:Props) {
 const [editor]=useLexicalComposerContext();const [editable,setEditable]=useState(editor.isEditable());const [format,setFormat]=useState(DEFAULT_PARAGRAPH_FORMAT);const selection=useRef<RangeSelection|null>(null);
 const [customOpen,setCustomOpen]=useState(false);
 useEffect(()=>editor.registerEditableListener(setEditable),[editor]);
 useEffect(()=>editor.registerUpdateListener(({editorState})=>editorState.read(()=>{const current=$getSelection();if($isRangeSelection(current)){selection.current=current.clone();const el=paragraphTarget(current.anchor.getNode());if(el&&$isElementNode(el))setFormat(parseParagraphStyle(getParagraphStyle(el)));}})),[editor]);
 /** Run an edit at the last cursor position (the ribbon click may have taken focus). */
 const atCursor=(fn:(sel:RangeSelection)=>void)=>editor.update(()=>{if(!editor.isEditable())return;let current=$getSelection();if(!$isRangeSelection(current)&&selection.current){$setSelection(selection.current.clone());current=$getSelection();}if($isRangeSelection(current))fn(current);},{discrete:true});
 const apply=(key:keyof ParagraphFormat,value:number|boolean)=>{if(typeof value==='number'&&!Number.isFinite(value))return;atCursor(current=>{const seen=new Set<string>();for(const node of current.getNodes()){const el=paragraphTarget(node);if(el&&$isElementNode(el)&&!seen.has(el.getKey())){seen.add(el.getKey());setParagraphFormat(el,{[key]:typeof value==='number'?Math.max(0,Math.min(360,value)):value});}}});setFormat(p=>({...p,[key]:value}));};
 const setOption=(patch:Partial<PageLayout>)=>{if(layoutOptions)onLayoutOptionsChange?.({...layoutOptions,...patch});};
 const columns=layoutOptions?.columns??1;
 const current=pageMargins({margins,customMargins:layoutOptions?.customMargins});
 return <fieldset disabled={!editable} className={`${styles.ribbonToolbar} kw-layout-ribbon`} style={{border:0,margin:0}}>
 <div className="kw-lr-group" role="group" aria-label="Page Setup">
  <Dropdown label="Margins" icon={<MarginIcon m={current}/>} title="Margins: the blank space around the text">{close=><div role="menu" aria-label="Margins">
   {Object.entries(MARGIN_PRESETS).map(([name,p])=><button key={name} type="button" role="menuitemradio" aria-checked={margins===name} style={picked(margins===name)} onClick={()=>{setMargins(name);close();}}><MarginIcon m={p.margins}/><span><strong>{name}</strong><span style={hint}>{p.hint}</span></span></button>)}
   {margins==='Custom'&&<div style={{...picked(true),cursor:'default'}}><MarginIcon m={current}/><span><strong>Custom</strong><span style={hint}>Top {cm(current.top)} · bottom {cm(current.bottom)} · left {cm(current.left)} · right {cm(current.right)} cm</span></span></div>}
   <button type="button" role="menuitem" style={{...menuItem,borderTop:'1px solid var(--border-color)',marginTop:4}} onClick={()=>{close();setCustomOpen(true);}}>Custom Margins…</button>
  </div>}</Dropdown>
  <Dropdown label="Orientation" icon={orientation==='Landscape'?<RectangleHorizontal size={24}/>:<RectangleVertical size={24}/>} title="Turn the page: portrait (tall) or landscape (wide)">{close=><div role="menu" aria-label="Orientation">
   {([['Portrait',<RectangleVertical key="p" size={20}/>],['Landscape',<RectangleHorizontal key="l" size={20}/>]] as const).map(([name,icon])=><button key={name} type="button" role="menuitemradio" aria-checked={orientation===name} style={picked(orientation===name)} onClick={()=>{setOrientation(name);close();}}>{icon}{name}</button>)}
  </div>}</Dropdown>
  <Dropdown label="Size" icon={<Scaling size={24}/>} title="Paper size">{close=><div role="menu" aria-label="Size">
   {Object.entries(PAGE_SIZES).map(([name,p])=><button key={name} type="button" role="menuitemradio" aria-checked={pageSize===name} style={picked(pageSize===name)} onClick={()=>{setPageSize(name);close();}}><span><strong>{name}</strong><span style={hint}>{p.hint}</span></span></button>)}
  </div>}</Dropdown>
  {layoutOptions&&<Dropdown label="Columns" icon={<Columns2 size={24}/>} title="Split the text into columns">{close=><div role="menu" aria-label="Columns">
   {([[1,'One'],[2,'Two'],[3,'Three']] as const).map(([n,name])=><button key={n} type="button" role="menuitemradio" aria-checked={columns===n} style={picked(columns===n)} onClick={()=>{setOption({columns:n});close();}}><svg width="24" height="28" viewBox="0 0 24 28" aria-hidden="true"><rect x=".5" y=".5" width="23" height="27" fill="none" stroke="currentColor" strokeOpacity=".5"/>{Array.from({length:n},(_,i)=><rect key={i} x={3+i*(18/n)+(i?1:0)} y="4" width={18/n-(n>1?1:0)} height="20" fill="var(--accent-primary)" fillOpacity=".35"/>)}</svg>{name}</button>)}
  </div>}</Dropdown>}
  <Dropdown label="Breaks" icon={<SeparatorHorizontal size={24} aria-hidden/>} title="Start a new page or column, or a new line in the same paragraph">{close=><div role="menu" aria-label="Breaks">
   <div style={{fontSize:11,fontWeight:600,color:'var(--text-secondary)',padding:'4px 8px 2px'}}>Page Breaks</div>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{atCursor(()=>$insertNodes([$createPageBreakNode(),$createParagraphNode()]));close();editor.focus();}}><span><strong>Page</strong><span style={hint}>Text after the cursor starts on the next page</span></span></button>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{apply('columnBreak',!format.columnBreak);if(!format.columnBreak&&columns<2)showEditorNotice('Column break added. It takes effect when the page has two or more columns (Layout ▸ Columns).');close();editor.focus();}}><span><strong>{format.columnBreak?'Remove column break':'Column'}</strong><span style={hint}>This paragraph starts at the top of the next column</span></span></button>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{atCursor(()=>$insertNodes([$createLineBreakNode()]));close();editor.focus();}}><span><strong>Text wrapping</strong><span style={hint}>A new line in the same paragraph (Shift+Enter)</span></span></button>
   <div style={{fontSize:11,fontWeight:600,color:'var(--text-secondary)',padding:'6px 8px 2px',borderTop:'1px solid var(--border-color)',marginTop:4}}>Section Breaks</div>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{atCursor(()=>$insertSectionBreak('nextPage'));close();editor.focus();}}><span><strong>Next Page</strong><span style={hint}>A new section, starting on the next page</span></span></button>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{atCursor(()=>$insertSectionBreak('continuous'));close();editor.focus();}}><span><strong>Continuous</strong><span style={hint}>A new section, starting on the same page</span></span></button>
   <button type="button" role="menuitem" style={menuItem} onClick={()=>{close();openSectionSettings();}}><span><strong>Section Settings…</strong><span style={hint}>Orientation, columns, header, footer and page numbers of this section</span></span></button>
  </div>}</Dropdown>
  <div className="kw-lr-stack">
   {layoutOptions&&<Dropdown small label="Line Numbers" icon={<ListOrdered size={14} aria-hidden/>} active={Boolean(layoutOptions.lineNumbers)} title="Number the lines in the left margin">{close=><div role="menu" aria-label="Line Numbers">
    {([[undefined,'None'],['continuous','Continuous'],['page','Restart each page']] as [LineNumbering|undefined,string][]).map(([v,name])=><button key={name} type="button" role="menuitemradio" aria-checked={layoutOptions.lineNumbers===v} style={picked(layoutOptions.lineNumbers===v)} onClick={()=>{setOption({lineNumbers:v});close();}}>{name}</button>)}
   </div>}</Dropdown>}
   {layoutOptions&&<Dropdown small label="Hyphenation" icon={<WholeWord size={14} aria-hidden/>} active={Boolean(layoutOptions.hyphenation)} title="Break long words at the end of lines">{close=><div role="menu" aria-label="Hyphenation">
    {([[false,'None'],[true,'Automatic']] as const).map(([v,name])=><button key={name} type="button" role="menuitemradio" aria-checked={Boolean(layoutOptions.hyphenation)===v} style={picked(Boolean(layoutOptions.hyphenation)===v)} onClick={()=>{setOption({hyphenation:v||undefined});close();}}>{name}</button>)}
   </div>}</Dropdown>}
  </div>
 </div>
 <div className="kw-lr-group kw-lr-paragraph" role="group" aria-label="Paragraph">
  <div className="kw-lr-head">Indent</div><div className="kw-lr-head">Spacing</div>
  {([['indentLeft','Left','Left indent',<ListIndentIncrease key="l" size={16} aria-hidden/>],['spaceBefore','Before','Space before',<ArrowUpToLine key="b" size={16} aria-hidden/>],['indentRight','Right','Right indent',<ListIndentDecrease key="r" size={16} aria-hidden/>],['spaceAfter','After','Space after',<ArrowDownToLine key="a" size={16} aria-hidden/>]] as const).map(([key,short,label,glyph])=>{
   const inCm=key.startsWith('indent');
   const shown=inCm?Math.round(format[key]*2.54/96*100)/100:Math.round(format[key]*.75*100)/100;
   return <label key={key} className="kw-lr-field" title={`${label} in ${inCm?'centimetres':'points'}; applies to the selected paragraph`}>
    <span className="kw-lr-icon">{glyph}</span><span className="kw-lr-name">{short}:</span>
    <span className="kw-lr-spin"><input aria-label={label} type="number" min="0" max={inCm?9.5:270} step={inCm?0.1:6} value={shown} onChange={e=>{const v=Number(e.target.value);apply(key,inCm?v*96/2.54:v/.75);}}/><span className="kw-lr-unit">{inCm?'cm':'pt'}</span></span>
   </label>;})}
 </div>
 <div className="kw-lr-group" role="group" aria-label="Arrange"><ArrangeGroup disabled={!editable}/></div>
 <div className="kw-lr-group" role="group" aria-label="Branding" style={{borderRight:'none'}}><RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onOpenBranding}>Document branding</RibbonIconButton></div>
 {customOpen&&<CustomMarginsDialog initial={current} onClose={()=>setCustomOpen(false)} onApply={m=>{setOption({customMargins:m});setMargins('Custom');}}/>}
 </fieldset>;
}
