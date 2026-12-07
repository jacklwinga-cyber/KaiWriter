/** Web, email and phone links open in a new tab; anything else (e.g. javascript:) never does. */
export function openableUrl(url: string): string | null {
  return /^(https?:|mailto:|tel:)/i.test(url.trim()) ? url.trim() : null;
}
