/**
 * Pictures in a saved presentation are stored once each. Slides refer to a picture by key
 * ("kpasset:<key>"), so ten slides with the same photo, or a duplicated slide, keep one copy on
 * the device. Packing happens only at the storage edge; the editor always sees ordinary pictures.
 */
const PREFIX = 'kpasset:';

/** A 53-bit hash of the whole string, plus its length, as the picture's key. */
function keyOf(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}-${s.length.toString(36)}`;
}

type Json = Record<string, unknown>;
const walk = (nodes: unknown, fn: (n: Json) => Json): unknown =>
  Array.isArray(nodes) ? nodes.map((n) => {
    if (!n || typeof n !== 'object') return n;
    const m = fn(n as Json);
    return Array.isArray(m.children) ? { ...m, children: walk(m.children, fn) } : m;
  }) : nodes;
const mapSlides = (p: Json, fn: (n: Json) => Json): Json => {
  const deck = p.deck as Json | undefined;
  if (!deck || !Array.isArray(deck.artboards)) return p;
  return { ...p, deck: { ...deck, artboards: deck.artboards.map((a: Json) => (a && typeof a === 'object' ? { ...a, children: walk(a.children, fn) } : a)) } };
};

/** The presentation as stored: each distinct picture once, in `assets`. */
export function packAssets<T extends object>(p: T): T & { assets?: Record<string, string> } {
  const assets: Record<string, string> = {};
  const packed = mapSlides(p as unknown as Json, (n) => {
    if (n.type !== 'image' || typeof n.src !== 'string' || n.src.length < 2048) return n;
    const key = keyOf(n.src);
    if (assets[key] !== undefined && assets[key] !== n.src) return n; // a (practically impossible) clash stays inline
    assets[key] = n.src;
    return { ...n, src: PREFIX + key };
  });
  return (Object.keys(assets).length ? { ...packed, assets } : packed) as T & { assets?: Record<string, string> };
}

/** Puts the pictures back into the slides. Unknown keys become empty (and are dropped when checked). */
export function unpackAssets(v: unknown): unknown {
  if (!v || typeof v !== 'object') return v;
  const p = v as Json;
  const assets = (p.assets && typeof p.assets === 'object' ? p.assets : {}) as Record<string, unknown>;
  const out = mapSlides(p, (n) => (n.type === 'image' && typeof n.src === 'string' && n.src.startsWith(PREFIX)
    ? { ...n, src: typeof assets[n.src.slice(PREFIX.length)] === 'string' ? assets[n.src.slice(PREFIX.length)] : '' } : n));
  delete out.assets;
  return out;
}
