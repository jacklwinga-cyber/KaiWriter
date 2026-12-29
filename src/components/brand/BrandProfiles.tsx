import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BRAND_FONTS, LIMITS, LOGO_LAYOUTS, LOGO_VARIANTS, SOCIAL_PLATFORMS, colourCmyk, contrastRatio, newBrandProfile, newId, normalizeBrandProfile, safeUrl,
  type BrandColour, type BrandProfile, type ColourRole, type FontSpec, type LogoLayout, type LogoRole, type LogoVariant,
} from '../../lib/brand/brandProfile';
import { deleteBrandProfile, listBrandProfiles, saveBrandProfile } from '../../lib/brand/brandStore';
import { readLogoFile, resolveLogo, variantPalette } from '../../lib/brand/logoArt';
import { normalizeLogo } from '../../lib/logoStudio';
import { downloadBlob, exportFilename } from '../../lib/exportPlainText';
import { listLocalFonts } from '../../lib/customFonts';
import { LogoPreview } from './LogoPreview';
import { AssetsSection } from './AssetsSection';
import { CreativeSection } from './CreativeSection';
import { ShareForm, UpdateReview } from './TeamShare';
import { MAX_PACK_BYTES, packProfile, placeDesigns, readPack, updatedCopy, type BrandPack } from '../../lib/brand/brandShare';
import './brand.css';
import { readScoped } from '../../lib/scopedLocal';
import { fixEmailAddresses, fixWebAddresses } from '../../../packages/kaiproofread/src/index';
import { ukPhoneProblem } from '../../lib/ukPhone';
import { fixUkPostcode } from '../../lib/ukPostcode';
import { companyNumberProblem, ukVatProblem } from '../../lib/ukBusinessNumbers';

type Section = 'company' | 'logos' | 'colours' | 'type' | 'contacts' | 'imagery' | 'guidelines' | 'templates' | 'assets' | 'ideas';
const SECTIONS: Array<[Section, string]> = [
  ['company', 'Company'], ['logos', 'Logos'], ['colours', 'Colours'], ['type', 'Typography'],
  ['contacts', 'Contacts & social'], ['imagery', 'Imagery'], ['guidelines', 'Guidelines'], ['templates', 'Templates'], ['assets', 'Assets & icons'], ['ideas', 'Ideas'],
];
const ROLES: ColourRole[] = ['primary', 'secondary', 'accent', 'neutral', 'background', 'text'];
const VARIANT_BG: Record<LogoVariant, string> = { colour: '#FFFFFF', light: '#1B2430', dark: '#F4F6F8', mono: '#FFFFFF', white: '#3A4A5C', black: '#FFFFFF' };

export interface BrandProfilesProps {
  /** Opens the design canvas with this profile (wired by the studio). */
  onOpenDesign?: (profileId: string, designId?: string) => void;
}

export function BrandProfiles({ onOpenDesign }: BrandProfilesProps) {
  const [profiles, setProfiles] = useState<BrandProfile[] | null>(null);
  const [activeId, setActiveId] = useState<string>('');
  const [section, setSection] = useState<Section>('company');
  const [status, setStatus] = useState('');
  const saveTimer = useRef<number | undefined>(undefined);
  const pending = useRef<BrandProfile | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [sharing, setSharing] = useState(false);
  const [review, setReview] = useState<{ mine: BrandProfile; pack: BrandPack } | null>(null);

  useEffect(() => {
    let live = true; // ignore a late answer once the panel has closed
    listBrandProfiles().then((rows) => { if (!live) return; setProfiles(rows); setActiveId((id) => id || rows[0]?.id || ''); })
      .catch(() => { if (!live) return; setProfiles([]); setStatus('Brand profiles could not be opened on this device.'); });
    return () => { live = false; };
  }, []);
  const flush = useCallback(async () => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    try { await saveBrandProfile(p); setStatus('Saved on this device.'); }
    catch (e) { setStatus(e instanceof Error ? e.message : 'Could not save the brand profile.'); }
  }, []);
  useEffect(() => () => { window.clearTimeout(saveTimer.current); void flush(); }, [flush]);

  const active = profiles?.find((p) => p.id === activeId) ?? null;
  const update = useCallback((fn: (p: BrandProfile) => BrandProfile) => {
    setProfiles((rows) => {
      if (!rows) return rows;
      return rows.map((p) => {
        if (p.id !== activeId) return p;
        const next = { ...fn(p), updatedAt: Date.now() };
        pending.current = next;
        window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => void flush(), 500);
        return next;
      });
    });
    setStatus('Saving…');
  }, [activeId, flush]);

  const create = async (from?: BrandProfile) => {
    try {
      await flush();
      const p = from ? { ...normalizeBrandProfile(structuredClone(from)), id: newId(), name: `${from.name} copy`.slice(0, 80), createdAt: Date.now() } : newBrandProfile(`Brand ${(profiles?.length ?? 0) + 1}`);
      const saved = await saveBrandProfile(p);
      setProfiles((rows) => [saved, ...(rows ?? [])]);
      setActiveId(saved.id);
      setSection('company');
      setStatus(from ? 'Profile duplicated.' : 'New brand profile created.');
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not create the profile.'); }
  };
  const remove = async () => {
    if (!active || !window.confirm(`Delete the brand profile “${active.name}”? Its logos, images and settings are removed from this device. Designs made with it are kept.`)) return;
    window.clearTimeout(saveTimer.current); pending.current = null;
    await deleteBrandProfile(active.id);
    setProfiles((rows) => (rows ?? []).filter((p) => p.id !== active.id));
    setActiveId(profiles?.find((p) => p.id !== active.id)?.id ?? '');
    setStatus('Profile deleted.');
  };
  const exportProfile = async (publisher: string, note: string) => {
    if (!active) return;
    try {
      await flush();
      const { listSavedDesigns } = await import('../../lib/design/designStore');
      const text = packProfile(active, await listSavedDesigns(), { publisher, note });
      await downloadBlob(new Blob([text], { type: 'application/json' }), exportFilename(active.name || 'Brand', 'kwbrand'));
      setSharing(false);
      setStatus('Team file saved. Send it to your team; they open it with “Import profile…”.');
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not save the team file.'); }
  };
  /** Saves the brand as a KaiBrand Kit file for KaiInvoice and other KaiHub apps. */
  const exportKit = async () => {
    if (!active) return;
    try {
      await flush();
      setStatus('Preparing the KaiBrand Kit file…');
      const { buildKaiBrandFile } = await import('../../lib/brand/kaibrandExport');
      const { text, notes } = await buildKaiBrandFile(active);
      await downloadBlob(new Blob([text], { type: 'application/json' }), exportFilename(active.name || 'Brand', 'kaibrand.json'));
      setStatus(['KaiBrand Kit saved. In KaiInvoice, open Settings ▸ Business Profile & Logo and choose “Import KaiBrand Kit…” to use the same details and logo.', ...notes].join(' '));
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not save the KaiBrand Kit file.'); }
  };
  /** Saves an opened team file, either over your copy of the same profile or as a separate one. */
  const applyPack = async (pack: BrandPack, mode: 'update' | 'new') => {
    try {
      const { listSavedDesigns, saveDesign } = await import('../../lib/design/designStore');
      const localIds = new Set((await listSavedDesigns()).map((d) => d.id));
      const mine = profiles?.find((x) => x.id === pack.profile.id);
      const base = mode === 'update' && mine ? updatedCopy(mine, pack.profile)
        : mine ? { ...pack.profile, id: newId(), name: `${pack.profile.name} (imported)`.slice(0, 80), createdAt: Date.now() } : pack.profile;
      const placed = placeDesigns({ ...base, teamFile: { publishedAt: pack.publishedAt, importedAt: Date.now(), publisher: pack.publisher } }, pack.designs, localIds, newId, mode === 'update');
      for (const d of placed.designs) await saveDesign(d);
      const saved = await saveBrandProfile(placed.profile);
      setProfiles((rows) => [saved, ...(rows ?? []).filter((x) => x.id !== saved.id)]);
      setActiveId(saved.id);
      setReview(null);
      setStatus(mode === 'update' ? `“${saved.name}” updated from the team file.` : `Brand profile imported${placed.designs.length ? ` with ${placed.designs.length} design ${placed.designs.length === 1 ? 'template' : 'templates'}` : ''}.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not import the profile.'); }
  };
  const importProfile = async (file: File) => {
    try {
      if (file.size > MAX_PACK_BYTES) throw new Error('Choose a brand profile smaller than 60 MB.');
      await flush();
      const pack = await readPack(await file.text());
      const mine = profiles?.find((x) => x.id === pack.profile.id);
      if (mine) { setReview({ mine, pack }); setActiveId(mine.id); setStatus(''); return; }
      await applyPack(pack, 'new');
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not import the profile.'); }
  };

  if (!profiles) return <p className="kw-brand-loading">Opening brand profiles…</p>;
  return (
    <div className="kw-brand">
      <aside className="kw-brand-list" aria-label="Brand profiles">
        <div className="kw-brand-list-actions">
          <button type="button" className="kw-brand-primary" onClick={() => void create()}>New profile</button>
          <button type="button" onClick={() => importInput.current?.click()}>Import profile…</button>
          <input hidden ref={importInput} type="file" accept=".kwbrand,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importProfile(f); }} />
        </div>
        {profiles.length === 0 && <p className="kw-brand-hint">Create a profile for each company or brand you work with. Everything stays on this device.</p>}
        <ul>
          {profiles.map((p) => (
            <li key={p.id}>
              <button type="button" aria-current={p.id === activeId ? 'true' : undefined} onClick={() => { void flush(); setActiveId(p.id); }}>
                <span className="kw-brand-swatches" aria-hidden>{p.colours.slice(0, 4).map((c) => <i key={c.id} style={{ background: c.hex }} />)}</span>
                <span>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {active ? (
        <section className="kw-brand-editor" aria-label={`Brand profile ${active.name}`}>
          <header className="kw-brand-head">
            <label className="kw-brand-name">Profile name<input value={active.name} maxLength={80} onChange={(e) => update((p) => ({ ...p, name: e.target.value }))} /></label>
            <div className="kw-brand-head-actions">
              {onOpenDesign && <button type="button" className="kw-brand-primary" onClick={() => { void flush(); onOpenDesign(active.id); }}>Design with this brand</button>}
              <button type="button" onClick={() => void create(active)}>Duplicate</button>
              <button type="button" aria-expanded={sharing} onClick={() => setSharing((v) => !v)}>Share with team…</button>
              <button type="button" title="Saves a KaiBrand Kit file (company details, colours, fonts and logo) for KaiInvoice and other KaiHub apps" onClick={() => void exportKit()}>Use in KaiHub apps</button>
              <button type="button" className="kw-brand-danger" onClick={() => void remove()}>Delete</button>
            </div>
          </header>
          {sharing && <ShareForm profile={active} onSave={(who, note) => void exportProfile(who, note)} onCancel={() => setSharing(false)} />}
          {review && review.mine.id === active.id && <UpdateReview mine={review.mine} pack={review.pack} onUpdate={() => void applyPack(review.pack, 'update')} onKeepBoth={() => void applyPack(review.pack, 'new')} onCancel={() => { setReview(null); setStatus('Nothing was changed.'); }} />}
          <nav className="kw-brand-tabs" role="tablist" aria-label="Brand profile sections">
            {SECTIONS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => setSection(id)}>{label}</button>)}
          </nav>
          <div className="kw-brand-panel" role="tabpanel">
            {section === 'company' && <CompanySection p={active} update={update} />}
            {section === 'logos' && <LogosSection p={active} update={update} setStatus={setStatus} />}
            {section === 'colours' && <ColoursSection p={active} update={update} />}
            {section === 'type' && <TypeSection p={active} update={update} />}
            {section === 'contacts' && <ContactsSection p={active} update={update} />}
            {section === 'imagery' && <ImagerySection p={active} update={update} setStatus={setStatus} />}
            {section === 'guidelines' && <GuidelinesSection p={active} update={update} />}
            {section === 'assets' && <AssetsSection p={active} />}
            {section === 'ideas' && <CreativeSection p={active} update={update} onOpenDesign={onOpenDesign ? (id, d) => { void flush(); onOpenDesign(id, d); } : undefined} />}
            {section === 'templates' && <TemplatesSection p={active} update={update} onOpenDesign={onOpenDesign} />}
          </div>
          <p role="status" className="kw-brand-status">{status}</p>
        </section>
      ) : <section className="kw-brand-editor"><p className="kw-brand-hint">Choose or create a brand profile.</p><p role="status" className="kw-brand-status">{status}</p></section>}
    </div>
  );
}

type Upd = (fn: (p: BrandProfile) => BrandProfile) => void;
interface SP { p: BrandProfile; update: Upd }

/** A note under a field: what looks wrong, and a one-click fix when KaiWriter can be sure of it. */
interface FieldCheck { text: string; fix?: string }

function Field({ label, value, onChange, max = 200, area = false, type = 'text', check }: { label: string; value: string; onChange: (v: string) => void; max?: number; area?: boolean; type?: string; check?: FieldCheck | null }) {
  const noteId = useId();
  const described = check ? noteId : undefined;
  const field = <label>{label}{area ? <textarea value={value} maxLength={max} rows={3} aria-describedby={described} onChange={(e) => onChange(e.target.value)} /> : <input type={type} value={value} maxLength={max} aria-describedby={described} onChange={(e) => onChange(e.target.value)} />}</label>;
  if (check === undefined) return field;
  // The note sits outside the label, so the field's name stays just its label.
  return (
    <div className="kw-brand-field">
      {field}
      {check && <p id={noteId} className="kw-brand-check" role="status">{check.text}{check.fix !== undefined && <> <button type="button" onClick={() => onChange(check.fix!)}>Fix it</button></>}</p>}
    </div>
  );
}

function emailCheck(v: string): FieldCheck | null {
  const fix = fixEmailAddresses(v);
  return fix === null ? null : { text: `This e-mail address looks mistyped. Did you mean ${fix}?`, fix };
}
function phoneCheck(v: string): FieldCheck | null {
  const problem = ukPhoneProblem(v);
  return problem === null ? null : { text: problem };
}

/** The contact and business-number checks for the company details (they print on letterheads and invoices). */
function companyChecks(c: BrandProfile['company']) {
  const web = fixWebAddresses(c.website);
  const postcode = fixUkPostcode(c.address);
  const vat = ukVatProblem(c.vat), reg = companyNumberProblem(c.registration);
  return {
    website: web === null ? null : { text: `This web address is written incorrectly. It should read ${web}.`, fix: web },
    email: emailCheck(c.email),
    address: postcode === null ? null : { text: `Postcodes are written in capitals with a space before the last three characters. This one should read ${postcode.postcode}.`, fix: postcode.address },
    phone: phoneCheck(c.phone),
    vat: vat === null ? null : { text: vat },
    registration: reg === null ? null : { text: reg, fix: /^\d{1,7}$/.test(c.registration.trim()) ? c.registration.trim().padStart(8, '0') : undefined },
  };
}

function CompanySection({ p, update }: SP) {
  const set = (k: keyof BrandProfile['company']) => (v: string) => update((x) => ({ ...x, company: { ...x.company, [k]: v } }));
  const c = p.company;
  const checks = companyChecks(c);
  return (
    <div className="kw-brand-grid">
      <Field label="Trading name" value={c.tradingName} onChange={set('tradingName')} />
      <Field label="Legal name" value={c.legalName} onChange={set('legalName')} />
      <Field label="Tagline" value={c.tagline} onChange={set('tagline')} />
      <Field label="Industry" value={c.industry} onChange={set('industry')} />
      <div className="kw-brand-wide"><Field label="What the company does" value={c.description} onChange={set('description')} max={1000} area /></div>
      <Field label="Company registration number" value={c.registration} onChange={set('registration')} check={checks.registration} />
      <Field label="VAT / tax number" value={c.vat} onChange={set('vat')} check={checks.vat} />
      <div className="kw-brand-wide"><Field label="Address" value={c.address} onChange={set('address')} max={1000} area check={checks.address} /></div>
      <Field label="Phone" type="tel" value={c.phone} onChange={set('phone')} check={checks.phone} />
      <Field label="E-mail" type="email" value={c.email} onChange={set('email')} check={checks.email} />
      <Field label="Website" type="url" value={c.website} onChange={set('website')} check={checks.website} />
    </div>
  );
}

function LogosSection({ p, update, setStatus }: SP & { setStatus: (s: string) => void }) {
  const palette = useMemo(() => variantPalette(p), [p]);
  const [role, setRole] = useState<LogoRole>('primary');
  const [removeBg, setRemoveBg] = useState(true);
  const set = p.logos[role];
  const upload = async (file: File, layout: LogoLayout, variant?: LogoVariant) => {
    try {
      setStatus('Reading logo…');
      const src = await readLogoFile(file, { removeBackground: removeBg });
      update((x) => {
        const s = x.logos[role];
        const next = variant ? { ...s, overrides: { ...s.overrides, [`${layout}:${variant}`]: src } } : { ...s, sources: { ...s.sources, [layout]: src } };
        return { ...x, logos: { ...x.logos, [role]: next } };
      });
      setStatus(variant ? 'Variation replaced with your file.' : `${file.name} added. Variations are made from it automatically.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not read the logo.'); }
  };
  const clear = (layout: LogoLayout, variant?: LogoVariant) => update((x) => {
    const s = x.logos[role];
    if (variant) { const o = { ...s.overrides }; delete o[`${layout}:${variant}`]; return { ...x, logos: { ...x.logos, [role]: { ...s, overrides: o } } }; }
    const src = { ...s.sources }; delete src[layout];
    return { ...x, logos: { ...x.logos, [role]: { ...s, sources: src } } };
  });
  const useDesigner = () => {
    try {
      const saved = JSON.parse(readScoped('kaiwriter-logo-studio-v1') || 'null');
      const design = normalizeLogo(saved ?? { name: p.company.tradingName || p.name });
      update((x) => ({ ...x, logos: { ...x.logos, [role]: { ...x.logos[role], design } } }));
      setStatus('Logo Designer artwork linked. Layouts without your own file use it.');
    } catch { setStatus('Could not read the Logo Designer design.'); }
  };
  return (
    <div>
      <div className="kw-brand-row">
        <div role="radiogroup" aria-label="Logo" className="kw-brand-seg">
          {(['primary', 'secondary'] as const).map((r) => <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}>{r === 'primary' ? 'Primary logo' : 'Secondary logo'}</button>)}
        </div>
        <button type="button" onClick={useDesigner}>Use Logo Designer artwork</button>
        {set.design && <button type="button" onClick={() => update((x) => ({ ...x, logos: { ...x.logos, [role]: { ...x.logos[role], design: null } } }))}>Unlink Logo Designer</button>}
        <label className="kw-brand-check"><input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} /> Make a plain background transparent on upload</label>
      </div>
      <p className="kw-brand-hint">Upload SVG (best), PNG or PDF for each layout. Logos are cropped to their edges. Light, dark, monochrome, white and black versions are made automatically; replace any of them with your own file.</p>
      <div className="kw-brand-logo-table" role="table" aria-label={`${role} logo variations`}>
        <div role="row" className="kw-brand-logo-headrow">
          <span role="columnheader">Layout</span>
          {LOGO_VARIANTS.map((v) => <span role="columnheader" key={v.id} title={v.note}>{v.label}</span>)}
        </div>
        {LOGO_LAYOUTS.map((l) => (
          <div role="row" key={l.id} className="kw-brand-logo-row">
            <div role="rowheader" className="kw-brand-logo-layout">
              <strong>{l.label}</strong>
              <small>{set.sources[l.id] ? `${set.sources[l.id]!.name} (${set.sources[l.id]!.kind.toUpperCase()})` : set.design ? 'From Logo Designer' : 'Not set'}</small>
              <FileButton label={set.sources[l.id] ? 'Replace…' : 'Upload…'} accept=".svg,.png,.jpg,.jpeg,.webp,.pdf,image/svg+xml,image/png,image/jpeg,image/webp,application/pdf" onFile={(f) => void upload(f, l.id)} />
              {set.sources[l.id] && <button type="button" className="kw-brand-link" onClick={() => clear(l.id)}>Remove file</button>}
            </div>
            {LOGO_VARIANTS.map((v) => {
              const src = resolveLogo(set, l.id, v.id, palette);
              const own = Boolean(set.overrides[`${l.id}:${v.id}`]);
              return (
                <div role="cell" key={v.id} className="kw-brand-logo-cell">
                  <div className="kw-brand-logo-art" style={{ background: VARIANT_BG[v.id] }}><LogoPreview src={src} palette={palette} alt={`${l.label} ${v.label} logo`} /></div>
                  <div className="kw-brand-logo-cell-actions">
                    <FileButton label="Replace…" small accept=".svg,.png,.pdf,image/svg+xml,image/png,application/pdf" onFile={(f) => void upload(f, l.id, v.id)} />
                    {own && <button type="button" className="kw-brand-link" onClick={() => clear(l.id, v.id)}>Use automatic</button>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function FileButton({ label, accept, onFile, small }: { label: string; accept: string; onFile: (f: File) => void; small?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return <>
    <button type="button" className={small ? 'kw-brand-small' : undefined} onClick={() => ref.current?.click()}>{label}</button>
    <input hidden ref={ref} type="file" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
  </>;
}

function ColoursSection({ p, update }: SP) {
  const setColour = (id: string, patch: Partial<BrandColour>) => update((x) => ({ ...x, colours: x.colours.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const move = (i: number, d: number) => update((x) => { const c = [...x.colours]; const j = i + d; if (j < 0 || j >= c.length) return x; [c[i], c[j]] = [c[j], c[i]]; return { ...x, colours: c }; });
  return (
    <div>
      <ul className="kw-brand-colours">
        {p.colours.map((c, i) => {
          const cmyk = colourCmyk(c);
          const onWhite = contrastRatio(c.hex, '#FFFFFF'), onBlack = contrastRatio(c.hex, '#000000');
          return (
            <li key={c.id}>
              <input type="color" aria-label={`${c.name} colour`} value={c.hex.toLowerCase()} onChange={(e) => setColour(c.id, { hex: e.target.value.toUpperCase(), cmyk: undefined })} />
              <div className="kw-brand-colour-fields">
                <label>Name<input value={c.name} maxLength={60} onChange={(e) => setColour(c.id, { name: e.target.value })} /></label>
                <label>HEX<input value={c.hex} maxLength={7} onChange={(e) => { const v = e.target.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) setColour(c.id, { hex: `#${v.replace('#', '')}`.toUpperCase(), cmyk: undefined }); }} /></label>
                <label>Use<select value={c.role} onChange={(e) => setColour(c.id, { role: e.target.value as ColourRole })}>{ROLES.map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select></label>
                <fieldset className="kw-brand-cmyk"><legend>CMYK for print{c.cmyk ? '' : ' (converted)'}</legend>
                  {(['C', 'M', 'Y', 'K'] as const).map((ch, k) => <label key={ch}>{ch}<input type="number" min={0} max={100} value={cmyk[k]} onChange={(e) => { const next = [...cmyk] as BrandColour['cmyk'] & number[]; next[k] = Math.max(0, Math.min(100, Number(e.target.value) || 0)); setColour(c.id, { cmyk: next as [number, number, number, number] }); }} /></label>)}
                </fieldset>
                <label>Spot colour (e.g. Pantone)<input value={c.spot ?? ''} maxLength={60} onChange={(e) => setColour(c.id, { spot: e.target.value || undefined })} /></label>
                <p className="kw-brand-contrast">Text contrast: on white {onWhite.toFixed(1)}:1 {badge(onWhite)} · on black {onBlack.toFixed(1)}:1 {badge(onBlack)}</p>
              </div>
              <div className="kw-brand-colour-actions">
                <button type="button" aria-label={`Move ${c.name} up`} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                <button type="button" aria-label={`Move ${c.name} down`} onClick={() => move(i, 1)} disabled={i === p.colours.length - 1}>↓</button>
                <button type="button" aria-label={`Remove ${c.name}`} onClick={() => update((x) => ({ ...x, colours: x.colours.filter((y) => y.id !== c.id) }))}>✕</button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={p.colours.length >= LIMITS.colours} onClick={() => update((x) => ({ ...x, colours: [...x.colours, { id: newId(), name: 'New colour', hex: '#4472C4', role: 'accent' }] }))}>Add colour</button>
      <p className="kw-brand-hint">CMYK values are a plain conversion until you type the exact values from your printer or brand book.</p>
    </div>
  );
}
const badge = (r: number) => <strong className={r >= 4.5 ? 'kw-ok' : r >= 3 ? 'kw-warn' : 'kw-bad'}>{r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'Fails'}</strong>;

function TypeSection({ p, update }: SP) {
  const [local, setLocal] = useState<string[]>([]);
  useEffect(() => { listLocalFonts().then((f) => setLocal(f.map((x) => x.family))).catch(() => undefined); }, []);
  const families = [...new Set([...BRAND_FONTS, ...local, p.typography.heading.family, p.typography.body.family, p.typography.accent.family])];
  const row = (key: keyof BrandProfile['typography'], label: string, sample: string) => {
    const f = p.typography[key];
    const set = (patch: Partial<FontSpec>) => update((x) => ({ ...x, typography: { ...x.typography, [key]: { ...x.typography[key], ...patch } } }));
    return (
      <fieldset key={key} className="kw-brand-type">
        <legend>{label}</legend>
        <div className="kw-brand-grid">
          <label>Font<select value={f.family} onChange={(e) => set({ family: e.target.value })}>{families.map((n) => <option key={n} value={n}>{n.replace(/^KaiWriter /, '')}</option>)}</select></label>
          <label>Weight<select value={f.weight} onChange={(e) => set({ weight: Number(e.target.value) })}>{[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}</select></label>
          <label>Size (pt)<input type="number" min={4} max={200} step={0.5} value={f.sizePt} onChange={(e) => set({ sizePt: Number(e.target.value) || f.sizePt })} /></label>
          <label>Line height<input type="number" min={0.8} max={3} step={0.05} value={f.lineHeight} onChange={(e) => set({ lineHeight: Number(e.target.value) || f.lineHeight })} /></label>
          <label>Letter spacing (pt)<input type="number" min={-5} max={30} step={0.1} value={f.letterSpacing} onChange={(e) => set({ letterSpacing: Number(e.target.value) })} /></label>
          <label className="kw-brand-check"><input type="checkbox" checked={f.style === 'italic'} onChange={(e) => set({ style: e.target.checked ? 'italic' : 'normal' })} /> Italic</label>
          <label className="kw-brand-check"><input type="checkbox" checked={f.transform === 'uppercase'} onChange={(e) => set({ transform: e.target.checked ? 'uppercase' : 'none' })} /> Capitals</label>
        </div>
        <p className="kw-brand-specimen" style={{ fontFamily: `"${f.family}", sans-serif`, fontWeight: f.weight, fontStyle: f.style, fontSize: `${Math.min(f.sizePt, 40)}pt`, lineHeight: f.lineHeight, letterSpacing: `${f.letterSpacing}pt`, textTransform: f.transform }}>{sample}</p>
      </fieldset>
    );
  };
  return <div>
    {row('heading', 'Headings', p.company.tagline || `${p.company.tradingName || p.name} headline`)}
    {row('body', 'Body text', p.company.description || 'Body text sets the tone of every letter, proposal and page. It should be easy to read at small sizes.')}
    {row('accent', 'Accent / labels', 'Labels, captions and buttons')}
    <p className="kw-brand-hint">Inter, Arimo, Tinos, Cousine, Carlito and Caladea come with KaiWriter, so they look the same on every device and go into PDFs. Fonts you added under Fonts are listed too. Other names need the font installed on the device.</p>
  </div>;
}

function ContactsSection({ p, update }: SP) {
  return (
    <div>
      <h3>People</h3>
      <ul className="kw-brand-rows">
        {p.contacts.map((c) => {
          const set = (k: 'name' | 'role' | 'email' | 'phone') => (v: string) => update((x) => ({ ...x, contacts: x.contacts.map((y) => (y.id === c.id ? { ...y, [k]: v } : y)) }));
          return <li key={c.id} className="kw-brand-grid4">
            <Field label="Name" value={c.name} onChange={set('name')} max={100} />
            <Field label="Job title" value={c.role} onChange={set('role')} max={100} />
            <Field label="E-mail" type="email" value={c.email} onChange={set('email')} max={160} check={emailCheck(c.email)} />
            <Field label="Phone" type="tel" value={c.phone} onChange={set('phone')} max={60} check={phoneCheck(c.phone)} />
            <button type="button" aria-label={`Remove ${c.name || 'contact'}`} onClick={() => update((x) => ({ ...x, contacts: x.contacts.filter((y) => y.id !== c.id) }))}>✕</button>
          </li>;
        })}
      </ul>
      <button type="button" disabled={p.contacts.length >= LIMITS.contacts} onClick={() => update((x) => ({ ...x, contacts: [...x.contacts, { id: newId(), name: '', role: '', email: '', phone: '' }] }))}>Add person</button>
      <h3>Website and social media</h3>
      <ul className="kw-brand-rows">
        {p.social.map((s) => {
          const set = (patch: Partial<typeof s>) => update((x) => ({ ...x, social: x.social.map((y) => (y.id === s.id ? { ...y, ...patch } : y)) }));
          return <li key={s.id} className="kw-brand-grid4">
            <label>Platform<select value={s.platform} onChange={(e) => set({ platform: e.target.value })}>{SOCIAL_PLATFORMS.map((n) => <option key={n}>{n}</option>)}</select></label>
            <Field label="Handle or name" value={s.handle} onChange={(v) => set({ handle: v })} max={100} />
            <LinkField saved={s.url} onSave={(url) => set({ url })} />
            <span />
            <button type="button" aria-label={`Remove ${s.platform}`} onClick={() => update((x) => ({ ...x, social: x.social.filter((y) => y.id !== s.id) }))}>✕</button>
          </li>;
        })}
      </ul>
      <button type="button" disabled={p.social.length >= LIMITS.social} onClick={() => update((x) => ({ ...x, social: [...x.social, { id: newId(), platform: 'LinkedIn', handle: '', url: '' }] }))}>Add link</button>
    </div>
  );
}

/** The link as it will be saved, or '' when it has no real web address (a name with a dot, such as facebook.com). */
function usableLink(v: string): string {
  const url = safeUrl(v);
  if (!url || url.startsWith('mailto:')) return url;
  try { return /^[a-z\d-]+(\.[a-z\d-]+)+$/i.test(new URL(url).hostname) ? url : ''; } catch { return ''; }
}

/**
 * A social media link. It is saved when the box loses focus, as before, but a mistyped address now
 * gets a note and "Fix it" instead of being saved mangled, and a link that can't be used says so
 * instead of quietly disappearing.
 */
function LinkField({ saved, onSave }: { saved: string; onSave: (url: string) => void }) {
  const [draft, setDraft] = useState(saved);
  const noteId = useId();
  const fix = fixWebAddresses(draft);
  const unusable = fix === null && draft.trim() !== '' && usableLink(draft) === '';
  const note = fix !== null ? `This link is written incorrectly. It should read ${fix}.` : unusable ? 'This isn’t a web link KaiWriter can use, so it won’t be saved. Links start with https:// or www.' : null;
  const save = (v: string) => { const url = usableLink(v); onSave(url); if (url) setDraft(url); };
  return (
    <div className="kw-brand-field">
      <label>Link<input type="url" value={draft} placeholder="https://…" aria-describedby={note ? noteId : undefined} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (fix === null) save(draft); }} /></label>
      {note && <p id={noteId} className="kw-brand-check" role="status">{note}{fix !== null && <> <button type="button" onClick={() => save(fix)}>Fix it</button></>}</p>}
    </div>
  );
}

function ImagerySection({ p, update, setStatus }: SP & { setStatus: (s: string) => void }) {
  const add = async (files: FileList) => {
    for (const file of [...files].slice(0, LIMITS.imagery - p.imagery.length)) {
      try {
        const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
        if (!isSvg && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(`${file.name}: choose PNG, JPEG, WebP or SVG images.`);
        let src: { data: string; width: number; height: number };
        if (isSvg) {
          const logo = await readLogoFile(file);
          const { logoToCanvas } = await import('../../lib/brand/logoArt');
          const c = await logoToCanvas(logo, Math.min(2400, Math.max(600, logo.width)));
          src = { data: c.toDataURL('image/png'), width: c.width, height: c.height };
        } else {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
          const c = document.createElement('canvas');
          c.width = Math.round(bitmap.width * scale); c.height = Math.round(bitmap.height * scale);
          c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height);
          bitmap.close();
          src = { data: file.type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png'), width: c.width, height: c.height };
        }
        if (src.data.length > LIMITS.imageBytes * 1.35) throw new Error(`${file.name} is too large; try a smaller image.`);
        update((x) => ({ ...x, imagery: [...x.imagery, { id: newId(), name: file.name.replace(/\.[^.]+$/, '').slice(0, 120), ...src, tags: '', kind: isSvg ? 'graphic' : 'photo' }] }));
        setStatus(`${file.name} added.`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not add the image.'); }
    }
  };
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <button type="button" disabled={p.imagery.length >= LIMITS.imagery} onClick={() => input.current?.click()}>Add images and graphics…</button>
      <input hidden multiple ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
      <p className="kw-brand-hint">Photos, textures, patterns, icons and graphics for this brand. Large photos are reduced to 2400 px. Drag them into designs from the design canvas.</p>
      <ul className="kw-brand-images">
        {p.imagery.map((img) => {
          const set = (patch: Partial<typeof img>) => update((x) => ({ ...x, imagery: x.imagery.map((y) => (y.id === img.id ? { ...y, ...patch } : y)) }));
          return <li key={img.id}>
            <img src={img.data} alt={img.name} />
            <input aria-label="Image name" value={img.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
            <select aria-label="Kind" value={img.kind} onChange={(e) => set({ kind: e.target.value as typeof img.kind })}><option value="photo">Photo</option><option value="graphic">Graphic</option><option value="pattern">Pattern</option><option value="icon">Icon</option></select>
            <input aria-label="Tags" placeholder="Tags" value={img.tags} maxLength={200} onChange={(e) => set({ tags: e.target.value })} />
            <small>{img.width} × {img.height} px</small>
            <button type="button" aria-label={`Remove ${img.name}`} onClick={() => update((x) => ({ ...x, imagery: x.imagery.filter((y) => y.id !== img.id) }))}>Remove</button>
          </li>;
        })}
      </ul>
    </div>
  );
}

function GuidelinesSection({ p, update }: SP) {
  const set = (k: keyof BrandProfile['guidelines']) => (v: string) => update((x) => ({ ...x, guidelines: { ...x.guidelines, [k]: k === 'minimumSizeMm' ? Number(v) || 20 : v } }));
  const g = p.guidelines;
  return (
    <div className="kw-brand-grid">
      <div className="kw-brand-wide"><Field label="Mission or purpose" value={g.mission} onChange={set('mission')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Values" value={g.values} onChange={set('values')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Voice and tone" value={g.voice} onChange={set('voice')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Logo use" value={g.logoUsage} onChange={set('logoUsage')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Clear space" value={g.clearSpace} onChange={set('clearSpace')} max={LIMITS.text} area /></div>
      <label>Smallest logo width (mm)<input type="number" min={3} max={500} value={g.minimumSizeMm} onChange={(e) => set('minimumSizeMm')(e.target.value)} /></label>
      <div className="kw-brand-wide"><Field label="Do" value={g.dos} onChange={set('dos')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Don’t" value={g.donts} onChange={set('donts')} max={LIMITS.text} area /></div>
      <div className="kw-brand-wide"><Field label="Photography and imagery style" value={g.imageryStyle} onChange={set('imageryStyle')} max={LIMITS.text} area /></div>
      <p className="kw-brand-hint kw-brand-wide">These go into the brand guidelines PDF in Brand assets.</p>
    </div>
  );
}

function TemplatesSection({ p, update, onOpenDesign }: SP & { onOpenDesign?: (profileId: string, designId?: string) => void }) {
  return (
    <div>
      {p.templates.length === 0 && <p className="kw-brand-hint">No templates yet. In the design canvas, choose “Save as brand template” to keep a design here for reuse — letterheads, cards, social posts and more.</p>}
      <ul className="kw-brand-rows">
        {p.templates.map((t) => (
          <li key={t.id} className="kw-brand-template">
            <input aria-label="Template name" value={t.name} maxLength={120} onChange={(e) => update((x) => ({ ...x, templates: x.templates.map((y) => (y.id === t.id ? { ...y, name: e.target.value } : y)) }))} />
            <small>{t.kind === 'design' ? 'Design' : 'Document'} · {new Date(t.updatedAt).toLocaleDateString('en-GB')}</small>
            {t.kind === 'design' && t.designId && onOpenDesign && <button type="button" onClick={() => onOpenDesign(p.id, `template:${t.designId}`)}>Use template</button>}
            <button type="button" onClick={() => update((x) => ({ ...x, templates: x.templates.filter((y) => y.id !== t.id) }))}>Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
