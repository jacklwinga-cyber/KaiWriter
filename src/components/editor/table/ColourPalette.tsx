/** Word's colour menu: No Colour, Theme Colours, Standard Colours, More Colours. */
import { STANDARD_COLOURS, THEME_COLOURS } from './tableDesignParts';

const swatch = (c: string, on: boolean): React.CSSProperties => ({ width: 18, height: 18, padding: 0, background: c, border: on ? '2px solid var(--accent-primary)' : '1px solid rgba(128,128,128,.6)', borderRadius: 2, cursor: 'pointer' });
const head: React.CSSProperties = { fontSize: 12, fontWeight: 600, margin: '8px 2px 4px' };

export function ColourPalette({ value, onPick, noColour, label }: { value?: string | null; onPick: (c: string | null) => void; noColour?: string; label: string }) {
  return (
    <div style={{ padding: 8, width: 230 }} role="group" aria-label={label}>
      {noColour && (
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(null)}
          style={{ width: '100%', padding: '3px 6px', border: '1px solid var(--accent-primary)', borderRadius: 3, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12 }}>{noColour}</button>
      )}
      <div style={head}>Theme Colours</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 18px)', columnGap: 4, rowGap: 0 }}>
        {[0, 1, 2, 3, 4, 5].map((row) => THEME_COLOURS.map((col) => {
          const c = col[row];
          return <button key={`${row}-${c}`} type="button" title={c} aria-label={`${label} ${c}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(c)}
            style={{ ...swatch(c, value?.toLowerCase() === c), marginTop: row === 1 ? 6 : 0, borderRadius: 0 }} />;
        }))}
      </div>
      <div style={head}>Standard Colours</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 18px)', gap: 4 }}>
        {STANDARD_COLOURS.map((c) => <button key={c} type="button" title={c} aria-label={`${label} ${c}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(c)} style={swatch(c, value?.toLowerCase() === c)} />)}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12, cursor: 'pointer' }}>
        <input type="color" aria-label={`${label}: more colours`} value={value ?? '#000000'} onChange={(e) => onPick(e.target.value)} style={{ width: 22, height: 18, padding: 0, border: 'none', background: 'transparent' }} />
        More Colours…
      </label>
    </div>
  );
}
