import { LinksPlugin } from './plugins/LinksPlugin';
import { TableSpacingPlugin } from './plugins/TableSpacingPlugin';
import { WordCountPlugin } from './review/WordCountPlugin';
import { ContextMenuPlugin } from './plugins/ContextMenuPlugin';
import { MiniToolbarPlugin } from './plugins/MiniToolbarPlugin';
import { normalizeLinkUrl } from './links/linkUtils';
import { WordShortcutsPlugin } from './shortcuts/WordShortcutsPlugin';
import { PicturePanels } from './picture/PicturePanels';
import { StylesPlugin } from './plugins/StylesPlugin';
import { ShortcutsDialog } from './shortcuts/ShortcutsDialog';
import { TellMe } from './shortcuts/TellMe';
import { MergeFieldHighlightPlugin } from './mailings/MergeFieldHighlightPlugin';
import { DEFAULT_PAGE_LAYOUT, pageBorderOf } from '../../lib/pageLayout';
import { ReadModePlugin } from './view/ReadModePlugin';
import { ReferencesPlugin } from './references/ReferencesPlugin';
import { NotesList, PageNumberEstimatePlugin } from './references/ReferencesExtras';
import { LineNumbersPlugin } from './plugins/LineNumbersPlugin';
import { PaginationPlugin, type PageBox } from './plugins/PaginationPlugin';
import { SectionsPlugin } from './sections/SectionsPlugin';
import {FONT_CATALOG} from '../../lib/fonts';
import {boundaryDesign,boundaryThickness} from '../../lib/pageBoundary';
import {usePageGuides} from '../../lib/usePageGuides';
import {LiveCorrectionPlugin} from './plugins/LiveCorrectionPlugin';
import {TypedVocabularyPlugin} from './plugins/TypedVocabularyPlugin';
import {LiveProofreadPlugin} from './plugins/LiveProofreadPlugin';
import {FixAllPlugin} from './plugins/FixAllPlugin';
import {AutoFormatPlugin} from './plugins/AutoFormatPlugin';
import {PastePlugin} from './plugins/PastePlugin';
import {useTrackChangesOn} from './review/trackingState';
import {TabStopsPlugin} from './ruler/TabStopsPlugin';
import {useEffect} from 'react';
import {useEditorPreferencesOptional} from '../../contexts/useEditorPreferences';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {COMMAND_PRIORITY_LOW,KEY_DOWN_COMMAND} from 'lexical';
/** Ctrl+Shift+8 (⌘+Shift+8 on Mac): show or hide formatting marks, as in Word. */
function FormattingMarksShortcut(){
  const [editor]=useLexicalComposerContext();const {guides,update}=usePageGuides();const on=Boolean(guides.marks);
  useEffect(()=>editor.registerCommand(KEY_DOWN_COMMAND,e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.code==='Digit8'||e.key==='*')){e.preventDefault();update('marks',!on);return true;}return false;},COMMAND_PRIORITY_LOW),[editor,on,update]);
  return null;
}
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

export function EditorCanvas({columns=1,design,page,paged=false,title}:{columns?:number;design?:PageLayout;page?:PageBox;paged?:boolean;title?:string}) {
  const tracking=useTrackChangesOn();
  const proofingLang=useEditorPreferencesOptional()?.localeId??'en-GB';
  const pageBorder=design?pageBorderOf(design):undefined;
  const {guides}=usePageGuides();const frame=boundaryDesign(design?.printBoundary?design.boundaryDesign:guides.boundaryDesign);const frameWidth=boundaryThickness(design?.printBoundary?design.boundaryThickness:guides.boundaryThickness)*96/72;
  // Print Layout pages: newspaper columns flow as one long column set, so they stay on one continuous page.
  const pages=paged&&page&&columns<=1;
  const borderCss=pageBorder?`${Math.max(pageBorder.style==='double'?3:1,Math.round(pageBorder.width*96/72))}px ${pageBorder.style==="single"?"solid":pageBorder.style} ${pageBorder.color}`:undefined;
  const decor=<>
      {design?.watermark&&<div aria-hidden="true" data-watermark style={{position:"absolute",top:"45%",left:0,right:0,textAlign:"center",fontSize:56,opacity:design.watermarkColor?.35:.12,color:design.watermarkColor??"#172b42",transform:design.watermarkLayout==="horizontal"?undefined:"rotate(-35deg)",pointerEvents:"none",zIndex:1,overflowWrap:"anywhere"}}>{design.watermark}</div>}
      {(guides.pageBoundary||design?.printBoundary)&&<div aria-hidden="true" className={`kw-page-boundary kw-boundary-${frame.id} ${design?.printBoundary?'kw-print-boundary':''}`} style={{border:`${frameWidth}px ${frame.style} ${frame.color}`,color:frame.color,borderRadius:frame.id==='botanical'?18:0}}>{['artdeco','botanical','certificate'].includes(frame.id)&&<><i className="kw-boundary-inner"/><b className="kw-boundary-ornament">{frame.id==='botanical'?'❧':frame.id==='certificate'?'◆':'◇'}</b></>}</div>}
      {guides.grid&&<div aria-hidden="true" className="kw-page-grid"/>}
  </>;
  return (
    <div className={`${styles.editorContainer} ${guides.marks?styles.showMarks:''} ${guides.tableGridlines!==false?styles.showGridlines:''} ${pages?'kw-paged':''}`} style={{backgroundColor:design?.pageColor??'var(--bg-paper)',border:pages?undefined:borderCss}}>
      {pages&&page?<PaginationPlugin page={page} layout={design??DEFAULT_PAGE_LAYOUT} showRuler={Boolean(guides.ruler)} pageColor={design?.pageColor} decor={decor} border={borderCss} title={title}/>:decor}
      <div className={styles.editorInner} style={{outline:guides.boundaries?'1px dashed #6d8196':undefined,outlineOffset:'-1px'}}>
        <RichTextPlugin
          contentEditable={<ContentEditable tabIndex={0} spellCheck={true} autoCorrect="off" autoCapitalize="off" aria-label="Document content" className={styles.editorInput} lang={proofingLang} {...(design?.hyphenation?{'data-kw-hyphenate':''}:{})} style={{fontFamily:FONT_CATALOG.find(f=>f.label===design?.designFont)?.value??design?.designFont,columnCount:Math.min(3,Math.max(1,columns)),columnGap:"36px"}} />}
          placeholder={<Placeholder />}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin /><AutoFormatPlugin trackChanges={tracking} /><PastePlugin /><LiveCorrectionPlugin /><LiveProofreadPlugin language={proofingLang} /><TypedVocabularyPlugin language={proofingLang} /><FixAllPlugin language={proofingLang} />
        <AutoFocusPlugin />
        <ListPlugin />
        <CheckListPlugin />
        <LinkPlugin validateUrl={url=>normalizeLinkUrl(url)===url} attributes={{rel:"noopener noreferrer"}} />
        <LinksPlugin />
        <ContextMenuPlugin />
        <MiniToolbarPlugin />
        <TablePlugin />
        <TableSpacingPlugin />
        <ImagesPlugin />
        <ParagraphFormatPlugin /><RevisionDisplayPlugin/>
        <TableCellResizerPlugin />
        <TableHandlesPlugin />
        <EditorNoticePlugin />
        <ListFormatPlugin trackChanges={tracking} />
        <TextToolsPlugin trackChanges={tracking} />
        <LineNumbersPlugin mode={design?.lineNumbers} />
        <ReferencesPlugin />
        {!pages&&<PageNumberEstimatePlugin />}
        <NotesList />
        <TabStopsPlugin />
        <SectionsPlugin />
        <WordCountPlugin />
        <ReadModePlugin />
        <MergeFieldHighlightPlugin />
        <WordShortcutsPlugin />
        <ShortcutsDialog />
        <PicturePanels />
        <StylesPlugin />
        <TellMe actions={[]} />
        <FormattingMarksShortcut />
      </div>
    </div>
  );
}
