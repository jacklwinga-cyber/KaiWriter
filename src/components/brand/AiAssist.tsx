import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AI_KEY_EVENT, anthropicKeyConnected, connectAnthropicKey, disconnectAnthropicKey } from '../../lib/aiRewrite';
import { DEFAULT_OPENAI_MODEL, connectOpenAIKey, disconnectOpenAIKey, openAIKeyConnected, openAIModel } from '../../lib/aiRewriteOpenAI';
import { AI_PROVIDER_NAME as NAME, type AiProvider } from '../../lib/brand/aiStructured';

const connectedFor = (p: AiProvider) => (p === 'anthropic' ? anthropicKeyConnected() : openAIKeyConnected());

/**
 * The brand studio's optional AI helpers share this panel. Nothing is sent until a key is added,
 * the consent box is ticked and the button is pressed; then only the lines shown under
 * "What will be sent" are sent. The key stays in memory for this tab.
 */
export function AiAssist({ summary, intro, sent, children, actionLabel, blocked, run }: {
  summary: string; intro: string; sent: Array<[string, string]>; children?: ReactNode;
  actionLabel: (assistant: string) => string;
  /** Why the request can't be sent yet (shown instead of sending), or ''. */
  blocked?: string;
  run: (provider: AiProvider, signal: AbortSignal) => Promise<string>;
}) {
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<AiProvider>(() => (openAIKeyConnected() && !anthropicKeyConnected() ? 'openai' : 'anthropic'));
  const [connected, setConnected] = useState(() => connectedFor(provider));
  const [key, setKey] = useState('');
  const [model, setModel] = useState(DEFAULT_OPENAI_MODEL);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    const sync = () => setConnected(connectedFor(provider));
    window.addEventListener(AI_KEY_EVENT, sync);
    return () => { window.removeEventListener(AI_KEY_EVENT, sync); abort.current?.abort(); };
  }, [provider]);
  const pick = (p: AiProvider) => { setProvider(p); setConnected(connectedFor(p)); setConsent(false); setMsg(''); };
  const connect = () => {
    try { if (provider === 'anthropic') connectAnthropicKey(key); else connectOpenAIKey(key, model); setKey(''); setMsg(''); setConnected(true); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'That key could not be used.'); }
  };
  const disconnect = () => { if (provider === 'anthropic') disconnectAnthropicKey(); else disconnectOpenAIKey(); setConnected(false); setConsent(false); };
  const go = async () => {
    if (!consent) { setMsg(`Tick the box to allow sending the lines above to ${NAME[provider]} first.`); return; }
    if (blocked) { setMsg(blocked); return; }
    setBusy(true); setMsg(`Asking ${NAME[provider]}…`);
    abort.current = new AbortController();
    try { setMsg(await run(provider, abort.current.signal)); }
    catch (e) { setMsg(e instanceof DOMException && e.name === 'AbortError' ? 'Cancelled.' : e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); abort.current = null; }
  };
  return (
    <details className="kw-brand-ai" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{summary}</summary>
      <div className="kw-brand-ai-body">
        <p className="kw-ds-hint">{intro} Your account with that service is charged. The key stays in this tab only: it isn’t saved, and it’s forgotten when you reload.</p>
        {children}
        <label>Service<select value={provider} disabled={busy} onChange={(e) => pick(e.target.value as AiProvider)}><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></label>
        {!connected ? <>
          <label>{provider === 'anthropic' ? 'Anthropic API key' : 'OpenAI API key'}<input type="password" autoComplete="off" spellCheck={false} value={key} placeholder={provider === 'anthropic' ? 'sk-ant-…' : 'sk-…'} onChange={(e) => setKey(e.target.value)} /></label>
          {provider === 'openai' && <label>Model<input value={model} onChange={(e) => setModel(e.target.value)} /></label>}
          <button type="button" disabled={!key.trim()} onClick={connect}>Add key</button>
        </> : <>
          <p className="kw-ds-hint">Key added for {NAME[provider]}{provider === 'openai' ? ` (model ${openAIModel()})` : ''}. <button type="button" className="kw-brand-link" onClick={disconnect}>Remove my API key</button></p>
          <div className="kw-brand-ai-sent" aria-label="What will be sent">
            <b>What will be sent</b>
            {sent.map(([k, v]) => <span key={k}>{k}: {v ? `${v.slice(0, 160)}${v.length > 160 ? '…' : ''}` : '—'}</span>)}
          </div>
          <label className="kw-brand-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Allow sending the lines above to {NAME[provider]}. Nothing else from your brand or documents is sent.</label>
          <div className="kw-brand-ai-actions">
            <button type="button" className="kw-brand-primary" disabled={busy || !consent} onClick={() => void go()}>{busy ? 'Waiting…' : actionLabel(provider === 'anthropic' ? 'Claude' : 'OpenAI')}</button>
            {busy && <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>}
          </div>
        </>}
        {msg && <p role="status" className="kw-ds-hint">{msg}</p>}
      </div>
    </details>
  );
}
