/** Opens Review ▸ Rewrite (AI rewriting of the selection) in the side pane. */
export const OPEN_REWRITE_EVENT = 'kaiwriter-open-rewrite';
export function openRewrite(): void {
  window.dispatchEvent(new Event(OPEN_REWRITE_EVENT));
}
