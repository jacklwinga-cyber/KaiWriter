/**
 * Copying pictures from the web into a document (Insert ▸ Online Picture, and
 * pictures inside pasted web pages). The browser tries the site directly; if
 * the site doesn't allow that (CORS), a signed-in user's request goes through
 * the `fetch-image` edge function. The picture is then treated like a file
 * from this device (checked and downscaled).
 */
import {
  acceptedImageType,
  checkImageUrl,
  fileNameFromUrl,
  isRemoteImageErrorCode,
  REMOTE_IMAGE_MESSAGES,
} from '../../supabase/functions/_shared/remoteImageCore';
import { ImageInsertError, prepareImageFile, type PreparedImage } from './imageProcessing';

const DIRECT_TIMEOUT_MS = 10_000;
const PROXY_TIMEOUT_MS = 20_000;

/** A picture source that points at the web rather than being stored in the document. */
export function isRemoteImageSrc(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

export interface RemoteFetchOptions {
  accessToken?: string | null;
  supabaseUrl?: string;
  anonKey?: string;
  signal?: AbortSignal;
}

async function withTimeout<T>(ms: number, signal: AbortSignal | undefined, run: (s: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Download a picture as a File, directly or through the edge function. */
export async function fetchRemoteImage(rawUrl: string, options: RemoteFetchOptions = {}): Promise<File> {
  const checked = checkImageUrl(rawUrl);
  if (typeof checked === 'string') throw new ImageInsertError(REMOTE_IMAGE_MESSAGES[checked]);
  const url = checked;

  // 1. Directly, for sites that allow it.
  try {
    const response = await withTimeout(DIRECT_TIMEOUT_MS, options.signal, (signal) =>
      fetch(url.toString(), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal }));
    if (response.ok) {
      const type = acceptedImageType(response.headers.get('content-type'));
      if (!type) throw new ImageInsertError(REMOTE_IMAGE_MESSAGES.not_an_image);
      return new File([await response.arrayBuffer()], fileNameFromUrl(url, type), { type });
    }
    if (response.status === 404 || response.status === 410) throw new ImageInsertError(REMOTE_IMAGE_MESSAGES.not_found);
  } catch (err) {
    if (err instanceof ImageInsertError) throw err;
    if (options.signal?.aborted) throw err;
    // Blocked by CORS, offline, or slow: try the edge function.
  }

  // 2. Through the edge function (signed-in users).
  const supabaseUrl = options.supabaseUrl ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined);
  if (!supabaseUrl) throw new ImageInsertError(REMOTE_IMAGE_MESSAGES.not_configured);
  if (!options.accessToken) {
    throw new ImageInsertError('This site doesn’t let the browser copy its pictures. Sign in to copy it through KaiWriter, or save the picture to your device and insert it from there.');
  }
  let response: Response;
  try {
    response = await withTimeout(PROXY_TIMEOUT_MS, options.signal, (signal) =>
      fetch(`${supabaseUrl}/functions/v1/fetch-image`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          'Content-Type': 'application/json',
          apikey: options.anonKey ?? (import.meta.env.VITE_SUPABASE_ANON_KEY as string),
        },
        body: JSON.stringify({ url: url.toString() }),
        signal,
      }));
  } catch {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new ImageInsertError(REMOTE_IMAGE_MESSAGES.unreachable);
  }
  if (!response.ok) {
    let code: unknown;
    try {
      code = ((await response.json()) as { error?: { code?: unknown } }).error?.code;
    } catch {
      // not JSON
    }
    throw new ImageInsertError(REMOTE_IMAGE_MESSAGES[isRemoteImageErrorCode(code) ? code : 'unreachable']);
  }
  const type = acceptedImageType(response.headers.get('content-type'));
  if (!type) throw new ImageInsertError(REMOTE_IMAGE_MESSAGES.not_an_image);
  return new File([await response.arrayBuffer()], fileNameFromUrl(url, type), { type });
}

/** Download and prepare (check, downscale) a picture from the web. */
export async function prepareRemoteImage(url: string, options: RemoteFetchOptions = {}): Promise<PreparedImage> {
  return prepareImageFile(await fetchRemoteImage(url, options));
}
