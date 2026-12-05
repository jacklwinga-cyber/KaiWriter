import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  acceptedImageType,
  checkImageUrl,
  isPrivateHost,
  MAX_REDIRECTS,
  MAX_REMOTE_IMAGE_BYTES,
  REMOTE_IMAGE_MESSAGES,
  REMOTE_IMAGE_STATUS,
  REMOTE_IMAGE_TIMEOUT_MS,
  type RemoteImageErrorCode,
} from "../_shared/remoteImageCore.ts";

// Fetches a picture from a public web address for a signed-in user, when the
// site doesn't allow the browser to copy it directly (CORS). Returns the
// picture's bytes. Private and local addresses are refused, every redirect is
// checked again, and the size and type are limited.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function fail(code: RemoteImageErrorCode): Response {
  // Codes only: never the address or user id.
  console.error(`[fetch-image] ${code}`);
  return new Response(JSON.stringify({ error: { code, message: REMOTE_IMAGE_MESSAGES[code] } }), {
    status: REMOTE_IMAGE_STATUS[code],
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Best effort against names that resolve to private addresses (DNS
 * rebinding): check the resolved addresses where the runtime allows it.
 */
async function resolvesToPrivate(hostname: string): Promise<boolean> {
  if (/^[\d.]+$/.test(hostname) || hostname.includes(":")) return false; // literal IPs are checked by checkImageUrl
  const resolve = (Deno as unknown as { resolveDns?: (h: string, t: string) => Promise<string[]> }).resolveDns;
  if (!resolve) return false;
  for (const type of ["A", "AAAA"]) {
    try {
      const addresses = await resolve(hostname, type);
      if (addresses.some((a) => isPrivateHost(a))) return true;
    } catch {
      // no records of this type
    }
  }
  return false;
}

/** Fetch with redirects followed by hand, so each hop's address is checked. */
async function fetchChecked(start: URL, signal: AbortSignal): Promise<Response | RemoteImageErrorCode> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (await resolvesToPrivate(url.hostname)) return "blocked_address";
    const response = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8", "User-Agent": "KaiWriter-ImageFetch/1.0" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) return "unreachable";
      const next = checkImageUrl(new URL(location, url).toString());
      if (typeof next === "string") return next;
      url = next;
      continue;
    }
    return response;
  }
  return "unreachable";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return fail("bad_request");
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return fail("unauthorized");

  let raw: unknown;
  try {
    raw = ((await req.json()) as { url?: unknown }).url;
  } catch {
    return fail("bad_request");
  }
  if (typeof raw !== "string" || raw.length > 2048) return fail("bad_request");
  const url = checkImageUrl(raw);
  if (typeof url === "string") return fail(url);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return fail("not_configured");
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data?.user) return fail("unauthorized");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_IMAGE_TIMEOUT_MS);
  try {
    const response = await fetchChecked(url, controller.signal);
    if (typeof response === "string") return fail(response);
    if (response.status === 404 || response.status === 410) return fail("not_found");
    if (!response.ok || !response.body) return fail("unreachable");
    const type = acceptedImageType(response.headers.get("content-type"));
    if (!type) {
      await response.body.cancel();
      return fail("not_an_image");
    }
    const declared = Number(response.headers.get("content-length"));
    if (declared > MAX_REMOTE_IMAGE_BYTES) {
      await response.body.cancel();
      return fail("too_large");
    }
    // Read with a running limit (the declared length may be missing or wrong).
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REMOTE_IMAGE_BYTES) {
        await reader.cancel();
        return fail("too_large");
      }
      chunks.push(value);
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new Response(body, {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (err) {
    return fail(err instanceof DOMException && err.name === "AbortError" ? "timeout" : "unreachable");
  } finally {
    clearTimeout(timer);
  }
});
