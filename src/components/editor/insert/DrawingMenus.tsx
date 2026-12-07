/** Insert ▸ Shapes, Text Box, WordArt, SmartArt and Chart. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ChartColumn, Network, Shapes, TextCursorInput, Type } from 'lucide-react';
import { Dropdown } from '../ribbon/PageBackgroundMenus';
import {
  CHART_KINDS, SHAPE_CATEGORIES, SHAPE_KINDS, SMART_ART_LAYOUTS, WORDART_STYLES,
  defaultChart, defaultShape, defaultShapeSize, defaultSmartArt, drawingDataUrl, isLineShape,
  type Drawing, type ShapeDrawing, type ShapeKind,
} from '../../../lib/drawings';
import { recentShapes, rememberShape } from '../../../lib/recentShapes';
import { INSERT_DRAWING_COMMAND } from './drawingCommands';

const tile: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 6, border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 11 };
const iconTile: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, padding: 2, border: '1px solid transparent', background: 'none', cursor: 'pointer', borderRadius: 4 };
const heading: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', margin: '6px 2px 2px' };
const blue = { color: 'var(--brand-primary)' };

/** Thumbnails are drawn once and reused. */
const thumbs = new Map<string, string>();
function shapeThumb(shape: ShapeKind): string {
  let src = thumbs.get(shape);
  if (!src) {
    const d = shape === 'textbox' ? { ...defaultShape('rect'), fill: '#FFFFFF', stroke: '#404040', strokeWidth: 1.5 } : defaultShape(shape);
    src = drawingDataUrl({ ...d, text: '', fill: d.fill ? '#FFFFFF' : null, stroke: '#404040', strokeWidth: isLineShape(shape) ? 1.5 : 1.25, shadow: false }, 26, isLineShape(shape) ? 14 : 22);
    thumbs.set(shape, src);
  }
  return src;
}

function useInsert() {
  const [editor] = useLexicalComposerContext();
  return (drawing: Drawing, size: { width: number; height: number }, edit = false) =>
    editor.dispatchCommand(INSERT_DRAWING_COMMAND, { drawing, ...size, edit });
}

export function ShapesMenu() {
  const insert = useInsert();
  const label = (s: ShapeKind) => SHAPE_KINDS.find((k) => k.shape === s)?.label ?? s;
  return (
    <Dropdown label="Shapes" icon={<Shapes size={24} style={blue} />} title="Insert a ready-made shape">
      {(close) => {
        const recent = recentShapes();
        const groups = recent.length ? [{ name: 'Recently Used Shapes', shapes: recent }, ...SHAPE_CATEGORIES] : SHAPE_CATEGORIES;
        const pick = (shape: ShapeKind) => {
          rememberShape(shape);
          insert(defaultShape(shape), defaultShapeSize(shape), shape === 'textbox');
          close();
        };
        return (
          <div role="menu" aria-label="Shapes" style={{ width: 292, maxHeight: '62vh', overflowY: 'auto' }}>
            {groups.map((g) => (
              <div key={g.name} role="group" aria-label={g.name}>
                <div style={heading}>{g.name}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {g.shapes.map((shape) => (
                    <button key={`${g.name}-${shape}`} type="button" role="menuitem" style={iconTile} title={label(shape)} aria-label={label(shape)}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => pick(shape)}>
                      <img src={shapeThumb(shape)} alt="" style={{ width: 26, height: isLineShape(shape) ? 14 : 22 }} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      }}
    </Dropdown>
  );
}

const TEXT_BOXES: Array<{ label: string; patch: Partial<ShapeDrawing>; text: string }> = [
  { label: 'Simple Text Box', patch: {}, text: '' },
  { label: 'Sidebar', patch: { fill: '#DEEAF6', stroke: null, textColor: '#1F3864' }, text: 'Sidebar title\nUse a sidebar for a note or a summary next to the main text.' },
  { label: 'Banded', patch: { fill: '#4472C4', stroke: null, textColor: '#FFFFFF', bold: true, align: 'center' }, text: 'Banded text box' },
  { label: 'Quote', patch: { fill: null, stroke: '#4472C4', strokeWidth: 2, textColor: '#2F5496', align: 'center', fontSize: 18 }, text: '“Type a quote from the document here.”' },
];

export function TextBoxMenu() {
  const insert = useInsert();
  return (
    <Dropdown label="Text Box" icon={<TextCursorInput size={24} style={blue} />} title="Insert a text box">
      {(close) => (
        <div role="menu" aria-label="Text Box" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 130px)', gap: 4 }}>
          {TEXT_BOXES.map((t) => {
            const d: ShapeDrawing = { ...defaultShape('textbox'), ...t.patch, text: t.text };
            return (
              <button key={t.label} type="button" role="menuitem" style={tile} onMouseDown={(e) => e.preventDefault()}
                onClick={() => { insert(d, defaultShapeSize('textbox'), true); close(); }}>
                <img src={drawingDataUrl({ ...d, fontSize: 9, text: d.text || 'Text' }, 110, 60)} alt="" style={{ width: 110, height: 60 }} />
                {t.label}
              </button>
            );
          })}
        </div>
      )}
    </Dropdown>
  );
}

export function WordArtMenu({ small }: { small?: boolean }) {
  const insert = useInsert();
  return (
    <Dropdown small={small} label="WordArt" icon={<Type size={small ? 14 : 24} style={blue} aria-hidden />} title="Insert decorative text">
      {(close) => (
        <div role="menu" aria-label="WordArt" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 4 }}>
          {WORDART_STYLES.map((st) => {
            const d: ShapeDrawing = { ...defaultShape('wordart'), textColor: st.textColor, stroke: st.stroke, shadow: st.shadow };
            return (
              <button key={st.label} type="button" role="menuitem" title={st.label} aria-label={st.label} style={{ ...iconTile, width: 64, height: 44 }}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { insert(d, defaultShapeSize('wordart'), true); close(); }}>
                <img src={drawingDataUrl({ ...d, text: 'A', fontSize: 34 }, 40, 40)} alt="" style={{ width: 40, height: 40 }} />
              </button>
            );
          })}
        </div>
      )}
    </Dropdown>
  );
}

export function SmartArtMenu({ small }: { small?: boolean }) {
  const insert = useInsert();
  return (
    <Dropdown small={small} label="SmartArt" icon={<Network size={small ? 14 : 24} style={blue} aria-hidden />} title="Insert a diagram: list, process, cycle, hierarchy and more">
      {(close) => (
        <div role="menu" aria-label="SmartArt" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 112px)', gap: 4 }}>
          {SMART_ART_LAYOUTS.map((l) => {
            const d = defaultSmartArt(l.layout);
            return (
              <button key={l.layout} type="button" role="menuitem" style={tile} title={l.hint} onMouseDown={(e) => e.preventDefault()}
                onClick={() => { insert(d, { width: 480, height: l.layout === 'list' || l.layout === 'hierarchy' ? 300 : 260 }, true); close(); }}>
                <img src={drawingDataUrl(d, 100, 64)} alt="" style={{ width: 100, height: 64 }} />
                {l.label}
              </button>
            );
          })}
        </div>
      )}
    </Dropdown>
  );
}

export function ChartMenu({ small }: { small?: boolean }) {
  const insert = useInsert();
  return (
    <Dropdown small={small} label="Chart" icon={<ChartColumn size={small ? 14 : 24} style={blue} aria-hidden />} title="Insert a chart">
      {(close) => (
        <div role="menu" aria-label="Chart" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 120px)', gap: 4 }}>
          {CHART_KINDS.map((k) => {
            const d = defaultChart(k.chart);
            return (
              <button key={k.chart} type="button" role="menuitem" style={tile} title={`${k.label} chart`} onMouseDown={(e) => e.preventDefault()}
                onClick={() => { insert(d, { width: 480, height: 290 }, true); close(); }}>
                <img src={drawingDataUrl({ ...d, title: '' }, 110, 70)} alt="" style={{ width: 110, height: 70 }} />
                {k.label}
              </button>
            );
          })}
        </div>
      )}
    </Dropdown>
  );
}
