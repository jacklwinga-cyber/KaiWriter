import { useMemo, useState } from 'react';
import { LIMITS, brandColour, newId, type BrandImage, type BrandProfile, type LogoRole, type LogoSource } from '../../lib/brand/brandProfile';
import {
  GRAPHIC_LABELS, ICON_NAMES, MOODS, iconSvg, logoConcepts, paletteToBrandColours, patternSvg, readBrief, recommendTypography, seedOf, suggestPalettes,
  type GraphicKind, type LogoConcept, type PaletteSuggestion, type TypePairing,
} from '../../lib/brand/creative';
import { buildBrandKit, KIT_PIECES, type KitImage, type KitKind } from '../../lib/brand/brandKit';
import { canvasPng, hasLogo, loadImage, logoToCanvas, resolveLogo, svgDataUrl, svgSize, variantPalette } from '../../lib/brand/logoArt';
import { saveDesign } from '../../lib/design/designStore';
import { AiLogoIdeas } from './AiLogoIdeas';
import { AiAssist } from './AiAssist';
import { COPY_FIELDS, COPY_TONES, copyMessage, requestKitCopy, type CopyTone, type KitCopy } from '../../lib/brand/marketingCopy';
import { guarded } from '../../lib/kaiAI/usage';
import { loadEditorPreferences } from '../../lib/editorPreferences';

type Upd = (fn: (p: BrandProfile) => BrandProfile) => void;
interface Props { p: BrandProfile; update: Upd; onOpenDesign?: (profileId: string, designId?: string) => void }

const svgSource = (svg: string, name: string): LogoSource => { const s = svgSize(svg); return { kind: 'svg', data: svg, width: s.width, height: s.height, name }; };

async function svgToPng(svg: string, size: number): Promise<{ url: string; w: number; h: number }> {
  const img = await loadImage(svgDataUrl(svg));
  const k = size / Math.max(img.naturalWidth || size, img.naturalHeight || size);
  const c = document.createElement('canvas');
  c.width = Math.round((img.naturalWidth || size) * k); c.height = Math.round((img.naturalHeight || size) * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return { url: canvasPng(c), w: c.width, h: c.height };
}

async function kitLogo(p: BrandProfile, layout: 'horizontal' | 'symbol', variant: 'colour' | 'light'): Promise<KitImage | null> {
  if (!hasLogo(p, 'primary')) return null;
  const palette = variantPalette(p);
  const src = resolveLogo(p.logos.primary, layout, variant, palette);
  if (!src) return null;
  if (src.kind === 'svg' && !src.needsPixelVariant) { const s = svgSize(src.data); return { url: svgDataUrl(src.data), w: s.width, h: s.height }; }
  const c = await logoToCanvas(src, 1600, palette);
  return { url: canvasPng(c), w: c.width, h: c.height };
}

export function CreativeSection({ p, update, onOpenDesign }: Props) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const [graphic, setGraphic] = useState<GraphicKind | 'none'>('waves');
  const [aiConcepts, setAiConcepts] = useState<LogoConcept[]>([]);
  const [campaign, setCampaign] = useState('');
  const [tone, setTone] = useState<CopyTone>('Professional');
  const [copy, setCopy] = useState<Partial<KitCopy>>({});
  const hasCopy = COPY_FIELDS.some((f) => copy[f.key]?.trim());
  const english: 'UK' | 'US' = loadEditorPreferences().localeId === 'en-US' ? 'US' : 'UK';
  const name = p.company.tradingName || p.company.legalName || p.name;
  const reading = useMemo(() => readBrief(round ? `${name}#${round}` : name, p.company.description, p.company.industry), [name, p.company.description, p.company.industry, round]);
  const shownReading = useMemo(() => ({ ...reading, name: name.trim() || 'Your Brand' }), [reading, name]);
  const palettes = useMemo(() => suggestPalettes(reading, p.colours.find((c) => c.role === 'primary')?.hex), [reading, p.colours]);
  const fonts = useMemo(() => recommendTypography(reading), [reading]);
  const concepts = useMemo(() => logoConcepts(shownReading, p.company.tagline, palettes.slice(round % 2), fonts), [shownReading, p.company.tagline, palettes, fonts, round]);
  const colours = { bg: brandColour(p, 'background', '#F7F8FA'), a: brandColour(p, 'primary', '#162C43'), b: brandColour(p, 'accent', '#B68C40') };
  const patterns = (Object.keys(GRAPHIC_LABELS) as GraphicKind[]).map((k) => ({ k, svg: patternSvg(k, colours, seedOf(name) + round) }));

  const setCompany = (k: 'description' | 'industry' | 'tagline', v: string) => update((x) => ({ ...x, company: { ...x.company, [k]: v } }));

  const applyConcept = async (c: LogoConcept, role: LogoRole) => {
    const has = hasLogo(p, role) && (Object.keys(p.logos[role].sources).length > 0 || Object.keys(p.logos[role].overrides).length > 0);
    if (has && !window.confirm(`Replace the current ${role} logo files with the “${c.title}” concept? Your other brand settings stay as they are.`)) return;
    setBusy(true);
    let svgs = { horizontal: c.horizontal, stacked: c.stacked, symbol: c.symbol };
    try {
      // Text becomes shapes, so the logo keeps its font everywhere it is shown or exported.
      const { outlineSvgText } = await import('../../lib/design/svgOutline');
      svgs = { horizontal: (await outlineSvgText(c.horizontal)).svg, stacked: (await outlineSvgText(c.stacked)).svg, symbol: (await outlineSvgText(c.symbol)).svg };
    } catch { /* keep live text if the fonts could not load */ }
    finally { setBusy(false); }
    update((x) => ({ ...x, logos: { ...x.logos, [role]: { design: x.logos[role].design, overrides: {}, sources: {
      horizontal: svgSource(svgs.horizontal, `${c.title} horizontal`), stacked: svgSource(svgs.stacked, `${c.title} stacked`), symbol: svgSource(svgs.symbol, `${c.title} symbol`),
    } } } }));
    setStatus(`The “${c.title}” concept is now your ${role} logo. Its light, dark and one-colour versions are made automatically on the Logos tab.`);
  };
  const applyPalette = (s: PaletteSuggestion) => {
    if (p.colours.length && !window.confirm(`Replace your ${p.colours.length} brand colours with the “${s.name}” palette?`)) return;
    update((x) => ({ ...x, colours: paletteToBrandColours(s) }));
    setStatus(`Applied the “${s.name}” palette.`);
  };
  const applyFonts = (t: TypePairing) => { update((x) => ({ ...x, typography: { heading: { ...t.heading }, body: { ...t.body }, accent: { ...t.accent } } })); setStatus(`Applied “${t.name}”: ${t.heading.family} headings, ${t.body.family} body text.`); };

  const addImages = async (items: Array<{ svg: string; name: string; kind: BrandImage['kind']; size: number }>) => {
    const room = LIMITS.imagery - p.imagery.length;
    if (room <= 0) { setStatus(`Imagery is full (${LIMITS.imagery} items). Remove some on the Imagery tab first.`); return; }
    setBusy(true);
    try {
      const made: BrandImage[] = [];
      for (const it of items.slice(0, room)) { const png = await svgToPng(it.svg, it.size); made.push({ id: newId(), name: it.name, data: png.url, width: png.w, height: png.h, tags: 'generated', kind: it.kind }); }
      update((x) => ({ ...x, imagery: [...x.imagery, ...made].slice(0, LIMITS.imagery) }));
      setStatus(`Added ${made.length} ${made.length === 1 ? 'graphic' : 'graphics'} to Imagery${items.length > room ? ` (${items.length - room} left out: imagery is full)` : ''}.`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not draw that graphic.'); }
    finally { setBusy(false); }
  };

  const createKit = async (kind: KitKind) => {
    setBusy(true); setStatus(kind === 'stationery' ? 'Laying out your stationery…' : 'Laying out your marketing kit…');
    try {
      const pat = graphic === 'none' ? null : await svgToPng(patternSvg(graphic, { bg: brandColour(p, 'primary', '#162C43'), a: brandColour(p, 'secondary', '#2C4A6B'), b: brandColour(p, 'accent', '#B68C40') }, seedOf(name)), 1200);
      const [logo, logoLight, symbolLight] = await Promise.all([kitLogo(p, 'horizontal', 'colour'), kitLogo(p, 'horizontal', 'light'), kitLogo(p, 'symbol', 'light')]);
      const d = buildBrandKit(p, kind, { logo, logoLight, symbolLight, graphic: pat }, undefined, kind === 'marketing' ? copy : {});
      await saveDesign(d);
      setStatus(`Created “${d.name}” with ${d.artboards.length} artboards.${logo ? '' : ' Add a logo on the Logos tab to place it automatically.'}`);
      onOpenDesign?.(p.id, d.id);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not create the designs.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="kw-brand-creative">
      <p className="kw-ds-hint">Everything here is worked out on this device from your description; nothing is sent anywhere. Each idea is original geometry and colour, so check it is right for you, and search trade-mark registers before relying on a logo.</p>
      <fieldset className="kw-brand-creative-brief">
        <legend>Describe the company</legend>
        <label>What the company does<textarea rows={3} maxLength={LIMITS.text} value={p.company.description} placeholder="For example: an independent accountancy firm helping small businesses and sole traders with tax and bookkeeping." onChange={(e) => setCompany('description', e.target.value)} /></label>
        <div className="kw-brand-creative-row">
          <label>Industry<input value={p.company.industry} maxLength={200} onChange={(e) => setCompany('industry', e.target.value)} /></label>
          <label>Tagline<input value={p.company.tagline} maxLength={200} onChange={(e) => setCompany('tagline', e.target.value)} /></label>
        </div>
        <p className="kw-brand-creative-read" aria-live="polite">Reads as: <b>{reading.moods.map((m) => MOODS[m].label).join(', ')}</b>{reading.keywords.length ? ` (from “${reading.keywords.slice(0, 5).join('”, “')}”)` : ' (add a description for more tailored ideas)'}.</p>
        <button type="button" onClick={() => setRound((r) => r + 1)}>More ideas</button>
      </fieldset>

      <AiLogoIdeas brief={{ name, description: p.company.description, industry: p.company.industry, tagline: p.company.tagline }} onIdeas={(cs) => setAiConcepts(cs)} />

      <section aria-labelledby="kw-cr-logos">
        <h4 id="kw-cr-logos">Logo concepts</h4>
        <div className="kw-brand-concepts">
          {[...aiConcepts, ...concepts].map((c) => (
            <figure key={c.id} className="kw-brand-concept">
              <div className="kw-brand-concept-art"><img src={svgDataUrl(c.horizontal)} alt={`${c.title} logo concept`} /></div>
              <div className="kw-brand-concept-symbols"><img src={svgDataUrl(c.symbol)} alt="" /><img src={svgDataUrl(c.stacked)} alt="" /></div>
              <figcaption><b>{c.id.startsWith('ai-') && <span className="kw-brand-ai-tag">AI</span>}{c.title}</b><small>{c.rationale}</small></figcaption>
              <div className="kw-brand-concept-actions"><button type="button" disabled={busy} onClick={() => void applyConcept(c, 'primary')}>Use as primary logo</button><button type="button" disabled={busy} onClick={() => void applyConcept(c, 'secondary')}>Use as secondary</button></div>
            </figure>
          ))}
        </div>
      </section>

      <section aria-labelledby="kw-cr-colours">
        <h4 id="kw-cr-colours">Colour palettes</h4>
        <div className="kw-brand-palettes">
          {palettes.map((s) => (
            <div key={s.id} className="kw-brand-palette">
              <div className="kw-brand-palette-swatches">{s.colours.map((c) => <span key={c.role} style={{ background: c.hex }} title={`${c.name} ${c.hex}`} />)}</div>
              <b>{s.name}</b><small>{s.why}</small><small>{s.checks.join(' · ')}</small>
              <button type="button" onClick={() => applyPalette(s)}>Apply palette</button>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="kw-cr-type">
        <h4 id="kw-cr-type">Typography</h4>
        <div className="kw-brand-typepairs">
          {fonts.map((t) => (
            <div key={t.id} className="kw-brand-typepair">
              <div style={{ fontFamily: t.heading.family, fontWeight: t.heading.weight, fontSize: 22, textTransform: t.heading.transform, letterSpacing: t.heading.letterSpacing }}>{name}</div>
              <div style={{ fontFamily: t.body.family, fontWeight: t.body.weight, fontSize: 13 }}>Clear, readable body text for letters, reports and the web.</div>
              <div style={{ fontFamily: t.accent.family, fontWeight: t.accent.weight, fontSize: 11, textTransform: t.accent.transform, letterSpacing: t.accent.letterSpacing, fontStyle: t.accent.style }}>{p.company.tagline || 'Accent and labels'}</div>
              <b>{t.name}</b><small>{t.why}</small>
              <button type="button" onClick={() => applyFonts(t)}>Apply fonts</button>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="kw-cr-gfx">
        <h4 id="kw-cr-gfx">Graphics and icons</h4>
        <div className="kw-brand-patterns">
          {patterns.map(({ k, svg }) => (
            <button key={k} type="button" className="kw-brand-pattern" disabled={busy} onClick={() => void addImages([{ svg, name: `${GRAPHIC_LABELS[k]} pattern`, kind: 'pattern', size: 1200 }])} aria-label={`Add the ${GRAPHIC_LABELS[k]} pattern to Imagery`}>
              <img src={svgDataUrl(svg)} alt="" /><span>{GRAPHIC_LABELS[k]}</span>
            </button>
          ))}
        </div>
        <div className="kw-brand-icons">{ICON_NAMES.map((n) => <img key={n} src={svgDataUrl(iconSvg(n, '#FFFFFF', colours.a, 48))} alt={n} title={n} />)}</div>
        <button type="button" disabled={busy} onClick={() => void addImages(ICON_NAMES.map((n) => ({ svg: iconSvg(n, '#FFFFFF', colours.a, 512), name: `${n} icon`, kind: 'icon' as const, size: 512 })))}>Add the icon set to Imagery</button>
      </section>

      <section aria-labelledby="kw-cr-kit">
        <h4 id="kw-cr-kit">Stationery and marketing</h4>
        <p className="kw-ds-hint">Creates a new, fully editable design on the Design canvas using your logo, colours, fonts and details.</p>
        <label className="kw-brand-creative-gfx">Background graphic<select value={graphic} onChange={(e) => setGraphic(e.target.value as GraphicKind | 'none')}><option value="none">None</option>{(Object.keys(GRAPHIC_LABELS) as GraphicKind[]).map((k) => <option key={k} value={k}>{GRAPHIC_LABELS[k]}</option>)}</select></label>
        <AiAssist
          summary="AI wording for the marketing kit (optional, uses your own API key)"
          intro="Asks Claude or OpenAI for a headline, supporting line, short body, button text and the short lines for social posts, the web banner and the newsletter. You can edit everything before and after creating the kit."
          sent={[['Name', name], ['Industry', p.company.industry], ['Tagline', p.company.tagline], ['Description', p.company.description], ['What to promote', campaign], ['Tone', `${tone}, ${english} English`]]}
          actionLabel={(a) => `Write wording with ${a}`}
          blocked={campaign.trim() ? '' : 'Say what the marketing kit should promote first.'}
          run={async (provider, signal) => {
            const brief = { name, description: p.company.description, industry: p.company.industry, tagline: p.company.tagline, campaign, tone, english };
            setCopy((await guarded({ action: 'Brand wording', provider, sent: copyMessage(brief) }, () => requestKitCopy(provider, brief, { signal }), { cache: false })).reply);
            return 'Wording added below. Edit it if you like, then create the marketing kit.';
          }}
        >
          <label>What to promote<input value={campaign} maxLength={600} placeholder="For example: free 30-minute tax review for new clients this spring" onChange={(e) => setCampaign(e.target.value)} /></label>
          <label>Tone<select value={tone} onChange={(e) => setTone(e.target.value as CopyTone)}>{COPY_TONES.map((t) => <option key={t}>{t}</option>)}</select></label>
        </AiAssist>
        {hasCopy && <fieldset className="kw-brand-copy">
          <legend>Marketing kit wording</legend>
          {COPY_FIELDS.map((f) => (
            <label key={f.key}>{f.label} <small>{f.where} · {(copy[f.key] ?? '').length}/{f.max}</small>
              {f.key === 'body'
                ? <textarea rows={3} maxLength={f.max} value={copy[f.key] ?? ''} onChange={(e) => setCopy({ ...copy, [f.key]: e.target.value })} />
                : <input maxLength={f.max} value={copy[f.key] ?? ''} onChange={(e) => setCopy({ ...copy, [f.key]: e.target.value })} />}
            </label>
          ))}
          <button type="button" className="kw-brand-link" onClick={() => setCopy({})}>Clear the wording</button>
        </fieldset>}
        <div className="kw-brand-kit">
          {(['stationery', 'marketing'] as const).map((kind) => (
            <div key={kind}>
              <b>{kind === 'stationery' ? 'Stationery set' : 'Marketing kit'}</b>
              <small>{KIT_PIECES[kind].map((k) => k.label).join(', ')}.</small>
              <button type="button" className="kw-brand-primary" disabled={busy || !onOpenDesign} onClick={() => void createKit(kind)}>{kind === 'stationery' ? 'Create stationery' : 'Create marketing kit'}</button>
            </div>
          ))}
        </div>
      </section>
      <p role="status" className="kw-brand-status">{status}</p>
    </div>
  );
}
