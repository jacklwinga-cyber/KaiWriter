/**
 * Makes a modal dialog behave like Word's: it takes keyboard focus when it opens, Escape closes
 * it wherever focus is, and focus goes back to where it was (usually the document) on close.
 */
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = 'input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]):not([aria-label="Close"]),[tabindex]:not([tabindex="-1"])';

export function useDialogFocus(ref: RefObject<HTMLElement | null>, onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) {
      const first = el.querySelector<HTMLElement>(FOCUSABLE);
      if (first) first.focus({ preventScroll: true });
      else { if (!el.hasAttribute('tabindex')) el.tabIndex = -1; el.focus({ preventScroll: true }); }
    }
    const key = (e: KeyboardEvent) => {
      // A menu open inside the dialog handles Escape first and marks it handled.
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (before && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [ref]);
}
