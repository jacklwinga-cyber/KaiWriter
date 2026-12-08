import { ReferencesPlugin } from './references/ReferencesPlugin';
import { NotesList, PageNumberEstimatePlugin } from './references/ReferencesExtras';
import { LineNumbersPlugin } from './plugins/LineNumbersPlugin';
import {FONT_CATALOG} from '../../lib/fonts';
import {boundaryDesign,boundaryThickness} from '../../lib/pageBoundary';
import {usePageGuides} from '../../lib/usePageGuides';
import {LiveCorrectionPlugin} from './plugins/LiveCorrectionPlugin';
import {AutoCorrectPlugin} from './plugins/AutoCorrectPlugin';
import {useTrackChangesOn} from './review/trackingState';
import {RevisionDisplayPlugin} from './plugins/RevisionDisplayPlugin';
import type {PageLayout} from '../../lib/pageLayout';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { ImagesPlugin } from './plugins/ImagesPlugin';
import { ParagraphFormatPlugin } from './plugins/ParagraphFormatPlugin';
import { TableCellResizerPlugin } from './plugins/TableCellResizerPlugin';
import { TableHandlesPlugin } from './plugins/TableHandlesPlugin';
import { EditorNoticePlugin } from './plugins/EditorNoticePlugin';
import { ListFormatPlugin } from './plugins/ListFormatPlugin';
import { TextToolsPlugin } from './plugins/TextToolsPlugin';

import styles from './Editor.module.css';

function Placeholder() {
  return <div className={styles.placeholder}>Start typing...</div>;
}

export function EditorCanvas({columns=1,design}:{columns?:number;design?:PageLayout}) {
  const tracking=useTrackChangesOn();
  const {guides}=usePageGuides();const frame=boundaryDesign(design?.printBoundary?design.boundaryDesign:guides.boundaryDesign);const frameWidth=boundaryThickness(design?.printBoundary?design.boundaryThickness:guides.boundaryThickness)*96/72;
  return (
    <div className={styles.editorContainer} style={{backgroundColor:design?.pageColor??'var(--bg-paper)',border:design?.pageBorder?`2px solid ${design.accentColor??"#164e63"}`:undefined}}>
      {design?.watermark&&<div aria-hidden="true" style={{position:"absolute",top:"45%",left:0,right:0,textAlign:"center",fontSize:56,opacity:.12,color:"#172b42",transform:"rotate(-35deg)",pointerEvents:"none",zIndex:1,overflowWrap:"anywhere"}}>{design.watermark}</div>}
      {(guides.pageBoundary||design?.printBoundary)&&<div aria-hidden="true" className={`kw-page-boundary kw-boundary-${frame.id} ${design?.printBoundary?'kw-print-boundary':''}`} style={{border:`${frameWidth}px ${frame.style} ${frame.color}`,color:frame.color,borderRadius:frame.id==='botanical'?18:0}}>{['artdeco','botanical','certificate'].includes(frame.id)&&<><i className="kw-boundary-inner"/><b className="kw-boundary-ornament">{frame.id==='botanical'?'❧':frame.id==='certificate'?'◆':'◇'}</b></>}</div>}
      {guides.ruler&&<div aria-label="Page ruler in centimetres" className="kw-page-ruler">{Array.from({length:22},(_,i)=><span key={i} style={{left:`${i*37.795}px`}}>{i}</span>)}</div>}
      {guides.grid&&<div aria-hidden="true" className="kw-page-grid"/>}
      <div className={styles.editorInner} style={{outline:guides.boundaries?'1px dashed #6d8196':undefined,outlineOffset:'-1px'}}>
        <RichTextPlugin
          contentEditable={<ContentEditable spellCheck={true} autoCorrect="off" autoCapitalize="off" aria-label="Document content" className={styles.editorInput} {...(design?.hyphenation?{lang:'en','data-kw-hyphenate':''}:{})} style={{fontFamily:FONT_CATALOG.find(f=>f.label===design?.designFont)?.value??design?.designFont,columnCount:Math.min(3,Math.max(1,columns)),columnGap:"36px"}} />}
          placeholder={<Placeholder />}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin /><AutoCorrectPlugin /><LiveCorrectionPlugin />
        <AutoFocusPlugin />
        <ListPlugin />
        <CheckListPlugin />
        <LinkPlugin validateUrl={url=>/^(https?:|mailto:|tel:|#)/i.test(url)} attributes={{rel:"noopener noreferrer"}} />
        <TablePlugin />
        <ImagesPlugin />
        <ParagraphFormatPlugin /><RevisionDisplayPlugin/>
        <TableCellResizerPlugin />
        <TableHandlesPlugin />
        <EditorNoticePlugin />
        <ListFormatPlugin trackChanges={tracking} />
        <TextToolsPlugin trackChanges={tracking} />
        <LineNumbersPlugin mode={design?.lineNumbers} />
        <ReferencesPlugin />
        <PageNumberEstimatePlugin />
        <NotesList />
      </div>
    </div>
  );
}
