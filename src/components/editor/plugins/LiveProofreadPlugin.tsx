import { explainFinding, openHelp } from '../../../lib/academy/help';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { X } from 'lucide-react';
import {
  applyPlainTextEditInEditor,
  buildPlainTextMap,
  getPlainTextFromEditor,
  getSelectedPlainTextOffset,
  piecesForRanges,
} from '../../../lib/plainTextMap';
import { analyzeWriting, type WritingIssue } from '../../../lib/writingAssist';
import { addPersonalWord } from '../../../lib/writingPreferences';
import { forgetKept, noteKept, rememberChoice, timesKept, withRememberedFirst } from '../../../lib/correctionMemory';
import { loadDictionaryAddons, saveDictionaryAddons } from '../../../lib/advancedWriting';
import { packForWord, withSubjectPack, type SubjectPackId } from '../../../lib/subjectPacks';
import { clearHighlights, LIVE_HIGHLIGHTS, onScrollRepaint, paintHighlights, supportsHighlights } from '../proofreadHighlights';
import { liveIssueAt, liveIssueKey, liveUnderlineIssues, LIVE_PROOFREAD_DELAY_MS } from './liveProofreadIssues';
import styles from '../Editor.module.css';

interface Card { issue: WritingIssue; left: number; top: number }

/**
 * Underlines spelling and grammar mistakes as you type, as Word does: red
 * wavy for spelling, blue for grammar. Uses the offline KaiProofread checks
 * only, so no text leaves the device. Click an underlined word for fixes.
 * The underlines are painted over the text (CSS Custom Highlight API) and
 * never change the document, undo history or saved file.
 */
export function LiveProofreadPlugin({ language, enabled = true }: { language: string; enabled?: boolean }) {
  const [editor] = useLexicalComposerContext();
  const issuesRef = useRef<WritingIssue[]>([]);
  const ignoredRef = useRef<Set<string>>(new Set());
  const [card, setCard] = useState<Card | null>(null);
  const [pack, setPack] = useState<{ word: string; id: SubjectPackId; name: string } | null>(null);
  // Why? is open for this card only: another card starts closed.
  const [whyFor, setWhyFor] = useState<Card | null>(null);
  const [dictionaryError, setDictionaryError] = useState<{ card: Card; message: string } | null>(null);
  const active = enabled && supportsHighlights();

  // Spelling paints red; grammar and punctuation paint blue (the "style" set), as in Word.
  const repaint = useCallback(() => {
    paintHighlights(editor, issuesRef.current.map((i) => ({ ...i, kind: i.kind === 'spelling' ? 'spelling' : 'style' })), LIVE_HIGHLIGHTS);
  }, [editor]);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    const root = () => editor.getRootElement();
    const check = async () => {
      controller?.abort();
      const mine = new AbortController();
      controller = mine;
      const text = getPlainTextFromEditor(editor);
      try {
        const found = await analyzeWriting(text, { online: false, includeSuggestions: false, languageCode: language, signal: mine.signal });
        if (mine.signal.aborted || getPlainTextFromEditor(editor) !== text) return;
        issuesRef.current = liveUnderlineIssues(found, ignoredRef.current);
        // Our underlines replace the browser's own red squiggles, so the same word isn't underlined twice.
        const el = root();
        if (el) el.spellcheck = false;
        repaint();
      } catch {
        // If the local checks can't run, leave the browser's own spelling underlines on.
        const el = root();
        if (el) el.spellcheck = true;
      }
    };
    void check();
    const unregister = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
      setCard(null);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void check(), LIVE_PROOFREAD_DELAY_MS);
    });
    const onWordsChanged = () => void check();
    window.addEventListener('kaiwriter-writing-changed', onWordsChanged);
    const stopScroll = onScrollRepaint(repaint);
    return () => {
      if (timer) clearTimeout(timer);
      controller?.abort();
      unregister();
      stopScroll();
      window.removeEventListener('kaiwriter-writing-changed', onWordsChanged);
      clearHighlights(LIVE_HIGHLIGHTS);
      issuesRef.current = [];
      const el = root();
      if (el) el.spellcheck = true;
    };
  }, [editor, active, language, repaint]);

  // Clicking an underlined word opens its card.
  useEffect(() => {
    if (!active) return;
    const el = editor.getRootElement();
    if (!el) return;
    const onClick = () => {
      setTimeout(() => {
        const offset = getSelectedPlainTextOffset(editor);
        const issue = offset === null ? null : liveIssueAt(issuesRef.current, offset);
        if (!issue) { setCard(null); return; }
        const rect = editor.getEditorState().read(() => {
          const piece = piecesForRanges(buildPlainTextMap(), [issue])[0]?.pieces[0];
          let node: Node | null = piece ? editor.getElementByKey(piece.key) : null;
          while (node && node.nodeType !== Node.TEXT_NODE) node = node.firstChild;
          if (!piece || !node) return null;
          const range = document.createRange();
          range.setStart(node, piece.start);
          range.setEnd(node, Math.min(piece.end, (node as Text).length));
          return range.getBoundingClientRect();
        });
        if (rect) setCard({ issue, left: rect.left, top: rect.bottom + 6 });
      }, 0);
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [editor, active]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCard(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card]);

  // A trade or subject word: offer the word pack that knows it, as well as Add to dictionary.
  useEffect(() => {
    if (!card || card.issue.kind !== 'spelling') return;
    let live = true;
    const word = card.issue.original;
    void packForWord(word, loadDictionaryAddons(), undefined, language).then((p) => { if (live) setPack(p ? { word, id: p.id, name: p.name } : null); });
    return () => { live = false; };
  }, [card, language]);

  if (!card || !active) return null;
  const { issue } = card;
  const close = () => { setCard(null); editor.focus(); };
  const apply = (replacement: string) => {
    // Only replace the exact text that was flagged; if it has changed since, do nothing.
    const still = getPlainTextFromEditor(editor).slice(issue.offset, issue.offset + issue.length) === issue.original;
    if (still && applyPlainTextEditInEditor(editor, issue.offset, issue.length, replacement)) {
      issuesRef.current = issuesRef.current.filter((i) => i !== issue);
      if (issue.kind === 'spelling') rememberChoice(issue.original, replacement);
    }
    close();
  };
  const ignore = () => {
    if (issue.kind === 'spelling') noteKept(issue.original);
    ignoredRef.current.add(liveIssueKey(issue));
    issuesRef.current = issuesRef.current.filter((i) => liveIssueKey(i) !== liveIssueKey(issue));
    repaint();
    close();
  };
  const addWord = () => {
    try {
      addPersonalWord(issue.original); // re-runs the check after a successful save
      forgetKept(issue.original);
      close();
    } catch (error) {
      setDictionaryError({card,message:error instanceof Error?error.message:'Could not save your dictionary.'});
    }
  };
  const addPack = async (id: SubjectPackId) => {
    try { saveDictionaryAddons(await withSubjectPack(loadDictionaryAddons(), id)); } catch { /* storage full or offline: the card just closes */ }
    setPack(null);
    close();
  };
  const offer = pack && pack.word === issue.original ? pack : null;
  const why = whyFor === card;
  const canAdd = issue.kind === 'spelling' && /^[\p{L}'’-]{1,60}$/u.test(issue.original);
  const suggestions = issue.kind === 'spelling' && !issue.contextualFirst ? withRememberedFirst(issue.original, issue.suggestions) : issue.suggestions;
  const kept = canAdd ? timesKept(issue.original) : 0;

  return createPortal(
    <div className={styles.liveCard} role="dialog" aria-label="Spelling and grammar suggestion" data-kw-target="proofread.suggestion"
      style={{ left: Math.max(8, Math.min(card.left, window.innerWidth - 300)), top: Math.min(card.top, window.innerHeight - 120) }}
      onMouseDown={(e) => e.preventDefault()}>
      <div className={styles.liveCardHeader}>
        <span>{issue.message}</span>
        <button type="button" aria-label="Close" onClick={close}><X size={12} /></button>
      </div>
      <div className={styles.liveCardActions}>
        {suggestions.slice(0, 3).map((s) => (
          <button key={s} type="button" className={styles.liveCardFix} onClick={() => apply(s)}>{s}</button>
        ))}
        {!suggestions.length && <span className={styles.liveCardNone}>No suggestions</span>}
        <button type="button" onClick={ignore}>Ignore</button>
        <button type="button" aria-expanded={why} onClick={() => setWhyFor(why ? null : card)}>Why?</button>
        {canAdd && <button type="button" onClick={addWord}>Add to dictionary</button>}
        {offer && <button type="button" onClick={() => void addPack(offer.id)}>Add {offer.name} words</button>}
      </div>
      {dictionaryError?.card === card && <p role="alert" className={styles.liveCardNone}>{dictionaryError.message}</p>}
      {kept >= 2 && <p className={styles.liveCardNone} style={{ margin: '6px 0 0' }}>You have kept “{issue.original}” {kept} times. Add it to your dictionary so it is not flagged again.</p>}
      {why && (() => {
        const info = explainFinding(issue);
        return (
          <div className={styles.liveCardWhy} aria-label="Why this is flagged">
            <strong>{info.name}</strong>
            <p>{info.rule}</p>
            <p>{info.necessity === 'style' ? 'A suggestion about style: keep your wording if you prefer it.' : 'A correction: usually a mistake, but names, quotations and trade words can be right as they are.'}</p>
            <button type="button" onClick={() => { const f = { rule: issue.rule, kind: issue.kind, message: issue.message, original: issue.original, suggestions: issue.suggestions }; close(); openHelp({ finding: f }); }}>More help</button>
          </div>
        );
      })()}
    </div>,
    document.body,
  );
}
