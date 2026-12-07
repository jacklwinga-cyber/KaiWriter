import { useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Image as ImageIcon, FileSignature, SeparatorHorizontal, PanelTop, Hash, Globe, Link2, Bookmark, CalendarClock, Minus } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { INSERT_IMAGE_COMMAND, insertImageFiles } from '../imageInsert';
import { INSERT_PAGE_BREAK_COMMAND } from '../nodes/PageBreakNode';
import { SignatureModal } from '../../ui/Modals';
import { OnlinePictureDialog } from './OnlinePictureDialog';
import { InsertTableMenu } from './InsertTableMenu';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { BookmarkDialog } from '../references/ReferenceDialogs';
import { SymbolMenu } from '../insert/SymbolMenu';
import { EquationMenu } from '../insert/EquationMenu';
import { DateTimeDialog } from '../insert/DateTimeDialog';
import { DrawingMenus } from '../insert/DrawingMenus';
import { INSERT_LINE_COMMAND } from '../insert/insertCommands';

export function InsertRibbon({ onOpenHeaderFooter }: { onOpenHeaderFooter?: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [isOnlineOpen, setIsOnlineOpen] = useState(false);
  const [isBookmarkOpen, setIsBookmarkOpen] = useState(false);
  const [isDateOpen, setIsDateOpen] = useState(false);

  // ── Hidden file input lives OUTSIDE the clickable button div so that the
  //    programmatic .click() it receives does NOT bubble back up to that div
  //    and re-trigger another .click() (double-open kills the file picker).
  const fileInputRef = useRef<HTMLInputElement>(null);


  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Reset so the same file can be re-selected later
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length) void insertImageFiles(editor, files);
  };

  return (
    <div className={styles.ribbonToolbar}>
      {/*
        Hidden input is a direct child of ribbonToolbar, NOT inside the
        largeToolBtn div — this prevents click-event bubbling from looping
        back to the trigger and killing the file picker.
      */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={handleImageUpload}
      />

      <div className={styles.compactRibbonGroup}>
        <button
          type="button"
          className={styles.largeToolBtn}
          onClick={() => fileInputRef.current?.click()}
          title="Insert pictures from this device (you can also paste or drag images onto the page)"
        >
          <ImageIcon size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Picture</span>
        </button>

        <button
          type="button"
          className={styles.largeToolBtn}
          onClick={() => setIsOnlineOpen(true)}
          title="Insert a picture from a web address"
        >
          <Globe size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Online Picture</span>
        </button>

        <InsertTableMenu />

        <button
          type="button"
          className={styles.largeToolBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined)}
          title="Insert or edit a link (Ctrl+K)"
        >
          <Link2 size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Link</span>
        </button>

        <button type="button" className={styles.largeToolBtn} onClick={() => setIsSignatureOpen(true)} title="Draw or type a signature">
          <FileSignature size={24} style={{ color: 'var(--accent-success)' }} />
          <span>Signature</span>
        </button>
      </div>

      <div className={styles.compactRibbonGroup}>
        <DrawingMenus />
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} onClick={() => setIsBookmarkOpen(true)} title="Name a place in the document to link or go to"
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Bookmark size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Bookmark</span>
        </button>
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button"
          className={styles.largeToolBtn}
          onClick={() => editor.dispatchCommand(INSERT_PAGE_BREAK_COMMAND, undefined)}
          title="Start the next content on a new page (Ctrl+Enter)"
        >
          <SeparatorHorizontal size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Page Break</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onOpenHeaderFooter} title="Edit the header and footer">
          <PanelTop size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Header &amp; Footer</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onOpenHeaderFooter} title="Add page numbers">
          <Hash size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Page Number</span>
        </button>
      </div>


      <div className={styles.compactRibbonGroup}>
        <EquationMenu />
        <SymbolMenu />
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} onClick={() => setIsDateOpen(true)} title="Insert today's date or the time"
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <CalendarClock size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Date &amp; Time</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.dispatchCommand(INSERT_LINE_COMMAND, undefined)}
          title="Insert a horizontal line" style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Minus size={24} style={{ color: 'var(--brand-primary)' }} />
          <span>Horizontal Line</span>
        </button>
      </div>
      {isDateOpen && <DateTimeDialog onClose={() => setIsDateOpen(false)} />}

      {isBookmarkOpen && <BookmarkDialog onClose={() => setIsBookmarkOpen(false)} />}

      {isOnlineOpen && (
        <OnlinePictureDialog
          onClose={() => setIsOnlineOpen(false)}
          onInsert={(image) => editor.dispatchCommand(INSERT_IMAGE_COMMAND, image)}
        />
      )}

      <SignatureModal
        isOpen={isSignatureOpen}
        onClose={() => setIsSignatureOpen(false)}
        onInsert={(dataUrl) =>
          editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: dataUrl, altText: 'Signature' })
        }
      />
    </div>
  );
}
