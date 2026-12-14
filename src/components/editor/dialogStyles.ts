/** Field and button looks the editor's dialogs share. */
import type { CSSProperties } from 'react';

export const field: CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
export const button: CSSProperties = { ...field, cursor: 'pointer' };
export const primary: CSSProperties = { ...button, background: 'var(--accent-primary)', color: '#fff', border: 0 };
