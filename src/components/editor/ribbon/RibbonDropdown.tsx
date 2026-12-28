/** A ribbon button that opens a panel below it (closes on Escape or a click elsewhere). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: '100%', left: 0, zIndex: 200, minWidth: 220, padding: 10,
  background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
  boxShadow: '0 4px 16px rgba(0,0,0,0.2)', color: 'var(--text-primary)', fontSize: 13,
  display: 'flex', flexDirection: 'column', gap: 8,
};

export function Dropdown({ label, icon, children, active, small, title, disabled, caption, target }: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  /** A small inline button (icon, label and arrow on one line), as Word's Line Numbers and Hyphenation. */
  small?: boolean;
  title?: string;
  /** Greyed out, as Word's Arrange buttons with no picture selected. */
  disabled?: boolean;
  /** Two-line label under a large button (Word's "Bring Forward"); defaults to the label. */
  caption?: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  /** A stable KaiAcademy tutorial target name for the button. */
  target?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Keep the panel on screen: shift it left when it would run off the right edge.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    // Fixed to the viewport so a scrolling ribbon cannot clip it; kept on screen at the right edge.
    const button = ref.current?.getBoundingClientRect();
    if (!button) return;
    el.style.position = 'fixed';
    // Marks the panel as pinned, which also turns off the ribbon's edge fade (a CSS mask would clip it).
    el.dataset.kwPinned = '';
    el.style.top = `${button.bottom + 2}px`;
    el.style.left = `${Math.max(8, Math.min(button.left, window.innerWidth - 8 - el.offsetWidth))}px`;
    el.style.maxHeight = `${Math.max(160, window.innerHeight - button.bottom - 16)}px`;
    el.style.overflowY = 'auto';
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {small ? (
        <button type="button" data-kw-target={target} aria-haspopup="dialog" aria-expanded={open} aria-pressed={active} title={title} disabled={disabled}
          onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}
          style={{ opacity: disabled ? 0.45 : 1, display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: active || open ? 'var(--bg-hover)' : 'transparent', color: 'inherit', font: 'inherit', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          {icon}
          <span>{label}</span>
          <ChevronDown size={10} aria-hidden />
        </button>
      ) : (
        <button type="button" data-kw-target={target} className={styles.largeToolBtn} aria-haspopup="dialog" aria-expanded={open} aria-pressed={active} title={title} disabled={disabled} aria-label={caption ? label : undefined}
          onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)} style={{ border: 'none', background: active || open ? 'var(--bg-hover)' : 'transparent', color: 'inherit', opacity: disabled ? 0.45 : 1 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>{icon}<ChevronDown size={10} aria-hidden /></span>
          <span>{caption ?? label}</span>
        </button>
      )}
      {open && <div ref={panel} role="dialog" aria-label={label} style={panelStyle}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
