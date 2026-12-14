/** Brand profiles (and, from the design canvas, designs) in the workspace backup. */
import { LIMITS, newId, normalizeBrandProfile, type BrandProfile } from './brandProfile';
import { listBrandProfiles, listDesigns, saveBrandProfile, saveDesignRecord } from './brandStore';

type DesignLike = { id: string; updatedAt: number; brandId?: string | null; name?: string };
/** Set by the design canvas module, which knows how to validate a design. */
let normalizeDesign: ((v: unknown) => DesignLike | null) | null = null;
export function registerDesignNormalizer(fn: (v: unknown) => DesignLike | null): void { normalizeDesign = fn; }

export async function exportBrandBackup(): Promise<{ profiles: BrandProfile[]; designs: DesignLike[] }> {
  try {
    return { profiles: await listBrandProfiles(), designs: await listDesigns<DesignLike>() };
  } catch {
    return { profiles: [], designs: [] };
  }
}

/** Checks the backup's brand section and returns a step that adds it as copies. */
export function prepareBrandRestore(value: unknown): { apply: () => Promise<void> } {
  if (value === undefined || value === null) return { apply: async () => undefined };
  if (typeof value !== 'object') throw new Error('Invalid brand profiles in backup.');
  const v = value as { profiles?: unknown; designs?: unknown };
  if (v.profiles !== undefined && (!Array.isArray(v.profiles) || v.profiles.length > LIMITS.profiles)) throw new Error('Invalid brand profiles in backup.');
  if (v.designs !== undefined && (!Array.isArray(v.designs) || v.designs.length > 500)) throw new Error('Invalid designs in backup.');
  const profiles = ((v.profiles as unknown[] | undefined) ?? []).map(normalizeBrandProfile);
  const designs = normalizeDesign ? ((v.designs as unknown[] | undefined) ?? []).map((d) => normalizeDesign!(d)).filter((d): d is DesignLike => Boolean(d)) : [];
  return {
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
    },
  };
}
