/**
 * Unit tests of the request and reply handling with a stand-in client.
 * They do not call the Anthropic API.
 */
import { describe, it, expect, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import { anthropicKeyConnected, connectAnthropicKey, disconnectAnthropicKey, requestRewrite, RewriteError, textForRewrite } from '../aiRewrite';

function fakeClient(reply: unknown) {
  const create = vi.fn(async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  });
  return { client: { beta: { messages: { create } } } as unknown as Anthropic, create };
}
const message = (text: string, stop_reason = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason });

describe('AI rewriting', () => {
  it('sends only the text, as data, with the UK spelling note and a JSON reply format', async () => {
    const { client, create } = fakeClient(message('{"rewrite":"The colour is lovely."}'));
    const result = await requestRewrite('The color is nice.', 'improve', { language: 'en-GB', client });
    expect(result).toEqual({ rewrite: 'The colour is lovely.', unchanged: false });
    const [params] = create.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(params.model).toBe('claude-opus-5-5');
    expect(params.system).toMatch(/British spelling/);
    expect(params.messages).toEqual([{ role: 'user', content: '<document>\nThe color is nice.\n</document>' }]);
    expect(params.output_config).toMatchObject({ format: { type: 'json_schema' } });
  });

  it('needs a key before sending anything', async () => {
    disconnectAnthropicKey();
    await expect(requestRewrite('Hello there.', 'improve')).rejects.toMatchObject({ code: 'no_key' });
    expect(() => connectAnthropicKey('not a key')).toThrow();
    connectAnthropicKey('sk-ant-test');
    expect(anthropicKeyConnected()).toBe(true);
    disconnectAnthropicKey();
    expect(anthropicKeyConnected()).toBe(false);
  });

  it('reports refusals, cut-off and unusable replies without touching the text', async () => {
    await expect(requestRewrite('Hello.', 'improve', { client: fakeClient(message('', 'refusal')).client })).rejects.toMatchObject({ code: 'refused' });
    await expect(requestRewrite('Hello.', 'improve', { client: fakeClient(message('{"rew', 'max_tokens')).client })).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(requestRewrite('Hello.', 'improve', { client: fakeClient(message('not json')).client })).rejects.toBeInstanceOf(RewriteError);
  });

  it('explains a rejected key', async () => {
    const err = new Anthropic.AuthenticationError(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 'invalid x-api-key', new Headers());
    await expect(requestRewrite('Hello.', 'improve', { client: fakeClient(err).client })).rejects.toMatchObject({ code: 'bad_key' });
  });

  it('joins selected paragraphs with blank lines', () => {
    expect(textForRewrite(' One \n\nTwo\n')).toBe('One\n\nTwo');
  });
});
