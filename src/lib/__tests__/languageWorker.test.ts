import { describe, expect, it, vi, afterEach } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { ProofContext } from '../offlineProofreading';
import { splitIntoChunks, proofreadDocument, spellingFindings, editDistance, rankSuggestions } from '../../../packages/kaiproofread/src/index';

const ctx = (over: Partial<ProofContext> = {}): ProofContext => ({ language: 'en-GB', prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true, ...over });
const run = async (req: Parameters<typeof handleLanguageRequest>[0]) => { const out: LanguageReply[] = []; await handleLanguageRequest(req, (r) => out.push(r)); return out; };

describe('professional contextual proofreading in the document worker', () => {
  it('finds new review suggestions at the correct UTF-16 offsets across chunks', async () => {
    const text = '😀 Please confirm weather you can attend.\nI look forward to hear from you.\nI have been waiting since three hours.';
    const replies = await run({ id: 73, op: 'document', text, ctx: ctx(), chunkSize: 40 });
    const issues = replies.flatMap(r => 'issues' in r ? r.issues : []).filter(f => ['context-whether-clause', 'context-gerund-complement', 'context-duration-for'].includes(f.rule ?? ''));
    expect(issues.map(f => f.suggestions[0])).toEqual(['whether', 'hearing', 'for']);
    for (const f of issues) expect(text.slice(f.offset, f.offset + f.length)).toBe(f.original);
    expect(replies.some(r => 'done' in r)).toBe(true);
  });
  it('uses the document dialect when proposing a gerund', async () => {
    const text = 'I apologise for cancel the appointment.';
    for (const [language, replacement] of [['en-GB', 'cancelling'], ['en-US', 'canceling']]) {
      const replies = await run({ id: 74, op: 'document', text, ctx: ctx({ language }) });
      const issue = replies.flatMap(r => 'issues' in r ? r.issues : []).find(f => f.rule === 'context-gerund-object');
      expect(issue?.suggestions).toEqual([replacement]);
    }
  });
});

describe('chunking', () => {
  it('splits at paragraph breaks, keeps every character, and never cuts a sentence', () => {
    const para = 'The committee met on Monday. It agreed the plan.\n';
    const text = para.repeat(400);
    const chunks = splitIntoChunks(text, 1000);
    expect(chunks.length).toBeGreaterThan(10);
    expect(chunks.map((c) => c.text).join('')).toBe(text);
    for (const c of chunks) { expect(text.slice(c.start, c.start + c.text.length)).toBe(c.text); expect(c.text.endsWith('\n')).toBe(true); }
  });
  it('falls back to sentence ends, then spaces, in text without line breaks', () => {
    const text = 'One short sentence here. '.repeat(200);
    for (const c of splitIntoChunks(text, 500)) expect(c.text.endsWith('. ')).toBe(true);
    const words = 'word '.repeat(500);
    for (const c of splitIntoChunks(words, 500).slice(0, -1)) expect(c.text.endsWith(' ')).toBe(true);
  });
  it('proofreadDocument gives the same findings as one pass, with whole-text offsets', () => {
    const text = 'We could of left early. It took a hour.\n'.repeat(50);
    const whole = [...proofreadDocument(text, { chunkSize: 300, limit: 10000 })].flatMap((p) => p.findings);
    expect(whole.length).toBe(100);
    for (const f of whole) expect(text.slice(f.offset, f.offset + f.length)).toBe(f.original);
  });
});

describe('dictionary spelling in the engine', () => {
  const dict = { correct: (w: string) => ['the', 'received', 'receive', 'colour', 'it', 'meeting'].includes(w.toLowerCase()), suggest: (w: string) => (w.toLowerCase() === 'teh' ? ['ten', 'the', 'tech'] : w.toLowerCase() === 'recieve' ? ['relieve', 'receive'] : []) };
  it('ranks the closest suggestion first and keeps the capital', () => {
    const f = spellingFindings('Teh meeting. I recieve it.', dict);
    expect(f.map((x) => [x.original, x.suggestions[0]])).toEqual([['Teh', 'The'], ['recieve', 'receive']]);
    expect(editDistance('teh', 'the')).toBe(1);
    expect(rankSuggestions('teh', ['ten', 'the'], (w) => (w === 'the' ? 1 : 900))[0]).toBe('the');
  });
  it('skips links, e-mail addresses, code, acronyms, names with inner capitals and words beside digits', () => {
    const planted = { correct: (w: string) => !['exampel', 'docz', 'funcx', 'nasax', 'kaiwritr', 'iphonx', 'rdx', 'mispelt'].includes(w.toLowerCase()), suggest: () => ['x'] };
    const text = 'See https://exampel.com/docz or mail jo@exampel.org, run `funcx()`, ask NASAX, use KaiWritr or iPhonx, the 3rdx item is mispelt.';
    expect(spellingFindings(text, planted).map((f) => f.original)).toEqual(['mispelt']);
  });
  it('honours accepted words without regard to case', () => {
    expect(spellingFindings('Prowire is here', dict, { accepted: ['prowire', 'is', 'here'] })).toEqual([]);
  });
  it('accepts company abbreviations such as plc and Ltd', () => {
    expect(spellingFindings('Acme plc and Smith Ltd met', dict, { accepted: ['acme', 'and', 'smith', 'met'] })).toEqual([]);
  });
});

describe('background language worker', () => {
  it('checks a long document a chunk at a time with whole-document offsets and real dictionary suggestions', async () => {
    const para = 'The commitee reviewed the results. We could of finished sooner.\n';
    const text = para.repeat(300);
    const replies = await run({ id: 1, op: 'document', text, ctx: ctx(), chunkSize: 2000 });
    const progress = replies.filter((r): r is Extract<LanguageReply, { progress: unknown }> => 'progress' in r);
    expect(progress.length).toBeGreaterThan(5);
    expect(progress.at(-1)!.progress).toEqual({ done: progress.length, total: progress.length });
    expect(replies.at(-1)).toEqual({ id: 1, done: true });
    const issues = progress.flatMap((p) => p.issues);
    for (const i of issues) expect(text.slice(i.offset, i.offset + i.length)).toBe(i.original);
    expect(issues.filter((i) => i.original === 'commitee')).toHaveLength(300);
    expect(issues.find((i) => i.original === 'commitee')!.suggestions[0]).toBe('committee');
    expect(issues.filter((i) => i.original === 'could of')).toHaveLength(300);
    expect(new Set(issues.map((i) => i.id)).size).toBe(issues.length);
  }, 30000);
  it('stops between chunks when cancelled', async () => {
    const text = 'A plain sentence.\n'.repeat(4000);
    const out: LanguageReply[] = [];
    const job = handleLanguageRequest({ id: 7, op: 'document', text, ctx: ctx(), chunkSize: 500 }, (r) => out.push(r));
    await new Promise((r) => setTimeout(r, 0));
    await handleLanguageRequest({ id: 7, op: 'cancel' }, () => {});
    await job;
    const chunks = splitIntoChunks(text, 500).length;
    expect(out.length).toBeLessThan(chunks);
    expect(out.some((r) => 'done' in r)).toBe(false);
  }, 30000);
  it('keeps the personal dictionary and switched-off checks', async () => {
    const replies = await run({ id: 2, op: 'document', text: 'Prowirex said we could of gone.', ctx: ctx({ accepted: ['prowirex'], prefs: { ...DEFAULT_ADVANCED, grammar: false } }) });
    const issues = replies.flatMap((r) => ('issues' in r ? r.issues : []));
    expect(issues.map((i) => i.original)).not.toContain('Prowirex');
    expect(issues.filter((i) => i.kind === 'grammar')).toEqual([]);
  });
  it('answers one-off spelling requests with the British or American dictionary', async () => {
    const [gb] = await run({ id: 3, op: 'spell', text: 'colour color', language: 'en-GB', words: [] });
    const [us] = await run({ id: 4, op: 'spell', text: 'colour color', language: 'en-US', words: [] });
    expect('matches' in gb && gb.matches.map((m) => m.original)).toEqual(['color']);
    expect('matches' in us && us.matches.map((m) => m.original)).toEqual(['colour']);
  });
  it('reports a clear error for languages without an offline dictionary', async () => {
    const [r] = await run({ id: 5, op: 'spell', text: 'Bonjour', language: 'fr-FR', words: [] });
    expect('error' in r && r.error).toMatch(/supports English/);
  });
});

describe('language worker client', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.useRealTimers(); });
  class FakeWorker {
    static made = 0; static last: FakeWorker;
    onmessage: ((e: { data: LanguageReply }) => void) | null = null; onerror: (() => void) | null = null;
    sent: unknown[] = []; terminated = false;
    constructor() { FakeWorker.made += 1; FakeWorker.last = this; }
    postMessage(m: { id: number; op: string }) { this.sent.push(m); if (m.op === 'spell') queueMicrotask(() => this.onmessage?.({ data: { id: m.id, matches: [] } })); }
    terminate() { this.terminated = true; }
  }
  it('reuses one worker for many requests and routes replies by id', async () => {
    FakeWorker.made = 0; vi.stubGlobal('Worker', FakeWorker);
    const { languageRequest } = await import('../languageClient');
    const got: number[] = [];
    await Promise.all([1, 2, 3].map(() => languageRequest({ op: 'spell', text: 'x', language: 'en-GB', words: [] }, (r) => { got.push(r.id); return true; })));
    expect(FakeWorker.made).toBe(1);
    expect(got.sort()).toEqual([1, 2, 3]);
  });
  it('sends selected corrections only to the local worker and honours learning opt-out', async () => {
    localStorage.clear();
    vi.stubGlobal('Worker', FakeWorker);
    const { languageRequest } = await import('../languageClient');
    const { rememberChoice,setLearning }=await import('../correctionMemory');
    rememberChoice('hite','height',1);
    await languageRequest({op:'spell',text:'hite',language:'en-GB',words:[]},()=>true);
    expect(FakeWorker.last.sent.at(-1)).toMatchObject({rememberedCorrections:[{typo:'hite',word:'height',last:1}]});
    setLearning(false);
    await languageRequest({op:'spell',text:'hite',language:'en-GB',words:[]},()=>true);
    expect(FakeWorker.last.sent.at(-1)).toMatchObject({rememberedCorrections:[]});
    localStorage.clear();
  });
  it('tells the worker to stop when the caller aborts, and ends a stalled worker', async () => {
    vi.useFakeTimers(); FakeWorker.made = 0; vi.stubGlobal('Worker', FakeWorker);
    const { languageRequest } = await import('../languageClient');
    const controller = new AbortController();
    const a = languageRequest({ op: 'document', text: 'x', ctx: ctx() }, () => false, controller.signal);
    controller.abort();
    await expect(a).rejects.toThrow(/cancelled/);
    expect(FakeWorker.last.sent.at(-1)).toMatchObject({ op: 'cancel' });
    const b = languageRequest({ op: 'document', text: 'x', ctx: ctx() }, () => false);
    vi.advanceTimersByTime(31_000);
    await expect(b).rejects.toThrow(/too long/);
    expect(FakeWorker.last.terminated).toBe(true);
  });
});
