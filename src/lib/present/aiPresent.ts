/**
 * Optional AI help for presentations, using the person's own Anthropic or OpenAI key through the
 * shared structured-request helper. Replies must match a fixed JSON schema and are checked again
 * here; they only ever become plain text in existing boxes or an outline the person reviews.
 * Nothing is applied until the person accepts it, and accepting can be undone.
 */
import { RewriteError } from '../aiRewrite';
import { requestStructured, type AiProvider, type RequestOptions } from '../brand/aiStructured';
import { blockedReason, cached, cacheKey, recordOutcome, recordSend, remember } from './aiUsage';
import { clean, MAX_OUTLINE_SLIDES, OUTLINE_KINDS, validateOutline, type Outline } from './outline';

export const AI_MAX_SLIDES = 20;

const RULES = [
  'Write plain text only: no HTML, Markdown, code or emoji.',
  'Use British English spelling unless the person asks for another variety.',
  'Never invent facts: no prices, measurements, dates, quantities, statistics, names or quotations that are not in the text you are given.',
  'Where a fact is needed but not given, write a short placeholder in square brackets, for example [Add the price].',
  'Keep the names, numbers and technical terms you are given exactly as written.',
].join(' ');

const str = { type: 'string' } as const;
const strs = { type: 'array', items: str } as const;

const OUTLINE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['title', 'subtitle', 'slides'],
  properties: {
    title: str, subtitle: str,
    slides: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['kind', 'title', 'message', 'points', 'points2', 'labels', 'table', 'notes'],
      properties: {
        kind: { type: 'string', enum: OUTLINE_KINDS.map((k) => k.id) }, title: str, message: str, points: strs, points2: strs, labels: strs,
        table: { type: 'array', items: strs }, notes: str,
      },
    } },
  },
};

export type SlideAction = 'improve' | 'rewrite' | 'shorten' | 'expand' | 'simplify' | 'tone' | 'notes' | 'translate' | 'grammar' | 'alternative' | 'audience';
export const SLIDE_ACTIONS: Array<{ id: SlideAction; label: string; ask: string }> = [
  { id: 'improve', label: 'Improve this slide', ask: 'Make the slide clearer and better organised for an audience: a strong title, short parallel points.' },
  { id: 'rewrite', label: 'Rewrite more clearly', ask: 'Rewrite the text more clearly, keeping the meaning.' },
  { id: 'shorten', label: 'Shorten', ask: 'Make each box shorter: concise bullet points of at most about twelve words.' },
  { id: 'expand', label: 'Expand the explanations', ask: 'Add a little more explanation to each point, without adding new facts.' },
  { id: 'simplify', label: 'Simplify the language', ask: 'Use plain, everyday words a general audience understands.' },
  { id: 'tone', label: 'Change the tone', ask: 'Rewrite in the requested tone.' },
  { id: 'notes', label: 'Write speaker notes', ask: 'Write speaker notes (what to say) for this slide. Do not change the boxes: return each box’s text unchanged.' },
  { id: 'translate', label: 'Translate', ask: 'Translate every box and the notes into the requested language.' },
  { id: 'grammar', label: 'Check grammar and clarity', ask: 'Correct grammar, spelling and punctuation only. Change nothing else.' },
  { id: 'alternative', label: 'Suggest an alternative version', ask: 'Write a different version of the slide’s text with the same facts.' },
  { id: 'audience', label: 'Adapt for an audience', ask: 'Rewrite the slide for the audience described, in words they understand and in the order they care about. Keep every fact, figure, date and name exactly; add no new facts.' },
];

const SLIDE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['boxes', 'notes', 'summary'],
  properties: {
    boxes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: str, text: str } } },
    notes: str, summary: str,
  },
};

export interface SlideBox { id: string; role: string; text: string }
export interface SlideRequest { action: SlideAction; title: string; boxes: SlideBox[]; notes: string; tone?: string; language?: string; audience?: string }
export interface SlideReply { boxes: Array<{ id: string; text: string }>; notes: string; summary: string }

/** The exact text that will be sent for a slide request (shown to the person before sending). */
export function slideMessage(r: SlideRequest): string {
  const a = SLIDE_ACTIONS.find((x) => x.id === r.action)!;
  return [
    `Task: ${a.ask}${r.action === 'tone' && r.tone ? ` Tone: ${r.tone}.` : ''}${r.action === 'translate' && r.language ? ` Language: ${r.language}.` : ''}${r.action === 'audience' && r.audience ? ` Audience: ${r.audience}.` : ''}`,
    `Slide title: ${r.title || '(none)'}`,
    'Text boxes (keep each id; one line per bullet point):',
    ...r.boxes.map((b) => `[${b.id}] (${b.role})\n${b.text}`),
    `Speaker notes: ${r.notes || '(none)'}`,
  ].join('\n\n');
}

/** Checks a slide reply: only the boxes that were sent, plain text, sensible lengths. */
export function checkSlideReply(raw: string, r: SlideRequest): SlideReply {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { throw new RewriteError('invalid_response', 'The reply couldn’t be read. Try again.'); }
  const o = v as { boxes?: unknown; notes?: unknown; summary?: unknown };
  const sent = new Map(r.boxes.map((b) => [b.id, b]));
  const boxes: SlideReply['boxes'] = [];
  for (const b of Array.isArray(o.boxes) ? o.boxes : []) {
    const id = typeof b?.id === 'string' ? b.id : '';
    const orig = sent.get(id);
    if (!orig || boxes.some((x) => x.id === id) || typeof b.text !== 'string') continue;
    // eslint-disable-next-line no-control-regex -- strips control characters from AI replies
    const text = b.text.replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/[ \t]+\n/g, '\n').trim().slice(0, Math.max(400, orig.text.length * 4));
    if (text) boxes.push({ id, text });
  }
  const notes = typeof o.notes === 'string' ? o.notes.replace(/<[^>]*>/g, '').trim().slice(0, 10000) : '';
  if (!boxes.length && !notes) throw new RewriteError('invalid_response', 'The reply had no usable text. Try again.');
  return { boxes, notes, summary: clean(o.summary, 300) };
}

interface Run { action: string; provider: AiProvider; sent: string; options?: RequestOptions }
/** Sends one request through the usage controls: limit, gap, cache, history. */
async function controlled(run: Run, send: () => Promise<string>): Promise<{ reply: string; fromCache: boolean }> {
  const k = cacheKey(run.action, run.provider, run.sent);
  const hit = cached(k);
  if (hit) { recordOutcome({ action: run.action, provider: run.provider, sentChars: 0, receivedChars: 0, outcome: 'cached' }); return { reply: hit, fromCache: true }; }
  const blocked = blockedReason();
  if (blocked) throw new RewriteError('rate_limited', blocked);
  recordSend();
  try {
    const reply = await send();
    remember(k, reply);
    recordOutcome({ action: run.action, provider: run.provider, sentChars: run.sent.length, receivedChars: reply.length, outcome: 'ok' });
    return { reply, fromCache: false };
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === 'AbortError';
    recordOutcome({ action: run.action, provider: run.provider, sentChars: run.sent.length, receivedChars: 0, outcome: cancelled ? 'cancelled' : 'failed' });
    throw e;
  }
}

export async function requestSlideHelp(provider: AiProvider, r: SlideRequest, options: RequestOptions = {}): Promise<SlideReply & { fromCache: boolean }> {
  const message = slideMessage(r);
  const { reply, fromCache } = await controlled({ action: r.action, provider, sent: message }, () => requestStructured(provider, {
    system: `You help improve one presentation slide. Return the text for each box you were given, by its id. Bullet points are separate lines. ${RULES} Put a one-sentence description of what you changed in "summary".`,
    message, schema: SLIDE_SCHEMA, schemaName: 'slide_text', purpose: 'help with this slide',
  }, options));
  return { ...checkSlideReply(reply, r), fromCache };
}

/** The exact text that will be sent for an outline request. */
export function outlineMessage(brief: string, slides: number): string {
  return `Plan a presentation of about ${Math.min(AI_MAX_SLIDES, Math.max(3, slides))} slides from this description:\n\n${brief.trim().slice(0, 4000)}`;
}

export async function requestOutline(provider: AiProvider, brief: string, slides: number, options: RequestOptions = {}): Promise<Outline & { fromCache: boolean }> {
  const message = outlineMessage(brief, slides);
  const { reply, fromCache } = await controlled({ action: 'outline', provider, sent: message }, () => requestStructured(provider, {
    system: `You plan presentation outlines as data. Each slide has a kind (${OUTLINE_KINDS.map((k) => k.id).join(', ')}), a title, a one-line message, up to six short points, and speaker notes. A comparison uses points and points2 with labels for the two headings; statistics use points for the figures and points2 for what they mean; a table has rows with the first row as headings; a quotation uses message for the quote and labels for who said it. The first slide is a title slide; the last is usually a conclusion. ${RULES}`,
    message, schema: OUTLINE_SCHEMA, schemaName: 'presentation_outline', purpose: 'plan this presentation',
  }, options));
  let v: unknown;
  try { v = JSON.parse(reply); } catch { throw new RewriteError('invalid_response', 'The reply couldn’t be read. Try again.'); }
  const o = validateOutline({ ...(v as object), slides: ((v as { slides?: unknown[] }).slides ?? []).slice(0, Math.min(MAX_OUTLINE_SLIDES, AI_MAX_SLIDES)) });
  if (!o) throw new RewriteError('invalid_response', 'The reply had no usable slides. Try again.');
  return { ...o, fromCache };
}
