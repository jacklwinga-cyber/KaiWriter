/**
 * Layout ▸ Indent and Spacing, as in Word: left/right indent (cm) and space
 * before/after (pt) for the selected paragraphs, with up/down steppers.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { IndentIncrease, IndentDecrease, ArrowUpToLine, ArrowDownToLine } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { buildParagraphStyle, parseParagraphStyle, type ParagraphFormat } from '../../../lib/paragraphFormat';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';
import { $selectedBlocks } from '../shortcuts/paragraphShortcuts';

const PX_PER_CM = 96 / 2.54;
const PX_PER_PT = 96 / 72;

type Field = 'indentLeft' | 'indentRight' | 'spaceBefore' | 'spaceAfter';
const FIELDS: Array<{ key: Field; label: string; unit: 'cm' | 'pt'; step: number; max: number; icon: React.ReactNode }> = [
  { key: 'indentLeft', label: 'Left', unit: 'cm', step: 0.25, max: 30, icon: <IndentIncrease size={14} aria-hidden /> },
  { key: 'indentRight', label: 'Right', unit: 'cm', step: 0.25, max: 30, icon: <IndentDecrease size={14} aria-hidden /> },
  { key: 'spaceBefore', label: 'Before', unit: 'pt', step: 6, max: 600, icon: <ArrowUpToLine size={14} aria-hidden /> },
  { key: 'spaceAfter', label: 'After', unit: 'pt', step: 6, max: 600, icon: <ArrowDownToLine size={14} aria-hidden /> },
];

const toUnit = (px: number, unit: 'cm' | 'pt') => Math.round((unit === 'cm' ? px / PX_PER_CM : px / PX_PER_PT) * 100) / 100;
const toPx = (v: number, unit: 'cm' | 'pt') => Math.round((unit === 'cm' ? v * PX_PER_CM : v * PX_PER_PT) * 100) / 100;

export function ParagraphSpacingGroup() {
  const [editor] = useLexicalComposerContext();
  const [fmt, setFmt] = useState<Pick<ParagraphFormat, Field> | null>(null);
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});

  useEffect(() => {
    const read = () => editor.getEditorState().read(() => {
      const block = $selectedBlocks()[0];
      if (!block) { setFmt(null); return; }
      const f = parseParagraphStyle($getBlockStyle(block));
      setFmt({ indentLeft: f.indentLeft, indentRight: f.indentRight, spaceBefore: f.spaceBefore, spaceAfter: f.spaceAfter });
    });
    read();
    // Braces matter: Lexical treats a listener's return value as a cleanup function.
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);

  const apply = (key: Field, value: number, unit: 'cm' | 'pt', max: number) => {
    const clamped = Math.min(Math.max(0, Number.isFinite(value) ? value : 0), max);
    setDraft((d) => ({ ...d, [key]: undefined }));
    editor.update(() => {
      for (const block of $selectedBlocks()) $setBlockStyle(block, buildParagraphStyle({ [key]: toPx(clamped, unit) }, $getBlockStyle(block)));
    });
  };

  const group = (title: string, fields: typeof FIELDS) => (
    <div className={styles.ribbonColumn} role="group" aria-label={title} style={{ gap: 4 }}>
      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{title}</span>
      {fields.map((f) => {
        const value = fmt ? toUnit(fmt[f.key], f.unit) : 0;
        const shown = draft[f.key] ?? String(value);
        return (
          <label key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }} title={`${title}: ${f.label} (${f.unit})`}>
            {f.icon}
            <span style={{ width: 38 }}>{f.label}:</span>
            <input type="number" inputMode="decimal" min={0} max={f.max} step={f.step} disabled={!fmt}
              aria-label={`${title} ${f.label.toLowerCase()} (${f.unit})`}
              value={shown}
              onChange={(e) => {
                setDraft((d) => ({ ...d, [f.key]: e.target.value }));
                // The arrows (and wheel) apply at once; typed values apply on Enter or leaving the box.
                const native = e.nativeEvent as InputEvent;
                if (!native.inputType) apply(f.key, Number(e.target.value), f.unit, f.max);
              }}
              onBlur={(e) => { if (draft[f.key] !== undefined) apply(f.key, Number(e.target.value), f.unit, f.max); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(f.key, Number(e.currentTarget.value), f.unit, f.max); editor.focus(); } }}
              style={{ width: 64, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', font: 'inherit' }} />
            <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{f.unit}</span>
          </label>
        );
      })}
    </div>
  );

  return (
    <div className={styles.compactRibbonGroup} style={{ gap: 16 }}>
      {group('Indent', FIELDS.slice(0, 2))}
      {group('Spacing', FIELDS.slice(2))}
    </div>
  );
}
