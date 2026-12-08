/**
 * The vertical ruler in page view, beside the page the caret is on: the top
 * and bottom margins shaded, inch marks counted from the top margin as Word
 * does. It scrolls and zooms with the page.
 */
import styles from './Ruler.module.css';

const PX_PER_INCH = 96;

interface Props {
  /** Top of the page, px in the page stack. */
  top: number;
  height: number;
  marginTop: number;
  marginBottom: number;
  /** Left edge of the page, px (the ruler sits just outside it). */
  left: number;
}

export function VerticalRuler({ top, height, marginTop, marginBottom, left }: Props) {
  const ticks: Array<{ y: number; kind: 'inch' | 'half' | 'eighth'; label?: number }> = [];
  const step = PX_PER_INCH / 8;
  for (let k = -Math.floor(marginTop / step); marginTop + k * step <= height; k++) {
    const y = marginTop + k * step;
    if (y < 0) continue;
    if (k % 8 === 0) ticks.push({ y, kind: 'inch', label: Math.abs(k / 8) || undefined });
    else ticks.push({ y, kind: k % 4 === 0 ? 'half' : 'eighth' });
  }
  return (
    <div className={styles.vRuler} style={{ top, height, left: left - 24 }} aria-hidden="true" data-vertical-ruler>
      <div className={styles.vMargin} style={{ top: 0, height: marginTop }} title="Top margin" />
      <div className={styles.vMargin} style={{ bottom: 0, height: marginBottom }} title="Bottom margin" />
      {ticks.map((t) => (t.label
        ? <span key={t.y} className={styles.vLabel} style={{ top: t.y }}>{t.label}</span>
        : <span key={t.y} className={t.kind === 'half' ? styles.vHalf : styles.vTick} style={{ top: t.y }} />))}
    </div>
  );
}
