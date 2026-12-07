import { ReferencesPlugin } from './references/ReferencesPlugin';
import { SpecialCharactersPlugin } from './insert/SpecialCharactersPlugin';
import { InsertPlugin } from './insert/InsertPlugin';
import { DrawingPlugin } from './insert/DrawingPlugin';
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
import { TableCellResizerPlugin } from './plugins/TableCellResizerPlugin';
import { TableHandlesPlugin } from './plugins/TableHandlesPlugin';
import { LinksPlugin } from './plugins/LinksPlugin';
import { normalizeLinkUrl } from './links/linkUtils';
import { ParagraphFormatPlugin } from './plugins/ParagraphFormatPlugin';
import { PaginationPlugin } from './plugins/PaginationPlugin';
import { SectionsPlugin } from './sections/SectionsPlugin';
import { TabStopsPlugin } from './ruler/TabStopsPlugin';
import { DEFAULT_PAGE_SETUP, type PageSetup } from '../../lib/pageSetup';
import { useEditorPreferencesOptional } from '../../contexts/EditorPreferencesContext';

import styles from './Editor.module.css';

function Placeholder() {
  return <div className={styles.placeholder}>Start typing...</div>;
}

export function EditorCanvas({ pageSetup = DEFAULT_PAGE_SETUP, title = '' }: { pageSetup?: PageSetup; title?: string }) {
  const viewMode = useEditorPreferencesOptional()?.viewMode ?? 'print';
  return (
    <div className={`${styles.editorContainer} ${viewMode === 'print' ? styles.editorContainerPaged : ''}`}>
      <div className={styles.editorInner}>
        <RichTextPlugin
          contentEditable={<ContentEditable className={styles.editorInput} />}
          placeholder={<Placeholder />}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin />
        <AutoFocusPlugin />
        <ListPlugin />
        <CheckListPlugin />
        <LinkPlugin validateUrl={(url) => normalizeLinkUrl(url) === url} />
        <LinksPlugin />
        <TablePlugin />
        <TableCellResizerPlugin />
        <TableHandlesPlugin />
        <ImagesPlugin />
        <ParagraphFormatPlugin />
        <PaginationPlugin pageSetup={pageSetup} title={title} />
        <SectionsPlugin pageSetup={pageSetup} />
        <TabStopsPlugin />
        <ReferencesPlugin />
        <SpecialCharactersPlugin />
        <InsertPlugin />
        <DrawingPlugin />
      </div>
    </div>
  );
}
