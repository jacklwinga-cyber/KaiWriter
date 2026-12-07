/**
 * The Insert tab, grouped as in Word: Pages, Tables, Illustrations, Links,
 * Comments, Header & Footer, Text and Symbols.
 */
import { lazy, Suspense, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  Image as ImageIcon, FileSignature, SeparatorHorizontal, PanelTop, PanelBottom, Hash, Globe, Link2, Bookmark,
  CalendarClock, Minus, MessageSquarePlus, Smile, Replace, HardDrive,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { INSERT_IMAGE_COMMAND, insertImageFiles } from '../imageInsert';
import { INSERT_PAGE_BREAK_COMMAND } from '../nodes/PageBreakNode';
import { SignatureModal } from '../../ui/Modals';
import { OnlinePictureDialog } from './OnlinePictureDialog';
import { InsertTableMenu } from './InsertTableMenu';
import { Dropdown } from './PageBackgroundMenus';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { NEW_COMMENT_COMMAND } from '../comments/commentCommands';
import { BookmarkDialog, CrossRefDialog } from '../references/ReferenceDialogs';
import { SymbolMenu } from '../insert/SymbolMenu';
import { EquationMenu } from '../insert/EquationMenu';
import { DateTimeDialog } from '../insert/DateTimeDialog';
import { ChartMenu, ShapesMenu, SmartArtMenu, TextBoxMenu, WordArtMenu } from '../insert/DrawingMenus';
import { BlankPageButton, CoverPageMenu, DropCapMenu, ScreenshotButton, SmallButton } from '../insert/InsertExtras';
import { INSERT_LINE_COMMAND } from '../insert/insertCommands';

const IconsDialog = lazy(() => import('../insert/IconsDialog').then((m) => ({ default: m.IconsDialog })));

const blue = { color: 'var(--brand-primary)' };
const menuItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };

export function InsertRibbon({ onOpenHeaderFooter }: { onOpenHeaderFooter?: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [dialog, setDialog] = useState<null | 'signature' | 'online' | 'bookmark' | 'crossref' | 'date' | 'icons'>(null);
  const close = () => setDialog(null);

  // The hidden file input sits outside the buttons so its programmatic click
  // does not bubble back to a button and open the picker twice.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length) void insertImageFiles(editor, files);
  };
  const keep = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className={`${styles.ribbonToolbar} ${styles.denseRibbon}`}>
      <input ref={fileInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleImageUpload} />

      <div className={styles.compactRibbonGroup} role="group" aria-label="Pages">
        <CoverPageMenu />
        <div className={styles.ribbonColumn}>
          <BlankPageButton />
          <SmallButton preventFocus icon={<SeparatorHorizontal size={14} style={blue} aria-hidden />} label="Page Break"
            title="Start the next content on a new page (Ctrl+Enter)" onClick={() => editor.dispatchCommand(INSERT_PAGE_BREAK_COMMAND, undefined)} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Tables">
        <InsertTableMenu />
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Illustrations">
        <Dropdown label="Pictures" icon={<ImageIcon size={24} style={blue} />} title="Insert pictures (you can also paste or drag pictures onto the page)">
          {(closeMenu) => (
            <div role="menu" aria-label="Pictures" style={{ minWidth: 200 }}>
              <button type="button" role="menuitem" style={menuItem} onClick={() => { closeMenu(); fileInputRef.current?.click(); }}>
                <HardDrive size={16} aria-hidden /> This Device…
              </button>
              <button type="button" role="menuitem" style={menuItem} onClick={() => { closeMenu(); setDialog('online'); }}>
                <Globe size={16} aria-hidden /> Online Pictures…
              </button>
            </div>
          )}
        </Dropdown>
        <ShapesMenu />
        <button type="button" className={styles.largeToolBtn} onClick={() => setDialog('icons')} title="Insert an icon"
          style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <Smile size={24} style={blue} />
          <span>Icons</span>
        </button>
        <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
          <SmartArtMenu small />
          <ChartMenu small />
          <ScreenshotButton />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Links">
        <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
          <SmallButton preventFocus icon={<Link2 size={14} style={blue} aria-hidden />} label="Link" title="Insert or edit a link (Ctrl+K)"
            onClick={() => editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined)} />
          <SmallButton icon={<Bookmark size={14} style={blue} aria-hidden />} label="Bookmark" title="Name a place in the document to link or go to" onClick={() => setDialog('bookmark')} />
          <SmallButton icon={<Replace size={14} style={blue} aria-hidden />} label="Cross-reference" title="Refer to a heading, bookmark, figure or table" onClick={() => setDialog('crossref')} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Comments">
        <button type="button" className={styles.largeToolBtn} onMouseDown={keep} onClick={() => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined)}
          title="Add a comment about the selection" style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
          <MessageSquarePlus size={24} style={blue} />
          <span>Comment</span>
        </button>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Header and footer">
        <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
          <SmallButton icon={<PanelTop size={14} style={blue} aria-hidden />} label="Header" title="Edit the header" onClick={() => onOpenHeaderFooter?.()} />
          <SmallButton icon={<PanelBottom size={14} style={blue} aria-hidden />} label="Footer" title="Edit the footer" onClick={() => onOpenHeaderFooter?.()} />
          <SmallButton icon={<Hash size={14} style={blue} aria-hidden />} label="Page Number" title="Add page numbers" onClick={() => onOpenHeaderFooter?.()} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Text">
        <TextBoxMenu />
        <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
          <WordArtMenu small />
          <DropCapMenu />
          <SmallButton icon={<FileSignature size={14} style={{ color: 'var(--accent-success)' }} aria-hidden />} label="Signature" title="Draw or type a signature" onClick={() => setDialog('signature')} />
        </div>
        <div className={styles.ribbonColumn} style={{ alignItems: 'flex-start' }}>
          <SmallButton icon={<CalendarClock size={14} style={blue} aria-hidden />} label="Date & Time" title="Insert today's date or the time" onClick={() => setDialog('date')} />
          <SmallButton preventFocus icon={<Minus size={14} style={blue} aria-hidden />} label="Horizontal Line" title="Insert a horizontal line"
            onClick={() => editor.dispatchCommand(INSERT_LINE_COMMAND, undefined)} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Symbols" style={{ borderRight: 'none' }}>
        <EquationMenu />
        <SymbolMenu />
      </div>

      {dialog === 'date' && <DateTimeDialog onClose={close} />}
      {dialog === 'bookmark' && <BookmarkDialog onClose={close} />}
      {dialog === 'crossref' && <CrossRefDialog onClose={close} />}
      {dialog === 'icons' && <Suspense fallback={null}><IconsDialog onClose={close} /></Suspense>}
      {dialog === 'online' && (
        <OnlinePictureDialog onClose={close} onInsert={(image) => editor.dispatchCommand(INSERT_IMAGE_COMMAND, image)} />
      )}
      <SignatureModal
        isOpen={dialog === 'signature'}
        onClose={close}
        onInsert={(dataUrl) => editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: dataUrl, altText: 'Signature' })}
      />
    </div>
  );
}
