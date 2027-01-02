/**
 * "Tell me what you want to do" (Alt+Q, or the search box beside the ribbon
 * tabs): type a few words, pick a command, and it runs on the selection.
 */
import { openWordCount } from '../review/wordCountEvents';
import { openRewrite } from '../plugins/rewriteEvents';
import { toggleRibbon } from '../../layout/ribbonCollapse';
import { $splitTable, $convertTableToText } from '../table/tableActions';
import { currentTrackingInfo } from '../trackChanges';
import { showEditorNotice } from '../editorNotice';
import { FIX_ALL_COMMAND } from '../editorCommands';

const TABLE_TRACKING = 'Tables can’t be split or converted while Track Changes is on. Turn it off on the Review tab first.';
import { openHeaderFooter } from '../headerFooter/headerFooterEvents';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createParagraphNode, $insertNodes, FORMAT_TEXT_COMMAND, UNDO_COMMAND, REDO_COMMAND, type LexicalEditor } from 'lexical';
import { INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, INSERT_CHECK_LIST_COMMAND } from '@lexical/list';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { Search } from 'lucide-react';
import { createPortal } from 'react-dom';
import { isApplePlatform } from '../../../lib/platform';
import { APPLY_STYLE_COMMAND } from '../styles/styleState';
import { TOGGLE_FIND_REPLACE_COMMAND } from '../editorCommands';
import { OPEN_FIND_COMMAND } from '../find/findCommands';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { $createPageBreakNode } from '../nodes/PageBreakNode';
import { $insertSectionBreak, openSectionSettings } from '../sections/sectionEvents';
import { INSERT_NOTE_COMMAND, INSERT_TOC_COMMAND, UPDATE_TOC_COMMAND } from '../references/ReferenceNodes';
import { INSERT_DRAWING_COMMAND } from '../insert/drawingCommands';
import { INSERT_EQUATION_COMMAND } from '../equations/EquationNode';
import { defaultShape, defaultShapeSize, defaultSmartArt } from '../../../lib/drawings';
import { NEW_COMMENT_COMMAND } from '../comments/commentCommands';
import { CHANGE_CASE_COMMAND } from '../textTools/formatPainter';
import { OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';
import { $createDesignedTable } from '../table/tableActions';
import { setAccessibilityPaneOpen } from '../review/accessibilityPane';
import { openThesaurus } from '../thesaurus/thesaurusPane';
import { CHECK_DOCUMENT_EVENT } from '../../../lib/documentCompatibility';
import { $setLineSpacing, $toggleAlignment } from './paragraphShortcuts';
import { OPEN_PRINT_EVENT } from '../print/printEvent';
import { openAutoCorrectOptions } from '../autoformat/autoCorrectEvent';
import { matchesQuery, setTellMeOpen, useTellMeOpen, type TellMeAction } from './tellMeState';
import { setShortcutsDialogOpen } from './shortcutsDialogState';
import { SHORTCUTS, shortcutKeysFor } from './shortcutList';
import { academyHelpActions } from './academyHelp';


function editorActions(editor: LexicalEditor): TellMeAction[] {
  const cmd = <T,>(command: Parameters<LexicalEditor['dispatchCommand']>[0], payload?: T) => () => { editor.dispatchCommand(command, payload as never); };
  const upd = (fn: () => void) => () => editor.update(fn);
  return [
    { label: 'Fix All', keywords: 'correct mistakes grammar spelling automatically one tap fix everything', run: cmd(FIX_ALL_COMMAND, 'all') },
    { label: 'Fix Grammar', keywords: 'correct grammar mistakes automatically', run: cmd(FIX_ALL_COMMAND, 'grammar') },
    { label: 'Fix Spelling', keywords: 'correct misspellings automatically', run: cmd(FIX_ALL_COMMAND, 'spelling') },
    { label: 'Bold', keywords: 'strong heavy', run: cmd(FORMAT_TEXT_COMMAND, 'bold') },
    { label: 'Italic', keywords: 'slanted emphasis', run: cmd(FORMAT_TEXT_COMMAND, 'italic') },
    { label: 'Underline', run: cmd(FORMAT_TEXT_COMMAND, 'underline') },
    { label: 'Strikethrough', keywords: 'cross out', run: cmd(FORMAT_TEXT_COMMAND, 'strikethrough') },
    { label: 'Subscript', run: cmd(FORMAT_TEXT_COMMAND, 'subscript') },
    { label: 'Superscript', run: cmd(FORMAT_TEXT_COMMAND, 'superscript') },
    { label: 'Font…', keywords: 'typeface size colour color dialog', run: cmd(OPEN_FONT_DIALOG_COMMAND) },
    { label: 'Change case', keywords: 'upper lower title capitals', run: cmd(CHANGE_CASE_COMMAND, 'cycle') },
    { label: 'Center', keywords: 'centre align middle', run: upd(() => $toggleAlignment('center')) },
    { label: 'Align left', run: upd(() => $toggleAlignment('left')) },
    { label: 'Align right', run: upd(() => $toggleAlignment('right')) },
    { label: 'Justify', keywords: 'align both', run: upd(() => $toggleAlignment('justify')) },
    { label: 'Line spacing: single', keywords: '1.0', run: upd(() => $setLineSpacing(1)) },
    { label: 'Line spacing: 1.5', run: upd(() => $setLineSpacing(1.5)) },
    { label: 'Line spacing: double', keywords: '2.0', run: upd(() => $setLineSpacing(2)) },
    { label: 'Normal style', keywords: 'body text paragraph', run: cmd(APPLY_STYLE_COMMAND, 'Normal') },
    { label: 'Title style', run: cmd(APPLY_STYLE_COMMAND, 'Title') },
    { label: 'Heading 1', keywords: 'style h1', run: cmd(APPLY_STYLE_COMMAND, 'Heading1') },
    { label: 'Heading 2', keywords: 'style h2', run: cmd(APPLY_STYLE_COMMAND, 'Heading2') },
    { label: 'Heading 3', keywords: 'style h3', run: cmd(APPLY_STYLE_COMMAND, 'Heading3') },
    { label: 'Quote style', keywords: 'blockquote citation', run: cmd(APPLY_STYLE_COMMAND, 'Quote') },
    { label: 'Bulleted list', keywords: 'bullets unordered', run: cmd(INSERT_UNORDERED_LIST_COMMAND) },
    { label: 'Numbered list', keywords: 'numbering ordered', run: cmd(INSERT_ORDERED_LIST_COMMAND) },
    { label: 'Check list', keywords: 'checkbox todo tasks', run: cmd(INSERT_CHECK_LIST_COMMAND) },
    { label: 'Insert table', keywords: 'grid rows columns', run: upd(() => { const t = $createDesignedTable(3, 3, true); $insertNodeToNearestRoot(t); t.selectStart(); }) },
    { label: 'Insert equation', keywords: 'equation maths math formula latex fraction integral alt+=', run: cmd(INSERT_EQUATION_COMMAND, { latex: '', display: true }) },
    { label: 'Insert equation in the line of text', keywords: 'inline equation maths math formula', run: cmd(INSERT_EQUATION_COMMAND, { latex: '', display: false }) },
    { label: 'Insert page break', keywords: 'new page', run: upd(() => $insertNodes([$createPageBreakNode(), $createParagraphNode()])) },
    { label: 'Insert section break (next page)', keywords: 'section new page layout', run: upd(() => $insertSectionBreak('nextPage')) },
    { label: 'Insert section break (continuous)', keywords: 'section same page layout columns', run: upd(() => $insertSectionBreak('continuous')) },
    { label: 'Split table', keywords: 'table split divide break two tables', run: upd(() => { if (currentTrackingInfo()) showEditorNotice(TABLE_TRACKING); else $splitTable(); }) },
    { label: 'Convert table to text', keywords: 'table text convert remove table tabs', run: upd(() => { if (currentTrackingInfo()) showEditorNotice(TABLE_TRACKING); else $convertTableToText(); }) },
    { label: 'Collapse or show the ribbon', keywords: 'ribbon toolbar hide show collapse expand minimise minimize more space ctrl+f1', run: () => toggleRibbon() },
    { label: 'Rewrite', keywords: 'ai claude offline local rewrite improve shorten simplify expand summarise summarize tone professional friendly paraphrase', run: () => openRewrite() },
    { label: 'Word Count', keywords: 'words characters statistics readability reading ease grade level reading time', run: () => openWordCount() },
    { label: 'Header & Footer', keywords: 'header footer page numbers first page different title date roman', run: () => openHeaderFooter('header') },
    { label: 'Section settings', keywords: 'section orientation landscape columns header footer page numbers', run: () => openSectionSettings() },
    { label: 'Insert SmartArt', keywords: 'diagram org chart hierarchy process cycle', run: cmd(INSERT_DRAWING_COMMAND, { drawing: defaultSmartArt('process'), width: 480, height: 260, edit: true }) },
    { label: 'Insert WordArt', keywords: 'decorative text title', run: cmd(INSERT_DRAWING_COMMAND, { drawing: defaultShape('wordart'), ...defaultShapeSize('wordart'), edit: true }) },
    { label: 'Insert blank page', keywords: 'empty new page', run: upd(() => { const p = $createParagraphNode(); $insertNodeToNearestRoot($createPageBreakNode()).insertAfter(p); p.insertAfter($createPageBreakNode()); p.selectStart(); }) },
    { label: 'Insert link', keywords: 'hyperlink url web address', run: cmd(OPEN_LINK_DIALOG_COMMAND) },
    { label: 'Insert footnote', keywords: 'note reference', run: cmd(INSERT_NOTE_COMMAND, 'footnote') },
    { label: 'Insert endnote', keywords: 'note reference', run: cmd(INSERT_NOTE_COMMAND, 'endnote') },
    { label: 'Insert table of contents', keywords: 'toc contents', run: cmd(INSERT_TOC_COMMAND, { levels: 3 }) },
    { label: 'Update table of contents', keywords: 'toc refresh', run: cmd(UPDATE_TOC_COMMAND, 'all') },
    { label: 'New comment', keywords: 'note remark annotate', run: cmd(NEW_COMMENT_COMMAND) },
    { label: 'Find', keywords: 'search', run: cmd(TOGGLE_FIND_REPLACE_COMMAND) },
    { label: 'Replace', keywords: 'find and replace substitute match case whole words wildcards', run: () => editor.dispatchCommand(OPEN_FIND_COMMAND, 'replace') },
    { label: 'Go To', keywords: 'go to page heading table picture link jump f5', run: () => editor.dispatchCommand(OPEN_FIND_COMMAND, 'goto') },
    { label: 'Undo', run: cmd(UNDO_COMMAND) },
    { label: 'Redo', run: cmd(REDO_COMMAND) },
    { label: 'Check accessibility', keywords: 'alt text screen reader a11y', run: () => setAccessibilityPaneOpen(true) },
    { label: 'Thesaurus', keywords: 'synonym synonyms antonym similar word meaning alternative', run: openThesaurus },
    { label: 'Check before sending', keywords: 'compatibility checker formats placeholders export markdown html plain text', run: () => window.dispatchEvent(new Event(CHECK_DOCUMENT_EVENT)) },
    { label: 'Keyboard shortcuts', keywords: 'keys hotkeys help', run: () => setShortcutsDialogOpen(true) },
    { label: 'Print', keywords: 'printer preview page range paper', run: () => { window.dispatchEvent(new CustomEvent(OPEN_PRINT_EVENT, { detail: 'print' })); } },
    { label: 'Export as PDF', keywords: 'save pdf download page range', run: () => { window.dispatchEvent(new CustomEvent(OPEN_PRINT_EVENT, { detail: 'export' })); } },
    { label: 'AutoCorrect Options', keywords: 'autoformat smart quotes dashes capitalise typing corrections markdown lists', run: openAutoCorrectOptions },
  ];
}

const shortcutFor = (label: string, apple: boolean) => {
  const plain = label.replace(/^Insert /, '').replace(/ style$/, '').toLowerCase();
  const s = SHORTCUTS.find((x) => x.label.toLowerCase() === plain || x.label.toLowerCase() === label.toLowerCase());
  return s ? shortcutKeysFor(s, apple) : null;
};

export function TellMe({ actions }: { actions: TellMeAction[] }) {
  const [editor] = useLexicalComposerContext();
  const isOpen = useTellMeOpen();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const apple = useMemo(() => isApplePlatform(), []);
  // Commands first, then the KaiAcademy guide for what was typed.
  const all = useMemo(() => [...editorActions(editor), ...actions, ...academyHelpActions()], [editor, actions]);
  const results = query.trim() ? all.filter((a) => matchesQuery(a, query)).slice(0, 10) : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Alt+Q (Option+Q on a Mac, which types "œ", hence the key code).
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyQ') {
        e.preventDefault();
        setTellMeOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Focus the box as soon as it is on screen, before the next key press, so the first letters typed after Alt+Q go into Tell me, not the document.
  useLayoutEffect(() => { if (isOpen) inputRef.current?.focus(); }, [isOpen]);

  if (!isOpen) return null;
  const close = () => { setTellMeOpen(false); setQuery(''); setActive(0); };
  const choose = (a: TellMeAction) => {
    close();
    editor.focus();
    // After the editor has its selection back.
    setTimeout(() => a.run(), 0);
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.25)' }} onMouseDown={close}>
      <div role="dialog" aria-modal="true" aria-label="Tell me what you want to do" onMouseDown={(e) => e.stopPropagation()}
        style={{ position: 'absolute', top: 90, left: '50%', transform: 'translateX(-50%)', width: 460, maxWidth: 'calc(100% - 32px)', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, boxShadow: '0 12px 40px rgba(0,0,0,0.3)', overflow: 'hidden', fontSize: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid var(--border-color)' }}>
          <Search size={16} aria-hidden />
          <input ref={inputRef} role="combobox" aria-expanded={results.length > 0} aria-controls="tellme-results" aria-activedescendant={results[active] ? `tellme-${active}` : undefined}
            aria-label="Tell me what you want to do" placeholder="Tell me what you want to do" value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); close(); editor.focus(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
              else if (e.key === 'Enter' && results[active]) { e.preventDefault(); choose(results[active]); }
            }}
            style={{ flex: 1, border: 0, outline: 'none', background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 15, padding: '4px 0' }} />
        </div>
        <ul id="tellme-results" role="listbox" aria-label="Commands" style={{ listStyle: 'none', margin: 0, padding: results.length ? 4 : 0, maxHeight: 360, overflow: 'auto' }}>
          {results.map((a, i) => {
            const keys = shortcutFor(a.label, apple);
            return (
              <li key={a.label} id={`tellme-${i}`} role="option" aria-selected={i === active}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(a); }}
                style={{ display: 'flex', padding: '7px 10px', borderRadius: 6, cursor: 'pointer', background: i === active ? 'var(--bg-hover, rgba(127,127,127,0.15))' : 'transparent' }}>
                <span>{a.label}</span>
                {keys && <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)', fontSize: 12 }}>{keys}</span>}
              </li>
            );
          })}
        </ul>
        {query.trim() && !results.length && <p style={{ margin: 0, padding: '10px 12px', color: 'var(--text-secondary)' }}>No command matches “{query}”.</p>}
      </div>
    </div>,
    document.body,
  );
}
