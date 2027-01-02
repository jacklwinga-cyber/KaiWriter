import { useEffect, useMemo, useRef, useState } from 'react';
import { guarded } from '../../../lib/kaiAI/usage';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Check, Copy, Info, KeyRound, Loader2, RefreshCw, Sparkles, TextCursorInput, X } from 'lucide-react';
import assistStyles from './WritingAssistSidebar.module.css';
import {
  AI_KEY_EVENT,
  anthropicKeyConnected,
  connectAnthropicKey,
  disconnectAnthropicKey,
  isAbort,
  MAX_REWRITE_CHARS,
  REWRITE_STYLE_LABELS,
  REWRITE_STYLES,
  requestRewrite,
  RewriteError,
  textForRewrite,
  type RewriteStyle,
} from '../../../lib/aiRewrite';
import { getPlainTextFromEditor, getSelectionPlainTextRange, selectPlainTextRangeInEditor } from '../../../lib/plainTextMap';
import { diffStats, diffWords } from '../../../lib/wordDiff';
import { factChanges } from '../../../../packages/kaiproofread/src/correctionGuard';
import { $insertRewriteAfterRange, $replaceRangeWithRewrite, rewriteParagraphs } from '../rewriteApply';
import { currentTrackingInfo } from '../trackChanges';
import { connectOpenAIKey, DEFAULT_OPENAI_MODEL, disconnectOpenAIKey, openAIKeyConnected, openAIModel, requestOpenAIRewrite } from '../../../lib/aiRewriteOpenAI';

import { localRewrite, LOCAL_REWRITE_STYLES, type LocalRewriteStyle } from '../../../../packages/kaiproofread/src/localRewrite';

type Provider = 'local' | 'anthropic' | 'openai';
const PROVIDER_NAME: Record<Provider, string> = { local: 'KaiProofread (offline)', anthropic: 'Anthropic (Claude)', openai: 'OpenAI' };
const isConnected = (p: Provider) => p === 'local' || (p === 'anthropic' ? anthropicKeyConnected() : openAIKeyConnected());

interface Pending {
  start: number;
  end: number;
  /** Plain text of the range when it was sent (to check it hasn't changed). */
  expected: string;
  /** Text used for the preview (or sent to a chosen external service). */
  sent: string;
  style: RewriteStyle;
}

interface Result extends Pending {
  rewrite: string;
  unchanged: boolean;
}

const countWords = (text: string) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
const STALE = 'The selected text has changed since it was rewritten. Select it again and choose a style.';
const hint = { display: 'block', margin: '8px 12px', lineHeight: 1.45 } as const;

/**
 * Review ▸ Rewrite: default to the local phrase engine; optional Claude or OpenAI.
 * Nothing is sent until the person has added their own key for the chosen
 * service, ticked the consent box, and clicked a style; then only the
 * selected text goes to that service.
 */
export function RewritePanel({ languageCode }: { languageCode: string }) {
  const [editor] = useLexicalComposerContext();
  const [provider, setProvider] = useState<Provider>('local');
  const [connected, setConnected] = useState(() => isConnected(provider));
  const isLocal = provider === 'local';
  const [keyInput, setKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(DEFAULT_OPENAI_MODEL);
  const [consent, setConsent] = useState(false);
  const [selectionWords, setSelectionWords] = useState(0);
  const [loading, setLoading] = useState<Pending | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    const update = () => { setConnected(isConnected(provider)); setConsent(false); };
    update();
    window.addEventListener(AI_KEY_EVENT, update);
    return () => window.removeEventListener(AI_KEY_EVENT, update);
  }, [provider]);

  // How much is selected (refreshed shortly after selection or text changes).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      const range = getSelectionPlainTextRange(editor);
      setSelectionWords(range ? countWords(getPlainTextFromEditor(editor).slice(range.start, range.end)) : 0);
    };
    measure();
    const unregister = editor.registerUpdateListener(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 150);
    });
    return () => { if (timer) clearTimeout(timer); unregister(); };
  }, [editor]);

  useEffect(() => () => inFlight.current?.abort(), []);

  const saveKey = () => {
    try { if (provider === 'anthropic') connectAnthropicKey(keyInput); else connectOpenAIKey(keyInput, modelInput); setKeyInput(''); setError(null); setNotice('Key added for this tab. It is not saved and is forgotten when you close or reload KaiWriter.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not use this key.'); }
  };

  const run = async (style: RewriteStyle, target?: Pending) => {
    setError(null);
    setNotice(null);
    if (!isLocal && !consent) { setError(`Tick the box to allow sending the selected text to ${PROVIDER_NAME[provider]} first.`); return; }
    let pending = target ? { ...target, style } : null;
    if (!pending) {
      const range = getSelectionPlainTextRange(editor);
      const expected = range ? getPlainTextFromEditor(editor).slice(range.start, range.end) : '';
      const sent = isLocal ? expected : textForRewrite(expected);
      if (!range || !sent.trim()) { setError('Select the text you want to rewrite first.'); return; }
      pending = { start: range.start, end: range.end, expected, sent, style };
    }
    if (isLocal && (!/^en(?:-|$)/i.test(languageCode) || !(LOCAL_REWRITE_STYLES as readonly string[]).includes(style))) {
      setError('Local rewriting supports English and the four displayed styles.'); return;
    }
    // The existing range replacement reconstructs paragraphs. Restrict local
    // rewriting to a clean single selection so no paragraph structure is lost.
    if (isLocal && (/\r|\n/.test(pending.expected) || pending.expected !== pending.expected.trim())) {
      setError('For local rewriting, select text within one paragraph without surrounding spaces.'); return;
    }
    if (pending.sent.length > MAX_REWRITE_CHARS) {
      setError(`Rewriting works on up to ${MAX_REWRITE_CHARS.toLocaleString('en-GB')} characters at a time. Select a shorter passage.`);
      return;
    }
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(pending);
    setResult(null);
    try {
      const sent = pending.sent;
      if (isLocal) {
        const reply = localRewrite(sent, style as LocalRewriteStyle, languageCode);
        if (!controller.signal.aborted) setResult({ ...pending, rewrite: reply.rewrite, unchanged: reply.unchanged });
        if (reply.unchanged) setNotice('No supported phrase change found. Your text has not been altered.');
        return;
      }
      const { reply } = await guarded({ action: `Rewrite (${style})`, provider, sent }, () => provider === 'anthropic'
        ? requestRewrite(sent, style, { language: languageCode, signal: controller.signal })
        : requestOpenAIRewrite(sent, style, { language: languageCode, signal: controller.signal }), { cache: false });
      if (controller.signal.aborted) return;
      setResult({ ...pending, rewrite: reply.rewrite, unchanged: reply.unchanged });
    } catch (err) {
      if (controller.signal.aborted || isAbort(err)) return;
      setError(err instanceof RewriteError ? err.message : 'Rewriting failed unexpectedly. Try again.');
    } finally {
      if (inFlight.current === controller) { inFlight.current = null; setLoading(null); }
    }
  };

  const cancel = () => { inFlight.current?.abort(); inFlight.current = null; setLoading(null); };

  const changeProvider = (p: Provider) => {
    cancel(); setResult(null); setError(null); setNotice(null); setConsent(false); setKeyInput('');
    setConnected(isConnected(p)); setProvider(p);
  };
  const providerPicker = (
    <fieldset style={{ border: 'none', margin: 0, padding: 0, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <legend style={{ padding: 0, marginBottom: 4 }}>Rewrite engine</legend>
      <label><input type="radio" name="kw-ai-provider" checked={isLocal} onChange={() => changeProvider('local')} /> KaiProofread — local, no API key</label>
      <label><input type="radio" name="kw-ai-provider" checked={provider === 'anthropic'} onChange={() => changeProvider('anthropic')} /> Claude, by Anthropic</label>
      <label><input type="radio" name="kw-ai-provider" checked={provider === 'openai'} onChange={() => changeProvider('openai')} /> OpenAI</label>
    </fieldset>
  );

  const apply = (how: 'replace' | 'insert') => {
    if (!result) return;
    const paragraphs = rewriteParagraphs(result.rewrite);
    const track = currentTrackingInfo();
    let applied = false;
    editor.update(() => {
      applied = how === 'replace'
        ? $replaceRangeWithRewrite(result.start, result.end, result.expected, paragraphs, track)
        : $insertRewriteAfterRange(result.start, result.end, result.expected, paragraphs, track);
    });
    if (!applied) { setError(STALE); return; }
    setResult(null);
    setNotice(how === 'replace'
      ? `Replaced.${track ? ' Recorded as a tracked change.' : ''} Undo with Ctrl+Z / ⌘Z.`
      : `Inserted below the selection.${track ? ' Recorded as a tracked change.' : ''}`);
    editor.focus();
  };

  const copy = async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(result.rewrite); setNotice('Copied to the clipboard.'); }
    catch { setError('Couldn’t copy to the clipboard.'); }
  };

  const diff = useMemo(() => (result ? diffWords(result.sent, result.rewrite) : []), [result]);
  const checks = useMemo(() => (result && !result.unchanged ? factChanges(result.sent, result.rewrite) : []), [result]);
  const stats = useMemo(() => diffStats(diff), [diff]);

  if (!isLocal && !connected) {
    return (
      <div className={assistStyles.controls} aria-label="AI rewriting setup">
        <p style={{ fontSize: 12, margin: 0, lineHeight: 1.45 }}>
          <Sparkles size={12} /> Rewrite the text you select with AI: improve it, change its tone, shorten, simplify, expand or summarise. This is optional; KaiWriter’s own checks never send text anywhere.
        </p>
        {providerPicker}
        <p style={{ fontSize: 12, margin: 0, lineHeight: 1.45 }}>
          It uses your own {PROVIDER_NAME[provider]} API key and that account is charged for each rewrite. The key stays in this tab only: it isn’t saved, and it is forgotten when you close or reload KaiWriter.
        </p>
        <label style={{ fontSize: 12 }}>{provider === 'anthropic' ? 'Anthropic' : 'OpenAI'} API key
          <input type="password" autoComplete="off" spellCheck={false} value={keyInput} placeholder={provider === 'anthropic' ? 'sk-ant-…' : 'sk-…'}
            onChange={(e) => setKeyInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveKey(); }}
            style={{ display: 'block', width: '100%', marginTop: 4, padding: '6px 8px', boxSizing: 'border-box' }} />
        </label>
        {provider === 'openai' && (
          <label style={{ fontSize: 12 }}>Model
            <input type="text" autoComplete="off" spellCheck={false} value={modelInput} onChange={(e) => setModelInput(e.target.value)}
              style={{ display: 'block', width: '100%', marginTop: 4, padding: '6px 8px', boxSizing: 'border-box' }} />
            <span style={{ display: 'block', marginTop: 2, opacity: 0.8 }}>Use a model your OpenAI account can access. Responses aren’t stored by OpenAI.</span>
          </label>
        )}
        <button type="button" className={assistStyles.runBtn} disabled={!keyInput.trim()} onClick={saveKey}><KeyRound size={14} /> Use this key</button>
        {error && <p className={assistStyles.error} role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <>
      <div className={assistStyles.controls}>
        {providerPicker}
        {isLocal ? <p className={assistStyles.manualHint} style={{ margin: 0 }}>Private phrase-based editing, not a generative model. Review the preview before replacing. No text leaves this device.</p> : <label style={{ fontSize: 12, lineHeight: 1.5 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Allow sending the text I select to {provider === 'anthropic' ? 'Anthropic (Claude)' : `OpenAI (${openAIModel()})`} when I choose a style. Nothing else is sent.
        </label>}
        <p className={assistStyles.manualHint} style={{ margin: 0 }}>
          <TextCursorInput size={12} />
          {selectionWords > 0
            ? ` ${selectionWords} word${selectionWords === 1 ? '' : 's'} selected. Choose how to rewrite it:`
            : ' Select text in the document, then choose how to rewrite it.'}
        </p>
        <div className={assistStyles.styleGrid}>
          {(isLocal ? LOCAL_REWRITE_STYLES : REWRITE_STYLES).map((style) => (
            <button key={style} type="button" className={assistStyles.styleBtn} disabled={!!loading || (!isLocal && !consent)} onClick={() => void run(style)}>
              {REWRITE_STYLE_LABELS[style]}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className={assistStyles.manualHint} style={{ margin: '8px 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Loader2 size={14} className={assistStyles.spin} /> {REWRITE_STYLE_LABELS[loading.style]}…
          <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none', marginLeft: 'auto' }} onClick={cancel}>Cancel</button>
        </div>
      )}

      {error && <p className={assistStyles.error} role="alert">{error}</p>}
      {notice && !error && <p className={assistStyles.manualHint} style={{ margin: '4px 12px' }}><Check size={12} /> {notice}</p>}

      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '8px 12px' }} aria-label="Rewrite preview">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 12 }}><Sparkles size={12} /> {REWRITE_STYLE_LABELS[result.style]}</strong>
            <span className={assistStyles.manualHint} style={{ margin: 0 }}>
              {result.unchanged ? 'No changes suggested' : `+${stats.inserted} / −${stats.deleted} words`}
            </span>
          </div>
          <p className={assistStyles.diff} data-testid="rewrite-diff">
            {diff.map((part, i) =>
              part.type === 'insert' ? <ins key={i}>{part.text}</ins>
              : part.type === 'delete' ? <del key={i}>{part.text}</del>
              : <span key={i}>{part.text}</span>,
            )}
          </p>
          {checks.length > 0 && (
            <p role="note" aria-label="Check before replacing" className={assistStyles.manualHint} style={{ margin: 0, color: 'var(--kw-warning-text, #8a4b00)' }}>
              <Info size={12} /> Check before replacing: {checks.join('; ')}.
            </p>
          )}
          <div className={assistStyles.actionRow}>
            {!result.unchanged && (
              <button type="button" className={assistStyles.runBtn} style={{ flex: 'none' }} onClick={() => apply('replace')}><Check size={14} /> Replace</button>
            )}
            <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none' }} onClick={() => apply('insert')}>Insert below</button>
            <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none' }} onClick={() => void copy()}><Copy size={12} /> Copy</button>
            {!isLocal && <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none' }} onClick={() => void run(result.style, result)}><RefreshCw size={12} /> Try again</button>}
            <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none' }} onClick={() => { setResult(null); selectPlainTextRangeInEditor(editor, result.start, result.end - result.start); }}><X size={12} /> Discard</button>
          </div>
        </div>
      )}

      <p className={assistStyles.manualHint} style={hint}>
        <Info size={12} /> {isLocal ? 'Local rewriting uses a limited set of reviewed phrase alternatives. It may leave your text unchanged.' : 'AI can make mistakes. Check the rewrite before replacing your text.'}{' '}
        {!isLocal && <button type="button" className={assistStyles.scopeBtn} style={{ flex: 'none', marginTop: 6 }} onClick={() => { cancel(); if (provider === 'anthropic') disconnectAnthropicKey(); else disconnectOpenAIKey(); setResult(null); }}>Remove my API key</button>}
      </p>
    </>
  );
}
