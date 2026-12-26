/**
 * KaiPresent's controls on optional AI requests (the person's own Anthropic or OpenAI key):
 * a daily limit and a minimum gap between requests on this device, a short-lived cache so the
 * same request is never sent twice, and a usage history. Nothing here starts a request: requests
 * are only sent when the person presses a button after agreeing to what is sent.
 *
 * Token counts are estimates from the length of the text (about four characters a token). The
 * provider's own dashboard is the only record of what was billed.
 */
import { getStorageOwner } from '../idb';

export const DEFAULT_DAILY_LIMIT = 20;
export const MAX_DAILY_LIMIT = 200;
export const MIN_GAP_MS = 8000;
const HISTORY_MAX = 50;
const CACHE_MS = 30 * 60 * 1000;

export interface UsageEntry { at: number; action: string; provider: string; sentChars: number; receivedChars: number; outcome: 'ok' | 'failed' | 'cancelled' | 'cached' }
interface State { limit: number; day: string; used: number; last: number; history: UsageEntry[] }

const key = () => `kaiwriter-kaipresent-ai:${getStorageOwner()}`;
const today = (now: number) => new Date(now).toISOString().slice(0, 10);

export function readUsage(now = Date.now()): State {
  let s: Partial<State> = {};
  try { s = JSON.parse(localStorage.getItem(key()) ?? '{}') as Partial<State>; } catch { /* fresh */ }
  const limit = Number.isFinite(s.limit) ? Math.max(0, Math.min(MAX_DAILY_LIMIT, Math.round(s.limit!))) : DEFAULT_DAILY_LIMIT;
  const day = today(now);
  const history = Array.isArray(s.history) ? s.history.filter((h) => h && typeof h.at === 'number').slice(0, HISTORY_MAX) : [];
  return { limit, day, used: s.day === day ? Math.max(0, Number(s.used) || 0) : 0, last: Number(s.last) || 0, history };
}
function write(s: State) { try { localStorage.setItem(key(), JSON.stringify(s)); } catch { /* storage full or blocked */ } }

export function setDailyLimit(n: number): State {
  const s = readUsage();
  const next = { ...s, limit: Math.max(0, Math.min(MAX_DAILY_LIMIT, Math.round(Number.isFinite(n) ? n : DEFAULT_DAILY_LIMIT))) };
  write(next);
  return next;
}

/** Why a request can't be sent now, or '' when it can. */
export function blockedReason(now = Date.now()): string {
  const s = readUsage(now);
  if (s.limit === 0) return 'AI requests are turned off: the daily limit is 0.';
  if (s.used >= s.limit) return `Today’s limit of ${s.limit} AI request${s.limit === 1 ? '' : 's'} on this device is used up. Change the limit below, or try again tomorrow.`;
  const wait = s.last + MIN_GAP_MS - now;
  if (wait > 0) return `Wait ${Math.ceil(wait / 1000)} more second${wait > 1000 ? 's' : ''} before the next request.`;
  return '';
}

/** Counts a request before it is sent (a provider may charge even when the reply fails). */
export function recordSend(now = Date.now()): void {
  const s = readUsage(now);
  write({ ...s, used: s.used + 1, last: now });
}
export function recordOutcome(e: Omit<UsageEntry, 'at'>, now = Date.now()): void {
  const s = readUsage(now);
  write({ ...s, history: [{ ...e, at: now }, ...s.history].slice(0, HISTORY_MAX) });
}
export function clearHistory(): State { const s = readUsage(); const next = { ...s, history: [] }; write(next); return next; }

export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

// The same request (action, provider and text) within half an hour reuses the first reply.
const cache = new Map<string, { at: number; reply: string }>();
export function cacheKey(...parts: string[]): string {
  let h = 2166136261;
  const s = parts.join('\u0000');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${(h >>> 0).toString(36)}:${s.length}`;
}
export function cached(k: string, now = Date.now()): string | null {
  const c = cache.get(k);
  if (!c) return null;
  if (now - c.at > CACHE_MS) { cache.delete(k); return null; }
  return c.reply;
}
export function remember(k: string, reply: string, now = Date.now()): void {
  cache.set(k, { at: now, reply });
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
}

/** Figures (prices, percentages, counts, dates) in a text. */
export function figures(text: string): string[] {
  return [...new Set((text.match(/[£$€]\s?\d[\d,.]*(?:\s?(?:k|m|bn)\b)?|\d[\d,.]*\s?%|\b\d[\d,.]*\b/gi) ?? []).map((f) => f.trim().replace(/[.,]$/, '')))].slice(0, 50);
}
const digits = (f: string) => f.replace(/[^\d.]/g, '').replace(/\.$/, '');
/** Figures in a reply that were not in what was sent: the AI may have made them up. */
export function unverifiedFigures(reply: string, sent: string): string[] {
  const known = new Set(figures(sent).map(digits));
  return figures(reply).filter((f) => !known.has(digits(f)));
}
