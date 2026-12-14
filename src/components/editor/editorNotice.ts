/** A short message for the person using the editor (shown by EditorNoticePlugin). */
export const EDITOR_NOTICE_EVENT = 'kaiwriter:editor-notice';

export function showEditorNotice(message: string) {
  window.dispatchEvent(new CustomEvent(EDITOR_NOTICE_EVENT, { detail: message }));
}
