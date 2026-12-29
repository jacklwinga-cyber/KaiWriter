import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_EDITOR, UNDO_COMMAND } from 'lexical';
import { applyPlainTextEdit, buildPlainTextMap, getPlainTextFromEditor } from '../../../lib/plainTextMap';
import { analyzeWriting } from '../../../lib/writingAssist';
import { planFixes, type FixMode } from '../../../lib/fixAll';
import { FIX_ALL_COMMAND, OPEN_PROOFREAD_EVENT } from '../editorCommands';

interface Result { mode: FixMode; fixed: number; held: number; failed?: string }
const WHAT: Record<FixMode, string> = { all: 'mistakes', grammar: 'grammar mistakes', spelling: 'spelling mistakes' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Fix All, Fix Grammar and Fix Spelling: checks the document on this device, applies only the
 * corrections KaiWriter is confident about (lib/fixAll.ts), all as one change that a single Undo
 * reverses, and says what it did. Everything else stays underlined for review.
 */
export function FixAllPlugin({ language }: { language: string }) {
  const [editor] = useLexicalComposerContext();
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => editor.registerCommand(FIX_ALL_COMMAND, (mode) => {
    if (busy) return true;
    setBusy(true);
    setResult(null);
    const text = getPlainTextFromEditor(editor);
    void analyzeWriting(text, { online: false, includeSuggestions: true, languageCode: language })
      .then((issues) => {
        if (getPlainTextFromEditor(editor) !== text) { setResult({ mode, fixed: 0, held: 0, failed: 'The document changed while it was being checked. Try again.' }); return; }
        const plan = planFixes(text, issues, mode);
        let fixed = 0;
        if (plan.fixes.length) {
          // One update, so one Undo. From the end backwards, so earlier offsets stay right.
          editor.update(() => {
            for (const f of [...plan.fixes].sort((a, b) => b.offset - a.offset)) if (applyPlainTextEdit(buildPlainTextMap(), f.offset, f.length, f.replacement)) fixed += 1;
          }, { discrete: true, tag: 'kaiwriter-fix-all' });
        }
        setResult({ mode, fixed, held: plan.held + (plan.fixes.length - fixed) });
      })
      .catch(() => setResult({ mode, fixed: 0, held: 0, failed: 'The checks could not run. Nothing was changed.' }))
      .finally(() => setBusy(false));
    return true;
  }, COMMAND_PRIORITY_EDITOR), [editor, language, busy]);

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 12_000);
    return () => clearTimeout(t);
  }, [result]);

  if (!busy && !result) return null;
  const text = busy ? 'Checking…'
    : result!.failed ?? (result!.fixed
      ? `Fixed ${plural(result!.fixed, WHAT[result!.mode].replace(/s$/, ''), WHAT[result!.mode])}.`
      : `No ${WHAT[result!.mode]} KaiWriter is sure about.`) + (result && !result.failed && result.held ? ` ${plural(result.held, 'suggestion needs', 'suggestions need')} your review.` : '');
  return createPortal(
    <div role="status" aria-label="Fix All result" style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 60, display: 'flex', gap: 8, alignItems: 'center',
      background: 'var(--bg-primary, #fff)', color: 'var(--text-primary, #111)', border: '1px solid var(--border-color, #ccc)', borderRadius: 8, padding: '8px 12px', boxShadow: '0 4px 16px rgba(0,0,0,.18)', fontSize: 13 }}>
      <span>{text}</span>
      {result && result.fixed > 0 && <button type="button" onClick={() => { editor.dispatchCommand(UNDO_COMMAND, undefined); setResult(null); editor.focus(); }}>Undo</button>}
      {result && result.held > 0 && <button type="button" onClick={() => { window.dispatchEvent(new Event(OPEN_PROOFREAD_EVENT)); setResult(null); }}>Review</button>}
      {result && <button type="button" aria-label="Close" onClick={() => setResult(null)}>×</button>}
    </div>,
    document.body,
  );
}
