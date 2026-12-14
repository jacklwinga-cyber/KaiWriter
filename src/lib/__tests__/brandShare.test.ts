import { describe, expect, it } from 'vitest';
import { newBrandProfile } from '../brand/brandProfile';
import { describeChanges, editedLocally, olderThanMine, packProfile, placeDesigns, readPack, updatedCopy } from '../brand/brandShare';
import { newDesign } from '../design/model';

function team() {
  const p = newBrandProfile('Oak & Ledger');
  const t = newDesign('Flyer template', p.id);
  const other = newDesign('Private design', p.id);
  p.templates = [{ id: 'tpl1', name: 'Flyer', kind: 'design', designId: t.id, updatedAt: 1 }];
  return { p, t, other };
}

describe('sharing a brand profile with a team', () => {
  it('packs the profile with only the designs its templates use, and reads it back', async () => {
    const { p, t, other } = team();
    const text = packProfile(p, [t, other], { publisher: ' Sam ', note: 'New colours', now: 1_700_000_000_000 });
    const pack = await readPack(text);
    expect(pack.profile.id).toBe(p.id);
    expect(pack.designs.map((d) => d.id)).toEqual([t.id]);
    expect(pack.publisher).toBe('Sam');
    expect(pack.publishedAt).toBe(1_700_000_000_000);
    // Older single-profile exports still open.
    const old = await readPack(JSON.stringify({ format: 'kaiwriter-brand', version: 1, profile: p }));
    expect(old.designs).toEqual([]);
    await expect(readPack('{"format":"other"}')).rejects.toThrow(/not a KaiWriter brand/);
  });
  it('describes what an update changes', () => {
    const { p } = team();
    const theirs = structuredClone(p);
    theirs.colours = [...p.colours, { id: 'c-new', name: 'Sage', hex: '#7A9E7E', role: 'accent' }];
    theirs.typography.heading = { ...p.typography.heading, family: 'Tinos' };
    theirs.company.phone = '01234 567890';
    theirs.templates = [];
    const changes = describeChanges(p, theirs);
    expect(changes).toEqual(expect.arrayContaining([
      expect.stringMatching(/^Colours added: Sage #7A9E7E/),
      expect.stringMatching(/Fonts changed: heading \(Tinos\)/),
      expect.stringMatching(/Company details changed: phone/),
      expect.stringMatching(/Templates removed: Flyer/),
    ]));
    expect(describeChanges(p, structuredClone(p))).toEqual([]);
  });
  it('updates in place, keeping the local identity, and avoids design id clashes for a copy', () => {
    const { p, t } = team();
    const theirs = { ...structuredClone(p), name: 'Oak & Ledger 2027', createdAt: 5 };
    const up = updatedCopy({ ...p, createdAt: 1 }, theirs);
    expect(up.id).toBe(p.id); expect(up.createdAt).toBe(1); expect(up.name).toBe('Oak & Ledger 2027');
    // Updating: the template design keeps its id (replacing the older template).
    const same = placeDesigns(up, [t], new Set([t.id]), () => 'new-id', true);
    expect(same.designs[0].id).toBe(t.id);
    // Keeping both: a clashing design gets a new id and the template follows it.
    const copy = placeDesigns({ ...up, id: 'copy-profile' }, [t], new Set([t.id]), () => 'new-id', false);
    expect(copy.designs[0].id).toBe('new-id');
    expect(copy.designs[0].brandId).toBe('copy-profile');
    expect(copy.profile.templates[0].designId).toBe('new-id');
  });
});

describe('team file history', () => {
  it('warns about local edits only after the import, and about going back to an older file', async () => {
    const fresh = newBrandProfile('Oak & Ledger');
    const pack = await readPack(packProfile(fresh, [], { publisher: 'Sam', note: '', now: 2_000_000 }));
    // Never came from a team file: compare with when this file was saved.
    expect(editedLocally({ ...fresh, updatedAt: 1_000_000 }, pack)).toBe(false);
    expect(editedLocally({ ...fresh, updatedAt: 3_000_000 }, pack)).toBe(true);
    // Imported at 9,000,000 from a file saved at 5,000,000; the save right after import is not an edit.
    const imported = { ...fresh, teamFile: { publishedAt: 5_000_000, importedAt: 9_000_000, publisher: 'Sam' } };
    expect(editedLocally({ ...imported, updatedAt: 9_000_200 }, pack)).toBe(false);
    expect(editedLocally({ ...imported, updatedAt: 9_600_000 }, pack)).toBe(true);
    expect(olderThanMine(imported, pack)).toBe(true);
    // The team-file record is never shared onward.
    expect(JSON.stringify(JSON.parse(packProfile(imported, [], { publisher: 'A', note: '', now: 1 })).profile.teamFile)).toBeUndefined();
  });
});
