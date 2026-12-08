// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { $createParagraphNode, $createTextNode, $getRoot, $getState, createEditor, type LexicalEditor } from 'lexical';
import { $isHeadingNode } from '@lexical/rich-text';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import {
  $applyStyle,
  $formattingAtSelection,
  $getSavedStyles,
  $setSavedStyles,
  $styleIdOf,
  blockStyleState,
} from '../../components/editor/styles/styleState';
import {
  buildStyleSheet,
  darkModeColor,
  deleteStyle,
  docxStyles,
  parseSavedStyles,
  resolveStyle,
  saveStyle,
  setTheme,
  styleSheetCss,
  type StyleDef,
} from '../documentStyles';
import { lexicalToDocxBlob } from '../exportDocx';
import { readDocxStyles } from '../docxStyleImport';
import { importDocumentFile } from '../importDocument';
import { File as NodeFile } from 'node:buffer';
import { vi } from 'vitest';

// jsdom has no Worker: run the Word converter's steps in place.
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });

const note: StyleDef = {
  id: 'Note', name: 'Note', block: 'p', basedOn: 'Normal', next: 'Normal', props: { italic: true, color: '#336699' }, builtIn: false,
};

describe('Style model', () => {
  it('starts from the built-ins and keeps only changes', () => {
    const sheet = buildStyleSheet(null);
    expect(sheet.styles.map((s) => s.id)).toContain('IntenseQuote');
    expect(resolveStyle(sheet, 'Heading1')).toEqual({ sizePt: 24, bold: true });
    const saved = saveStyle(null, { ...sheet.byId.get('Heading1')!, props: { sizePt: 24, bold: true } });
    expect(saved.styles).toEqual({}); // unchanged → nothing saved
  });

  it('inherits through "based on", with its own settings on top', () => {
    let saved = saveStyle(null, { ...buildStyleSheet(null).byId.get('Normal')!, props: { font: 'Georgia', sizePt: 11 } });
    saved = saveStyle(saved, note);
    const sheet = buildStyleSheet(saved);
    expect(resolveStyle(sheet, 'Note')).toEqual({ font: 'Georgia', sizePt: 11, italic: true, color: '#336699' });
    // Headings set their own size; the font comes from Normal, as in Word.
    expect(resolveStyle(sheet, 'Heading2')).toMatchObject({ font: 'Georgia', sizePt: 18, bold: true });
  });

  it('survives damaged or unknown saved data', () => {
    const parsed = parseSavedStyles({ styles: { Normal: { props: { sizePt: 'x', color: 'red', bold: true } }, 'bad id': {}, Nameless: { props: {} } }, theme: 'nope' });
    expect(parsed).toEqual({ version: 1, styles: { Normal: { props: { bold: true } } } });
    expect(parseSavedStyles('junk')).toBeNull();
    // A loop in "based on" doesn't hang.
    const sheet = buildStyleSheet({ version: 1, styles: { A: { name: 'A', block: 'p', basedOn: 'B', props: { bold: true } }, B: { name: 'B', block: 'p', basedOn: 'A', props: {} } } });
    expect(resolveStyle(sheet, 'A')).toEqual({ bold: true });
  });

  it('applies a theme to headings and body text', () => {
    const sheet = buildStyleSheet(setTheme(null, 'office'));
    expect(resolveStyle(sheet, 'Normal').font).toBe('Calibri');
    expect(resolveStyle(sheet, 'Heading1')).toMatchObject({ font: 'Calibri Light', color: '#0F4761' });
  });

  it('deletes custom styles, writes scoped CSS, lightens dark colours only when asked', () => {
    const saved = saveStyle(null, note);
    expect(deleteStyle(saved, 'Note').styles).toEqual({});
    const css = styleSheetCss(buildStyleSheet(saved), '[data-kw-doc="x"]');
    expect(css).toContain('[data-kw-doc="x"] [data-kw-style="Note"] { font-style: italic; color: #336699 }');
    // The page is paper-white: colours stay as they are…
    expect(css).not.toContain('.dark-theme');
    // …unless a dark page asks for lighter ones.
    expect(styleSheetCss(buildStyleSheet(saved), '[data-kw-doc="x"]', '.dark-theme')).toContain('.dark-theme [data-kw-doc="x"] [data-kw-style="Note"] { color: #');
    expect(darkModeColor('#ffffff')).toBeNull();
    expect(darkModeColor('#000000')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

function makeEditor(): LexicalEditor {
  return createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
}

describe('Styles in the editor', () => {
  it('applies a style, changing the block type it needs', () => {
    const editor = makeEditor();
    editor.update(() => {
      const t = $createTextNode('Hello');
      $getRoot().append($createParagraphNode().append(t));
      t.select(1, 1);
      expect($applyStyle('Title')).toBe(true);
    }, { discrete: true });
    expect(editor.read(() => $styleIdOf($getRoot().getFirstChildOrThrow()))).toBe('Title');
    editor.update(() => { $getRoot().getAllTextNodes()[0].select(1, 1); $applyStyle('Heading2'); }, { discrete: true });
    editor.read(() => {
      const block = $getRoot().getFirstChildOrThrow();
      expect($isHeadingNode(block) && block.getTag()).toBe('h2');
      expect($getState(block, blockStyleState)).toBeNull(); // the default style for an h2
      expect($styleIdOf(block)).toBe('Heading2');
    });
  });

  it('keeps styles and style definitions in the saved document', () => {
    const editor = makeEditor();
    editor.update(() => {
      const t = $createTextNode('Remember');
      $getRoot().append($createParagraphNode().append(t));
      $setSavedStyles(saveStyle($getSavedStyles(), note));
      t.select(0, 0);
      $applyStyle('Note');
    }, { discrete: true });
    const json = JSON.stringify(editor.getEditorState().toJSON());
    const again = makeEditor();
    again.setEditorState(again.parseEditorState(json));
    again.read(() => {
      expect($styleIdOf($getRoot().getFirstChildOrThrow())).toBe('Note');
      expect($getSavedStyles()?.styles.Note?.props).toEqual({ italic: true, color: '#336699' });
    });
  });

  it('reads the selection’s formatting for "Update to match selection"', () => {
    const editor = makeEditor();
    editor.update(() => {
      const t = $createTextNode('Big').toggleFormat('bold').setStyle('font-family: Arial; font-size: 20pt');
      $getRoot().append($createParagraphNode().append(t));
      t.select(1, 1);
      expect($formattingAtSelection({})).toEqual({ font: 'Arial', sizePt: 20, bold: true });
    }, { discrete: true });
  });
});

const styledDoc = {
  root: {
    type: 'root',
    $: { kwStyles: saveStyle(null, note) },
    children: [
      { type: 'paragraph', $: { kwStyle: 'Title' }, children: [{ type: 'text', text: 'Annual report', format: 0 }] },
      { type: 'paragraph', $: { kwStyle: 'Note' }, children: [{ type: 'text', text: 'A note', format: 0 }] },
      { type: 'heading', tag: 'h1', children: [{ type: 'text', text: 'Plain heading', format: 0 }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'Body', format: 0 }] },
    ],
  },
};


describe('Styles in Word and PDF', () => {
  it('writes custom and missing built-in styles; leaves unchanged headings to Word', () => {
    const { default: defaults, paragraphStyles } = docxStyles(saveStyle(null, note));
    expect(defaults).toEqual({});
    const ids = (paragraphStyles as { id: string }[]).map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['Note', 'Subtitle', 'Quote', 'IntenseQuote', 'Caption', 'NoSpacing']));
    expect(ids).not.toContain('Heading1');
    expect(paragraphStyles.find((s) => (s as { id: string }).id === 'Note')).toMatchObject({ basedOn: 'Normal', next: 'Normal', run: { italics: true, color: '336699' } });
    // A changed heading overrides Word's.
    const changed = docxStyles(saveStyle(null, { ...buildStyleSheet(null).byId.get('Heading1')!, props: { sizePt: 30, bold: true, color: '#c00000' } }));
    expect(changed.default).toMatchObject({ heading1: { run: { size: 60, bold: true, color: 'C00000' } } });
  });

  it('exports paragraphs with their styles', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(styledDoc, 'D'));
    const document = await zip.file('word/document.xml')!.async('string');
    const styles = await zip.file('word/styles.xml')!.async('string');
    expect(document).toContain('<w:pStyle w:val="Title"/>');
    expect(document).toContain('<w:pStyle w:val="Note"/>');
    expect(document).toContain('<w:pStyle w:val="Heading1"/>');
    expect(styles).toContain('w:styleId="Note"');
    expect(styles).toContain('<w:name w:val="Note"/>');
  });

  it('reads Word styles: built-ins by name, custom styles with formatting', () => {
    const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const xml = `<w:styles ${w}>
      <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style>
      <w:style w:type="paragraph" w:customStyle="1" w:styleId="Callout"><w:name w:val="Call out"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
        <w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="240"/></w:pPr>
        <w:rPr><w:rFonts w:ascii="Georgia"/><w:b/><w:sz w:val="28"/><w:color w:val="1F3864"/></w:rPr></w:style>
      <w:style w:type="paragraph" w:customStyle="1" w:styleId="BigHead"><w:name w:val="Big Head"/><w:basedOn w:val="Heading1"/></w:style>
    </w:styles>`;
    const { styleMap, saved } = readDocxStyles(xml);
    expect(styleMap).toContain("p[style-name='Title'] => p.kwstyle-Title:fresh");
    expect(styleMap).toContain("p[style-name='Big Head'] => h1.kwstyle-BigHead:fresh");
    expect(saved?.styles.Callout).toEqual({
      name: 'Call out', block: 'p', basedOn: 'Normal', next: 'Normal',
      props: { align: 'center', spaceBeforePt: 6, spaceAfterPt: 12, font: 'Georgia', bold: true, sizePt: 14, color: '#1f3864' },
    });
  });

  it('round-trips styles through a Word file', async () => {
    const bytes = await readBlob(await lexicalToDocxBlob(styledDoc, 'D'));
    const result = await importDocumentFile(new NodeFile([new Uint8Array(bytes)], 'styles.docx') as unknown as File);
    const root = JSON.parse(result.content).root as { $?: { kwStyles?: { styles: Record<string, unknown> } }; children: Array<{ type: string; $?: { kwStyle?: string }; children?: Array<{ text?: string }> }> };
    const byText = (t: string) => root.children.find((c) => c.children?.some((x) => x.text === t));
    expect(byText('Annual report')).toMatchObject({ type: 'paragraph', $: { kwStyle: 'Title' } });
    expect(byText('A note')).toMatchObject({ type: 'paragraph', $: { kwStyle: 'Note' } });
    expect(byText('Plain heading')?.type).toBe('heading');
    expect(root.$?.kwStyles?.styles.Note).toMatchObject({ name: 'Note', props: { italic: true, color: '#336699' } });
  });
});

describe('Styles keep this editor’s own look', () => {
  it('adds no page CSS until a document changes a style, then only the change', () => {
    expect(styleSheetCss(buildStyleSheet(null), '#doc')).not.toMatch(/style="(Normal|Heading1|Quote)"/);
    const changed = saveStyle(null, { ...buildStyleSheet(null).byId.get('Heading1')!, props: { sizePt: 24, bold: true, color: '#c00000' } });
    const css = styleSheetCss(buildStyleSheet(changed), '#doc');
    expect(css).toContain('[data-kw-style="Heading1"] { color: #c00000 }');
    expect(css).not.toMatch(/Heading1"\] \{[^}]*font-size/);
    // Styles the editor has no look for (Title, Caption …) are always drawn.
    expect(css).toContain('[data-kw-style="Title"]');
  });

  it('lets a styled paragraph take its spacing from the style in Word', async () => {
    const saved = saveStyle(null, { id: 'Note', name: 'Note', block: 'p', basedOn: 'Normal', next: null, props: { spaceAfterPt: 18, italic: true }, builtIn: false });
    const state = { root: { type: 'root', $: { kwStyles: saved }, children: [
      { type: 'paragraph', version: 1, format: '', indent: 0, direction: null, $: { kwStyle: 'Note' }, children: [{ type: 'text', text: 'Hi', format: 0, style: '', detail: 0, mode: 'normal', version: 1 }] },
    ] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(state, 'T'));
    const doc = (await zip.file('word/document.xml')?.async('string')) ?? '';
    const stylesXml = (await zip.file('word/styles.xml')?.async('string')) ?? '';
    expect(doc).toContain('<w:pStyle w:val="Note"/>');
    expect(doc).not.toMatch(/<w:pStyle w:val="Note"\/>[\s\S]*?<w:spacing w:after="0"/);
    expect(stylesXml).toMatch(/w:styleId="Note"[\s\S]*?<w:spacing w:after="360"/);
  });
});
