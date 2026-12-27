/** Brand profiles (and, from the design canvas, designs) in the workspace backup. */
import { LIMITS, newId, normalizeBrandProfile, type BrandProfile } from './brandProfile';
import { listBrandProfiles, listDesigns, listPresentationRecords, saveBrandProfile, saveDesignRecord } from './brandStore';
import type { Presentation } from '../present/model';

export const MAX_BACKUP_PRESENTATIONS = 2000;

type DesignLike = { id: string; updatedAt: number; brandId?: string | null; name?: string };

export async function exportBrandBackup(): Promise<{ profiles: BrandProfile[]; designs: DesignLike[]; presentations: unknown[] }> {
  try {
    // Presentations are kept as stored (pictures packed once each), the smallest form.
    return { profiles: await listBrandProfiles(), designs: await listDesigns<DesignLike>(), presentations: await listPresentationRecords<DesignLike>() };
  } catch {
    throw new Error('Brand profiles, designs and presentations could not be read, so the backup was not made. Reload KaiWriter and try again.');
  }
}

/** Checks the backup's brand section and returns a step that adds it as copies. */
export async function prepareBrandRestore(value: unknown, asCopies = true): Promise<{ apply: () => Promise<void>; presentations: number }> {
  if (value === undefined || value === null) return { apply: async () => undefined, presentations: 0 };
  if (typeof value !== 'object') throw new Error('Invalid brand profiles in backup.');
  const v = value as { profiles?: unknown; designs?: unknown; presentations?: unknown };
  if (v.profiles !== undefined && (!Array.isArray(v.profiles) || v.profiles.length > LIMITS.profiles)) throw new Error('Invalid brand profiles in backup.');
  if (v.designs !== undefined && (!Array.isArray(v.designs) || v.designs.length > 500)) throw new Error('Invalid designs in backup.');
  const profiles = ((v.profiles as unknown[] | undefined) ?? []).map(normalizeBrandProfile);
  const { normalizeDesign } = await import('../design/designStore');
  const designs: DesignLike[] = ((v.designs as unknown[] | undefined) ?? []).map((d) => normalizeDesign(d)).filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (v.presentations !== undefined && (!Array.isArray(v.presentations) || v.presentations.length > MAX_BACKUP_PRESENTATIONS)) throw new Error('Invalid presentations in backup.');
  const { normalizePresentation } = await import('../present/model');
  const { unpackAssets } = await import('../present/assets');
  const decks: Presentation[] = [];
  for (const raw of (v.presentations as unknown[] | undefined) ?? []) {
    const deck = normalizePresentation(unpackAssets(raw));
    // A damaged presentation stops the restore before anything is written, like a damaged document.
    if (!deck) throw new Error('Backup contains a damaged presentation. Nothing was restored.');
    decks.push(deck);
  }
  const mark = asCopies ? ' (restored)' : '';
  return {
    presentations: decks.length,
    apply: async () => {
      const ids = new Map<string, string>();
      const designIds = new Map(designs.map((d) => [d.id, newId()]));
      const existing = await listBrandProfiles();
      const room = Math.max(0, LIMITS.profiles - existing.length);
      for (const p of profiles.slice(0, room)) ids.set(p.id, newId());
      for (const p of profiles.slice(0, room)) {
        await saveBrandProfile({
          ...p, id: ids.get(p.id)!, name: `${p.name} (restored)`.slice(0, 80),
          templates: p.templates.map((t) => (t.designId ? { ...t, designId: designIds.get(t.designId) ?? t.designId } : t)),
        });
      }
      for (const d of designs) {
        await saveDesignRecord({ ...d, id: designIds.get(d.id)!, brandId: d.brandId ? ids.get(d.brandId) ?? null : null, name: `${d.name ?? 'Design'} (restored)`.slice(0, 120), updatedAt: Date.now() });
      }
      if (decks.length) {
        const { savePresentation } = await import('../present/store');
        for (const p of decks) {
          // A new id, so a restore never replaces a presentation already on this device.
          await savePresentation({ ...p, id: newId(), brandId: p.brandId ? ids.get(p.brandId) ?? null : null, name: `${p.name}${mark}`.slice(0, 120) });
        }
      }
    },
  };
}
