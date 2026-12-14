/**
 * AI rewriting with Claude, using the person's own Anthropic API key.
 *
 * KaiWriter has no server of its own here, so the browser calls the Anthropic
 * API directly. The key is kept in memory for this tab only: it is never saved
 * to storage, and is forgotten on sign-out, account switch or reload. Only the
 * text the person selected is sent, and only when they click a rewrite style.
 */
// Types only here: the SDK itself loads when a rewrite is requested, so it isn't part of the editor download.
import type Anthropic from '@anthropic-ai/sdk';
import { getStorageOwner } from './idb';
import {
  buildRewriteMessage,
  buildRewritePrompt,
  InvalidRewriteError,
  MAX_REWRITE_CHARS,
  parseRewriteReply,
  REWRITE_TOO_LONG_MESSAGE,
  type RewriteStyle,
} from './rewriteCore';

export { MAX_REWRITE_CHARS, REWRITE_STYLE_LABELS, REWRITE_STYLES, type RewriteStyle } from './rewriteCore';

export const AI_REWRITE_MODEL = 'claude-opus-5-5';
export const AI_KEY_EVENT = 'kaiwriter-ai-key-changed';
const TIMEOUT_MS = 90_000;

interface KeySession { apiKey: string; scope: string }
let session: KeySession | null = null;

export function connectAnthropicKey(apiKey: string): void {
  const key = apiKey.trim();
  if (!key || key.length > 500 || /\s/.test(key)) throw new Error('Paste your Anthropic API key. It starts with “sk-ant-”.');
  session = { apiKey: key, scope: getStorageOwner() };
  window.dispatchEvent(new Event(AI_KEY_EVENT));
}

export function disconnectAnthropicKey(): void {
  session = null;
  window.dispatchEvent(new Event(AI_KEY_EVENT));
}

export function anthropicKeyConnected(): boolean {
  return session?.scope === getStorageOwner();
}

/** The connected key, for other features that use the same consent rules (never stored). */
export function anthropicSessionKey(): string | null {
  return anthropicKeyConnected() ? session!.apiKey : null;
}

export type RewriteErrorCode = 'empty' | 'too_long' | 'no_key' | 'bad_key' | 'rate_limited' | 'refused' | 'timeout' | 'network' | 'invalid_response' | 'upstream';

export class RewriteError extends Error {
  readonly code: RewriteErrorCode;
  constructor(code: RewriteErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'RewriteError';
  }
}

export interface RewriteResult { rewrite: string; unchanged: boolean }

/**
 * Selected text as sent for rewriting: each paragraph (one line in the
 * plain-text map) separated by a blank line, empty paragraphs dropped.
 */
export function textForRewrite(selected: string): string {
  return selected.split('\n').map((p) => p.trim()).filter(Boolean).join('\n\n');
}

const REPLY_SCHEMA = {
  type: 'object',
  properties: { rewrite: { type: 'string' } },
  required: ['rewrite'],
  additionalProperties: false,
} as const;

export async function requestRewrite(
  text: string,
  style: RewriteStyle,
  options: { language?: string; signal?: AbortSignal; client?: Anthropic } = {},
): Promise<RewriteResult> {
  if (!text.trim()) throw new RewriteError('empty', 'Select some text to rewrite.');
  if (text.length > MAX_REWRITE_CHARS) throw new RewriteError('too_long', REWRITE_TOO_LONG_MESSAGE);
  const key = anthropicKeyConnected() ? session!.apiKey : null;
  if (!options.client && !key) throw new RewriteError('no_key', 'Add your Anthropic API key to use AI rewriting.');
  // The key is the person's own, typed into this page, so calling the API from the browser is intended.
  const { default: SDK } = await import('@anthropic-ai/sdk');
  const client = options.client ?? new SDK({ apiKey: key!, dangerouslyAllowBrowser: true, timeout: TIMEOUT_MS, maxRetries: 1 });

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model: AI_REWRITE_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
      system: buildRewritePrompt(style, options.language),
      messages: [{ role: 'user', content: buildRewriteMessage(text) }],
    }, { signal: options.signal });
  } catch (err) {
    if (err instanceof SDK.APIUserAbortError) throw new DOMException('The rewrite was cancelled.', 'AbortError');
    if (err instanceof SDK.AuthenticationError || err instanceof SDK.PermissionDeniedError) {
      throw new RewriteError('bad_key', 'Anthropic did not accept this API key. Check the key, or that its account has credit.');
    }
    if (err instanceof SDK.RateLimitError) throw new RewriteError('rate_limited', 'Anthropic’s request limit was reached. Wait a moment and try again.');
    if (err instanceof SDK.APIConnectionTimeoutError) throw new RewriteError('timeout', 'Claude took too long to reply. Try a shorter passage.');
    if (err instanceof SDK.APIConnectionError) throw new RewriteError('network', 'Couldn’t reach Anthropic. Check your connection.');
    if (err instanceof SDK.BadRequestError) throw new RewriteError('upstream', `Anthropic rejected the request: ${err.message}`.slice(0, 300));
    if (err instanceof SDK.APIError) throw new RewriteError('upstream', 'Anthropic had a problem with this request. Try again shortly.');
    throw err;
  }

  if (response.stop_reason === 'refusal') throw new RewriteError('refused', 'Claude declined to rewrite this text.');
  if (response.stop_reason === 'max_tokens') throw new RewriteError('invalid_response', 'The rewrite was cut off. Try a shorter passage.');
  const raw = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  try {
    return parseRewriteReply(raw, text, style);
  } catch (err) {
    if (err instanceof InvalidRewriteError) throw new RewriteError('invalid_response', err.message);
    throw err;
  }
}

export function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}
