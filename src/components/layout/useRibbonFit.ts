/**
 * Keeps the ribbon usable on narrower windows.
 *
 * The ribbon scrolls sideways when its buttons don't fit (the mouse wheel
 * scrolls it too). Menus that open under a ribbon button are pinned to the
 * window instead of the ribbon, so scrolling the ribbon can never cut them off.
 */
import { useEffect, type RefObject } from 'react';

const anchors = new WeakMap<HTMLElement, HTMLElement>();

/** Is this a menu laid out as "just below its button" (top: 100%)? */
function isDropMenu(el: Element): el is HTMLElement {
  return el instanceof HTMLElement && el.style.position === 'absolute' && el.style.top === '100%';
}

function pin(el: HTMLElement): void {
  let anchor = anchors.get(el);
  if (!anchor) {
    anchor = (el.offsetParent as HTMLElement | null) ?? el.parentElement ?? undefined;
    if (!anchor) return;
    anchors.set(el, anchor);
    el.dataset.kwPinned = '';
  }
  const box = anchor.getBoundingClientRect();
  const gap = parseFloat(el.style.marginTop) || 0;
  el.style.position = 'fixed';
  el.style.marginTop = '0';
  el.style.top = `${box.bottom + gap}px`;
  el.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - 8 - el.offsetWidth))}px`;
  el.style.maxHeight = `${Math.max(160, window.innerHeight - box.bottom - gap - 12)}px`;
  if (!el.style.overflowY) el.style.overflowY = 'auto';
}

function pinAll(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-kw-pinned]').forEach(pin);
}

function scan(node: Node): void {
  if (!(node instanceof HTMLElement)) return;
  if (isDropMenu(node)) pin(node);
  node.querySelectorAll('*').forEach((child) => { if (isDropMenu(child)) pin(child); });
}

/** Scroll a strip sideways with the mouse wheel when it overflows. */
function wheelToSideways(strip: HTMLElement, e: WheelEvent): void {
  if (strip.scrollWidth <= strip.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest('[data-kw-pinned], select, [role="menu"], [role="listbox"]')) return;
  strip.scrollLeft += e.deltaY;
  e.preventDefault();
}

/** Mark a strip with which ends have more to scroll to (drawn as a fade). */
function markEnds(strip: HTMLElement): void {
  const more = strip.scrollWidth > strip.clientWidth + 1;
  const start = more && strip.scrollLeft > 1;
  const end = more && strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
  const value = start && end ? 'both' : start ? 'start' : end ? 'end' : '';
  if ((strip.dataset.kwMore ?? '') !== value) {
    if (value) strip.dataset.kwMore = value;
    else delete strip.dataset.kwMore;
  }
}

function markAll(root: HTMLElement | null, tabs: HTMLElement | null): void {
  root?.querySelectorAll<HTMLElement>('[class*="ribbonToolbar"]').forEach(markEnds);
  if (tabs) markEnds(tabs);
}

export function useRibbonFit(host: RefObject<HTMLElement | null>, tabs: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    scan(root);
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'childList') r.addedNodes.forEach(scan);
        else if (r.target instanceof HTMLElement && isDropMenu(r.target)) pin(r.target);
      }
    });
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    const sized = new ResizeObserver(() => markAll(root, null));
    sized.observe(root);
    const onTabChange = new MutationObserver(() => markAll(root, null));
    onTabChange.observe(root, { childList: true });
    const repin = () => { pinAll(root); markAll(root, null); };
    markAll(root, null);
    root.addEventListener('scroll', repin, true);
    window.addEventListener('resize', repin);
    const onWheel = (e: WheelEvent) => {
      const strip = (e.target as HTMLElement | null)?.closest<HTMLElement>('[class*="ribbonToolbar"]');
      if (strip && root.contains(strip)) wheelToSideways(strip, e);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      observer.disconnect();
      sized.disconnect();
      onTabChange.disconnect();
      root.removeEventListener('scroll', repin, true);
      window.removeEventListener('resize', repin);
      root.removeEventListener('wheel', onWheel);
    };
  }, [host]);

  useEffect(() => {
    const strip = tabs.current;
    if (!strip) return;
    const onWheel = (e: WheelEvent) => wheelToSideways(strip, e);
    const mark = () => markEnds(strip);
    mark();
    const sized = new ResizeObserver(mark);
    sized.observe(strip);
    strip.addEventListener('wheel', onWheel, { passive: false });
    strip.addEventListener('scroll', mark);
    return () => { sized.disconnect(); strip.removeEventListener('wheel', onWheel); strip.removeEventListener('scroll', mark); };
  }, [tabs]);
}
