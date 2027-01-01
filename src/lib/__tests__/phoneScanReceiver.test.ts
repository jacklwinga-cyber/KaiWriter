import { describe, expect, it, vi, afterEach } from 'vitest';
import { validatePhoneScans } from '../../../scripts/phoneScanBridge';
import { phoneScanFiles, listPhoneAddresses, startPhoneSession, pollPhoneSession, finishPhoneSession } from '../phoneScanReceiver';
import { readFileSync } from 'node:fs';
const png = readFileSync('public/ocr/example.png').toString('base64');
afterEach(() => { vi.unstubAllGlobals(); });
describe('local phone scan bridge', () => {
  it('validates a bounded image batch and does not use a phone-provided filename', () => {
    const result = validatePhoneScans([{ name: '../../other.png', type: 'image/png', base64: png }]);
    expect(result).toEqual([{ name: 'Phone scan 1.png', type: 'image/png', base64: png }]);
    expect(() => validatePhoneScans([{ type: 'image/jpeg', base64: png }])).toThrow('contents');
    expect(() => validatePhoneScans([{ type: 'image/svg+xml', base64: png }])).toThrow('JPEG');
    expect(() => validatePhoneScans(Array(11).fill({ type: 'image/png', base64: png }))).toThrow('1–10');
    expect(() => validatePhoneScans([])).toThrow('1–10');
    expect(() => validatePhoneScans([{ type: 'image/png', base64: 'a'.repeat(7_000_004) }])).toThrow('5 MiB');
  });
  it('converts received pages to the same File input used by the existing scanner', () => {
    const files = phoneScanFiles({ status: 'received', scans: validatePhoneScans([{ type: 'image/png', base64: png }]) });
    expect(files[0].name).toBe('Phone scan 1.png');
    expect(files[0].type).toBe('image/png');
    expect(files[0].size).toBe(Buffer.from(png, 'base64').length);
    expect(() => phoneScanFiles({ status: 'waiting' })).toThrow('Invalid');
  });
  it('does not pretend a hosted SPA fallback is a receiver', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })));
    expect(await listPhoneAddresses()).toEqual([]);
    await expect(startPhoneSession('192.168.1.20')).rejects.toThrow('not available');
  });
  it('keeps the desktop token out of URLs and asks for acknowledgement only after saving', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ status: 'received' }), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetcher);
    const session = { url: 'http://192.168.1.20:4000/#phone', desktopToken: 'receiver-secret', expires: 123 };
    await pollPhoneSession(session); await finishPhoneSession(session, true);
    expect(fetcher.mock.calls[0]).toEqual(['/__kaiwriter/phone-scan/status', expect.objectContaining({ method: 'GET', headers: { Authorization: 'Bearer receiver-secret' }, cache: 'no-store' })]);
    expect(fetcher.mock.calls[1]).toEqual(['/__kaiwriter/phone-scan/saved', expect.objectContaining({ method: 'POST' })]);
  });
});
