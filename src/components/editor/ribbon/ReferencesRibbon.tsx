/** The References tab: table of contents, footnotes and endnotes, captions, cross-references, bookmarks. */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $dfs } from '@lexical/utils';
import { $getSelection, $isRangeSelection } from 'lexical';
import { ListTree, RefreshCw, Superscript, FileText, ChevronsDown, Repeat, Image as ImageIcon, Link2, Bookmark } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { Dropdown } from './PageBackgroundMenus';
import { INSERT_NOTE_COMMAND, INSERT_TOC_COMMAND, UPDATE_TOC_COMMAND, $isNoteNode } from '../references/ReferenceNodes';
import { BookmarkDialog, CaptionDialog, CrossRefDialog } from '../references/ReferenceDialogs';
import { goToNode } from '../references/goTo';
import type { NoteKind } from '../../../lib/references';

const icon = { size: 24, style: { color: 'var(--brand-primary)' } } as const;
const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 13 };

export function ReferencesRibbon() {
  const [editor] = useLexicalComposerContext();
  const [dialog, setDialog] = useState<null | 'bookmark' | 'caption' | 'crossref'>(null);

  /** The next (or previous) note after the caret. */
  const nextNote = (forward: boolean) => {
    let target: string | null = null;
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      const here = $isRangeSelection(selection) ? selection.anchor.getNode() : null;
      const notes = $dfs().map((d) => d.node).filter($isNoteNode);
      if (!notes.length) return;
      const after = here ? notes.filter((n) => (forward ? here.isBefore(n) : n.isBefore(here))) : notes;
      const pick = forward ? after[0] ?? notes[0] : after[after.length - 1] ?? notes[notes.length - 1];
      target = pick.getKey();
    });
    if (target) goToNode(editor, target);
  };

  const convertAll = (from: NoteKind) => editor.update(() => {
    for (const { node } of $dfs()) if ($isNoteNode(node) && node.getKind() === from) node.setKind(from === 'footnote' ? 'endnote' : 'footnote');
  });

  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup}>
        <Dropdown label="Table of Contents" icon={<ListTree {...icon} />}>
          {(close) => (
            <div style={{ minWidth: 230 }}>
              {[[3, 'Automatic table (Heading 1–3)'], [2, 'Heading 1–2'], [1, 'Heading 1 only']].map(([levels, label]) => (
                <button key={levels} type="button" style={menuItem} onClick={() => { editor.dispatchCommand(INSERT_TOC_COMMAND, { levels: Number(levels) }); close(); }}>{label}</button>
              ))}
            </div>
          )}
        </Dropdown>
        <Dropdown label="Update Table" icon={<RefreshCw {...icon} />}>
          {(close) => (
            <div style={{ minWidth: 220 }}>
              <button type="button" style={menuItem} onClick={() => { editor.dispatchCommand(UPDATE_TOC_COMMAND, 'pages'); close(); }}>Update page numbers only</button>
              <button type="button" style={menuItem} onClick={() => { editor.dispatchCommand(UPDATE_TOC_COMMAND, 'all'); close(); }}>Update entire table</button>
            </div>
          )}
        </Dropdown>
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} title="Insert a footnote at the bottom of the page (Ctrl+Alt+F)"
          onClick={() => editor.dispatchCommand(INSERT_NOTE_COMMAND, 'footnote')} style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Superscript {...icon} />
          <span>Insert Footnote</span>
        </button>
        <button type="button" className={styles.largeToolBtn} title="Insert an endnote at the end of the document (Ctrl+Alt+D)"
          onClick={() => editor.dispatchCommand(INSERT_NOTE_COMMAND, 'endnote')} style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <FileText {...icon} />
          <span>Insert Endnote</span>
        </button>
        <Dropdown label="Next Footnote" icon={<ChevronsDown {...icon} />}>
          {(close) => (
            <div style={{ minWidth: 180 }}>
              <button type="button" style={menuItem} onClick={() => { nextNote(true); close(); }}>Next note</button>
              <button type="button" style={menuItem} onClick={() => { nextNote(false); close(); }}>Previous note</button>
            </div>
          )}
        </Dropdown>
        <Dropdown label="Convert" icon={<Repeat {...icon} />}>
          {(close) => (
            <div style={{ minWidth: 240 }}>
              <button type="button" style={menuItem} onClick={() => { convertAll('footnote'); close(); }}>Convert all footnotes to endnotes</button>
              <button type="button" style={menuItem} onClick={() => { convertAll('endnote'); close(); }}>Convert all endnotes to footnotes</button>
            </div>
          )}
        </Dropdown>
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} title="Add a numbered caption (Figure, Table, Equation)" onClick={() => setDialog('caption')}
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <ImageIcon {...icon} />
          <span>Insert Caption</span>
        </button>
        <button type="button" className={styles.largeToolBtn} title="Refer to a heading, bookmark, figure, table or note; kept up to date" onClick={() => setDialog('crossref')}
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Link2 {...icon} />
          <span>Cross-reference</span>
        </button>
        <button type="button" className={styles.largeToolBtn} title="Name a place in the document to link or go to" onClick={() => setDialog('bookmark')}
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Bookmark {...icon} />
          <span>Bookmark</span>
        </button>
      </div>

      {dialog === 'bookmark' && <BookmarkDialog onClose={() => setDialog(null)} />}
      {dialog === 'caption' && <CaptionDialog onClose={() => setDialog(null)} />}
      {dialog === 'crossref' && <CrossRefDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
