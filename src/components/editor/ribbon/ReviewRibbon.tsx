import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  SpellCheck, Lightbulb, BookOpenCheck, Sparkles, FileDiff, WandSparkles, Zap, Check, X, CheckCheck, XCircle, ChevronLeft, ChevronRight, CaseSensitive,
  MessageSquarePlus, MessagesSquare, GitCompare, Accessibility,
} from 'lucide-react';
import { useState } from 'react';
import { AutoCorrectDialog } from '../autoformat/AutoCorrectDialog';
import styles from '../../layout/MainLayout.module.css';
import { ACCEPT_CHANGE_COMMAND, NAVIGATE_CHANGE_COMMAND, REJECT_CHANGE_COMMAND } from '../trackChanges';
import { NEW_COMMENT_COMMAND } from '../comments/commentCommands';
import { setAccessibilityPaneOpen } from '../review/accessibilityPane';
import { MARKUP_VIEWS, setMarkupView, useMarkupView, type MarkupView } from '../review/markupView';

interface ReviewRibbonProps {
  onProofread?: () => void;
  onWritingSuggestions?: () => void;
  onRewrite?: () => void;
  onKaiAssist?: () => void;
  trackChanges?: boolean;
  onToggleTrackChanges?: () => void;
  changeCount?: number;
  liveProofreading?: boolean;
  onToggleLiveProofreading?: () => void;
  onShowComments?: () => void;
  onCompare?: () => void;
}

export function ReviewRibbon({
  onProofread,
  onWritingSuggestions,
  onRewrite,
  onKaiAssist,
  trackChanges = false,
  onToggleTrackChanges,
  changeCount = 0,
  liveProofreading = false,
  onToggleLiveProofreading,
  onShowComments,
  onCompare,
}: ReviewRibbonProps) {
  const markup = useMarkupView();
  const [editor] = useLexicalComposerContext();
  const noChanges = changeCount === 0;
  const [autoCorrectOpen, setAutoCorrectOpen] = useState(false);

  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} onClick={onKaiAssist}>
          <Sparkles size={24} />
          <span>Kai Assist</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onProofread} title="Spelling & Grammar (F7)">
          <SpellCheck size={24} />
          <span>Spelling &amp; Grammar</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onWritingSuggestions}>
          <Lightbulb size={24} />
          <span>Writing Suggestions</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onRewrite} title="Rewrite the selected text with AI (Alt+F7)">
          <WandSparkles size={24} />
          <span>Rewrite</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={onProofread}>
          <BookOpenCheck size={24} />
          <span>Proofread</span>
        </button>
        <button
          type="button"
          className={styles.largeToolBtn}
          onClick={onToggleLiveProofreading}
          aria-pressed={liveProofreading}
          title="Underline issues as you type, using offline checks only (nothing leaves this device)"
          style={liveProofreading ? { background: 'var(--brand-primary)', color: '#fff', borderRadius: '6px' } : undefined}
        >
          <Zap size={24} />
          <span>Live Check{liveProofreading ? ': On' : ': Off'}</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={() => setAutoCorrectOpen(true)}
          title="Choose what changes automatically as you type (smart quotes, dashes, lists, corrections)">
          <CaseSensitive size={24} />
          <span>AutoCorrect</span>
        </button>
        <button type="button" className={styles.largeToolBtn} onClick={() => setAccessibilityPaneOpen(true)}
          title="Check for things that make the document hard to read or use with a screen reader">
          <Accessibility size={24} />
          <span>Check Accessibility</span>
        </button>
        {autoCorrectOpen && <AutoCorrectDialog onClose={() => setAutoCorrectOpen(false)} />}
      </div>

      <div className={styles.compactRibbonGroup}>
        <button type="button" className={styles.largeToolBtn} onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined)} title="Comment on the selected text (Ctrl+Alt+M)">
          <MessageSquarePlus size={24} />
          <span>New Comment</span>
        </button>
        {onShowComments && (
          <button type="button" className={styles.largeToolBtn} onClick={onShowComments} title="List every comment in the document">
            <MessagesSquare size={24} />
            <span>Show Comments</span>
          </button>
        )}
      </div>

      <div className={styles.compactRibbonGroup}>
        <button
          type="button"
          className={styles.largeToolBtn}
          onClick={onToggleTrackChanges}
          aria-pressed={trackChanges}
          title={trackChanges ? 'Stop tracking changes' : 'Track insertions and deletions so they can be reviewed'}
          style={trackChanges ? { background: 'var(--brand-primary)', color: '#fff', borderRadius: '6px' } : undefined}
        >
          <FileDiff size={24} />
          <span>Track Changes{trackChanges ? ': On' : ''}</span>
        </button>
        <span style={{ alignSelf: 'center', display: 'flex', flexDirection: 'column', gap: 4, fontSize: '11px', color: 'var(--text-secondary)', minWidth: '64px', textAlign: 'center' }}>
          <select aria-label="Display for Review" title="Display for Review: how changes and comments show" value={markup}
            onChange={(e) => setMarkupView(e.target.value as MarkupView)}
            style={{ fontSize: 12, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
            {MARKUP_VIEWS.map((v) => <option key={v.view} value={v.view}>{v.label}</option>)}
          </select>
          {changeCount} change{changeCount === 1 ? '' : 's'}
        </span>
      </div>

      {onCompare && (
        <div className={styles.compactRibbonGroup}>
          <button type="button" className={styles.largeToolBtn} onClick={onCompare}
            title="Compare two versions of a document, or combine another reviser’s copy (shown as tracked changes)">
            <GitCompare size={24} />
            <span>Compare</span>
          </button>
        </div>
      )}

      <div className={styles.compactRibbonGroup} style={{ borderRight: 'none' }}>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Previous change"
          onClick={() => editor.dispatchCommand(NAVIGATE_CHANGE_COMMAND, 'previous')}>
          <ChevronLeft size={24} />
          <span>Previous</span>
        </button>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Next change"
          onClick={() => editor.dispatchCommand(NAVIGATE_CHANGE_COMMAND, 'next')}>
          <ChevronRight size={24} />
          <span>Next</span>
        </button>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Accept the selected change and move to the next"
          onClick={() => editor.dispatchCommand(ACCEPT_CHANGE_COMMAND, 'current')}>
          <Check size={24} style={{ color: 'var(--accent-success)' }} />
          <span>Accept</span>
        </button>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Reject the selected change and move to the next"
          onClick={() => editor.dispatchCommand(REJECT_CHANGE_COMMAND, 'current')}>
          <X size={24} style={{ color: '#d14343' }} />
          <span>Reject</span>
        </button>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Accept all changes"
          onClick={() => editor.dispatchCommand(ACCEPT_CHANGE_COMMAND, 'all')}>
          <CheckCheck size={24} style={{ color: 'var(--accent-success)' }} />
          <span>Accept All</span>
        </button>
        <button type="button" className={styles.largeToolBtn} disabled={noChanges} title="Reject all changes"
          onClick={() => editor.dispatchCommand(REJECT_CHANGE_COMMAND, 'all')}>
          <XCircle size={24} style={{ color: '#d14343' }} />
          <span>Reject All</span>
        </button>
      </div>
    </div>
  );
}
