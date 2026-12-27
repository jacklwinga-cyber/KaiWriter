/**
 * The properties panel when no object is selected: the slide itself, its layout, the
 * presentation's theme and the items repeated on every slide (footer, slide number, logo).
 * Layout and theme changes show a preview first and can be undone.
 */
import { TRANSITIONS, type TransitionKind } from '../../lib/present/animation';
import { useEffect, useState } from 'react';
import type { Artboard, TextNode } from '../../lib/design/model';
import { artboardCanvas } from '../../lib/design/designExport';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { metaOf, updateSlideMeta, type Master, type Presentation, type Theme } from '../../lib/present/model';
import { DEFAULT_MASTER, LAYOUTS, THEMES, applyMaster, applyTheme, changeLayout, themeWarnings, overflowingText, splitOverflow, themeFromBrand, themeOfPresentation } from '../../lib/present/layouts';
import { nodeForItem } from './insertItems';
import { BrandPanel } from './BrandPanel';

/** The fonts that come with KaiWriter: they work offline and exports always use the real font. */
const THEME_FONTS = ['Inter', 'Arimo', 'Tinos', 'Carlito', 'Caladea', 'Cousine'];
const COLOUR_ROLES: Array<{ key: 'background' | 'heading' | 'text' | 'accent' | 'muted'; label: string }> = [
  { key: 'background', label: 'Background' }, { key: 'heading', label: 'Titles' }, { key: 'text', label: 'Text' },
  { key: 'accent', label: 'Accent' }, { key: 'muted', label: 'Quiet text and lines' },
];
interface Props {
  p: Presentation; slide: Artboard; index: number; brand: BrandProfile | null;
  change: (fn: (p: Presentation) => Presentation) => void;
  onBackground: (c: string) => void; onRename: (n: string) => void;
  fit: (n: TextNode) => TextNode;
  status: (s: string) => void;
  goTo: (id: string) => void;
  select: (ids: string[]) => void;
}

function usePreview(a: Artboard | null): string | null {
  const [url, setUrl] = useState<{ a: Artboard; url: string } | null>(null);
  useEffect(() => {
    if (!a) return;
    let live = true;
    const t = window.setTimeout(() => {
      const k = 440 / a.w;
      void artboardCanvas(a, { w: Math.round(a.w * k), h: Math.round(a.h * k) }).then((c) => { if (live) setUrl({ a, url: c.toDataURL('image/png') }); }).catch(() => {});
    }, 120);
    return () => { live = false; window.clearTimeout(t); };
  }, [a]);
  return a && url?.a === a ? url.url : null;
}

export function SlideSettings({ p, slide, index, brand, change, onBackground, onRename, status, goTo }: Props) {
  const meta = metaOf(p, slide.id);
  const total = p.deck.artboards.length;
  const [layout, setLayout] = useState(meta.layout || 'blank');
  const [theme, setTheme] = useState<Theme | null>(null);
  const current = themeOfPresentation(p);
  const themes = [...(brand ? [themeFromBrand(brand)] : []), ...THEMES];
  // Previews of the change before it is made.
  const [layoutPreview, setLayoutPreview] = useState<Artboard | null>(null);
  const [themePreview, setThemePreview] = useState<Artboard | null>(null);
  const layoutUrl = usePreview(layoutPreview);
  const themeUrl = usePreview(themePreview);
  const pickLayout = (id: string) => { setLayout(id); setLayoutPreview(id === meta.layout ? null : changeLayout(p, slide.id, id).deck.artboards.find((a) => a.id === slide.id) ?? null); };
  const pickTheme = (t: Theme) => { setTheme(t); setThemePreview(applyTheme(p, t, [slide.id]).deck.artboards.find((a) => a.id === slide.id) ?? null); };
  const same = (a: Theme, b: Theme) => JSON.stringify({ ...a, id: '', name: '' }) === JSON.stringify({ ...b, id: '', name: '' });
  /** Editing the colours or fonts makes a custom theme, previewed before it is applied. */
  const editTheme = (patch: Partial<Theme>) => pickTheme({ ...(theme ?? current), ...patch, id: 'custom', name: 'Custom' });
  const draft = theme ?? current;
  const warnings = themeWarnings(draft);
  const master: Master = p.master ?? DEFAULT_MASTER;
  const setMaster = (patch: Partial<Master>) => change((pp) => applyMaster({ ...pp, master: { ...(pp.master ?? DEFAULT_MASTER), ...patch } }));

  const addBrandLogo = async () => {
    if (!brand) return;
    const dark = /^#[0-9a-f]{6}$/i.test(current.background) && parseInt(current.background.slice(1, 3), 16) + parseInt(current.background.slice(3, 5), 16) + parseInt(current.background.slice(5, 7), 16) < 300;
    const n = await nodeForItem({ kind: 'logo', role: 'primary', layout: 'horizontal', variant: dark ? 'white' : 'colour' }, slide, brand);
    if (!n || n.type !== 'image') { status('This brand has no primary logo yet. Add one in Brand Studio.'); return; }
    setMaster({ logo: n.src, logoW: n.naturalWidth, logoH: n.naturalHeight, showLogo: true });
  };

  return (
    <div className="kw-ds-props kw-kp-props">
      <h3>Slide {index + 1} of {total}</h3>
      <label className="kw-ds-text">Name<input value={slide.name} maxLength={120} onChange={(e) => onRename(e.target.value)} /></label>
      <label className="kw-ds-text">Background
        <span className="kw-ds-row">
          <input type="color" value={slide.background ?? '#FFFFFF'} onChange={(e) => onBackground(e.target.value.toUpperCase())} aria-label="Background colour" />
          <button type="button" className="kw-ds-mini" disabled={total < 2}
            onClick={() => change((pp) => applyMaster({ ...pp, deck: { ...pp.deck, artboards: pp.deck.artboards.map((a) => ({ ...a, background: slide.background })) } }))}>Apply to all slides</button>
        </span>
      </label>
      <label className="kw-ds-check"><input type="checkbox" checked={meta.hidden} onChange={(e) => { const hidden = e.target.checked; change((pp) => ({ ...pp, slides: { ...pp.slides, [slide.id]: { ...metaOf(pp, slide.id), hidden } } })); }} />Hide in the slideshow</label>
      <label>In the slideshow
        <span className="kw-kp-row">
          <select aria-label="Transition to this slide" value={meta.transition}
            onChange={(e) => { const transition = e.target.value as TransitionKind; change((pp) => ({ ...pp, slides: { ...pp.slides, [slide.id]: { ...metaOf(pp, slide.id), transition } } })); }}>
            {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <select aria-label="When to move on" value={String(meta.advanceAfter)}
            onChange={(e) => { const advanceAfter = Number(e.target.value); change((pp) => ({ ...pp, slides: { ...pp.slides, [slide.id]: { ...metaOf(pp, slide.id), advanceAfter } } })); }}>
            {[...new Set([0, 3, 5, 10, 15, 20, 30, 60, meta.advanceAfter])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{s ? `After ${s} seconds` : 'On click'}</option>)}
          </select>
        </span>
      </label>

      <section aria-label="Layout">
        <h4>Layout</h4>
        <select aria-label="Layout of this slide" value={layout} onChange={(e) => pickLayout(e.target.value)}>
          {LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
        {layout !== meta.layout && <>
          {layoutUrl ? <img className="kw-kp-preview" src={layoutUrl} alt={`Preview of this slide as ${LAYOUTS.find((l) => l.id === layout)?.label}`} /> : <p className="kw-ds-hint">Preparing a preview…</p>}
          <p className="kw-ds-hint">Your text moves into the new layout. Anything without a place in it stays on the slide.</p>
          <div className="kw-ds-row">
            <button type="button" className="kw-ds-primary" onClick={() => { change((pp) => changeLayout(pp, slide.id, layout)); setLayoutPreview(null); status('Layout changed. Ctrl+Z changes it back.'); }}>Change layout</button>
            <button type="button" onClick={() => { setLayout(meta.layout || 'blank'); setLayoutPreview(null); }}>Cancel</button>
          </div>
        </>}
      </section>

      <section aria-label="Theme">
        <h4>Theme · {current.name}</h4>
        <div className="kw-kp-themes">
          {themes.map((t) => (
            <button key={t.id} type="button" className="kw-kp-theme" aria-pressed={(theme ?? current).id === t.id} onClick={() => pickTheme(t)} title={`${t.name}: ${t.headingFont} and ${t.bodyFont}`}>
              <i style={{ background: t.background, ['--sw' as string]: t.accent, border: `1px solid ${t.muted}` }} />{t.name}
            </button>
          ))}
        </div>
        <details className="kw-kp-theme-edit">
          <summary>Customise colours and fonts</summary>
          <div className="kw-kp-theme-grid">
            {COLOUR_ROLES.map((r) => (
              <label key={r.key} className="kw-kp-field">{r.label}
                <input type="color" aria-label={`Theme colour: ${r.label}`} value={draft[r.key]} onChange={(e) => editTheme({ [r.key]: e.target.value.toUpperCase() })} />
              </label>
            ))}
            {(['headingFont', 'bodyFont'] as const).map((k) => (
              <label key={k} className="kw-kp-field">{k === 'headingFont' ? 'Title font' : 'Text font'}
                <select aria-label={k === 'headingFont' ? 'Theme title font' : 'Theme text font'} value={draft[k]} onChange={(e) => editTheme({ [k]: e.target.value })}>
                  {[...new Set([draft[k], ...THEME_FONTS])].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
            ))}
          </div>
          {warnings.map((w) => <p key={w} className="kw-kp-warn" role="status">{w}</p>)}
        </details>
        {theme && !same(theme, current) && <>
          {themeUrl && <img className="kw-kp-preview" src={themeUrl} alt={`Preview of this slide in ${theme.name}`} />}
          <p className="kw-ds-hint">Changes backgrounds and the layout’s own text and shapes. Your text and objects you added keep their look.</p>
          <div className="kw-ds-row">
            <button type="button" className="kw-ds-primary" onClick={() => { change((pp) => applyTheme(pp, theme)); setTheme(null); setThemePreview(null); status(`Applied ${theme.name} to every slide. Ctrl+Z changes it back.`); }}>Apply to all slides</button>
            <button type="button" onClick={() => { change((pp) => applyTheme(pp, theme, [slide.id])); setTheme(null); setThemePreview(null); }}>This slide only</button>
          </div>
        </>}
      </section>

      <BrandPanel p={p} slide={slide} brand={brand} change={change} status={status} goTo={goTo} />

      <section aria-label="On every slide">
        <h4>On every slide</h4>
        <label className="kw-ds-text">Footer text<input value={master.footer} maxLength={200} placeholder="Company name · project · date" onChange={(e) => setMaster({ footer: e.target.value, showFooter: master.showFooter || Boolean(e.target.value.trim()) })} /></label>
        <label className="kw-ds-check"><input type="checkbox" checked={master.showFooter} onChange={(e) => setMaster({ showFooter: e.target.checked })} />Show the footer</label>
        <label className="kw-ds-check"><input type="checkbox" checked={master.showNumber} onChange={(e) => setMaster({ showNumber: e.target.checked })} />Slide numbers</label>
        {master.logo
          ? <label className="kw-ds-check"><input type="checkbox" checked={master.showLogo} onChange={(e) => setMaster({ showLogo: e.target.checked })} />Logo in the corner</label>
          : <button type="button" className="kw-ds-mini" disabled={!brand} title={brand ? '' : 'Choose a brand at the top first'} onClick={() => void addBrandLogo()}>Add the brand logo</button>}
        <label className="kw-ds-check"><input type="checkbox" checked={master.skipTitle} onChange={(e) => setMaster({ skipTitle: e.target.checked })} />Not on title and section slides</label>
        <label className="kw-ds-check"><input type="checkbox" checked={meta.hideMaster === true}
          onChange={(e) => change((pp) => applyMaster(updateSlideMeta(pp, [slide.id], { hideMaster: e.target.checked || undefined })))} />Leave them off this slide</label>
      </section>
    </div>
  );
}

/** Text that runs off the slide is never hidden or shrunk silently: this says so and offers fixes. */
export function OverflowWarning({ p, slide, change, fit, status, goTo, select }: Pick<Props, 'p' | 'slide' | 'change' | 'fit' | 'status' | 'goTo' | 'select'>) {
  const over = overflowingText(slide);
  if (!over.length) return null;
  return (
        <div className="kw-kp-warn" role="alert">
          {over.map((n) => (
            <div key={n.id}>
              <p><b>Text runs off the slide:</b> “{n.text.replace(/\s+/g, ' ').slice(0, 40)}{n.text.length > 40 ? '…' : ''}”</p>
              <div className="kw-ds-row">
                {n.text.includes('\n') && <button type="button" className="kw-ds-mini" onClick={() => {
                  const r = splitOverflow(p, slide.id, n.id, fit);
                  if (!r) { status('That text can’t be split by paragraph. Try making it smaller or shorter.'); return; }
                  change(() => r.presentation); goTo(r.id); status('Moved the rest of the text onto a new slide. Ctrl+Z puts it back.');
                }}>Continue on a new slide</button>}
                <button type="button" className="kw-ds-mini" onClick={() => change((pp) => ({ ...pp, deck: { ...pp.deck, artboards: pp.deck.artboards.map((a) => (a.id !== slide.id ? a : { ...a, children: a.children.map((c) => (c.id !== n.id ? c : fit({ ...(c as TextNode), h: Math.max(10, slide.h * 0.94 - c.y), autoFit: true }))) })) } }))}
                  title="Makes the text smaller so it fits between its top and the bottom of the slide">Shrink text to fit</button>
                <button type="button" className="kw-ds-mini" onClick={() => select([n.id])}>Select it</button>
              </div>
            </div>
          ))}
        </div>
  );
}
