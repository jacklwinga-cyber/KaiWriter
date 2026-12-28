/**
 * The Accessibility pane (Review ▸ Check Accessibility): the checker's
 * findings, kept up to date while you edit. Click one to go to it; some have
 * a one-click fix.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createHeadingNode, $isHeadingNode, type HeadingTagType } from '@lexical/rich-text';
import { $isTableNode } from '@lexical/table';
import { Accessibility, CircleAlert, TriangleAlert, X } from 'lucide-react';
import { $createNodeSelection, $createParagraphNode, $getNodeByKey, $isElementNode, $isTextNode, $setSelection, type LexicalEditor } from 'lexical';
import { $isImageNode } from '../nodes/ImageNode';
import { $giveTableHeaderRow } from '../table/tableActions';
import { setAccessibilityPaneOpen, useAccessibilityPaneOpen } from './accessibilityPane';
import { $checkAccessibility, RULE_LABELS, type AccessibilityIssue, type IssueRule } from './accessibility';
import { smooth } from '../../../lib/ui/motion';

function goTo(editor: LexicalEditor, key: string) {
  editor.update(() => {
    const node = $getNodeByKey(key);
    if (!node) return;
    if ($isImageNode(node)) {
      const selection = $createNodeSelection();
      selection.add(key);
      $setSelection(selection);
    } else if ($isTextNode(node)) node.select(0, node.getTextContentSize());
    else if ($isTableNode(node)) node.getFirstDescendant()?.selectStart?.();
    else if ($isElementNode(node)) node.selectStart();
  });
  editor.getElementByKey(key)?.scrollIntoView({ block: 'center', behavior: smooth() });
}

function fixFor(issue: AccessibilityIssue): { label: string; apply: () => void } | null {
  switch (issue.rule) {
    case 'empty-heading':
      return {
        label: 'Make it Normal text',
        apply: () => {
          const node = $getNodeByKey(issue.key);
          if (!$isHeadingNode(node)) return;
          const paragraph = $createParagraphNode();
          paragraph.append(...node.getChildren());
          node.replace(paragraph);
        },
      };
    case 'heading-order':
      if (!issue.suggestedLevel) return null;
      return {
        label: `Change to Heading ${issue.suggestedLevel}`,
        apply: () => {
          const node = $getNodeByKey(issue.key);
          if (!$isHeadingNode(node)) return;
          const heading = $createHeadingNode(`h${issue.suggestedLevel}` as HeadingTagType);
          heading.setFormat(node.getFormatType());
          heading.setIndent(node.getIndent());
          heading.append(...node.getChildren());
          node.replace(heading);
        },
      };
    case 'table-header':
      return {
        label: 'Add a header row',
        apply: () => {
          const node = $getNodeByKey(issue.key);
          if ($isTableNode(node)) $giveTableHeaderRow(node);
        },
      };
    default:
      return null;
  }
}

/** Missing alt text: typed in place. */
function AltTextFix({ editor, issue }: { editor: LexicalEditor; issue: AccessibilityIssue }) {
  const [text, setText] = useState('');
  const save = () => {
    const alt = text.trim().slice(0, 500);
    if (alt) editor.update(() => { const node = $getNodeByKey(issue.key); if ($isImageNode(node)) node.setAltText(alt); });
  };
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 6, marginLeft: 21 }}>
      <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
        aria-label="Alt text" placeholder="e.g. Bar chart of sales by month" maxLength={500}
        style={{ flex: 1, minWidth: 0, padding: '3px 6px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 12 }} />
      <button type="button" disabled={!text.trim()} onClick={save}
        style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12 }}>Save</button>
    </div>
  );
}

const RULE_ORDER: IssueRule[] = ['alt-text', 'empty-heading', 'table-header', 'heading-order', 'contrast'];

export function AccessibilityPlugin({ pageColor }: { pageColor?: string }) {
  const [editor] = useLexicalComposerContext();
  const isOpen = useAccessibilityPaneOpen();
  const [issues, setIssues] = useState<AccessibilityIssue[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => setIssues(editor.getEditorState().read(() => $checkAccessibility(pageColor)));
    timer = setTimeout(check, 0);
    const stop = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (!dirtyElements.size && !dirtyLeaves.size) return;
      clearTimeout(timer);
      timer = setTimeout(check, 400);
    });
    return () => { clearTimeout(timer); stop(); };
  }, [editor, isOpen, pageColor]);

  if (!isOpen) return null;
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.length - errors;

  return (
    <aside role="complementary" aria-label="Accessibility"
      style={{ position: 'fixed', right: 16, top: 150, width: 320, maxHeight: 'calc(100vh - 190px)', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, boxShadow: '0 8px 30px rgba(0,0,0,0.25)', zIndex: 900, fontSize: 13 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Accessibility size={16} /> Accessibility</strong>
        <button type="button" aria-label="Close accessibility pane" onClick={() => setAccessibilityPaneOpen(false)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}><X size={16} /></button>
      </div>
      <div style={{ padding: '8px 12px', color: 'var(--text-secondary)' }} aria-live="polite">
        {issues.length === 0
          ? 'No problems found. People using screen readers should be able to read this document.'
          : `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}. Updates as you edit.`}
      </div>
      <div style={{ overflow: 'auto', padding: '0 12px 12px' }}>
        {RULE_ORDER.map((rule) => {
          const group = issues.filter((i) => i.rule === rule);
          if (!group.length) return null;
          return (
            <section key={rule} style={{ marginTop: 8 }}>
              <h3 style={{ fontSize: 12, margin: '6px 0', color: 'var(--text-secondary)' }}>{RULE_LABELS[rule]} ({group.length})</h3>
              {group.map((issue) => {
                const fix = fixFor(issue);
                return (
                  <div key={issue.id} style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 8, marginBottom: 6, background: 'var(--bg-primary)' }}>
                    <button type="button" onClick={() => goTo(editor, issue.key)} title="Go to it"
                      style={{ display: 'flex', gap: 6, alignItems: 'flex-start', width: '100%', textAlign: 'left', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, font: 'inherit' }}>
                      {issue.severity === 'error'
                        ? <CircleAlert size={15} style={{ color: '#d14343', flexShrink: 0, marginTop: 1 }} aria-label="Error" />
                        : <TriangleAlert size={15} style={{ color: '#b7791f', flexShrink: 0, marginTop: 1 }} aria-label="Warning" />}
                      <span>
                        <span style={{ display: 'block', fontWeight: 600 }}>{issue.title}</span>
                        <span style={{ display: 'block', color: 'var(--text-secondary)', marginTop: 2 }}>{issue.detail}</span>
                      </span>
                    </button>
                    {issue.rule === 'alt-text' && <AltTextFix editor={editor} issue={issue} />}
                    {fix && (
                      <button type="button" onClick={() => editor.update(fix.apply)}
                        style={{ marginTop: 6, marginLeft: 21, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12 }}>
                        {fix.label}
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
