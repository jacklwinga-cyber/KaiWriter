import { useMemo, useState } from 'react';
import { LOGO_LAYOUTS, brandColour, hexToRgb, luminance, type BrandProfile, type LogoLayout } from '../../lib/brand/brandProfile';
import { hasLogo, resolveLogo, variantPalette } from '../../lib/brand/logoArt';
import type { PackOptions } from '../../lib/brand/assetPack';
import type { ValidationLine } from '../../lib/brand/iconFormats';
import { downloadBlob, exportFilename } from '../../lib/exportPlainText';
import { LogoPreview } from './LogoPreview';

const GROUPS: Array<[keyof Pick<PackOptions, 'logos' | 'social' | 'web' | 'appIcons' | 'guidelines' | 'source' | 'outlineText'>, string, string]> = [
  ['logos', 'Logo files', 'Every layout and version as SVG, PNG and PDF, transparent and tightly cropped.'],
  ['social', 'Social media', 'Profile images and cover images for LinkedIn, X, Facebook and YouTube.'],
  ['web', 'Website icons', 'favicon.ico, favicon.svg (with dark mode), Apple touch icon, PWA icons and manifest.'],
  ['appIcons', 'App icons', 'iOS and macOS asset catalogues and .icns, Android adaptive icons with a monochrome layer.'],
  ['guidelines', 'Brand guidelines PDF', 'Logo use, colours with HEX, RGB and CMYK, typography, voice and contact details.'],
  ['source', 'Editable source', 'The .kwbrand file to open and edit this brand again.'],
  ['outlineText', 'Text as shapes', 'Turns the words in SVG logos into outlines, so they look the same on every computer and at the printer.'],
];

/** Downloads every brand asset as one ZIP, with platform checks for the icons. */
export function AssetsSection({ p }: { p: BrandProfile }) {
  const palette = useMemo(() => variantPalette(p), [p]);
  const choices = useMemo(() => [...new Map([...p.colours.map((c) => [c.hex.toUpperCase(), c.name] as const), ['#FFFFFF', 'White'] as const, ['#000000', 'Black'] as const]).entries()], [p.colours]);
  const [o, setO] = useState<PackOptions>(() => ({
    logos: true, social: true, web: true, appIcons: true, guidelines: true, source: true, outlineText: true,
    iconBackground: brandColour(p, 'primary').toUpperCase(), iconLayout: p.logos.primary.sources.symbol || p.logos.primary.design ? 'symbol' : 'horizontal', iconPadding: 0.18,
  }));
  const [busy, setBusy] = useState('');
  const [report, setReport] = useState<ValidationLine[] | null>(null);
  const [message, setMessage] = useState('');
  const dark = luminance(hexToRgb(o.iconBackground)) < 0.4;
  const src = resolveLogo(p.logos.primary, o.iconLayout, dark ? 'light' : 'colour', palette) ?? resolveLogo(p.logos.primary, 'horizontal', dark ? 'light' : 'colour', palette);
  const run = async () => {
    setBusy('Starting…'); setMessage(''); setReport(null);
    try {
      const { buildAssetPack } = await import('../../lib/brand/assetPack');
      const r = await buildAssetPack(p, o, setBusy);
      await downloadBlob(r.blob, exportFilename(`${p.name} brand assets`, 'zip'));
      const failed = r.report.filter((x) => !x.ok).length;
      setReport(r.report);
      setMessage(`Saved ${r.files} files.${r.report.length ? ` Icon checks: ${r.report.length - failed} of ${r.report.length} passed.` : ''}`);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not make the asset pack.'); }
    finally { setBusy(''); }
  };
  if (!hasLogo(p, 'primary')) return <p className="kw-brand-hint">Add a primary logo in the Logos tab first. The asset pack is made from it.</p>;
  const pad = `${o.iconPadding * 100}%`;
  return (
    <div className="kw-brand-assets">
      <fieldset className="kw-brand-assets-groups"><legend>Include</legend>
        {GROUPS.map(([k, label, note]) => (
          <label key={k} className="kw-brand-check"><input type="checkbox" checked={o[k] ?? false} onChange={(e) => setO({ ...o, [k]: e.target.checked })} /><span><b>{label}</b><small>{note}</small></span></label>
        ))}
      </fieldset>
      <div className="kw-brand-assets-icon">
        <h4>Icons and profile images</h4>
        <div className="kw-brand-row">
          <label>Background<select value={o.iconBackground} onChange={(e) => setO({ ...o, iconBackground: e.target.value })}>{choices.map(([hex, name]) => <option key={hex} value={hex}>{name} {hex}</option>)}</select></label>
          <label>Logo<select value={o.iconLayout} onChange={(e) => setO({ ...o, iconLayout: e.target.value as LogoLayout })}>{LOGO_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label>Space around · {Math.round(o.iconPadding * 100)}%<input type="range" min={0} max={30} value={Math.round(o.iconPadding * 100)} onChange={(e) => setO({ ...o, iconPadding: Number(e.target.value) / 100 })} /></label>
        </div>
        <div className="kw-brand-icon-previews" aria-label="Icon previews">
          {([['iOS', 'is-ios'], ['Android', 'is-round'], ['macOS', 'is-mac'], ['Profile', 'is-round']] as const).map(([label, cls]) => (
            <figure key={label}><div className={`kw-brand-icon ${cls}`} style={{ background: o.iconBackground, padding: pad }}><LogoPreview src={src} palette={palette} alt="" /></div><figcaption>{label}</figcaption></figure>
          ))}
          <figure><div className="kw-brand-icon is-fav" style={{ background: o.iconBackground }}><LogoPreview src={src} palette={palette} alt="" /></div><figcaption>Favicon</figcaption></figure>
        </div>
        {dark ? <p className="kw-brand-hint">The light version of the logo is used on this dark background.</p> : null}
      </div>
      <div className="kw-brand-row">
        <button type="button" className="kw-brand-primary" disabled={Boolean(busy)} onClick={() => void run()}>{busy ? 'Working…' : 'Download asset pack (.zip)'}</button>
        <span role="status" className="kw-brand-hint">{busy || message}</span>
      </div>
      {report && report.length > 0 && (
        <details className="kw-brand-report" open={report.some((r) => !r.ok)}>
          <summary>Platform checks · {report.filter((r) => r.ok).length} of {report.length} passed</summary>
          <ul>{report.map((r) => <li key={r.path} className={r.ok ? 'is-ok' : 'is-bad'}><b>{r.ok ? '✓' : '✗'}</b> {r.platform} · <code>{r.path.split('/').slice(-2).join('/')}</code> — {r.message}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
