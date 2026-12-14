import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { connectOpenAIKey, disconnectOpenAIKey, openAIKeyConnected, requestOpenAIRewrite } from '../aiRewriteOpenAI';
import { RewriteError } from '../aiRewrite';

const ok = (text: string, status = 'completed') => new Response(JSON.stringify({ status, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ rewrite: text }) }] }] }), { status: 200 });

afterEach(() => disconnectOpenAIKey());

describe('OpenAI rewriting (request shaping and error handling; the network is stubbed)', () => {
  it('needs a key, and keeps it only in memory', () => {
    expect(() => connectOpenAIKey('not a key')).toThrow();
    const before = JSON.stringify({ ...localStorage });
    connectOpenAIKey('sk-test-123', 'my-model');
    expect(openAIKeyConnected()).toBe(true);
    expect(JSON.stringify({ ...localStorage })).toBe(before);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('sk-test-123');
  });

  it('refuses to send without a key', async () => {
    await expect(requestOpenAIRewrite('Hello there.', 'improve')).rejects.toMatchObject({ code: 'no_key' });
  });

  it('sends only the selected text, with storage off and the chosen model', async () => {
    connectOpenAIKey('sk-test-123', 'my-model');
    const fetchImpl = vi.fn(async () => ok('Hello there, friend.'));
    const result = await requestOpenAIRewrite('Hello there.', 'friendly', { fetchImpl: fetchImpl as unknown as typeof fetch, language: 'en-GB' });
    expect(result.rewrite).toBe('Hello there, friend.');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test-123');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: 'my-model', store: false });
    expect(body.input).toContain('Hello there.');
    expect(body.text.format.type).toBe('json_schema');
  });

  it('maps provider failures to plain messages without echoing the response', async () => {
    connectOpenAIKey('sk-test-123');
    const reply = (status: number, code = '') => (async () => new Response(JSON.stringify({ error: { code, message: 'secret detail sk-test-123' } }), { status })) as unknown as typeof fetch;
    const codeFor = async (f: typeof fetch) => { try { await requestOpenAIRewrite('Hello there.', 'improve', { fetchImpl: f }); return 'none'; } catch (e) { expect(String((e as Error).message)).not.toContain('secret'); return (e as RewriteError).code; } };
    expect(await codeFor(reply(401))).toBe('bad_key');
    expect(await codeFor(reply(429))).toBe('rate_limited');
    expect(await codeFor(reply(429, 'insufficient_quota'))).toBe('rate_limited');
    expect(await codeFor(reply(404, 'model_not_found'))).toBe('upstream');
    expect(await codeFor((async () => ok('x', 'incomplete')) as unknown as typeof fetch)).toBe('invalid_response');
    expect(await codeFor((async () => new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }))) as unknown as typeof fetch)).toBe('refused');
    expect(await codeFor((async () => { throw new TypeError('offline'); }) as unknown as typeof fetch)).toBe('network');
  });
});

describe('Content security policy', () => {
  it('lets the browser reach both optional AI services, on the web and in the Mac app', () => {
    for (const file of ['vercel.json', 'src-tauri/tauri.conf.json']) {
      const text = readFileSync(file, 'utf8');
      const csp = text.match(/connect-src[^;]*;/)![0];
      expect(csp, file).toContain('https://api.anthropic.com');
      expect(csp, file).toContain('https://api.openai.com');
    }
  });
});
