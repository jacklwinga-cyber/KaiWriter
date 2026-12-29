export interface DocumentBranding {
  companyName?: string;
  headerText?: string;
  primaryColor?: string;
  logoDataUrl?: string;
  /** The logo artwork already spells out the company name, so the name is not repeated beside it. */
  logoIncludesName?: boolean;
}

export const DEFAULT_BRAND_COLOR = '#6b3fa0';

/** The company name to print beside the logo, or nothing when the logo already shows it. */
export function brandNameToShow(branding?: DocumentBranding | null): string {
  const name = branding?.companyName?.trim() ?? '';
  return branding?.logoDataUrl && branding.logoIncludesName ? '' : name;
}

export function hasBranding(branding?: DocumentBranding | null): boolean {
  if (!branding) return false;
  return Boolean(
    branding.companyName?.trim() ||
      branding.headerText?.trim() ||
      branding.logoDataUrl,
  );
}
