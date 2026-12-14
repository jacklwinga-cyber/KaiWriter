/**
 * Sharing a brand profile with a team as a file (KaiWriter keeps everything on each device).
 * The file carries the profile, the designs its templates use, who published it and a note.
 * Opening a newer file of a profile you already have updates your copy in place, so designs
 * linked to it stay linked, after showing what changed.
 */
import { normalizeBrandProfile, type BrandProfile } from './brandProfile';
import type { Design } from '../design/model';

export const PACK_FORMAT = 'kaiwriter-brand';
export const MAX_PACK_BYTES = 60 * 1024 * 1024;
export interface BrandPack { profile: BrandProfile; designs: Design[]; publisher: string; note: string; publishedAt: number }

/** The file for a profile, with the designs its design templates use. */
export function packProfile(profile: BrandProfile, designs: Design[], meta: { publisher?: string; note?: string; now?: number } = {}): string {
  const used = new Set(profile.templates.filter((t) => t.kind === 'design' && t.designId).map((t) => t.designId!));
  return JSON.stringify({
    format: PACK_FORMAT, version: 2,
    publishedAt: meta.now ?? Date.now(),
    publisher: (meta.publisher ?? '').trim().slice(0, 100),
    note: (meta.note ?? '').trim().slice(0, 1000),
    profile: { ...profile, teamFile: undefined },
    designs: designs.filter((d) => used.has(d.id)),
  });
}

/** Reads a team file (or an older single-profile export). Throws a plain-English error. */
export async function readPack(text: string): Promise<BrandPack> {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { throw new Error('This is not a KaiWriter brand profile.'); }
  if (data?.format !== PACK_FORMAT || (data.version !== 1 && data.version !== 2) || !data.profile) throw new Error('This is not a KaiWriter brand profile.');
  const { teamFile: _ignored, ...profile } = normalizeBrandProfile(data.profile); // eslint-disable-line @typescript-eslint/no-unused-vars
  const { normalizeDesign } = await import('../design/designStore');
  const designs = (Array.isArray(data.designs) ? data.designs.slice(0, 200) : []).map((d) => normalizeDesign(d)).filter((d): d is Design => Boolean(d));
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const at = Number(data.publishedAt);
  return { profile, designs, publisher: str(data.publisher, 100), note: str(data.note, 1000), publishedAt: Number.isFinite(at) && at > 0 ? at : profile.updatedAt };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const names = (xs: Array<{ id: string; name: string }>) => new Map(xs.map((x) => [x.id, x.name]));
function listChange(label: string, before: Array<{ id: string; name: string }>, after: Array<{ id: string; name: string }>, out: string[]) {
  const a = names(before); const b = names(after);
  const added = [...b].filter(([id]) => !a.has(id)).map(([, n]) => n);
  const removed = [...a].filter(([id]) => !b.has(id)).map(([, n]) => n);
  if (added.length) out.push(`${label} added: ${added.slice(0, 5).join(', ')}${added.length > 5 ? ` and ${added.length - 5} more` : ''}.`);
  if (removed.length) out.push(`${label} removed: ${removed.slice(0, 5).join(', ')}${removed.length > 5 ? ` and ${removed.length - 5} more` : ''}.`);
}

/** What an update would change, in plain sentences. Empty when the two are the same. */
export function describeChanges(mine: BrandProfile, theirs: BrandProfile): string[] {
  const out: string[] = [];
  if (mine.name !== theirs.name) out.push(`Name: “${mine.name}” becomes “${theirs.name}”.`);
  if (!same(mine.logos, theirs.logos)) out.push('Logos changed.');
  const colourKey = (p: BrandProfile) => p.colours.map((c) => ({ id: c.id, name: `${c.name} ${c.hex}` }));
  listChange('Colours', colourKey(mine), colourKey(theirs), out);
  const fonts = (['heading', 'body', 'accent'] as const).filter((k) => !same(mine.typography[k], theirs.typography[k]));
  if (fonts.length) out.push(`Fonts changed: ${fonts.map((k) => `${k} (${theirs.typography[k].family})`).join(', ')}.`);
  const company = (Object.keys(theirs.company) as Array<keyof BrandProfile['company']>).filter((k) => mine.company[k] !== theirs.company[k]);
  if (company.length) out.push(`Company details changed: ${company.join(', ')}.`);
  listChange('Contacts', mine.contacts, theirs.contacts, out);
  if (!same(mine.social, theirs.social)) out.push('Social and website links changed.');
  listChange('Images', mine.imagery, theirs.imagery, out);
  if (!same(mine.guidelines, theirs.guidelines)) out.push('Brand guidelines changed.');
  listChange('Templates', mine.templates, theirs.templates, out);
  return out;
}

/** Grace for the autosave that follows an import, so it doesn't count as a local edit. */
const IMPORT_GRACE_MS = 5000;
/** Whether your copy was edited here after it last came from a team file (or after this file was saved). */
export function editedLocally(mine: BrandProfile, pack: BrandPack): boolean {
  return mine.teamFile ? mine.updatedAt > mine.teamFile.importedAt + IMPORT_GRACE_MS : mine.updatedAt > pack.publishedAt;
}
/** Whether this file is older than the team file your copy already came from. */
export function olderThanMine(mine: BrandProfile, pack: BrandPack): boolean {
  return Boolean(mine.teamFile && pack.publishedAt < mine.teamFile.publishedAt);
}

/** The profile to save when updating your copy: their content, your profile's identity. */
export function updatedCopy(mine: BrandProfile, theirs: BrandProfile): BrandProfile {
  return { ...theirs, id: mine.id, createdAt: mine.createdAt };
}

/** Gives designs new ids where they would clash with different local designs, and points templates at them. */
export function placeDesigns(profile: BrandProfile, designs: Design[], localIds: Set<string>, newId: () => string, allowSameId: boolean): { profile: BrandProfile; designs: Design[] } {
  const map = new Map<string, string>();
  const placed = designs.map((d) => {
    const id = localIds.has(d.id) && !allowSameId ? newId() : d.id;
    map.set(d.id, id);
    return { ...d, id, brandId: profile.id };
  });
  return {
    profile: { ...profile, templates: profile.templates.map((t) => (t.designId && map.has(t.designId) ? { ...t, designId: map.get(t.designId)! } : t)) },
    designs: placed,
  };
}
