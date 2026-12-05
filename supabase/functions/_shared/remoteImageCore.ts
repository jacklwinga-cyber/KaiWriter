/**
 * Rules for fetching a picture from a web address on the user's behalf
 * (the `fetch-image` edge function, and the browser before it asks).
 * Plain TypeScript with no runtime imports.
 *
 * Only public http(s) addresses are allowed, so the function can't be used to
 * reach private networks (SSRF), and only common picture formats are returned.
 */

export const MAX_REMOTE_IMAGE_BYTES = 15 * 1024 * 1024;
export const REMOTE_IMAGE_TIMEOUT_MS = 12_000;
export const MAX_REDIRECTS = 3;

/** Picture types we accept from the web (no SVG: it can carry scripts). */
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif'];

export type RemoteImageErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'blocked_address'
  | 'not_found'
  | 'not_an_image'
  | 'too_large'
  | 'timeout'
  | 'unreachable'
  | 'not_configured';

export const REMOTE_IMAGE_STATUS: Record<RemoteImageErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  blocked_address: 403,
  not_found: 404,
  not_an_image: 415,
  too_large: 413,
  timeout: 504,
  unreachable: 502,
  not_configured: 503,
};

export const REMOTE_IMAGE_MESSAGES: Record<RemoteImageErrorCode, string> = {
  bad_request: 'That doesn’t look like a web address. It should start with https://',
  unauthorized: 'Sign in to insert pictures from the web.',
  blocked_address: 'Pictures can only be inserted from public web addresses.',
  not_found: 'No picture was found at that address.',
  not_an_image: 'That address isn’t a picture (PNG, JPEG, GIF, WebP, BMP or AVIF).',
  too_large: `That picture is larger than ${MAX_REMOTE_IMAGE_BYTES / 1024 / 1024} MB.`,
  timeout: 'The site took too long to send the picture. Try again.',
  unreachable: 'The site couldn’t be reached, or it doesn’t allow its pictures to be copied. Save the picture to your device and insert it from there.',
  not_configured: 'Inserting pictures from the web isn’t set up on this server yet. Save the picture to your device and insert it from there.',
};

export function isRemoteImageErrorCode(value: unknown): value is RemoteImageErrorCode {
  return typeof value === 'string' && value in REMOTE_IMAGE_STATUS;
}

/** True for addresses on private, loopback, link-local or otherwise non-public networks. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (!host.includes('.') && !host.includes(':')) return true; // single-label intranet names
  // IPv4 (also written as decimal/hex/octal by some parsers: only dotted decimal is allowed)
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([a, b, Number(v4[3]), Number(v4[4])].some((n) => n > 255)) return true;
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0)
      || (a === 198 && (b === 18 || b === 19));
  }
  if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) return true; // odd numeric forms
  if (host.includes(':')) {
    // IPv6
    if (host === '::' || host === '::1') return true;
    if (/^f[cd]/i.test(host) || /^fe[89ab]/i.test(host)) return true; // unique local, link-local
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(host);
    if (mapped) return isPrivateHost(mapped[1]);
    return /^::ffff:/i.test(host);
  }
  return false;
}

/** Parse and check a picture address. Returns the URL, or an error code. */
export function checkImageUrl(raw: string): URL | RemoteImageErrorCode {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return 'bad_request';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'bad_request';
  if (url.username || url.password) return 'blocked_address';
  if (url.port && url.port !== '80' && url.port !== '443') return 'blocked_address';
  if (isPrivateHost(url.hostname)) return 'blocked_address';
  return url;
}

/** The picture type from a Content-Type header, if it's one we accept. */
export function acceptedImageType(contentType: string | null): string | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return ALLOWED_IMAGE_TYPES.includes(type) ? type : null;
}

/** A file name for a fetched picture: the last part of the path, or "picture". */
export function fileNameFromUrl(url: URL, type: string): string {
  const last = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '').replace(/[^\w.\- ]+/g, '').slice(0, 80);
  if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return last;
  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1] ?? 'png';
  return `${last || 'picture'}.${ext}`;
}
