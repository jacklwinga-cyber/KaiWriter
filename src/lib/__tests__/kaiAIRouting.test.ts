import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_TASKS, TIER_ORDER, canGoOnline, route, sendsText, type RouteState } from '../kaiAI/route';
import { blockedReason, guarded, readUsage, setDailyLimit } from '../kaiAI/usage';
import { checkBudget, readBudget, recordUse } from '../design/aiStudio';
import { getStorageOwner } from '../idb';

const off: RouteState = { localModel: false, firstParty: false, externalKey: false, consent: false };

describe('Kai AI routing', () => {
  it('never sends text without a key and consent for that request', () => {
    for (const task of ALL_TASKS) {
      for (const s of [off, { ...off, externalKey: true }, { ...off, consent: true }, { ...off, localModel: true }]) {
        const r = route(task, s);
        expect(r.sendsText, `${task} ${JSON.stringify(s)}`).toBe(false);
      }
    }
  });
  it('keeps proofreading, synonyms and prediction on the device by default', () => {
    expect(route('spelling', off)).toMatchObject({ tier: 'rules', sendsText: false });
    expect(route('grammar', off).tier).toBe('rules');
    expect(route('synonyms', off).tier).toBe('linguistic');
    expect(route('prediction', off).tier).toBe('personal');
    expect(canGoOnline('style')).toBe(false);
    expect(canGoOnline('synonyms')).toBe(false);
  });
  it('uses an online service only with a key and consent, and says so', () => {
    const r = route('rewrite', { ...off, externalKey: true, consent: true });
    expect(r).toMatchObject({ tier: 'external', sendsText: true });
    expect(r.reason).toMatch(/agreed/);
    expect(route('rewrite', off)).toMatchObject({ tier: null });
    expect(route('rewrite', off).reason).toMatch(/Nothing is sent/);
    expect(route('rewrite', { ...off, externalKey: true }).reason).toMatch(/Tick the box/);
  });
  it('prefers an on-device model over any online service', () => {
    expect(route('rewrite', { localModel: true, firstParty: true, externalKey: true, consent: true })).toMatchObject({ tier: 'local-model', sendsText: false });
    expect(route('rewrite', { ...off, firstParty: true, externalKey: true, consent: true }).tier).toBe('first-party');
  });
  it('lists the tiers in the agreed order, with only the last two online', () => {
    expect(TIER_ORDER).toEqual(['rules', 'linguistic', 'personal', 'local-model', 'first-party', 'external']);
    expect(TIER_ORDER.filter(sendsText)).toEqual(['first-party', 'external']);
  });
});

describe('one shared AI limit', () => {
  beforeEach(() => localStorage.clear());
  it('counts every feature against the same daily limit, with pictures counting more', async () => {
    setDailyLimit(5);
    await guarded({ action: 'Rewrite', provider: 'anthropic', sent: 'a' }, async () => 'b', { cache: false });
    expect(readBudget().used).toBe(1);
    expect(() => checkBudget('image')).toThrow(/wait|Wait/);
    recordUse('image', Date.now() + 60_000);
    expect(readUsage(Date.now() + 60_000).used).toBe(5);
    expect(blockedReason(Date.now() + 120_000)).toMatch(/used up/);
  });
  it('limit 0 switches every AI request off', async () => {
    setDailyLimit(0);
    await expect(guarded({ action: 'Rewrite', provider: 'openai', sent: 'x' }, async () => 'y')).rejects.toThrow(/turned off/);
  });
  it('does not reuse an earlier answer when caching is off', async () => {
    let n = 0;
    const t0 = Date.now();
    const first = await guarded({ action: 'Rewrite', provider: 'anthropic', sent: 'same' }, async () => `reply ${++n}`, { cache: false });
    localStorage.setItem(`kaiwriter-ai-usage:${getStorageOwner()}`, JSON.stringify({ ...readUsage(), last: t0 - 60_000 }));
    const second = await guarded({ action: 'Rewrite', provider: 'anthropic', sent: 'same' }, async () => `reply ${++n}`, { cache: false });
    expect([first.reply, second.reply]).toEqual(['reply 1', 'reply 2']);
  });
  it('carries over the older KaiPresent and KaiStudio counts: lower limit, today added up', () => {
    const day = new Date().toISOString().slice(0, 10);
    localStorage.setItem(`kaiwriter-kaipresent-ai:${getStorageOwner()}`, JSON.stringify({ limit: 30, day, used: 2, last: 0, history: [] }));
    localStorage.setItem(`kaiwriter-kaistudio-ai:${getStorageOwner()}`, JSON.stringify({ limit: 10, day, used: 4, last: 0 }));
    expect(readUsage()).toMatchObject({ limit: 10, used: 6 });
  });
});

it('local phrase rewrite never switches to an online engine', () => {
  expect(route('local-rewrite',{localModel:false,firstParty:true,externalKey:true,consent:true})).toMatchObject({tier:'rules',sendsText:false});
  expect(canGoOnline('local-rewrite')).toBe(false);
});
