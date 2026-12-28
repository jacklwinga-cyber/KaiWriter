/** The Design tab, laid out as in Word: document themes, fonts, colours and spacing, then the page background. */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot } from 'lexical';
import { AlignVerticalSpaceAround, Check, Droplet, Palette, RotateCcw, Save, Square, Stamp, Type } from 'lucide-react';
import { Dropdown } from './RibbonDropdown';
import { FONT_CATALOG } from '../../../lib/fonts';
import { setParagraphFormat } from '../../../lib/paragraphStyleState';
import { normalizePageLayout, pageBorderOf, PAGE_BORDER_WIDTHS, type PageBorderStyle, type PageLayout } from '../../../lib/pageLayout';
import { showEditorNotice } from '../editorNotice';
import styles from '../../layout/MainLayout.module.css';
import './layoutRibbon.css';
import { writeScoped } from '../../../lib/scopedLocal';

const DESIGN_THEMES = [
  { name: 'Executive', font: 'Arial', color: '#164e63' },
  { name: 'Editorial', font: 'Georgia', color: '#704425' },
  { name: 'Classic', font: 'Times New Roman', color: '#233b6e' },
  { name: 'Modern', font: 'Verdana', color: '#14675d' },
];
const ACCENTS = ['#164e63', '#704425', '#233b6e', '#14675d', '#7a1f3d', '#5b3a8c', '#9a3412', '#1f2937', '#0f766e', '#b45309'];
const PAGE_COLORS = ['#ffffff', '#f2f2f2', '#fff2cc', '#fce4d6', '#fbe5f0', '#e2efda', '#ddebf7', '#e7e6f7', '#ededed', '#fffde7'];
const WATERMARKS = ['CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'SAMPLE', 'URGENT'];
const SPACING = [
  { value: 0, name: 'Compact', hint: 'No extra space between paragraphs' },
  { value: 10, name: 'Comfortable', hint: 'A little space after each paragraph' },
  { value: 20, name: 'Open', hint: 'Generous space after each paragraph' },
];
const DEFAULT_FONT = 'Arial';
const DEFAULT_ACCENT = '#164e63';
const DEFAULTS_KEY = 'kaiwriter-design-default';

const menuItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };
const hint: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--text-secondary)' };
const picked = (on: boolean): React.CSSProperties => ({ ...menuItem, background: on ? 'var(--bg-hover)' : 'transparent', fontWeight: on ? 600 : 400 });
const field: React.CSSProperties = { padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
const row: React.CSSProperties = { display: 'flex', flexDirection: 'row', fontSize: 13, gap: 8, alignItems: 'center', justifyContent: 'space-between' };
const swatch = (color: string, on: boolean): React.CSSProperties => ({ width: 26, height: 26, borderRadius: 4, cursor: 'pointer', background: color, border: on ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)', boxShadow: on ? '0 0 0 2px var(--accent-light)' : undefined });
const fontValue = (label: string) => FONT_CATALOG.find((f) => f.label === label)?.value ?? label;

export function DesignRibbon({ layout, onChange }: { layout: PageLayout; onChange: (next: PageLayout) => void }) {
  const [editor] = useLexicalComposerContext();
  const [editable, setEditable] = useState(editor.isEditable());
  const [watermarkText, setWatermarkText] = useState(layout.watermark ?? '');
  useEffect(() => editor.registerEditableListener(setEditable), [editor]);

  const font = layout.designFont ?? DEFAULT_FONT;
  const accent = layout.accentColor ?? DEFAULT_ACCENT;
  const border = pageBorderOf(layout);
  const change = (patch: Partial<PageLayout>) => { if (editor.isEditable()) onChange(normalizePageLayout({ ...layout, ...patch })); };

  /** Restyles the whole document: body text in the theme font, headings in the accent colour, and paragraph spacing. */
  const applyTheme = (nextFont: string, nextColor: string, space?: number, extra: Partial<PageLayout> = {}) => {
    change({ ...extra, designFont: nextFont, accentColor: nextColor });
    editor.update(() => {
      if (!editor.isEditable()) return;
      for (const n of $getRoot().getAllTextNodes()) {
        const heading = n.getParent()?.getType() === 'heading';
        n.setStyle(n.getStyle().replace(/(?:font-family|color)\s*:[^;]+;?/g, '') + `;font-family:${nextFont};color:${heading ? nextColor : '#172b42'};`);
      }
      if (space !== undefined) {
        for (const node of $getRoot().getChildren()) {
          if (['paragraph', 'heading', 'quote'].includes(node.getType())) setParagraphFormat(node as Parameters<typeof setParagraphFormat>[0], { spaceAfter: space });
        }
      }
    }, { discrete: true });
  };
  const setDefault = () => {
    try {
      if (!writeScoped(DEFAULTS_KEY, JSON.stringify({ designFont: layout.designFont, accentColor: layout.accentColor, pageColor: layout.pageColor, pageBorder: layout.pageBorder, pageBorderStyle: layout.pageBorderStyle, pageBorderWidth: layout.pageBorderWidth, pageBorderColor: layout.pageBorderColor }))) throw new Error('storage refused');
      showEditorNotice('Design saved as the default for new blank documents in this workspace.');
    } catch {
      showEditorNotice('Could not save the design default. Device storage may be full.');
    }
  };
  const reset = () => applyTheme(DEFAULT_FONT, DEFAULT_ACCENT, 10, { pageColor: undefined, pageBorder: false, pageBorderStyle: undefined, pageBorderWidth: undefined, pageBorderColor: undefined, watermark: undefined, watermarkLayout: undefined, watermarkColor: undefined });
  const setBorder = (patch: Partial<{ style: PageBorderStyle; width: number; color: string }>) => {
    const b = border ?? { style: 'single' as PageBorderStyle, width: 1.5, color: accent };
    change({ pageBorder: true, pageBorderStyle: patch.style ?? b.style, pageBorderWidth: patch.width ?? b.width, pageBorderColor: patch.color ?? b.color });
  };
  const setWatermark = (text: string) => change({ watermark: text.trim().slice(0, 80) || undefined });

  return (
    <fieldset disabled={!editable} className={`${styles.ribbonToolbar} kw-layout-ribbon`} style={{ border: 0, margin: 0 }}>
      <div className="kw-layout-section">
        <div className="kw-layout-caption"><Palette size={17} /> Document formatting</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 6 }}>
          <div role="group" aria-label="Themes" style={{ display: 'flex', gap: 6 }}>
            {DESIGN_THEMES.map((t) => {
              const on = font === t.font && accent === t.color;
              return (
                <button key={t.name} type="button" aria-pressed={on} title={`${t.name} theme: ${t.font} with ${t.color} headings`}
                  onClick={() => applyTheme(t.font, t.color)}
                  style={{ width: 74, height: 62, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: '#fff', color: '#172b42', border: on ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)', borderTop: `5px solid ${t.color}` }}>
                  <span aria-hidden="true" style={{ fontFamily: fontValue(t.font), fontSize: 18, lineHeight: 1, color: t.color }}>Aa</span>
                  <span style={{ fontSize: 11, fontWeight: 600 }}>{t.name}<span className="kw-sr-only"> theme</span></span>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
            <Dropdown small label="Fonts" icon={<Type size={14} aria-hidden />} title="One font for the whole document">
              {(close) => (
                <div role="menu" aria-label="Fonts" style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {FONT_CATALOG.map((f) => (
                    <button key={f.label} type="button" role="menuitemradio" aria-checked={font === f.label} style={picked(font === f.label)}
                      onClick={() => { applyTheme(f.label, accent); close(); }}>
                      <span style={{ fontFamily: f.value, fontSize: 15 }}>{f.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </Dropdown>
            <Dropdown small label="Colours" icon={<span aria-hidden style={{ width: 14, height: 14, borderRadius: 3, background: accent, display: 'inline-block' }} />} title="Heading colour for the whole document">
              {(close) => (
                <>
                  <div role="group" aria-label="Heading colours" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 26px)', gap: 6 }}>
                    {ACCENTS.map((c) => <button key={c} type="button" aria-label={`Heading colour ${c}`} title={c} aria-pressed={accent === c} style={swatch(c, accent === c)} onClick={() => { applyTheme(font, c); close(); }} />)}
                  </div>
                  <label style={row}>More colours<input type="color" aria-label="Custom heading colour" value={accent} onChange={(e) => applyTheme(font, e.target.value)} /></label>
                </>
              )}
            </Dropdown>
            <Dropdown small label="Paragraph Spacing" icon={<AlignVerticalSpaceAround size={14} aria-hidden />} title="Space between paragraphs in the whole document">
              {(close) => (
                <div role="menu" aria-label="Paragraph Spacing">
                  {SPACING.map((s) => (
                    <button key={s.name} type="button" role="menuitem" style={menuItem} onClick={() => { applyTheme(font, accent, s.value); close(); }}>
                      <span><strong>{s.name}</strong><span style={hint}>{s.hint}</span></span>
                    </button>
                  ))}
                </div>
              )}
            </Dropdown>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
            <SmallButton icon={<Save size={14} aria-hidden />} label="Set as Default" title="Use this design for new blank documents on this device" onClick={setDefault} />
            <SmallButton icon={<RotateCcw size={14} aria-hidden />} label="Reset Design" title="Back to Arial, standard colours and no page background" onClick={reset} />
          </div>
        </div>
      </div>

      <div className="kw-layout-section" style={{ borderRight: 'none' }}>
        <div className="kw-layout-caption"><Droplet size={17} /> Page background</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <Dropdown label="Watermark" icon={<Stamp size={24} />} active={Boolean(layout.watermark)} title="Faint text behind the page, such as DRAFT">
            {(close) => (
              <>
                <div role="menu" aria-label="Watermark">
                  {WATERMARKS.map((w) => (
                    <button key={w} type="button" role="menuitemradio" aria-checked={layout.watermark === w} style={picked(layout.watermark === w)} onClick={() => { setWatermark(w); close(); }}>
                      {layout.watermark === w ? <Check size={14} aria-hidden /> : <span style={{ width: 14 }} />}{w}
                    </button>
                  ))}
                </div>
                <form style={{ display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); if (watermarkText.trim()) { setWatermark(watermarkText); close(); } }}>
                  <input aria-label="Watermark text" placeholder="Custom text" maxLength={80} value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }} />
                  <button type="submit" style={{ ...field, cursor: 'pointer' }}>Set</button>
                </form>
                {layout.watermark && (
                  <div style={row}>
                    <select aria-label="Watermark layout" value={layout.watermarkLayout ?? 'diagonal'} style={field} onChange={(e) => change({ watermarkLayout: e.target.value as 'diagonal' | 'horizontal' })}>
                      <option value="diagonal">Diagonal</option>
                      <option value="horizontal">Horizontal</option>
                    </select>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Colour
                      <input type="color" aria-label="Watermark colour" value={layout.watermarkColor ?? '#c0c0c0'} onChange={(e) => change({ watermarkColor: e.target.value })} />
                    </label>
                  </div>
                )}
                <button type="button" style={{ ...menuItem, borderTop: '1px solid var(--border-color)' }} disabled={!layout.watermark} onClick={() => { change({ watermark: undefined }); setWatermarkText(''); close(); }}>Remove watermark</button>
              </>
            )}
          </Dropdown>
          <Dropdown label="Page Color" icon={<Droplet size={24} />} active={Boolean(layout.pageColor)} title="Background colour of the page">
            {(close) => (
              <>
                <div role="group" aria-label="Page colours" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 26px)', gap: 6 }}>
                  {PAGE_COLORS.map((c) => {
                    const on = (layout.pageColor ?? '#ffffff') === c;
                    return <button key={c} type="button" aria-label={`Page colour ${c}`} title={c} aria-pressed={on} style={swatch(c, on)} onClick={() => { change({ pageColor: c === '#ffffff' ? undefined : c }); close(); }} />;
                  })}
                </div>
                <label style={row}>More colours<input type="color" aria-label="Custom page colour" value={layout.pageColor ?? '#ffffff'} onChange={(e) => change({ pageColor: e.target.value })} /></label>
                <button type="button" style={menuItem} onClick={() => { change({ pageColor: undefined }); close(); }}>No colour</button>
              </>
            )}
          </Dropdown>
          <Dropdown label="Page Borders" icon={<Square size={24} />} active={Boolean(border)} title="A border around every page">
            {() => (
              <>
                <label style={row}>Style
                  <select aria-label="Page border style" value={border?.style ?? 'none'} style={field}
                    onChange={(e) => (e.target.value === 'none' ? change({ pageBorder: false }) : setBorder({ style: e.target.value as PageBorderStyle }))}>
                    <option value="none">None</option>
                    <option value="single">Single line</option>
                    <option value="double">Double line</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </label>
                <label style={row}>Width
                  <select aria-label="Page border width" value={border?.width ?? 1.5} style={field} disabled={!border} onChange={(e) => setBorder({ width: Number(e.target.value) })}>
                    {PAGE_BORDER_WIDTHS.map((w) => <option key={w} value={w}>{w} pt</option>)}
                  </select>
                </label>
                <label style={row}>Colour
                  <input type="color" aria-label="Page border colour" value={border?.color ?? accent} disabled={!border} onChange={(e) => setBorder({ color: e.target.value })} />
                </label>
              </>
            )}
          </Dropdown>
        </div>
      </div>
    </fieldset>
  );
}

function SmallButton({ icon, label, title, onClick }: { icon: React.ReactNode; label: string; title: string; onClick: () => void }) {
  return (
    <button type="button" title={title} onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {icon}<span style={{ fontSize: 12 }}>{label}</span>
    </button>
  );
}
