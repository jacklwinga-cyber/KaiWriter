/**
 * One structured (JSON-schema) request to the person's own Anthropic or OpenAI key, shared by
 * the brand studio's optional AI helpers. The caller builds the message (only what the person
 * agreed to send) and checks the reply; this module only handles the two services and their
 * errors, in plain English.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { AI_REWRITE_MODEL, RewriteError, anthropicSessionKey } from '../aiRewrite';
import { openAISessionKey } from '../aiRewriteOpenAI';

export type AiProvider = 'anthropic' | 'openai';
export const AI_PROVIDER_NAME: Record<AiProvider, string> = { anthropic: 'Anthropic (Claude)', openai: 'OpenAI' };
const TIMEOUT_MS = 90_000;

export interface StructuredRequest {
  system: string;
  message: string;
  schema: Record<string, unknown>;
  schemaName: string;
  /** What the request is for, in a few words, for refusal messages ("suggest logos"). */
  purpose: string;
}
export interface RequestOptions { signal?: AbortSignal; client?: Anthropic; fetchImpl?: typeof fetch }

/** Sends the request and returns the reply text (JSON matching the schema). Throws RewriteError on failure. */
export async function requestStructured(provider: AiProvider, r: StructuredRequest, options: RequestOptions = {}): Promise<string> {
  if (provider === 'anthropic') {
    const key = anthropicSessionKey();
    if (!options.client && !key) throw new RewriteError('no_key', 'Add your Anthropic API key first.');
    const { default: SDK } = await import('@anthropic-ai/sdk');
    // The key is the person's own, typed into this page, so calling the API from the browser is intended.
    const client = options.client ?? new SDK({ apiKey: key!, dangerouslyAllowBrowser: true, timeout: TIMEOUT_MS, maxRetries: 1 });
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create({
        model: AI_REWRITE_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: r.schema } },
        system: r.system,
        messages: [{ role: 'user', content: r.message }],
      }, { signal: options.signal });
    } catch (err) {
      if (err instanceof SDK.APIUserAbortError) throw new DOMException('Cancelled.', 'AbortError');
      if (err instanceof SDK.AuthenticationError || err instanceof SDK.PermissionDeniedError) throw new RewriteError('bad_key', 'Anthropic did not accept this API key. Check the key, or that its account has credit.');
      if (err instanceof SDK.RateLimitError) throw new RewriteError('rate_limited', 'Anthropic’s request limit was reached. Wait a moment and try again.');
      if (err instanceof SDK.APIConnectionTimeoutError) throw new RewriteError('timeout', 'Claude took too long to reply. Try again.');
      if (err instanceof SDK.APIConnectionError) throw new RewriteError('network', 'Couldn’t reach Anthropic. Check your connection.');
      if (err instanceof SDK.APIError) throw new RewriteError('upstream', 'Anthropic had a problem with this request. Try again shortly.');
      throw err;
    }
    if (response.stop_reason === 'refusal') throw new RewriteError('refused', `Claude declined to ${r.purpose} for this description.`);
    if (response.stop_reason === 'max_tokens') throw new RewriteError('invalid_response', 'The reply was cut off. Try again.');
    return response.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('');
  }
  const s = openAISessionKey();
  if (!s) throw new RewriteError('no_key', 'Add your OpenAI API key first.');
  const doFetch = options.fetchImpl ?? fetch;
  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  try {
    res = await doFetch('https://api.openai.com/v1/responses', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.apiKey}` },
      body: JSON.stringify({ model: s.model, store: false, max_output_tokens: 4000, instructions: r.system, input: r.message, text: { format: { type: 'json_schema', name: r.schemaName, schema: r.schema, strict: true } } }),
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException('Cancelled.', 'AbortError');
    throw new RewriteError('network', 'Couldn’t reach OpenAI. Check your connection.');
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new RewriteError('bad_key', 'OpenAI did not accept this API key.');
    if (res.status === 429) throw new RewriteError('rate_limited', 'OpenAI’s request limit was reached, or the account needs credit.');
    if (res.status === 404) throw new RewriteError('upstream', `This key can’t use the model “${s.model}”.`);
    throw new RewriteError('upstream', 'OpenAI had a problem with this request. Try again shortly.');
  }
  const reply = (await res.json().catch(() => ({}))) as { status?: string; output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }> };
  const parts = (reply.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
  if (parts.some((p) => p.type === 'refusal')) throw new RewriteError('refused', `OpenAI declined to ${r.purpose} for this description.`);
  if (reply.status !== 'completed') throw new RewriteError('invalid_response', 'The reply was cut off. Try again.');
  return parts.filter((p) => p.type === 'output_text').map((p) => p.text ?? '').join('');
}
