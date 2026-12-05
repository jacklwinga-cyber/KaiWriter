import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  acceptedImageType,
  checkImageUrl,
  fileNameFromUrl,
  isPrivateHost,
} from '../../../supabase/functions/_shared/remoteImageCore';
import { fetchRemoteImage, isRemoteImageSrc } from '../remoteImages';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checkImageUrl (no private networks)', () => {
  it('accepts public http(s) addresses', () => {
    expect(checkImageUrl('https://images.example.com/a/photo.jpg')).toBeInstanceOf(URL);
    expect(checkImageUrl(' http://example.org/x.png ')).toBeInstanceOf(URL);
    expect(checkImageUrl('https://93.184.216.34/x.png')).toBeInstanceOf(URL);
  });

  it('refuses local, private and odd addresses', () => {
    const blocked = [
      'http://localhost/x.png', 'http://127.0.0.1/x.png', 'http://10.1.2.3/x.png', 'http://172.20.0.1/x.png',
      'http://192.168.1.10/x.png', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/x.png',
      'http://[fd00::1]/x.png', 'http://[::ffff:127.0.0.1]/x.png', 'http://intranet/x.png', 'http://printer.local/x.png',
      'http://2130706433/x.png', 'http://0x7f000001/x.png', 'https://user:pass@example.com/x.png',
      'https://example.com:8443/x.png', 'http://100.64.0.1/x.png',
    ];
    for (const url of blocked) expect(checkImageUrl(url), url).toBe('blocked_address');
    expect(checkImageUrl('ftp://example.com/x.png')).toBe('bad_request');
    expect(checkImageUrl('javascript:alert(1)')).toBe('bad_request');
    expect(checkImageUrl('not a url')).toBe('bad_request');
  });

  it('checks resolved addresses too', () => {
    expect(isPrivateHost('10.0.0.5')).toBe(true);
    expect(isPrivateHost('8.8.8.8')).toBe(false);
    expect(isPrivateHost('fe80::1')).toBe(true);
    expect(isPrivateHost('2606:4700::1111')).toBe(false);
  });

  it('accepts only common picture types (no SVG) and names files sensibly', () => {
    expect(acceptedImageType('image/jpeg; charset=binary')).toBe('image/jpeg');
    expect(acceptedImageType('image/svg+xml')).toBeNull();
    expect(acceptedImageType('text/html')).toBeNull();
    expect(fileNameFromUrl(new URL('https://e.com/a/My%20Photo.JPG?x=1'), 'image/jpeg')).toBe('My Photo.JPG');
    expect(fileNameFromUrl(new URL('https://e.com/image?id=4'), 'image/png')).toBe('image.png');
    expect(isRemoteImageSrc('https://e.com/a.png')).toBe(true);
    expect(isRemoteImageSrc('data:image/png;base64,AAA')).toBe(false);
  });
});

describe('fetchRemoteImage', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const OPTS = { supabaseUrl: 'https://proj.supabase.co', anonKey: 'anon', accessToken: 'token' };

  it('downloads directly when the site allows it', async () => {
    const fetchMock = vi.fn(async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);
    const file = await fetchRemoteImage('https://e.com/pics/cat.png', OPTS);
    expect(file.name).toBe('cat.png');
    expect(file.type).toBe('image/png');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('goes through KaiWriter’s server when the site blocks the browser (CORS)', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith('https://e.com')) throw new TypeError('Failed to fetch');
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const file = await fetchRemoteImage('https://e.com/cat.png', OPTS);
    expect(file.size).toBe(4);
    const [proxyUrl, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(proxyUrl).toBe('https://proj.supabase.co/functions/v1/fetch-image');
    expect(JSON.parse(init.body as string)).toEqual({ url: 'https://e.com/cat.png' });
  });

  it('explains what to do when it can’t', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchRemoteImage('https://e.com/cat.png', { ...OPTS, accessToken: null })).rejects.toThrow(/Sign in to copy it/);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.startsWith('https://e.com')
      ? Promise.reject(new TypeError('cors'))
      : new Response(JSON.stringify({ error: { code: 'too_large' } }), { status: 413 }))));
    await expect(fetchRemoteImage('https://e.com/cat.png', OPTS)).rejects.toThrow(/larger than 15 MB/);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })));
    await expect(fetchRemoteImage('https://e.com/page', OPTS)).rejects.toThrow(/isn’t a picture/);
    await expect(fetchRemoteImage('http://192.168.0.2/x.png', OPTS)).rejects.toThrow(/public web addresses/);
  });
});
