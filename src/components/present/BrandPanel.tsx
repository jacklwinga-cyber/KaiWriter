/**
 * The company's brand on the presentation in one step, from the chosen Brand Studio profile or a
 * KaiBrand Kit file, and saving the presentation as a reusable company template.
 */
import { useState } from 'react';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { parseBrandKit } from '../../../packages/kaibrand-kit/src/index';
import { LOGO_CHOICES, addContactSlide, applyBrandLook, brandLookFromKit, brandLookFromProfile, type BrandLogo, type BrandLook, type LogoChoice } from '../../lib/present/brand';
import type { Artboard } from '../../lib/design/model';
import type { Presentation } from '../../lib/present/model';
import { asTemplate, savePresentation } from '../../lib/present/store';
import { nodeForItem } from './insertItems';

interface Props {
  p: Presentation; slide: Artboard; brand: BrandProfile | null;
  change: (fn: (p: Presentation) => Presentation) => void;
  status: (m: string) => void;
  goTo: (id: string) => void;
}

async function profileLogo(brand: BrandProfile, slide: Artboard, variant: 'colour' | 'white'): Promise<BrandLogo | null> {
  const n = await nodeForItem({ kind: 'logo', role: 'primary', layout: 'horizontal', variant }, slide, brand);
  return n && n.type === 'image' ? { src: n.src, w: n.naturalWidth, h: n.naturalHeight } : null;
}

export function BrandPanel({ p, slide, brand, change, status, goTo }: Props) {
  const [kit, setKit] = useState<BrandLook | null>(null);
  const [logo, setLogo] = useState<LogoChoice>('auto');
  const [tplName, setTplName] = useState('');
  const [tplCat, setTplCat] = useState('Company templates');
  const [busy, setBusy] = useState(false);

  const look = async (): Promise<BrandLook | null> => {
    if (kit) return kit;
    if (!brand) return null;
    const [colour, white] = await Promise.all([profileLogo(brand, slide, 'colour'), profileLogo(brand, slide, 'white')]);
    return brandLookFromProfile(brand, { logo: colour, logoOnDark: white });
  };
  const name = kit?.name ?? brand?.name ?? '';

  const apply = async (ids?: string[]) => {
    const l = await look();
    if (!l) { status('Choose a brand at the top, or open a KaiBrand Kit file, first.'); return; }
    change((pp) => applyBrandLook(pp, l, { ids, logo }));
    const noLogo = logo !== 'none' && !l.logo && !l.logoOnDark;
    status(`Applied ${l.name}${ids ? ' to this slide' : ' to every slide'}: colours, fonts${l.company ? ', company name in the footer (if it was empty)' : ''}${noLogo ? '' : logo === 'none' ? '' : ' and logo'}. Ctrl+Z changes it back.${noLogo ? ' This brand has no logo yet; add one in Brand Studio.' : ''}`);
  };
  const contact = async () => {
    const l = await look();
    if (!l) { status('Choose a brand at the top, or open a KaiBrand Kit file, first.'); return; }
    const r = addContactSlide(p, l);
    if (!r) { status(`${l.name} has no phone, e-mail, website or address yet. Add them in Brand Studio.`); return; }
    change(() => r.presentation); goTo(r.id); status('Added a contact slide at the end. Ctrl+Z removes it.');
  };
  const openKit = async (f: File) => {
    try {
      if (f.size > 2_000_000) throw new Error('That file is too large to be a KaiBrand Kit.');
      const { kit: k, warnings } = parseBrandKit(await f.text());
      setKit(brandLookFromKit(k));
      status([`Using ${k.name} from ${f.name}. It is used for this presentation only; to keep it, import it into Brand Studio.`, ...warnings].join(' '));
    } catch (e) { status(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const saveTemplate = async () => {
    setBusy(true);
    try {
      const t = asTemplate(p, tplName || p.name, tplCat);
      await savePresentation(t);
      status(`Saved “${t.name}” as a template. Find it under “Your templates” on the presentations page; using it makes a copy.`);
      setTplName('');
    } catch (e) { status(e instanceof Error ? e.message : 'The template could not be saved.'); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Brand" className="kw-kp-brand">
      <h4>Brand</h4>
      {name ? <p className="kw-ds-hint">Using <b>{name}</b>{kit ? ' (from a KaiBrand Kit file)' : ''}.{kit && <> <button type="button" className="kw-ds-mini" onClick={() => setKit(null)}>Stop using it</button></>}</p>
        : <p className="kw-ds-hint">Choose a brand at the top, or open a KaiBrand Kit file saved from Brand Studio or another KaiHub app.</p>}
      <label className="kw-ds-filebtn">Use a KaiBrand Kit file…
        <input type="file" aria-label="Use a KaiBrand Kit file" accept=".json,application/json"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openKit(f); }} />
      </label>
      <label>Logo
        <select aria-label="Which logo" value={logo} onChange={(e) => setLogo(e.target.value as LogoChoice)}>
          {LOGO_CHOICES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <div className="kw-ds-row">
        <button type="button" className="kw-ds-primary" disabled={!name} onClick={() => void apply()}>Apply the brand to all slides</button>
        <button type="button" disabled={!name} onClick={() => void apply([slide.id])}>This slide only</button>
      </div>
      <button type="button" className="kw-ds-mini" disabled={!name} onClick={() => void contact()}>Add a contact slide</button>
      <details className="kw-kp-tplsave">
        <summary>Save as a company template</summary>
        <label className="kw-ds-text">Template name<input value={tplName} maxLength={120} placeholder={p.name} onChange={(e) => setTplName(e.target.value)} /></label>
        <label className="kw-ds-text">Group<input value={tplCat} maxLength={60} onChange={(e) => setTplCat(e.target.value)} /></label>
        <p className="kw-ds-hint">Saves a copy of these slides, brand and master on this device, in this workspace only.</p>
        <button type="button" disabled={busy} onClick={() => void saveTemplate()}>Save template</button>
      </details>
    </section>
  );
}
