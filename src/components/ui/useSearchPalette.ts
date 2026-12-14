import {useState,useCallback,useEffect} from 'react';
export function useSearchPalette(): [boolean, () => void, () => void] {
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        // Inside the document, Ctrl/⌘+K inserts a link (as in Word).
        if (e.defaultPrevented || (e.target instanceof HTMLElement && e.target.isContentEditable)) return;
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return [isOpen, open, close];
}
