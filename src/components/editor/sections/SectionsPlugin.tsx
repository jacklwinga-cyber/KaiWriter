/**
 * Section breaks: Layout ▸ Breaks ▸ Next Page / Continuous insert them; the
 * Section Settings dialog sets what the section after a break changes
 * (orientation, columns, header, footer, page numbers). Anything left as
 * "Same as previous" carries on from the section before, as in Word.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, $getSelection, $isRangeSelection, type LexicalNode } from 'lexical';
import { Shell } from '../dialogShell';
import { $isSectionBreakNode, SectionBreakNode } from '../nodes/SectionBreakNode';
import { normalizeSectionSettings, type SectionSettings, type SectionStart } from '../../../lib/sections';
import { OPEN_SECTION_SETTINGS_EVENT } from './sectionEvents';
import { PAGE_NUMBER_FORMATS } from '../../../lib/headerFooter';

/** The section break that starts the cursor's section, if it isn't the first. */
function $breakBeforeCursor(): SectionBreakNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  let node: LexicalNode | null = selection.anchor.getNode().getTopLevelElement() ?? selection.anchor.getNode();
  if ($isSectionBreakNode(node)) return node;
  while (node) {
    node = node.getPreviousSibling();
    if ($isSectionBreakNode(node)) return node;
  }
  return null;
}

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 };
const input: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'inherit', font: 'inherit' };

function SectionDialog({ nodeKey, start: start0, settings: s0, onClose }: { nodeKey: string | null; start: SectionStart; settings: SectionSettings; onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [start, setStart] = useState<SectionStart>(start0);
  const [orientation, setOrientation] = useState(s0.orientation ?? '');
  const [columns, setColumns] = useState(s0.columns ? String(s0.columns) : '');
  const [ownHeader, setOwnHeader] = useState(s0.headerText !== undefined);
  const [header, setHeader] = useState(s0.headerText ?? '');
  const [ownFooter, setOwnFooter] = useState(s0.footerText !== undefined);
  const [footer, setFooter] = useState(s0.footerText ?? '');
  const [numbers, setNumbers] = useState(s0.showPageNumbers === undefined ? '' : s0.showPageNumbers ? 'show' : 'hide');
  const [restart, setRestart] = useState(s0.pageNumberStart !== undefined ? String(s0.pageNumberStart) : '');
  const [format, setFormat] = useState<string>(s0.pageNumberFormat ?? '');
  const [firstPage, setFirstPage] = useState(s0.differentFirstPage === undefined ? '' : s0.differentFirstPage ? 'yes' : 'no');

  if (!nodeKey) {
    return (
      <Shell title="Section Settings" onClose={onClose} width={420}>
        <p style={{ margin: 0 }}>The cursor is in the first section. Its settings are the document's own: use Layout ▸ Orientation, Margins and Columns, and the header and footer options.</p>
        <p style={{ margin: 0 }}>To give part of the document its own settings, put the cursor where it should start and choose Layout ▸ Breaks ▸ Next Page or Continuous.</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="kw-button" onClick={onClose}>OK</button></div>
      </Shell>
    );
  }

  const save = () => {
    const settings = normalizeSectionSettings({
      ...(s0.firstHeaderText !== undefined ? { firstHeaderText: s0.firstHeaderText } : {}),
      ...(s0.firstFooterText !== undefined ? { firstFooterText: s0.firstFooterText } : {}),
      ...(format ? { pageNumberFormat: format } : {}),
      ...(firstPage ? { differentFirstPage: firstPage === 'yes' } : {}),
      ...(orientation ? { orientation } : {}),
      ...(columns ? { columns: Number(columns) } : {}),
      ...(ownHeader ? { headerText: header } : {}),
      ...(ownFooter ? { footerText: footer } : {}),
      ...(numbers ? { showPageNumbers: numbers === 'show' } : {}),
      ...(restart.trim() !== '' ? { pageNumberStart: Number(restart) } : {}),
    });
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isSectionBreakNode(node)) node.setSection(start, settings);
    });
    onClose();
  };

  return (
    <Shell title="Section Settings" onClose={onClose} width={440}>
      <p style={{ margin: 0, color: 'var(--text-secondary)' }}>For the section the cursor is in. "Same as previous" carries on from the section before.</p>
      <label style={field}>Section starts
        <select style={input} value={start} onChange={(e) => setStart(e.target.value as SectionStart)}>
          <option value="nextPage">On the next page</option>
          <option value="continuous">On the same page (continuous)</option>
        </select>
      </label>
      <div style={{ display: 'flex', gap: 12 }}>
        <label style={{ ...field, flex: 1 }}>Orientation
          <select style={input} value={orientation} onChange={(e) => setOrientation(e.target.value as '' | 'Portrait' | 'Landscape')}>
            <option value="">Same as previous</option><option value="Portrait">Portrait</option><option value="Landscape">Landscape</option>
          </select>
        </label>
        <label style={{ ...field, flex: 1 }}>Columns
          <select style={input} value={columns} onChange={(e) => setColumns(e.target.value)}>
            <option value="">Same as previous</option><option value="1">One</option><option value="2">Two</option><option value="3">Three</option>
          </select>
        </label>
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={!ownHeader} onChange={(e) => setOwnHeader(!e.target.checked)} /> Header same as previous</label>
      {ownHeader && <label style={field}>Header text<input style={input} value={header} onChange={(e) => setHeader(e.target.value)} placeholder="Leave empty for no header" /></label>}
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={!ownFooter} onChange={(e) => setOwnFooter(!e.target.checked)} /> Footer same as previous</label>
      {ownFooter && <label style={field}>Footer text<input style={input} value={footer} onChange={(e) => setFooter(e.target.value)} placeholder="Use {page} and {pages} for page numbers" /></label>}
      <div style={{ display: 'flex', gap: 12 }}>
        <label style={{ ...field, flex: 1 }}>Page numbers
          <select style={input} value={numbers} onChange={(e) => setNumbers(e.target.value)}>
            <option value="">Same as previous</option><option value="show">Show</option><option value="hide">Hide</option>
          </select>
        </label>
        <label style={{ ...field, flex: 1 }}>Start numbering at
          <input style={input} type="number" min="0" max="9999" value={restart} onChange={(e) => setRestart(e.target.value)} placeholder="Continue" />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        <label style={{ ...field, flex: 1 }}>Number format
          <select style={input} value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="">Same as previous</option>
            {PAGE_NUMBER_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
        <label style={{ ...field, flex: 1 }}>First page of the section
          <select style={input} value={firstPage} onChange={(e) => setFirstPage(e.target.value)}>
            <option value="">Same as previous</option><option value="no">Same header and footer</option><option value="yes">No header or footer</option>
          </select>
        </label>
      </div>
      <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)' }}>Orientation and columns apply in Word export. On screen, pages keep the document's size.</p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="kw-button" onClick={onClose}>Cancel</button>
        <button type="button" className="kw-button kw-button-primary" onClick={save}>OK</button>
      </div>
    </Shell>
  );
}

export function SectionsPlugin() {
  const [editor] = useLexicalComposerContext();
  const [open, setOpen] = useState<{ key: string | null; start: SectionStart; settings: SectionSettings } | null>(null);
  useEffect(() => {
    const show = () => {
      const found = editor.getEditorState().read(() => {
        const br = $breakBeforeCursor();
        return br ? { key: br.getKey(), start: br.getStart(), settings: br.getSettings() } : { key: null, start: 'nextPage' as SectionStart, settings: {} };
      });
      setOpen(found);
    };
    window.addEventListener(OPEN_SECTION_SETTINGS_EVENT, show);
    return () => window.removeEventListener(OPEN_SECTION_SETTINGS_EVENT, show);
  }, [editor]);
  if (!open) return null;
  return <SectionDialog nodeKey={open.key} start={open.start} settings={open.settings} onClose={() => { setOpen(null); editor.focus(); }} />;
}
