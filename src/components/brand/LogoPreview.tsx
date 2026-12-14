import { useEffect, useState } from 'react';
import { logoToCanvas, svgDataUrl, type VariantPalette } from '../../lib/brand/logoArt';
import type { LogoSource, LogoVariant } from '../../lib/brand/brandProfile';

type Src = (LogoSource & { needsPixelVariant?: LogoVariant }) | null;

/** Shows a logo source; PNG variations are recoloured on a canvas first. */
export function LogoPreview({ src, palette, alt }: { src: Src; palette: VariantPalette; alt: string }) {
  const [drawn, setDrawn] = useState<{ for: Src; url: string } | null>(null);
  const direct = !src ? '' : src.kind === 'svg' ? svgDataUrl(src.data) : !src.needsPixelVariant ? src.data : null;
  useEffect(() => {
    if (!src || direct !== null) return;
    let live = true;
    logoToCanvas(src, Math.min(600, src.width), palette)
      .then((c) => { if (live) setDrawn({ for: src, url: c.toDataURL('image/png') }); })
      .catch(() => { if (live) setDrawn({ for: src, url: src.data }); });
    return () => { live = false; };
  }, [src, palette, direct]);
  if (!src) return <span className="kw-brand-empty">No logo yet</span>;
  const url = direct ?? (drawn?.for === src ? drawn.url : '');
  return url ? <img src={url} alt={alt} draggable={false} /> : <span className="kw-brand-empty">Preparing…</span>;
}
