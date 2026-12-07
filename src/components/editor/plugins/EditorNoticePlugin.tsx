/** Shows editor notices (for example "Put the cursor in a table first") for a few seconds. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { EDITOR_NOTICE_EVENT } from '../editorNotice';

export function EditorNoticePlugin() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timer = 0;
    const onNotice = (e: Event) => {
      setMessage(String((e as CustomEvent).detail ?? ''));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(''), 4000);
    };
    window.addEventListener(EDITOR_NOTICE_EVENT, onNotice);
    return () => { window.removeEventListener(EDITOR_NOTICE_EVENT, onNotice); window.clearTimeout(timer); };
  }, []);
  if (!message) return null;
  return createPortal(
    <div role="status" style={{ position: 'fixed', bottom: 48, left: '50%', transform: 'translateX(-50%)', zIndex: 1000, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 14px', fontSize: 13, boxShadow: '0 4px 16px rgba(0,0,0,.2)' }}>
      {message}
    </div>,
    document.body,
  );
}
