/** Phase 17.1: the owner device check. */
import { describe, expect, it } from 'vitest';
import { MANUAL_CHECKS, buildReport, describeDevice, reportText, runDeviceChecks, type CheckTools, type DeviceFacts } from '../deviceCheck';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';

async function check(text: string, accepted: string[]): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language: 'en-GB', prefs: DEFAULT_ADVANCED, addons: [], accepted, includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}
const tools = (over: Partial<CheckTools> = {}): CheckTools => ({
  check, storage: async () => true, persistence: async () => ({ persisted: true, freeMb: 2048 }), offline: async () => ({ worker: true, appFiles: true }),
  photo: async () => ({ width: 640, height: 480, bytes: 9000 }), backup: async () => ({ documents: 3, bytes: 40960 }), canShare: () => true, ...over,
});

describe('device check', () => {
  it('runs every check with the real KaiProofread engine', async () => {
    const r = await runDeviceChecks(tools());
    expect(r.map((c) => [c.id, c.result])).toEqual([
      ['storage', 'pass'], ['persistence', 'pass'], ['offline', 'pass'], ['proofread', 'pass'], ['fix-all', 'pass'], ['vocabulary', 'pass'], ['large', 'pass'], ['photo', 'pass'], ['backup', 'pass'], ['share', 'info'],
    ]);
  }, 120000);
  it('reports a failure plainly, and a check that throws is a failure, not skipped', async () => {
    const r = await runDeviceChecks(tools({ storage: async () => false, offline: async () => ({ worker: false, appFiles: false }), photo: async () => { throw new Error('This device could not make a JPEG.'); } }));
    const by = Object.fromEntries(r.map((c) => [c.id, c]));
    expect(by.storage.result).toBe('fail');
    expect(by.offline.result).toBe('fail');
    expect(by.offline.detail).toMatch(/Open it once while online/);
    expect(by.photo).toMatchObject({ result: 'fail', detail: 'This device could not make a JPEG.' });
    expect(r).toHaveLength(10);
  }, 120000);
  it('a slow long-document check fails, so a slow device is not passed', async () => {
    let t = 0;
    const r = await runDeviceChecks(tools({ now: () => (t += 20000) }));
    expect(r.find((c) => c.id === 'large')!.result).toBe('fail');
  }, 120000);
  it('names devices plainly, telling an iPad from a Mac by its touch screen', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
    expect(describeDevice(mac, false)).toBe('Safari on Mac');
    expect(describeDevice(mac, true)).toBe('Safari on iPad');
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', true)).toBe('Safari on iPhone');
    expect(describeDevice('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36', false)).toBe('Chrome on Linux computer');
  });
  it('the report says which device it came from, holds no document text, and lists every hand check', async () => {
    const facts: DeviceFacts = { userAgent: 'UA', platform: 'MacIntel', installed: true, desktopApp: false, online: false, screen: '1512×982 at 2×', touch: false, looksLike: 'Safari on Mac' };
    const auto = await runDeviceChecks(tools());
    const report = buildReport(facts, ' My MacBook Air ', auto, { mail: { result: 'fail', note: 'The PDF did not attach' }, kaikeys: { result: 'pass', note: '' } }, '1.0.0', new Date('2026-12-29T12:00:00Z'));
    expect(report.confirmedDevice).toBe('My MacBook Air');
    expect(report.manual).toHaveLength(MANUAL_CHECKS.length);
    expect(report.manual.find((m) => m.id === 'restore')!.result).toBe('not-tried');
    const text = reportText(report);
    expect(text).toMatch(/Device \(confirmed by the person running it\): My MacBook Air/);
    expect(text).toMatch(/Safari on Mac, installed app/);
    expect(text).toMatch(/\[FAIL\] Apple Mail: The PDF did not attach/);
    expect(text).toMatch(/Offline when run/);
    // Only the check's own sample sentences appear; none of the person's documents are read.
    expect(Object.keys(report)).toEqual(['format', 'version', 'when', 'app', 'device', 'confirmedDevice', 'automatic', 'manual']);
  }, 120000);
  it('covers each item the owner must test', () => {
    expect(MANUAL_CHECKS.map((c) => c.id)).toEqual(['mac-safari', 'mac-app', 'iphone', 'kaikeys', 'mail', 'office', 'offline', 'large', 'photos', 'vocabulary', 'fix-all', 'restore']);
  });
});
