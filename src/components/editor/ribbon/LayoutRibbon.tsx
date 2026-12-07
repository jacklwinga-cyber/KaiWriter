import {PageViewControls} from '../PageViewControls';
import {FileText, MoveHorizontal} from 'lucide-react';
import './layoutRibbon.css';
import {RibbonIconButton} from './RibbonIconButton';
import {getParagraphStyle,setParagraphFormat,paragraphTarget} from '../../../lib/paragraphStyleState';
import {useEffect,useRef,useState} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {$getSelection,$isRangeSelection,$isElementNode,$setSelection,type RangeSelection} from 'lexical';
import {parseParagraphStyle,DEFAULT_PARAGRAPH_FORMAT,type ParagraphFormat} from '../../../lib/paragraphFormat';
import type {PageLayout} from '../../../lib/pageLayout';
import styles from '../../layout/MainLayout.module.css';
interface Props {pageSize:string;setPageSize:(s:string)=>void;orientation:string;setOrientation:(s:string)=>void;margins:string;setMargins:(s:string)=>void;onOpenBranding?:()=>void;layoutOptions?:PageLayout;onLayoutOptionsChange?:(layout:PageLayout)=>void;}
export function LayoutRibbon({pageSize,setPageSize,orientation,setOrientation,margins,setMargins,onOpenBranding,layoutOptions,onLayoutOptionsChange}:Props) {
 const [editor]=useLexicalComposerContext();const [editable,setEditable]=useState(editor.isEditable());const [format,setFormat]=useState(DEFAULT_PARAGRAPH_FORMAT);const selection=useRef<RangeSelection|null>(null);
 useEffect(()=>editor.registerEditableListener(setEditable),[editor]);
 useEffect(()=>editor.registerUpdateListener(({editorState})=>editorState.read(()=>{const current=$getSelection();if($isRangeSelection(current)){selection.current=current.clone();const el=paragraphTarget(current.anchor.getNode());if(el&&$isElementNode(el))setFormat(parseParagraphStyle(getParagraphStyle(el)));}})),[editor]);
 const apply=(key:keyof ParagraphFormat,value:number)=>{if(!Number.isFinite(value))return;editor.update(()=>{if(!editor.isEditable())return;let current=$getSelection();if(!$isRangeSelection(current)&&selection.current){$setSelection(selection.current.clone());current=$getSelection();}if(!$isRangeSelection(current))return;const seen=new Set<string>();for(const node of current.getNodes()){const el=paragraphTarget(node);if(el&&$isElementNode(el)&&!seen.has(el.getKey())){seen.add(el.getKey());setParagraphFormat(el,{[key]:Math.max(0,Math.min(360,value))});}}},{discrete:true});setFormat(p=>({...p,[key]:value}));};
 return <fieldset disabled={!editable} className={`${styles.ribbonToolbar} kw-layout-ribbon`} style={{border:0,margin:0}}>
 <div className="kw-layout-section"><div className="kw-layout-caption"><FileText size={17}/> Page setup</div><div className="kw-layout-controls">
 <label>Paper size<select aria-label="Page size" className={styles.toolbarSelect} value={pageSize} onChange={e=>setPageSize(e.target.value)}><option>A4</option><option value="Letter">Letter (8.5 × 11)</option></select></label>
 <label>Orientation<select aria-label="Orientation" className={styles.toolbarSelect} value={orientation} onChange={e=>setOrientation(e.target.value)}><option>Portrait</option><option>Landscape</option></select></label>
 <label>Margins<select aria-label="Margins" className={styles.toolbarSelect} value={margins} onChange={e=>setMargins(e.target.value)}><option>Normal</option><option>Narrow</option><option>Wide</option></select></label>
 {layoutOptions&&<label>Columns<select aria-label="Columns" className={styles.toolbarSelect} value={layoutOptions.columns??1} onChange={e=>onLayoutOptionsChange?.({...layoutOptions,columns:Number(e.target.value)})}><option value="1">One</option><option value="2">Two</option><option value="3">Three</option></select></label>}
 </div></div>
 <div className="kw-layout-section"><div className="kw-layout-caption"><MoveHorizontal size={17}/> Paragraph indents & spacing</div><div className="kw-layout-controls">{([['indentLeft','Left indent'],['indentRight','Right indent'],['spaceBefore','Space before'],['spaceAfter','Space after']] as const).map(([key,label])=><label key={key} style={{display:'flex',flexDirection:'column',gap:4,fontSize:12}}>{label}<input title={`${label} in points; applies to the selected paragraph`} aria-label={label} type="number" min="0" max="360" step="1" value={Math.round(format[key]*.75*10)/10} onChange={e=>apply(key,Number(e.target.value)/.75)} style={{width:76}}/><span className="kw-layout-unit">pt</span></label>)}</div><small>Indent moves text inward · Before/after adds space between paragraphs</small></div>
 <div className="kw-margin-preview" aria-label={`${margins} margins preview`} title="Preview of the selected margin preset"><div style={{inset:margins==='Narrow'?'7%':margins==='Wide'?'22%':'14%'}}>Text area</div><span>{margins} margins</span></div><PageViewControls layout={layoutOptions} onChange={onLayoutOptionsChange}/>
 <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onOpenBranding}>Document branding</RibbonIconButton>
 </fieldset>;
}
