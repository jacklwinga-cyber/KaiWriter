import { useEffect, useState } from 'react';

/** Families of the fonts the person imported on this device (KaiWriter …). */
export function useLocalFontFamilies(): string[] {
  const [families, setFamilies] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => import('../../lib/customFonts').then((m) => m.listLocalFonts()).then((f) => { if (live) setFamilies(f.map((x) => x.family)); }).catch(() => {});
    load();
    window.addEventListener('kaiwriter-fonts-changed', load);
    return () => { live = false; window.removeEventListener('kaiwriter-fonts-changed', load); };
  }, []);
  return families;
}
