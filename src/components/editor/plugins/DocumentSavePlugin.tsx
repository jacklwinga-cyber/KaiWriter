import {LOCAL_ONLY} from '../../../lib/deploymentMode';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef, useCallback, useState } from 'react';
import type { EditorState } from 'lexical';
import {useEditorChrome} from '../../../contexts/useEditorChrome';
import { saveDocument, setOnSyncStatusChange, type StoredDocument } from '../../../lib/documentStore';
import { maybeAutoSaveVersion } from '../../../lib/versionStore';
import {
  clearRecoverySnapshot,
  RECOVERY_INTERVAL_MS,
  saveRecoverySnapshot,
} from '../../../lib/recoveryStore';

import { getStorageOwner } from '../../../lib/idb';
import { debounce } from '../../../lib/debounce';

const DEBOUNCE_MS = 800;

interface DocumentSavePluginProps {
  documentId: string;
  documentName: string;
  templateId?: string;
  isPro?: boolean;
  branding?: import('../../../lib/branding').DocumentBranding;
}

export function DocumentSavePlugin({
  documentId,
  documentName,
  templateId,
  isPro = false,
  branding,
}: DocumentSavePluginProps) {
  const [scope] = useState(getStorageOwner);
  const conflict = useRef(false);
  const [editor] = useLexicalComposerContext();
  const { setSaveStatus, setSyncStatus } = useEditorChrome();

  // ── Stable refs for values that shouldn't re-create the debounce function ──
  // Previously documentName/branding were in the useCallback dep array, so any
  // rename caused the debounced function to be recreated and the timer to reset,
  // silently delaying saves during rename+type sequences.
  const nameRef = useRef(documentName);
  useEffect(() => { nameRef.current = documentName; }, [documentName]);

  const brandingRef = useRef(branding);
  useEffect(() => { brandingRef.current = branding; }, [branding]);

  const isProRef = useRef(isPro);
  useEffect(() => { isProRef.current = isPro; }, [isPro]);

  // ── Register cloud sync status callback (P0-C3) ──
  // Connects documentStore's fire-and-forget cloud push to the UI sync indicator.
  // Cleaned up on unmount so stale callbacks can't update unmounted state.
  useEffect(() => {
    setOnSyncStatusChange(setSyncStatus);
    return () => setOnSyncStatusChange(null);
  }, [setSyncStatus]);

  // ── Core persist function — stable identity, reads fresh values via refs ──
  const persistFn = useCallback(async (content: string) => {
    if (conflict.current) return;
    const doc: StoredDocument = {
      id: documentId,
      name: nameRef.current,
      lastModified: Date.now(),
      content,
      templateId,
      branding: brandingRef.current,
    };
    try {
      await saveDocument(doc, scope);
      if ((isProRef.current||LOCAL_ONLY) && getStorageOwner() === scope) {
        void maybeAutoSaveVersion(documentId, nameRef.current, content,scope).catch(console.error);
      }
      // Clear crash-recovery snapshot — document is safely persisted
      clearRecoverySnapshot(documentId, scope, content);
      setSaveStatus('saved');
    } catch (err) {
      console.error('[KaiWriter] autosave failed:', err);
      saveRecoverySnapshot({documentId,name:nameRef.current,content,savedAt:0,snapshotAt:Date.now()},scope);
      setSaveStatus('error');
    }
  }, [documentId, templateId, setSaveStatus, scope]);

  // ── Debounced wrapper — stable identity across renders ──
  // Takes the editor state while typing and turns it into text only when the save runs:
  // serialising a long document on every keystroke made typing slow.
  const persistLatest = useCallback((latest: EditorState | string) => persistFn(typeof latest === 'string' ? latest : JSON.stringify(latest.toJSON())), [persistFn]);
  const debouncedPersist = useRef<ReturnType<typeof debounce<typeof persistLatest>> | null>(null);
  useEffect(()=>{debouncedPersist.current=debounce(persistLatest,DEBOUNCE_MS);return()=>debouncedPersist.current?.cancel();},[persistLatest]);

  useEffect(() => {
    const handleConflict=(event:Event)=>{if((event as CustomEvent).detail?.documentId!==documentId)return;conflict.current=true;debouncedPersist.current?.cancel();editor.setEditable(false);setSaveStatus('error');};
    window.addEventListener('kaiwriter-conflict',handleConflict);
    return ()=>window.removeEventListener('kaiwriter-conflict',handleConflict);
  },[documentId,editor,debouncedPersist,setSaveStatus]);

  // ── Register editor update listener ──
  useEffect(() => {
    return editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
      setSaveStatus('saving');
      debouncedPersist.current?.(editorState);
    });
  }, [editor, setSaveStatus, debouncedPersist]);

  // ── beforeunload: flush debounce immediately, write localStorage emergency backup ──
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (conflict.current) return;
      const state = editor.getEditorState();
      const content = JSON.stringify(state.toJSON());
      // Flush the debounced IDB write (best-effort async)
      debouncedPersist.current?.flush(content);
      // Synchronous localStorage backup survives crashes where async IDB may not
      saveRecoverySnapshot({
        documentId,
        name: nameRef.current,
        content,
        savedAt: Date.now(),
        snapshotAt: Date.now(),
      }, scope);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    const onHidden = () => { if (document.visibilityState === 'hidden') handleBeforeUnload(); };
    document.addEventListener('visibilitychange', onHidden);
    return () => { handleBeforeUnload(); debouncedPersist.current?.cancel(); window.removeEventListener('beforeunload', handleBeforeUnload); document.removeEventListener('visibilitychange', onHidden); };
  }, [editor, documentId, scope, debouncedPersist]);

  // ── 30-second crash-recovery interval ──
  useEffect(() => {
    const interval = setInterval(() => {
      const state = editor.getEditorState();
      const content = JSON.stringify(state.toJSON());
      saveRecoverySnapshot({
        documentId,
        name: nameRef.current,
        content,
        savedAt: Date.now(),
        snapshotAt: Date.now(),
      }, scope);
    }, RECOVERY_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [editor, documentId, scope, debouncedPersist]);

  return null;
}
