import {SymbolPicker} from '../../ui/SymbolPicker';
import {createPortal} from 'react-dom';
import {RibbonIconButton} from './RibbonIconButton';
import {$insertNodes,$createParagraphNode,$createTextNode,$getSelection,$setSelection,$isRangeSelection,$getRoot,type BaseSelection} from 'lexical';
import {$createHeadingNode} from '@lexical/rich-text';
import {$createLinkNode,TOGGLE_LINK_COMMAND} from '@lexical/link';
import {$createPageBreakNode} from '../nodes/PageBreakNode';
import {useEffect,useRef,useState} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {INSERT_TABLE_COMMAND} from '@lexical/table';
import {TablePickerPopover} from './TablePickerPopover';
import styles from '../../layout/MainLayout.module.css';
import {INSERT_IMAGE_COMMAND} from '../editorCommands';
import {SignatureModal} from '../../ui/Modals';
import type {PageLayout} from '../../../lib/pageLayout';
import '../../ui/WorkspaceTools.css';
interface Props {onComments?:()=>void;layoutOptions?:PageLayout;onLayoutOptionsChange?:(s:PageLayout)=>void;}
export function InsertRibbon({onComments,layoutOptions,onLayoutOptionsChange}:Props) {
 const [editor]=useLexicalComposerContext();const [signature,setSignature]=useState(false);const [error,setError]=useState('');const [table,setTable]=useState(false);
 const [dialog,setDialog]=useState<null|'link'|'symbol'|'equation'|'header'|'footer'>(null);const [value,setValue]=useState('');const [label,setLabel]=useState('');
 const [editable,setEditable]=useState(editor.isEditable());const selection=useRef<BaseSelection|null>(null);const input=useRef<HTMLInputElement>(null);
 useEffect(()=>editor.registerEditableListener(setEditable),[editor]);
 useEffect(()=>editor.registerUpdateListener(({editorState})=>editorState.read(()=>{const current=$getSelection();if(current)selection.current=current.clone();})),[editor]);
 const update=(action:()=>void,focus=true)=>{if(!editor.isEditable()){setError('Enable editing first.');return;}try{editor.update(()=>{if(selection.current)$setSelection(selection.current.clone());action();},{discrete:true});if(focus)editor.focus();}catch(e){setError(e instanceof Error?e.message:'Could not insert. Place the cursor in the document and try again.');}};
 const text=(content:string)=>update(()=>{const current=$getSelection();if($isRangeSelection(current))current.insertText(content);else $getRoot().append($createParagraphNode().append($createTextNode(content)));});
 const pageBreak=()=>update(()=>$insertNodes([$createPageBreakNode(),$createParagraphNode()]));
 const open=(kind:NonNullable<typeof dialog>)=>{setValue(kind==='header'?layoutOptions?.headerText??'':kind==='footer'?layoutOptions?.footerText??'':'');setLabel('');setError('');setDialog(kind);};
 const apply=()=>{
  if(dialog==='header'||dialog==='footer'){if(layoutOptions)onLayoutOptionsChange?.({...layoutOptions,[dialog==='header'?'headerText':'footerText']:value});}
  else if(dialog==='link'){
   if(!/^(https?:|mailto:|tel:|#)/i.test(value)){setError('Use an https://, http://, mailto: or tel: link.');return;}
   update(()=>{const current=$getSelection();if($isRangeSelection(current)&&!current.isCollapsed())editor.dispatchCommand(TOGGLE_LINK_COMMAND,value);else $insertNodes([$createLinkNode(value,{rel:'noopener noreferrer'}).append($createTextNode(label||value))]);});
  }else text(value);
  setDialog(null);
 };
 return <div className={styles.ribbonToolbar} style={{flexWrap:'wrap',height:'auto',minHeight:60,overflow:table?'visible':'auto'}}>
 <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!/^image\/(png|jpeg|gif|webp)$/i.test(file.type)||file.size>10*1024*1024){setError('Choose a PNG, JPEG, GIF or WebP image smaller than 10 MB.');return;}const reader=new FileReader();reader.onerror=()=>setError('Could not read the image.');reader.onload=()=>{if(typeof reader.result==='string')update(()=>{editor.dispatchCommand(INSERT_IMAGE_COMMAND,{src:reader.result as string,altText:file.name});});};reader.readAsDataURL(file);}}/>
 <div className={styles.compactRibbonGroup}>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>update(()=>{$getRoot().splice(0,0,[$createHeadingNode('h1').append($createTextNode('Document title')),$createParagraphNode().append($createTextNode('Prepared by · '+new Date().toLocaleDateString())),$createPageBreakNode()]);})}>{'Cover page'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>update(()=>$insertNodes([$createPageBreakNode(),$createParagraphNode(),$createPageBreakNode(),$createParagraphNode()]))}>{'Blank page'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={pageBreak}>{'Page break'}</RibbonIconButton>}</div>
 <div className={styles.compactRibbonGroup}>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>input.current?.click()}>{'Picture'}</RibbonIconButton>}<div style={{position:'relative'}}>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>setTable(v=>!v)}>{'Table'}</RibbonIconButton>}{table&&<TablePickerPopover onInsert={(rows,columns)=>{update(()=>{editor.dispatchCommand(INSERT_TABLE_COMMAND,{rows:String(rows),columns:String(columns),includeHeaders:true});});setTable(false);}} onClose={()=>setTable(false)}/>}</div>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>setSignature(true)}>{'Signature'}</RibbonIconButton>}</div>
 <div className={styles.compactRibbonGroup}>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('link')}>{'Link'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>onComments?.()}>{'Comment'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>text(new Date().toLocaleString())}>{'Date and time'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('symbol')}>{'Symbol'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('equation')}>{'Equation text'}</RibbonIconButton>}</div>
 <div className={styles.compactRibbonGroup}>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('header')}>{'Header'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('footer')}>{'Footer'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>{if(layoutOptions)onLayoutOptionsChange?.({...layoutOptions,showPageNumbers:!layoutOptions.showPageNumbers});}}>{layoutOptions?.showPageNumbers?'Remove page numbers':'Page numbers'}</RibbonIconButton>}</div>
 {error&&<p role="alert">{error}</p>}
 {dialog==='symbol'&&<SymbolPicker onClose={()=>setDialog(null)} onInsert={symbol=>{text(symbol);setDialog(null);}}/>}
 {dialog&&dialog!=='symbol'&&createPortal(<div className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="insert-dialog-title"><header><h2 id="insert-dialog-title">Insert {dialog}</h2><button onClick={()=>setDialog(null)} aria-label="Close insertion">×</button></header>{dialog==='link'&&<label className="kw-field">Display text<input value={label} onChange={e=>setLabel(e.target.value)}/></label>}<label className="kw-field">{dialog==='link'?'Link address':'Text'}<input autoFocus value={value} maxLength={2000} onChange={e=>setValue(e.target.value)} /></label>{dialog==='equation'&&<p>Inserts editable plain equation text, for example E = mc² or x = (−b ± √(b²−4ac)) / 2a.</p>}{error&&<p role="alert">{error}</p>}<button className="kw-primary" onClick={apply}>Apply</button></section></div>,document.body)}
 <SignatureModal isOpen={signature} onClose={()=>setSignature(false)} onInsert={(dataUrl,dimensions)=>update(()=>{editor.dispatchCommand(INSERT_IMAGE_COMMAND,{src:dataUrl,altText:'Signature',width:dimensions?.width??180,height:dimensions?.height??64});},false)}/>
 </div>;
}
