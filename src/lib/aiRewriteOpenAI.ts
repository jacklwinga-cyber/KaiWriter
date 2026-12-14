/**
 * AI rewriting with OpenAI, using the person's own OpenAI API key. Same
 * rules as the Claude path in aiRewrite.ts: the key is kept in memory for
 * this tab only, never saved; only the selected text is sent, and only
 * when the person clicks a style after ticking the consent box. Responses
 * are not stored by OpenAI (`store: false`).
 */
import { getStorageOwner } from './idb';
import {
  buildRewriteMessage, buildRewritePrompt, InvalidRewriteError, MAX_REWRITE_CHARS, maxOutputTokensFor,
  parseRewriteReply, REWRITE_TOO_LONG_MESSAGE, type RewriteStyle,
} from './rewriteCore';
import { AI_KEY_EVENT, RewriteError, type RewriteResult } from './aiRewrite';

/** The model the person picks; this default matches the KaiKeys writing service. Check it is available to the key's account. */
export const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';
const ENDPOINT = 'https://api.openai.com/v1/responses';
const TIMEOUT_MS = 90_000;

interface KeySession { apiKey: string; scope: string; model: string }
let session: KeySession | null = null;

export function connectOpenAIKey(apiKey: string, model = DEFAULT_OPENAI_MODEL): void {
  const key = apiKey.trim();
  if (!key || key.length > 500 || /\s/.test(key) || !key.startsWith('sk-')) throw new Error('Paste your OpenAI API key. It starts with “sk-”.');
  const name = model.trim() || DEFAULT_OPENAI_MODEL;
  if (!/^[\w.:-]{1,80}$/.test(name)) throw new Error('Enter a model name such as the one shown in your OpenAI dashboard.');
  session = { apiKey: key, scope: getStorageOwner(), model: name };
  window.dispatchEvent(new Event(AI_KEY_EVENT));
}

export function disconnectOpenAIKey(): void {
  session = null;
  window.dispatchEvent(new Event(AI_KEY_EVENT));
}

export function openAIKeyConnected(): boolean {
  return session?.scope === getStorageOwner();
}

/** The connected key and model, for other features that use the same consent rules (never stored). */
export function openAISessionKey(): { apiKey: string; model: string } | null {
  return openAIKeyConnected() ? { apiKey: session!.apiKey, model: session!.model } : null;
}

export function openAIModel(): string {
  return openAIKeyConnected() ? session!.model : DEFAULT_OPENAI_MODEL;
}

const REPLY_SCHEMA = {
  type: 'object',
  properties: { rewrite: { type: 'string' } },
  required: ['rewrite'],
  additionalProperties: false,
} as const;

interface ResponsesReply {
  status?: string;
  error?: { code?: string; message?: string } | null;
  output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string; refusal?: string }> }>;
}

export async function requestOpenAIRewrite(
  text: string,
  style: RewriteStyle,
  options: { language?: string; signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<RewriteResult> {
  if (!text.trim()) throw new RewriteError('empty', 'Select some text to rewrite.');
  if (text.length > MAX_REWRITE_CHARS) throw new RewriteError('too_long', REWRITE_TOO_LONG_MESSAGE);
  if (!openAIKeyConnected()) throw new RewriteError('no_key', 'Add your OpenAI API key to use AI rewriting.');
  const { apiKey, model } = session!;
  const doFetch = options.fetchImpl ?? fetch;
  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS);

  let response: Response;
  try {
    response = await doFetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal,
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: maxOutputTokensFor(style),
        instructions: buildRewritePrompt(style, options.language),
        input: buildRewriteMessage(text),
        text: { format: { type: 'json_schema', name: 'rewrite', schema: REPLY_SCHEMA, strict: true } },
      }),
    });
  } catch (err) {
    if (options.signal?.aborted) throw new DOMException('The rewrite was cancelled.', 'AbortError');
    if (err instanceof DOMException && err.name === 'TimeoutError') throw new RewriteError('timeout', 'OpenAI took too long to reply. Try a shorter passage.');
    throw new RewriteError('network', 'Couldn’t reach OpenAI. Check your connection.');
  }

  if (!response.ok) {
    let code = '';
    try { code = ((await response.json()) as ResponsesReply).error?.code ?? ''; } catch { /* no body */ }
    // Fixed messages only: provider bodies can echo request details.
    if (response.status === 401 || response.status === 403) throw new RewriteError('bad_key', 'OpenAI did not accept this API key.');
    if (code === 'insufficient_quota') throw new RewriteError('rate_limited', 'This OpenAI account needs API credit or a higher billing limit.');
    if (response.status === 429) throw new RewriteError('rate_limited', 'OpenAI’s request limit was reached. Wait a moment and try again.');
    if (response.status === 404 || code === 'model_not_found') throw new RewriteError('upstream', `This key can’t use the model “${model}”. Remove the key and add it again with a model from your OpenAI dashboard.`);
    throw new RewriteError('upstream', 'OpenAI had a problem with this request. Try again shortly.');
  }

  let reply: ResponsesReply;
  try { reply = (await response.json()) as ResponsesReply; } catch { throw new RewriteError('invalid_response', 'OpenAI sent a reply KaiWriter couldn’t read.'); }
  const parts = (reply.output ?? []).filter((item) => item.type === 'message').flatMap((item) => item.content ?? []);
  if (parts.some((p) => p.type === 'refusal')) throw new RewriteError('refused', 'OpenAI declined to rewrite this text.');
  if (reply.status !== 'completed') throw new RewriteError('invalid_response', 'The rewrite was cut off. Try a shorter passage.');
  const raw = parts.filter((p) => p.type === 'output_text').map((p) => p.text ?? '').join('');
  try {
    return parseRewriteReply(raw, text, style);
  } catch (err) {
    if (err instanceof InvalidRewriteError) throw new RewriteError('invalid_response', err.message);
    throw err;
  }
}
