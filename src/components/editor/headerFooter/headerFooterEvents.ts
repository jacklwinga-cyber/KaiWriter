/** Opens Insert ▸ Header / Footer (also double-clicking a page's header or footer area). */
export const OPEN_HEADER_FOOTER_EVENT = 'kaiwriter-open-header-footer';
export type HeaderFooterPart = 'header' | 'footer';
export const openHeaderFooter = (part: HeaderFooterPart = 'header') =>
  window.dispatchEvent(new CustomEvent<HeaderFooterPart>(OPEN_HEADER_FOOTER_EVENT, { detail: part }));
