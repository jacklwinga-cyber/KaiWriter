/** The Review tab: proofing, comments, track changes, compare and accessibility. */
import { openWordCount } from '../review/wordCountEvents';
import { openRewrite } from '../plugins/rewriteEvents';
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  SpellCheck, Lightbulb, BookOpenCheck, Sparkles, FileDiff, Check, X, CheckCheck, XCircle, ChevronLeft, ChevronRight,
  MessageSquarePlus, MessagesSquare, GitCompare, Accessibility, ClipboardCheck, Eye, Wand2, Hash, PenLine, BookA,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { Dropdown } from './RibbonDropdown';
import { WordChanges } from './WordChanges';
import { $getAllChanges, ACCEPT_CHANGE_COMMAND, NAVIGATE_CHANGE_COMMAND, REJECT_CHANGE_COMMAND } from '../trackChanges';
import { NEW_COMMENT_COMMAND } from '../comments/commentCommands';
import { setAccessibilityPaneOpen } from '../review/accessibilityPane';
import { MARKUP_VIEWS, setMarkupView, useMarkupView } from '../review/markupView';
import { setTrackChanges, useTrackChangesOn } from '../review/trackingState';
import { openAutoCorrectOptions } from '../autoformat/autoCorrectEvent';
import { openThesaurus } from '../thesaurus/thesaurusPane';
import { FIX_ALL_COMMAND } from '../editorCommands';

interface ReviewRibbonProps {
  onProofread?: () => void;
  onWritingSuggestions?: () => void;
  onKaiAssist?: () => void;
  onComments?: () => void;
  onCheckDocument?: () => void;
  onCompare?: () => void;
}

const icon = { size: 24, style: { color: 'var(--accent-primary)' } } as const;
const smallIcon = { size: 14, style: { color: 'var(--accent-primary)' }, 'aria-hidden': true } as const;
const large: React.CSSProperties = { border: 'none', background: 'transparent', color: 'inherit' };
const column: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 };
const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 13 };

function Small({ icon: glyph, label, title, onClick, disabled, target }: { icon: React.ReactNode; label: string; title?: string; onClick?: () => void; disabled?: boolean; target?: string }) {
  return (
    <button type="button" title={title ?? label} disabled={disabled} data-kw-target={target} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 12, cursor: disabled ? 'default' : 'pointer', whiteSpace: 'nowrap', opacity: disabled ? 0.45 : 1 }}>
      {glyph}<span>{label}</span>
    </button>
  );
}

export function ReviewRibbon({ onProofread, onWritingSuggestions, onKaiAssist, onComments, onCheckDocument, onCompare }: ReviewRibbonProps) {
  const [editor] = useLexicalComposerContext();
  const tracking = useTrackChangesOn();
  const markup = useMarkupView();
  const [changeCount, setChangeCount] = useState(0);
  useEffect(() => {
    const count = () => setChangeCount(editor.getEditorState().read(() => $getAllChanges().length));
    count();
    return editor.registerUpdateListener(count);
  }, [editor]);
  const none = changeCount === 0;
  const markupLabel = MARKUP_VIEWS.find((v) => v.view === markup)?.label ?? 'All Markup';

  return (
    <div className={`${styles.ribbonToolbar} ${styles.denseRibbon}`} style={{ flex: '1 1 auto', overflow: 'visible' }}>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Proofing">
        <button type="button" className={styles.largeToolBtn} style={large} onClick={onProofread} title="Spelling & Grammar (F7)" data-kw-target="proofread.check">
          <SpellCheck {...icon} /><span>Spelling &amp; Grammar</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<CheckCheck {...smallIcon} />} label="Fix All" target="proofread.fixAll" title="Fix the mistakes KaiWriter is sure about, in one go. One Undo puts them all back." onClick={() => editor.dispatchCommand(FIX_ALL_COMMAND, 'all')} />
          <Small icon={<Check {...smallIcon} />} label="Fix Grammar" title="Fix only the grammar mistakes KaiWriter is sure about" onClick={() => editor.dispatchCommand(FIX_ALL_COMMAND, 'grammar')} />
          <Small icon={<SpellCheck {...smallIcon} />} label="Fix Spelling" title="Fix only well-known misspellings such as “alot”. Other spelling is left for you to choose." onClick={() => editor.dispatchCommand(FIX_ALL_COMMAND, 'spelling')} />
        </div>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<Lightbulb {...smallIcon} />} label="Writing Suggestions" onClick={onWritingSuggestions} />
          <Small icon={<BookOpenCheck {...smallIcon} />} label="Dictionary & alternatives" onClick={onProofread} />
          <Small icon={<BookA {...smallIcon} />} label="Thesaurus" title="Words with a similar meaning (Shift+F7)" onClick={openThesaurus} />
          <Small icon={<Sparkles {...smallIcon} />} label="Kai Assist" onClick={onKaiAssist} />
        </div>
        <button type="button" className={styles.largeToolBtn} style={large} onClick={openRewrite} title="Rewrite locally or use your chosen AI service">
          <PenLine {...icon} /><span>Rewrite</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<Accessibility {...smallIcon} />} label="Check Accessibility" title="Find things that make the document hard to read with a screen reader"
            onClick={() => setAccessibilityPaneOpen(true)} />
          <Small icon={<ClipboardCheck {...smallIcon} />} label="Check document" title="Check before sending" onClick={onCheckDocument} />
          <Small icon={<Hash {...smallIcon} />} label="Word Count" title="Words, characters and readability (Ctrl+Shift+G)" onClick={openWordCount} />
          <Small icon={<Wand2 {...smallIcon} />} label="AutoCorrect Options" title="Smart quotes, dashes, capitals, automatic lists and the corrections list" onClick={openAutoCorrectOptions} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Comments">
        <button type="button" className={styles.largeToolBtn} style={large} onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined)} title="Comment on the selected text (Ctrl+Alt+M)">
          <MessageSquarePlus {...icon} /><span>New Comment</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<MessagesSquare {...smallIcon} />} label="Show Comments" title="List every comment in the document" onClick={onComments} />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Tracking">
        <button type="button" className={styles.largeToolBtn} aria-pressed={tracking} onClick={() => setTrackChanges(!tracking)}
          title={tracking ? 'Stop tracking changes' : 'Keep a record of insertions and deletions so they can be accepted or rejected'}
          style={{ ...large, ...(tracking ? { background: 'var(--accent-light)', boxShadow: 'inset 0 0 0 1px var(--accent-primary)', borderRadius: 6 } : {}) }}>
          <FileDiff {...icon} /><span>Track Changes{tracking ? ': On' : ''}</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <Dropdown small label={markupLabel} icon={<Eye {...smallIcon} />} title="Display for Review: how changes and comments show">
            {(close) => (
              <div role="menu" aria-label="Display for Review" style={{ minWidth: 190, padding: 4 }}>
                {MARKUP_VIEWS.map((v) => (
                  <button key={v.view} type="button" role="menuitemradio" aria-checked={markup === v.view} style={{ ...menuItem, fontWeight: markup === v.view ? 600 : 400 }}
                    onClick={() => { setMarkupView(v.view); close(); }}>{v.label}</button>
                ))}
              </div>
            )}
          </Dropdown>
          <span style={{ fontSize: 12, padding: '3px 6px', color: 'var(--text-secondary)' }} aria-live="polite">{changeCount} change{changeCount === 1 ? '' : 's'}</span>
          <WordChanges />
        </div>
      </div>

      <div className={styles.compactRibbonGroup} role="group" aria-label="Changes">
        <button type="button" className={styles.largeToolBtn} style={large} disabled={none} title="Accept the selected change and move to the next"
          onMouseDown={(e) => e.preventDefault()} onClick={() => editor.dispatchCommand(ACCEPT_CHANGE_COMMAND, 'current')}>
          <Check size={24} style={{ color: none ? undefined : 'var(--accent-success, #2f9e6e)' }} /><span>Accept</span>
        </button>
        <button type="button" className={styles.largeToolBtn} style={large} disabled={none} title="Reject the selected change and move to the next"
          onMouseDown={(e) => e.preventDefault()} onClick={() => editor.dispatchCommand(REJECT_CHANGE_COMMAND, 'current')}>
          <X size={24} style={{ color: none ? undefined : '#d14343' }} /><span>Reject</span>
        </button>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<ChevronLeft {...smallIcon} />} label="Previous" title="Previous change" disabled={none} onClick={() => editor.dispatchCommand(NAVIGATE_CHANGE_COMMAND, 'previous')} />
          <Small icon={<ChevronRight {...smallIcon} />} label="Next" title="Next change" disabled={none} onClick={() => editor.dispatchCommand(NAVIGATE_CHANGE_COMMAND, 'next')} />
        </div>
        <div className={styles.ribbonColumn} style={column}>
          <Small icon={<CheckCheck {...smallIcon} />} label="Accept All" disabled={none} onClick={() => editor.dispatchCommand(ACCEPT_CHANGE_COMMAND, 'all')} />
          <Small icon={<XCircle {...smallIcon} />} label="Reject All" disabled={none} onClick={() => editor.dispatchCommand(REJECT_CHANGE_COMMAND, 'all')} />
        </div>
      </div>

      {onCompare && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Compare" style={{ borderRight: 'none' }}>
          <button type="button" className={styles.largeToolBtn} style={large} onClick={onCompare}
            title="Compare two versions of a document, or combine another reviser’s copy (shown as tracked changes)">
            <GitCompare {...icon} /><span>Compare</span>
          </button>
        </div>
      )}
    </div>
  );
}
