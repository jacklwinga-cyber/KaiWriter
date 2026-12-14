/**
 * A plain modal dialog frame. It opens over the whole window (not inside the zoomed page,
 * whose dark text colours would otherwise make the dialog's text unreadable).
 */
import { useRef, type ReactNode } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';


export function Shell({ title, onClose, children, width = 380 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onClose);
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onMouseDown={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        style={{ width, maxWidth: '100%', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 12, padding: 20, boxShadow: '0 12px 40px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

