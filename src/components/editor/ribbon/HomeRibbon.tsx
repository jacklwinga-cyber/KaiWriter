/**
 * HomeRibbon.tsx — P3-A-i/P3-B typography + paragraph formatting
 *
 * Added vs original:
 *  • Text colour picker (20 swatches + custom input)
 *  • Highlight colour picker (12 swatches + remove)
 *  • Clear formatting button
 *  • Alignment active-state tracking (correct highlight on current paragraph)
 *  • Line-spacing dropdown: 1.0 / 1.15 / 1.5 / 2.0
 *  • Expanded styles gallery: Normal / H1–H4 / Quote / Checklist
 * P3-B additions:
 *  • Paragraph format popover (indent left/right, first-line/hanging, space before/after)
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { $beforeFormatChange } from '../trackChanges';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  SELECTION_CHANGE_COMMAND,
  FORMAT_TEXT_COMMAND,
  FORMAT_ELEMENT_COMMAND,
  $getSelection,
  $isRangeSelection,
  $isElementNode,
  COMMAND_PRIORITY_CRITICAL,
  $createParagraphNode,
  INDENT_CONTENT_COMMAND,
  OUTDENT_CONTENT_COMMAND,
} from 'lexical';
import type { ElementFormatType } from 'lexical';
import { $getSelectionStyleValueForProperty, $patchStyleText, $setBlocksType } from '@lexical/selection';
import { FontPicker } from './FontPicker';
import { ListLibraryMenu } from './ListLibraryMenu';
import { resolveStyle, stylePropsToCss } from '../../../lib/documentStyles';
import { APPLY_STYLE_COMMAND } from '../styles/styleState';
import { previewLook, useDocumentStyles } from '../styles/useDocumentStyles';
import { cssToReact } from '../styles/cssToReact';

/** Built-in styles shown in the ribbon gallery (all styles are in the Styles pane). */
const GALLERY_STYLES = new Set(['Normal', 'NoSpacing', 'Title', 'Subtitle', 'Heading1', 'Heading2', 'Heading3', 'Quote', 'IntenseQuote']);
import { loadFontFile } from '../textTools/customFont';
import { OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';
import { FONT_SIZES, fontSizeInPoints, stepFontSize } from '../../../lib/fontList';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';
import { OPEN_FIND_COMMAND } from '../find/findCommands';
import { CHANGE_CASE_COMMAND, FORMAT_PAINTER_COMMAND, usePainterState } from '../textTools/formatPainter';
import { CASE_MODES } from '../textTools/textCase';
import { pasteFromClipboard, type PasteMode } from '../paste/clipboardPaste';
import { reportImageError as showEditorNotice } from '../imageInsert';
import {
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  INSERT_CHECK_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
  $isListNode,
  ListNode,
} from '@lexical/list';
import { $createQuoteNode } from '@lexical/rich-text';
import { $createHeadingNode } from '@lexical/rich-text';
import type { HeadingTagType } from '@lexical/rich-text';
import { $getNearestNodeOfType } from '@lexical/utils';
import {
  Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  List, ListOrdered, ListChecks, ClipboardPaste, Scissors, Copy, Strikethrough,
  Subscript, Superscript, IndentDecrease, IndentIncrease, RemoveFormatting,
  ChevronDown, ChevronUp, Baseline, Highlighter, Brush, Search, Replace, CornerDownRight, Paintbrush, SlidersHorizontal,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import {
  buildParagraphStyle,
  parseParagraphStyle,
  DEFAULT_PARAGRAPH_FORMAT,
  type ParagraphFormat,
} from '../../../lib/paragraphFormat';
import { ParagraphFormatPopover } from './ParagraphFormatPopover';
import { PilcrowSquare } from 'lucide-react';

// ── Colour presets ─────────────────────────────────────────────────────────

const TEXT_COLORS = [
  '#000000', '#1e293b', '#374151', '#6b7280', '#9ca3af',
  '#ffffff', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8',
  '#dc2626', '#ea580c', '#d97706', '#65a30d', '#059669',
  '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#be185d',
];

const HIGHLIGHT_COLORS = [
  '#fef08a', '#bbf7d0', '#bae6fd', '#fecaca',
  '#fed7aa', '#e9d5ff', '#fbcfe8', '#a5f3fc',
  '#fde68a', '#d9f99d', '#ccfbf1', '#f0abfc',
];

// ── Font catalogue ─────────────────────────────────────────────────────────


const LINE_SPACINGS = [
  { label: '1.0',  value: '1' },
  { label: '1.15', value: '1.15' },
  { label: '1.5',  value: '1.5' },
  { label: '2.0',  value: '2' },
];

// ── Colour swatch ──────────────────────────────────────────────────────────

function ColorSwatch({
  color, selected, onClick,
}: { color: string; selected: boolean; onClick: () => void }) {
  const isTransparent = color === 'transparent';
  return (
    <button
      type="button"
      title={isTransparent ? 'Remove' : color}
      onClick={onClick}
      style={{
        width: 18, height: 18, padding: 0, border: 'none', borderRadius: 2,
        cursor: 'pointer', flexShrink: 0, boxSizing: 'border-box',
        outline: selected ? '2px solid var(--brand-primary)' : '1px solid rgba(128,128,128,0.3)',
        background: isTransparent
          ? 'repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 0 0 / 6px 6px'
          : color,
      }}
    />
  );
}

// ── Colour picker popover ──────────────────────────────────────────────────

function ColorPickerPopover({
  colors, value, onSelect, showRemove = false,
}: {
  colors: string[];
  value: string;
  onSelect: (c: string) => void;
  showRemove?: boolean;
}) {
  return (
    <div style={{
      position: 'absolute', top: '100%', left: 0, zIndex: 200,
      background: 'var(--bg-surface, #1e1e2e)',
      border: '1px solid var(--border-color, #333)',
      borderRadius: 6, padding: 8,
      boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 18px)', gap: 3 }}>
        {colors.map(c => (
          <ColorSwatch key={c} color={c} selected={value === c} onClick={() => onSelect(c)} />
        ))}
        {showRemove && (
          <ColorSwatch color="transparent" selected={false} onClick={() => onSelect('transparent')} />
        )}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Custom</span>
        <input
          type="color"
          value={!value || value === 'transparent' ? '#000000' : value}
          onChange={e => onSelect(e.target.value)}
          style={{ width: 28, height: 18, cursor: 'pointer', border: 'none', padding: 0, background: 'none' }}
        />
      </label>
    </div>
  );
}

// ── HomeRibbon ─────────────────────────────────────────────────────────────

interface HomeRibbonProps {
  onOpenStyles?: () => void;
}

export function HomeRibbon({ onOpenStyles }: HomeRibbonProps) {
  const [editor] = useLexicalComposerContext();

  // ── Format state ───────────────────────────────────────────────────────
  const [isBold,          setIsBold]          = useState(false);
  const [isItalic,        setIsItalic]        = useState(false);
  const [isUnderline,     setIsUnderline]     = useState(false);
  const [isStrikethrough, setIsStrikethrough] = useState(false);
  const [isSubscript,     setIsSubscript]     = useState(false);
  const [isSuperscript,   setIsSuperscript]   = useState(false);
  const [blockType,       setBlockType]       = useState('paragraph');
  const { sheet: styleSheet, currentId: currentStyleId } = useDocumentStyles(editor);
  const [activeAlignment, setActiveAlignment] = useState<ElementFormatType>('left');
  const [fontFamily,      setFontFamily]      = useState('');
  const [fontSize,        setFontSize]        = useState('12');
  const [lineHeight,      setLineHeight]      = useState('1.5');
  const [paragraphFmt,    setParagraphFmt]    = useState<ParagraphFormat>(DEFAULT_PARAGRAPH_FORMAT);
  const [textColor,       setTextColor]       = useState('#000000');
  const [highlightColor,  setHighlightColor]  = useState('');
  const [openPicker,      setOpenPicker]      = useState<'text' | 'highlight' | 'spacing' | 'paragraph' | 'case' | 'paste' | null>(null);

  const fontInputRef   = useRef<HTMLInputElement>(null);
  const pickerRef      = useRef<HTMLDivElement>(null);
  const painter        = usePainterState();

  // Close any open picker when clicking outside
  useEffect(() => {
    if (!openPicker) return;
    const handler = (e: MouseEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setOpenPicker(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [openPicker]);

  // ── Toolbar state sync ─────────────────────────────────────────────────
  const $updateToolbar = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;

    setIsBold(selection.hasFormat('bold'));
    setIsItalic(selection.hasFormat('italic'));
    setIsUnderline(selection.hasFormat('underline'));
    setIsStrikethrough(selection.hasFormat('strikethrough'));
    setIsSubscript(selection.hasFormat('subscript'));
    setIsSuperscript(selection.hasFormat('superscript'));
    // Font and size of the selection ('' when mixed), as in Word.
    setFontFamily($getSelectionStyleValueForProperty(selection, 'font-family', ''));
    const size = $getSelectionStyleValueForProperty(selection, 'font-size', '16px');
    const pt = size ? fontSizeInPoints(size) : null;
    setFontSize(pt ? String(pt) : '');

    const anchorNode = selection.anchor.getNode();
    const element =
      anchorNode.getKey() === 'root'
        ? anchorNode
        : anchorNode.getTopLevelElementOrThrow();

    // Block type
    if ($isListNode(element)) {
      const parentList = $getNearestNodeOfType(anchorNode, ListNode);
      setBlockType(parentList ? parentList.getListType() : element.getListType());
    } else {
      setBlockType(element.getType() || 'paragraph');
    }

    // Alignment — read from element node format
    if ($isElementNode(element)) {
      setActiveAlignment(element.getFormatType() || 'left');
      const fmt = parseParagraphStyle($getBlockStyle(element));
      setParagraphFmt(fmt);
      setLineHeight(fmt.lineHeight ? String(fmt.lineHeight) : '1.5');
    }
  }, []);

  useEffect(() => editor.registerCommand(
    SELECTION_CHANGE_COMMAND,
    () => { $updateToolbar(); return false; },
    COMMAND_PRIORITY_CRITICAL,
  ), [editor, $updateToolbar]);

  useEffect(() => editor.registerUpdateListener(({ editorState }) => {
    editorState.read(() => $updateToolbar());
  }), [editor, $updateToolbar]);

  // ── Helpers ────────────────────────────────────────────────────────────
  const applyStyleText = useCallback((s: Record<string, string>) => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) { $beforeFormatChange(selection); $patchStyleText(selection, s); }
    });
  }, [editor]);

  const applyTextColor = (color: string) => {
    setTextColor(color);
    setOpenPicker(null);
    applyStyleText({ color });
  };

  const applyHighlight = (color: string) => {
    setHighlightColor(color);
    setOpenPicker(null);
    applyStyleText({ 'background-color': color === 'transparent' ? '' : color });
  };

  const applyParagraphFormat = (partial: Partial<ParagraphFormat>) => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const seen = new Set<string>();
      selection.getNodes().forEach(node => {
        const el = node.getTopLevelElementOrThrow();
        if (!$isElementNode(el)) return;
        const key = el.getKey();
        if (seen.has(key)) return;
        seen.add(key);
        $setBlockStyle(el, buildParagraphStyle(partial, $getBlockStyle(el)));
      });
    });
    setParagraphFmt(prev => ({ ...prev, ...partial }));
  };

  const applyLineSpacing = (value: string) => {
    setLineHeight(value);
    setOpenPicker(null);
    // Line spacing belongs to the paragraph, as in Word.
    applyParagraphFormat({ lineHeight: parseFloat(value) || 0 });
  };

  const clearFormatting = () => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      // Reset block to paragraph
      $setBlocksType(selection, () => $createParagraphNode());
      // Clear inline styles on text nodes
      selection.getNodes().forEach(node => {
        if ('setFormat' in node && typeof (node as any).setFormat === 'function') {
          (node as any).setFormat(0);
        }
        if ($isElementNode(node)) $setBlockStyle(node, '');
        else if ('setStyle' in node && typeof (node as any).setStyle === 'function') {
          (node as any).setStyle('');
        }
      });
    });
  };

  const formatBlock = (tag: HeadingTagType | 'paragraph' | 'quote' | 'bullet' | 'number' | 'check') => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      if (tag === 'paragraph') {
        $setBlocksType(selection, () => $createParagraphNode());
      } else if (tag === 'quote') {
        $setBlocksType(selection, () => $createQuoteNode());
      } else if (tag === 'bullet') {
        editor.dispatchCommand(blockType === 'bullet' ? REMOVE_LIST_COMMAND : INSERT_UNORDERED_LIST_COMMAND, undefined);
      } else if (tag === 'number') {
        editor.dispatchCommand(blockType === 'number' ? REMOVE_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND, undefined);
      } else if (tag === 'check') {
        editor.dispatchCommand(blockType === 'check' ? REMOVE_LIST_COMMAND : INSERT_CHECK_LIST_COMMAND, undefined);
      } else {
        $setBlocksType(selection, () => $createHeadingNode(tag));
      }
    });
  };

  // Through the editor's paste handling, so track changes and pictures still apply.
  const pasteWith = (mode: PasteMode) => {
    setOpenPicker(null);
    void pasteFromClipboard(editor, mode).then((ok) => {
      if (!ok) showEditorNotice(`The browser didn’t allow reading the clipboard. Use ${mode === 'text' ? 'Ctrl+Shift+V (⌘⇧V)' : 'Ctrl+V (⌘V)'} instead.`);
    });
  };

  const handleClipboard = (action: 'cut' | 'copy' | 'paste') => {
    if (action === 'paste') {
      pasteWith('keep');
    } else {
      document.execCommand(action);
    }
  };

  const handleCustomFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fontInputRef.current) fontInputRef.current.value = '';
    if (!file) return;
    loadFontFile(file).then((value) => {
      setFontFamily(value);
      applyStyleText({ 'font-family': value });
    }, () => showEditorNotice('That font file couldn’t be read. Use a .ttf, .otf, .woff or .woff2 file.'));
  };

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className={styles.ribbonToolbar}>

      {/* ── Clipboard ─────────────────────────────────────────────────── */}
      <div className={styles.compactRibbonGroup}>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }} ref={openPicker === 'paste' ? pickerRef : undefined}>
          <button type="button" className={styles.largeToolBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => handleClipboard('paste')} title="Paste (Ctrl+V)"
            style={{ background: 'none', border: 'none', color: 'inherit' }}>
            <ClipboardPaste size={20} />
            <span style={{ fontSize: '10px' }}>Paste</span>
          </button>
          <button type="button" aria-label="Paste options" aria-haspopup="menu" aria-expanded={openPicker === 'paste'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenPicker(p => p === 'paste' ? null : 'paste')}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, lineHeight: 0 }}>
            <ChevronDown size={11} />
          </button>
          {openPicker === 'paste' && (
            <div role="menu" aria-label="Paste options" style={{
              position: 'absolute', top: '100%', left: 0, zIndex: 200, minWidth: 220, padding: 4,
              background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
              boxShadow: '0 4px 16px rgba(0,0,0,0.2)', color: 'var(--text-primary)',
            }}>
              {([
                { mode: 'keep', label: 'Keep Source Formatting', hint: 'Ctrl+V' },
                { mode: 'merge', label: 'Merge Formatting', hint: '' },
                { mode: 'text', label: 'Keep Text Only', hint: 'Ctrl+Shift+V' },
              ] as const).map((o) => (
                <button key={o.mode} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={() => pasteWith(o.mode)}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 12, width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                  <span>{o.label}</span><span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{o.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={styles.ribbonColumn}>
          <button type="button" className={styles.toolbarBtn} onClick={() => handleClipboard('cut')}   title="Cut">  <Scissors size={14} /></button>
          <button type="button" className={styles.toolbarBtn} onClick={() => handleClipboard('copy')}  title="Copy"> <Copy     size={14} /></button>
          <button type="button" className={styles.toolbarBtn}
            title="Format Painter: copy formatting, then select text to apply it. Double-click to apply it several times; Esc stops."
            aria-label="Format Painter" aria-pressed={painter.active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { if (e.detail <= 1) editor.dispatchCommand(FORMAT_PAINTER_COMMAND, { sticky: false }); }}
            onDoubleClick={() => editor.dispatchCommand(FORMAT_PAINTER_COMMAND, { sticky: true })}
            style={painter.active ? { background: 'var(--brand-primary)', color: '#fff' } : undefined}>
            <Paintbrush size={14} />
          </button>
        </div>
      </div>

      {/* ── Font ──────────────────────────────────────────────────────── */}
      <div className={styles.compactRibbonGroup}>
        <div className={styles.ribbonColumn}>
          <div className={styles.compactRibbonRow}>
            {/* Font family */}
            <FontPicker
              value={fontFamily}
              onChange={(value) => { setFontFamily(value); applyStyleText({ 'font-family': value }); }}
              onUpload={() => fontInputRef.current?.click()}
            />
            <input ref={fontInputRef} type="file" accept=".ttf,.otf,.woff,.woff2"
              style={{ display: 'none' }} onChange={handleCustomFontUpload} />

            {/* Font size */}
            <select
              className={styles.toolbarSelect}
              style={{ width: 64 }}
              value={fontSize}
              aria-label="Font size (points)"
              title="Font size (points)"
              onChange={e => { setFontSize(e.target.value); applyStyleText({ 'font-size': `${e.target.value}pt` }); }}
            >
              {!fontSize && <option value="">–</option>}
              {fontSize && !FONT_SIZES.includes(fontSize) && <option value={fontSize}>{fontSize}</option>}
              {FONT_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>

            {/* Increment / decrement */}
            <button type="button" className={styles.toolbarBtn} title="Increase font size (Ctrl+])"
              onClick={() => {
                const next = stepFontSize(fontSize, 1);
                setFontSize(next); applyStyleText({ 'font-size': `${next}pt` });
              }}>
              <span style={{ fontSize: 12, display: 'flex', alignItems: 'center' }}>A<ChevronUp size={9} /></span>
            </button>
            <button type="button" className={styles.toolbarBtn} title="Decrease font size (Ctrl+[)"
              onClick={() => {
                const next = stepFontSize(fontSize, -1);
                setFontSize(next); applyStyleText({ 'font-size': `${next}pt` });
              }}>
              <span style={{ fontSize: 12, display: 'flex', alignItems: 'center' }}>A<ChevronDown size={9} /></span>
            </button>
            <div style={{ position: 'relative' }} ref={openPicker === 'case' ? pickerRef : undefined}>
              <button type="button" className={styles.toolbarBtn} title="Change Case (Shift+F3)" aria-label="Change Case"
                aria-haspopup="menu" aria-expanded={openPicker === 'case'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setOpenPicker(p => p === 'case' ? null : 'case')}>
                <span style={{ fontSize: 12, display: 'flex', alignItems: 'center' }}>Aa<ChevronDown size={9} /></span>
              </button>
              {openPicker === 'case' && (
                <div role="menu" aria-label="Change Case" style={{
                  position: 'absolute', top: '100%', left: 0, zIndex: 200, minWidth: 190, padding: 4,
                  background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.2)', color: 'var(--text-primary)',
                }}>
                  {CASE_MODES.map(({ mode, label }) => (
                    <button key={mode} type="button" role="menuitem"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setOpenPicker(null); editor.dispatchCommand(CHANGE_CASE_COMMAND, mode); }}
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className={styles.toolbarBtn} title="Font: effects and character spacing (Ctrl+D)" aria-label="Font settings"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.dispatchCommand(OPEN_FONT_DIALOG_COMMAND, undefined)}>
              <SlidersHorizontal size={13} />
            </button>
          </div>

          {/* ── Inline format row ──────────────────────────────────── */}
          <div className={styles.compactRibbonRow}>
            <button type="button" title="Bold (Ctrl+B)"
              className={`${styles.toolbarBtn} ${isBold          ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}>          <Bold          size={14} /></button>
            <button type="button" title="Italic (Ctrl+I)"
              className={`${styles.toolbarBtn} ${isItalic        ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}>        <Italic        size={14} /></button>
            <button type="button" title="Underline (Ctrl+U)"
              className={`${styles.toolbarBtn} ${isUnderline     ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')}>     <Underline     size={14} /></button>
            <button type="button" title="Strikethrough"
              className={`${styles.toolbarBtn} ${isStrikethrough ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')}> <Strikethrough size={14} /></button>
            <button type="button" title="Subscript"
              className={`${styles.toolbarBtn} ${isSubscript     ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'subscript')}>     <Subscript     size={14} /></button>
            <button type="button" title="Superscript"
              className={`${styles.toolbarBtn} ${isSuperscript   ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'superscript')}>   <Superscript   size={14} /></button>

            {/* ── Text colour ──────────────────────────────────────── */}
            <div style={{ position: 'relative' }} ref={openPicker === 'text' ? pickerRef : undefined}>
              <button
                type="button"
                title="Text colour"
                className={styles.toolbarBtn}
                onClick={() => setOpenPicker(p => p === 'text' ? null : 'text')}
                style={{ flexDirection: 'column', alignItems: 'center', gap: 1, padding: '2px 4px' }}
              >
                <Baseline size={13} />
                <span style={{ width: 14, height: 3, borderRadius: 1, background: textColor || '#000' }} />
              </button>
              {openPicker === 'text' && (
                <ColorPickerPopover colors={TEXT_COLORS} value={textColor} onSelect={applyTextColor} />
              )}
            </div>

            {/* ── Highlight colour ─────────────────────────────────── */}
            <div style={{ position: 'relative' }} ref={openPicker === 'highlight' ? pickerRef : undefined}>
              <button
                type="button"
                title="Highlight colour"
                className={styles.toolbarBtn}
                onClick={() => setOpenPicker(p => p === 'highlight' ? null : 'highlight')}
                style={{ flexDirection: 'column', alignItems: 'center', gap: 1, padding: '2px 4px' }}
              >
                <Highlighter size={13} />
                <span style={{
                  width: 14, height: 3, borderRadius: 1,
                  background: highlightColor || 'transparent',
                  border: highlightColor ? 'none' : '1px solid var(--border-color)',
                }} />
              </button>
              {openPicker === 'highlight' && (
                <ColorPickerPopover colors={HIGHLIGHT_COLORS} value={highlightColor}
                  onSelect={applyHighlight} showRemove />
              )}
            </div>

            {/* Clear formatting */}
            <button type="button" title="Clear formatting"
              className={styles.toolbarBtn} onClick={clearFormatting}>
              <RemoveFormatting size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Paragraph ─────────────────────────────────────────────────── */}
      <div className={styles.compactRibbonGroup}>
        <div className={styles.ribbonColumn}>
          <div className={styles.compactRibbonRow}>
            <button type="button" title="Bullet list"
              className={`${styles.toolbarBtn} ${blockType === 'bullet' ? styles.toolbarBtnActive : ''}`}
              onClick={() => formatBlock('bullet')}><List size={14} /></button>
            <ListLibraryMenu editor={editor} kind="bullet" />
            <button type="button" title="Numbered list"
              className={`${styles.toolbarBtn} ${blockType === 'number' ? styles.toolbarBtnActive : ''}`}
              onClick={() => formatBlock('number')}><ListOrdered size={14} /></button>
            <ListLibraryMenu editor={editor} kind="number" />
            <button type="button" title="Checklist"
              className={`${styles.toolbarBtn} ${blockType === 'check' ? styles.toolbarBtnActive : ''}`}
              onClick={() => formatBlock('check')}><ListChecks size={14} /></button>
            <button type="button" title="Decrease indent"
              className={styles.toolbarBtn}
              onClick={() => editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined)}><IndentDecrease size={14} /></button>
            <button type="button" title="Increase indent"
              className={styles.toolbarBtn}
              onClick={() => editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined)}><IndentIncrease size={14} /></button>
          </div>

          <div className={styles.compactRibbonRow}>
            <button type="button" title="Align left"
              className={`${styles.toolbarBtn} ${activeAlignment === 'left'    || activeAlignment === '' ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'left')}>    <AlignLeft    size={14} /></button>
            <button type="button" title="Centre"
              className={`${styles.toolbarBtn} ${activeAlignment === 'center'  ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'center')}>  <AlignCenter  size={14} /></button>
            <button type="button" title="Align right"
              className={`${styles.toolbarBtn} ${activeAlignment === 'right'   ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'right')}>   <AlignRight   size={14} /></button>
            <button type="button" title="Justify"
              className={`${styles.toolbarBtn} ${activeAlignment === 'justify' ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'justify')}> <AlignJustify size={14} /></button>

            {/* ── Line spacing dropdown ─────────────────────────── */}
            <div style={{ position: 'relative' }} ref={openPicker === 'spacing' ? pickerRef : undefined}>
              <button
                type="button"
                title={`Line spacing: ${lineHeight}`}
                className={styles.toolbarBtn}
                onClick={() => setOpenPicker(p => p === 'spacing' ? null : 'spacing')}
                style={{ gap: 1 }}
              >
                <span style={{ fontSize: 11, fontWeight: 500 }}>{lineHeight}×</span>
              </button>
              {openPicker === 'spacing' && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, zIndex: 200,
                  background: 'var(--bg-surface, #1e1e2e)',
                  border: '1px solid var(--border-color, #333)',
                  borderRadius: 6, overflow: 'hidden',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                  minWidth: 80,
                }}>
                  {LINE_SPACINGS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => applyLineSpacing(opt.value)}
                      style={{
                        display: 'block', width: '100%', textAlign: 'left',
                        padding: '6px 12px', border: 'none', cursor: 'pointer',
                        fontSize: 13,
                        background: lineHeight === opt.value
                          ? 'var(--brand-primary, #6c63ff)'
                          : 'transparent',
                        color: lineHeight === opt.value
                          ? '#fff'
                          : 'var(--text-primary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ── Paragraph format ¶ button ─────────────────── */}
            <div style={{ position: 'relative' }} ref={openPicker === 'paragraph' ? pickerRef : undefined}>
              <button
                type="button"
                title="Paragraph formatting"
                className={styles.toolbarBtn}
                onClick={() => setOpenPicker(p => p === 'paragraph' ? null : 'paragraph')}
                style={{ gap: 1 }}
              >
                <PilcrowSquare size={14} />
              </button>
              {openPicker === 'paragraph' && (
                <ParagraphFormatPopover
                  value={paragraphFmt}
                  onChange={(partial) => {
                    applyParagraphFormat(partial);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Styles gallery ────────────────────────────────────────────── */}
      <div className={styles.compactRibbonGroup}>
        <div className={styles.styleGallery} role="listbox" aria-label="Styles">
          {styleSheet.styles.filter((st) => GALLERY_STYLES.has(st.id) || !st.builtIn).map((st) => {
            const look = previewLook(resolveStyle(styleSheet, st.id));
            const previewStyle = cssToReact(stylePropsToCss({
              font: look.font, bold: look.bold, italic: look.italic, underline: look.underline, color: look.color,
              allCaps: look.allCaps, smallCaps: look.smallCaps,
              // Sizes scaled down to fit the gallery.
              sizePt: look.sizePt ? Math.min(14, Math.max(8, 7 + look.sizePt / 4)) : 9,
            }));
            return (
              <div
                key={st.id}
                role="option"
                aria-label={st.name}
                aria-selected={currentStyleId === st.id}
                className={`${styles.styleGalleryItem} ${currentStyleId === st.id ? styles.styleGalleryItemActive : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.dispatchCommand(APPLY_STYLE_COMMAND, st.id)}
                onContextMenu={(e) => { e.preventDefault(); onOpenStyles?.(); }}
                title={`${st.name} (right-click to change styles)`}
              >
                <span className={styles.styleGalleryPreview} style={previewStyle}>{st.id === 'Normal' || st.id === 'NoSpacing' ? 'AaBbCc' : 'AaBb'}</span>
                <span className={styles.styleGalleryName}>{st.name}</span>
              </div>
            );
          })}
        </div>
        <button type="button" className={styles.largeToolBtn} onClick={onOpenStyles} title="Open styles panel">
          <Brush size={20} style={{ color: 'var(--brand-primary)' }} />
          <span style={{ fontSize: '9px' }}>Styles</span>
        </button>
      </div>

      {/* ── Editing: Find, Replace, Go To ─────────────────────────────── */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Editing">
        {([
          { mode: 'find', label: 'Find', title: 'Find (Ctrl+F)', icon: <Search size={18} /> },
          { mode: 'replace', label: 'Replace', title: 'Replace (Ctrl+H)', icon: <Replace size={18} /> },
          { mode: 'goto', label: 'Go To', title: 'Go To (Ctrl+G)', icon: <CornerDownRight size={18} /> },
        ] as const).map((b) => (
          <button key={b.mode} type="button" className={styles.largeToolBtn} title={b.title} aria-label={b.title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.dispatchCommand(OPEN_FIND_COMMAND, b.mode)}
            style={{ background: 'none', border: 'none', color: 'inherit' }}>
            {b.icon}
            <span style={{ fontSize: '9px' }}>{b.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
