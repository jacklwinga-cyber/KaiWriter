import {EquationMenu} from '../equations/EquationMenu';
import {OPEN_LINK_DIALOG_COMMAND} from '../links/linkCommands';
import { openHeaderFooter } from '../headerFooter/headerFooterEvents';
import {SymbolPicker} from '../../ui/SymbolPicker';
import {createPortal} from 'react-dom';
import {RibbonIconButton} from './RibbonIconButton';
import {useReaderDialogFocus} from '../../reader/useReaderDialogFocus';
import {$insertNodes,$createParagraphNode,$createTextNode,$getSelection,$setSelection,$isRangeSelection,$getRoot,type BaseSelection} from 'lexical';
import {$createLinkNode,TOGGLE_LINK_COMMAND} from '@lexical/link';
import {$createPageBreakNode} from '../nodes/PageBreakNode';
import {useEffect,useRef,useState} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {InsertTableMenu} from './InsertTableMenu';
import {lazy,Suspense} from 'react';
import {Hash,PanelBottom,PanelTop,Smile} from 'lucide-react';
const teal={color:'var(--accent-primary)'};
import {ChartMenu,ShapesMenu,SmartArtMenu,TextBoxMenu,WordArtMenu} from '../insert/DrawingMenus';
import {CoverPageMenu,DropCapMenu,ScreenshotButton,SmallButton} from '../insert/InsertExtras';
import {DateTimeDialog} from '../insert/DateTimeDialog';
const IconsDialog=lazy(()=>import('../insert/IconsDialog').then(m=>({default:m.IconsDialog})));
import styles from '../../layout/MainLayout.module.css';
import {INSERT_IMAGE_COMMAND} from '../editorCommands';
import {addPictures,openCamera} from '../insert/insertPictureFiles';
import {PICTURE_ACCEPT} from '../../../lib/imageImport';
import {SignatureModal} from '../../ui/Modals';
import type {PageLayout} from '../../../lib/pageLayout';
import '../../ui/WorkspaceTools.css';
interface Props {onComments?:()=>void;layoutOptions?:PageLayout;onLayoutOptionsChange?:(s:PageLayout)=>void;}
export function InsertRibbon({onComments,layoutOptions,onLayoutOptionsChange}:Props) {
 const [editor]=useLexicalComposerContext();const [signature,setSignature]=useState(false);const [error,setError]=useState('');
 const [dialog,setDialog]=useState<null|'link'|'symbol'|'equation'|'header'|'footer'>(null);const [extra,setExtra]=useState<null|'icons'|'date'>(null);const [value,setValue]=useState('');const [label,setLabel]=useState('');
 const insertDialogRef=useReaderDialogFocus(()=>setDialog(null),!!dialog&&dialog!=='symbol');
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
 return <div className={`${styles.ribbonToolbar} ${styles.denseRibbon}`} style={{flexWrap:'nowrap',height:'auto',minHeight:60,overflow:'visible'}}>
 <input ref={input} type="file" hidden multiple accept={PICTURE_ACCEPT} onChange={e=>{const files=[...(e.target.files??[])];e.target.value='';if(files.length)addPictures(editor,files);}}/>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Pages"><CoverPageMenu/>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>update(()=>$insertNodes([$createPageBreakNode(),$createParagraphNode(),$createPageBreakNode(),$createParagraphNode()]))}>{'Blank page'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={pageBreak}>{'Page break'}</RibbonIconButton>}</div>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Tables and pictures">{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>input.current?.click()}>{'Picture'}</RibbonIconButton>}<RibbonIconButton type="button" title="Take Photo: use this device's camera, or your iPhone as a camera on a Mac" aria-label="Take Photo" disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>openCamera('photo')}>Take Photo</RibbonIconButton><RibbonIconButton type="button" title="Scan Document: photograph a page and clean it up like a scanner" aria-label="Scan Document" disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>openCamera('scan')}>Scan Document</RibbonIconButton><InsertTableMenu/></div>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Illustrations"><ShapesMenu/><button type="button" className={styles.largeToolBtn} disabled={!editable} onClick={()=>setExtra('icons')} title="Insert an icon" style={{border:'none',background:'transparent',color:'inherit'}}><Smile size={24} style={{color:'var(--accent-primary)'}}/><span>Icons</span></button><div className={styles.ribbonColumn} style={{alignItems:'flex-start'}}><SmartArtMenu small/><ChartMenu small/><ScreenshotButton/></div></div>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Text"><TextBoxMenu/><div className={styles.ribbonColumn} style={{alignItems:'flex-start'}}><WordArtMenu small/><DropCapMenu/></div>{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>setSignature(true)}>{'Signature'}</RibbonIconButton>}</div>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Links and symbols">{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND,undefined)}>{'Link'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>onComments?.()}>{'Comment'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>setExtra('date')}>{'Date and time'}</RibbonIconButton>}{<RibbonIconButton type="button" className={styles.largeToolBtn} disabled={!editable} onMouseDown={e=>e.preventDefault()} onClick={()=>open('symbol')}>{'Symbol'}</RibbonIconButton>}<EquationMenu disabled={!editable}/></div>
 <div className={styles.compactRibbonGroup} role="group" aria-label="Header and footer" style={{borderRight:'none'}}><div className={styles.ribbonColumn} style={{alignItems:'flex-start'}}><SmallButton icon={<PanelTop size={14} style={teal} aria-hidden/>} label="Header" title="Edit the header" onClick={()=>openHeaderFooter('header')}/><SmallButton icon={<PanelBottom size={14} style={teal} aria-hidden/>} label="Footer" title="Edit the footer" onClick={()=>openHeaderFooter('footer')}/><SmallButton icon={<Hash size={14} style={teal} aria-hidden/>} label={layoutOptions?.showPageNumbers?'Remove page numbers':'Page numbers'} title="Show or hide page numbers" onClick={()=>{if(layoutOptions)onLayoutOptionsChange?.({...layoutOptions,showPageNumbers:!layoutOptions.showPageNumbers});}}/></div></div>
 {extra==='icons'&&<Suspense fallback={null}><IconsDialog onClose={()=>setExtra(null)}/></Suspense>}
 {extra==='date'&&<DateTimeDialog onClose={()=>setExtra(null)} onInsert={text}/>}
 {error&&<p role="alert">{error}</p>}
 {dialog==='symbol'&&<SymbolPicker onClose={()=>setDialog(null)} onInsert={symbol=>{text(symbol);setDialog(null);}}/>}
 {dialog&&dialog!=='symbol'&&createPortal(<div ref={insertDialogRef} className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="insert-dialog-title"><header><h2 id="insert-dialog-title">Insert {dialog}</h2><button onClick={()=>setDialog(null)} aria-label="Close insertion">×</button></header>{dialog==='link'&&<label className="kw-field">Display text<input value={label} onChange={e=>setLabel(e.target.value)}/></label>}<label className="kw-field">{dialog==='link'?'Link address':'Text'}<input autoFocus value={value} maxLength={2000} onChange={e=>setValue(e.target.value)} /></label>{dialog==='equation'&&<p>Inserts editable plain equation text, for example E = mc² or x = (−b ± √(b²−4ac)) / 2a.</p>}{error&&<p role="alert">{error}</p>}<button className="kw-primary" onClick={apply}>Apply</button></section></div>,document.body)}
 <SignatureModal isOpen={signature} onClose={()=>setSignature(false)} onInsert={(dataUrl,dimensions)=>update(()=>{editor.dispatchCommand(INSERT_IMAGE_COMMAND,{src:dataUrl,altText:'Signature',width:dimensions?.width??180,height:dimensions?.height??64});},false)}/>
 </div>;
}
