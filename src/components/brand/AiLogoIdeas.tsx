import { useEffect, useRef, useState } from 'react';
import { AI_KEY_EVENT, anthropicKeyConnected, connectAnthropicKey, disconnectAnthropicKey } from '../../lib/aiRewrite';
import { DEFAULT_OPENAI_MODEL, connectOpenAIKey, disconnectOpenAIKey, openAIKeyConnected, openAIModel } from '../../lib/aiRewriteOpenAI';
import type { LogoConcept } from '../../lib/brand/creative';
import type { AiProvider, LogoBrief } from '../../lib/brand/aiLogoIdeas';

const NAME: Record<AiProvider, string> = { anthropic: 'Anthropic (Claude)', openai: 'OpenAI' };
const connectedFor = (p: AiProvider) => (p === 'anthropic' ? anthropicKeyConnected() : openAIKeyConnected());

/**
 * Optional AI logo directions. Nothing is sent until a key is added, the consent box is
 * ticked and the button is pressed; then only the brief shown here is sent.
 */
export function AiLogoIdeas({ brief, onIdeas }: { brief: LogoBrief; onIdeas: (c: LogoConcept[]) => void }) {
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
  const run = async () => {
    if (!consent) { setMsg(`Tick the box to allow sending the brief to ${NAME[provider]} first.`); return; }
    setBusy(true); setMsg(`Asking ${NAME[provider]}…`);
    abort.current = new AbortController();
    try {
      const { requestLogoIdeas } = await import('../../lib/brand/aiLogoIdeas');
      const ideas = await requestLogoIdeas(provider, brief, { signal: abort.current.signal });
      onIdeas(ideas);
      setMsg(`${ideas.length} AI ideas added at the start of the logo concepts.`);
    } catch (e) {
      setMsg(e instanceof DOMException && e.name === 'AbortError' ? 'Cancelled.' : e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally { setBusy(false); abort.current = null; }
  };
  return (
    <details className="kw-brand-ai" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>AI ideas (optional, uses your own API key)</summary>
      <div className="kw-brand-ai-body">
        <p className="kw-ds-hint">Asks Claude or OpenAI for four more logo directions, which KaiWriter then draws. Your account with that service is charged. The key stays in this tab only: it isn’t saved, and it’s forgotten when you reload.</p>
        <label>Service<select value={provider} disabled={busy} onChange={(e) => pick(e.target.value as AiProvider)}><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></label>
        {!connected ? <>
          <label>{provider === 'anthropic' ? 'Anthropic API key' : 'OpenAI API key'}<input type="password" autoComplete="off" spellCheck={false} value={key} placeholder={provider === 'anthropic' ? 'sk-ant-…' : 'sk-…'} onChange={(e) => setKey(e.target.value)} /></label>
          {provider === 'openai' && <label>Model<input value={model} onChange={(e) => setModel(e.target.value)} /></label>}
          <button type="button" disabled={!key.trim()} onClick={connect}>Add key</button>
        </> : <>
          <p className="kw-ds-hint">Key added for {NAME[provider]}{provider === 'openai' ? ` (model ${openAIModel()})` : ''}. <button type="button" className="kw-brand-link" onClick={disconnect}>Remove my API key</button></p>
          <div className="kw-brand-ai-sent" aria-label="What will be sent">
            <b>What will be sent</b>
            <span>Name: {brief.name || '—'}</span><span>Industry: {brief.industry || '—'}</span><span>Tagline: {brief.tagline || '—'}</span><span>Description: {brief.description ? `${brief.description.slice(0, 160)}${brief.description.length > 160 ? '…' : ''}` : '—'}</span>
          </div>
          <label className="kw-brand-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Allow sending the brief above to {NAME[provider]}. Nothing else from your brand or documents is sent.</label>
          <div className="kw-brand-ai-actions">
            <button type="button" className="kw-brand-primary" disabled={busy || !consent} onClick={() => void run()}>{busy ? 'Waiting for ideas…' : `Get ideas from ${provider === 'anthropic' ? 'Claude' : 'OpenAI'}`}</button>
            {busy && <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>}
          </div>
        </>}
        {msg && <p role="status" className="kw-ds-hint">{msg}</p>}
      </div>
    </details>
  );
}
