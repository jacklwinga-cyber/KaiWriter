/**
 * One set of controls for every optional AI request in KaiWriter (the person's own Anthropic or
 * OpenAI key): Rewrite with AI, KaiPresent, KaiStudio and Brand. One daily limit and a minimum gap
 * between requests on this device, a short-lived cache so the same request is not sent twice, and
 * a usage history. Nothing here starts a request: requests are only sent when the person presses a
 * button after agreeing to what is sent.
 *
 * Token counts are estimates from the length of the text (about four characters a token). The
 * provider's own dashboard is the only record of what was billed.
 */
import { getStorageOwner } from '../idb';
import { RewriteError } from '../aiRewrite';

export const DEFAULT_DAILY_LIMIT = 20;
export const MAX_DAILY_LIMIT = 200;
export const MIN_GAP_MS = 8000;
const HISTORY_MAX = 50;
const CACHE_MS = 30 * 60 * 1000;

export interface UsageEntry { at: number; action: string; provider: string; sentChars: number; receivedChars: number; outcome: 'ok' | 'failed' | 'cancelled' | 'cached' }
interface State { limit: number; day: string; used: number; last: number; history: UsageEntry[] }

const key = () => `kaiwriter-ai-usage:${getStorageOwner()}`;
// Before one shared limit, KaiPresent and KaiStudio each kept their own count.
const OLD_KEYS = ['kaiwriter-kaipresent-ai', 'kaiwriter-kaistudio-ai'];
const today = (now: number) => new Date(now).toISOString().slice(0, 10);

export function readUsage(now = Date.now()): State {
  let s: Partial<State> = {};
  try {
    const raw = localStorage.getItem(key());
    if (raw !== null) s = JSON.parse(raw) as Partial<State>;
    else s = migrateOld();
  } catch { /* fresh */ }
  const limit = Number.isFinite(s.limit) ? Math.max(0, Math.min(MAX_DAILY_LIMIT, Math.round(s.limit!))) : DEFAULT_DAILY_LIMIT;
  const day = today(now);
  const history = Array.isArray(s.history) ? s.history.filter((h) => h && typeof h.at === 'number').slice(0, HISTORY_MAX) : [];
  return { limit, day, used: s.day === day ? Math.max(0, Number(s.used) || 0) : 0, last: Number(s.last) || 0, history };
}
/** Combines the older per-feature counts the first time: the lower limit, today's use added up. */
function migrateOld(): Partial<State> {
  const day = today(Date.now());
  const olds = OLD_KEYS.map((k) => { try { return JSON.parse(localStorage.getItem(`${k}:${getStorageOwner()}`) ?? 'null') as Partial<State> | null; } catch { return null; } }).filter((o): o is Partial<State> => !!o);
  if (!olds.length) return {};
  const limits = olds.map((o) => o.limit).filter((l): l is number => Number.isFinite(l));
  return {
    limit: limits.length ? Math.min(...limits) : undefined,
    day,
    used: olds.reduce((n, o) => n + (o.day === day ? Math.max(0, Number(o.used) || 0) : 0), 0),
    last: Math.max(0, ...olds.map((o) => Number(o.last) || 0)),
    history: olds.flatMap((o) => (Array.isArray(o.history) ? o.history : [])).sort((a, b) => b.at - a.at),
  };
}
function write(s: State) { try { localStorage.setItem(key(), JSON.stringify(s)); } catch { /* storage full or blocked */ } }

export function setDailyLimit(n: number, now = Date.now()): State {
  const s = readUsage(now);
  const next = { ...s, limit: Math.max(0, Math.min(MAX_DAILY_LIMIT, Math.round(Number.isFinite(n) ? n : DEFAULT_DAILY_LIMIT))) };
  write(next);
  return next;
}

/** Why a request can't be sent now, or '' when it can. Some requests (pictures) count as several. */
export function blockedReason(now = Date.now(), units = 1): string {
  const s = readUsage(now);
  if (s.limit === 0) return 'AI requests are turned off: the daily limit is 0.';
  if (s.used + units > s.limit) return `Today’s limit of ${s.limit} AI request${s.limit === 1 ? '' : 's'} on this device is used up. Change the limit below, or try again tomorrow.`;
  const wait = s.last + MIN_GAP_MS - now;
  if (wait > 0) return `Wait ${Math.ceil(wait / 1000)} more second${wait > 1000 ? 's' : ''} before the next request.`;
  return '';
}

/** Counts a request before it is sent (a provider may charge even when the reply fails). */
export function recordSend(now = Date.now(), units = 1): void {
  const s = readUsage(now);
  write({ ...s, used: s.used + units, last: now });
}
export function recordOutcome(e: Omit<UsageEntry, 'at'>, now = Date.now()): void {
  const s = readUsage(now);
  write({ ...s, history: [{ ...e, at: now }, ...s.history].slice(0, HISTORY_MAX) });
}
export function clearHistory(): State { const s = readUsage(); const next = { ...s, history: [] }; write(next); return next; }

export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

// The same request (action, provider and text) within half an hour reuses the first reply.
const cache = new Map<string, { at: number; reply: unknown }>();
export function cacheKey(...parts: string[]): string {
  let h = 2166136261;
  const s = parts.join('\u0000');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${(h >>> 0).toString(36)}:${s.length}`;
}
export function cached(k: string, now = Date.now()): unknown {
  const c = cache.get(k);
  if (!c) return null;
  if (now - c.at > CACHE_MS) { cache.delete(k); return null; }
  return c.reply;
}
export function remember(k: string, reply: unknown, now = Date.now()): void {
  cache.set(k, { at: now, reply });
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
}

export interface GuardedRun { action: string; provider: string; sent: string }
export interface GuardOptions {
  /** Reuse the reply to the same request within half an hour (off for "try another wording"). */
  cache?: boolean;
  /** How many requests this counts as against the daily limit. */
  units?: number;
}
/** Sends one request through the usage controls: limit, gap, cache, history. */
export async function guarded<T = string>(run: GuardedRun, send: () => Promise<T>, options: GuardOptions = {}): Promise<{ reply: T; fromCache: boolean }> {
  const useCache = options.cache ?? true;
  const units = options.units ?? 1;
  const k = cacheKey(run.action, run.provider, run.sent);
  const hit = useCache ? (cached(k) as T | null) : null;
  if (hit !== null) { recordOutcome({ action: run.action, provider: run.provider, sentChars: 0, receivedChars: 0, outcome: 'cached' }); return { reply: hit, fromCache: true }; }
  const blocked = blockedReason(Date.now(), units);
  if (blocked) throw new RewriteError('rate_limited', blocked);
  recordSend(Date.now(), units);
  try {
    const reply = await send();
    if (useCache) remember(k, reply);
    const receivedChars = typeof reply === 'string' ? reply.length : JSON.stringify(reply ?? '').length;
    recordOutcome({ action: run.action, provider: run.provider, sentChars: run.sent.length, receivedChars, outcome: 'ok' });
    return { reply, fromCache: false };
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === 'AbortError';
    recordOutcome({ action: run.action, provider: run.provider, sentChars: run.sent.length, receivedChars: 0, outcome: cancelled ? 'cancelled' : 'failed' });
    throw e;
  }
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
