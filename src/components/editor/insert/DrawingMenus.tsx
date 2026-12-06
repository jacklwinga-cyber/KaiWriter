/** Insert ▸ Shapes, Text Box and Chart. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ChartColumn, Shapes, TextCursorInput } from 'lucide-react';
import { Dropdown } from '../ribbon/PageBackgroundMenus';
import {
  CHART_KINDS, SHAPE_KINDS, defaultChart, defaultShape, defaultShapeSize, drawingDataUrl,
} from '../../../lib/drawings';
import { INSERT_DRAWING_COMMAND } from './drawingCommands';
import styles from '../../layout/MainLayout.module.css';

const tile: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 6, border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 11 };

export function DrawingMenus() {
  const [editor] = useLexicalComposerContext();
  return (
    <>
      <Dropdown label="Shapes" icon={<Shapes size={24} style={{ color: 'var(--brand-primary)' }} />}>
        {(close) => (
          <div role="menu" aria-label="Shapes" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 84px)', gap: 4 }}>
            {SHAPE_KINDS.filter((k) => k.shape !== 'textbox').map((k) => {
              const d = defaultShape(k.shape);
              const size = k.shape === 'line' || k.shape === 'arrow' ? { width: 60, height: 20 } : { width: 60, height: 40 };
              return (
                <button key={k.shape} type="button" role="menuitem" style={tile} title={k.label} onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { editor.dispatchCommand(INSERT_DRAWING_COMMAND, { drawing: d, ...defaultShapeSize(k.shape) }); close(); }}>
                  <img src={drawingDataUrl(d, size.width, size.height)} alt="" style={{ width: size.width, height: size.height }} />
                  {k.label}
                </button>
              );
            })}
          </div>
        )}
      </Dropdown>
      <button type="button" className={styles.largeToolBtn} onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.dispatchCommand(INSERT_DRAWING_COMMAND, { drawing: defaultShape('textbox'), ...defaultShapeSize('textbox'), edit: true })}
        title="Insert a text box" style={{ border: 'none', background: 'transparent', color: 'inherit' }}>
        <TextCursorInput size={24} style={{ color: 'var(--brand-primary)' }} />
        <span>Text Box</span>
      </button>
      <Dropdown label="Chart" icon={<ChartColumn size={24} style={{ color: 'var(--brand-primary)' }} />}>
        {(close) => (
          <div role="menu" aria-label="Chart" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 120px)', gap: 4 }}>
            {CHART_KINDS.map((k) => {
              const d = defaultChart(k.chart);
              return (
                <button key={k.chart} type="button" role="menuitem" style={tile} title={`${k.label} chart`} onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { editor.dispatchCommand(INSERT_DRAWING_COMMAND, { drawing: d, width: 480, height: 290, edit: true }); close(); }}>
                  <img src={drawingDataUrl({ ...d, title: '' }, 110, 70)} alt="" style={{ width: 110, height: 70 }} />
                  {k.label}
                </button>
              );
            })}
          </div>
        )}
      </Dropdown>
    </>
  );
}
