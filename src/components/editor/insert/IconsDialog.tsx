/**
 * Insert ▸ Icons: a searchable set of line icons, inserted as a picture in the
 * colour chosen. The icon set ships with the app (no internet needed).
 */
import { useMemo, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Shell } from '../dialogShell';
import { button, field, primary } from '../dialogStyles';
import { INSERT_IMAGE_COMMAND } from '../editorCommands';
import { svgToPng } from '../../../lib/rasterize';
import { ICONS, ICON_GROUPS, iconLabel, iconSvgDataUrl } from './iconSet';

export function IconsDialog({ onClose }: { onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [query, setQuery] = useState('');
  const [color, setColor] = useState('#000000');
  const [picked, setPicked] = useState<string[]>([]);
  const grid = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const groups = useMemo(() => ICON_GROUPS
    .map((g) => ({ ...g, icons: g.icons.filter((n) => !q || iconLabel(n).toLowerCase().includes(q) || g.name.toLowerCase().includes(q)) }))
    .filter((g) => g.icons.length), [q]);

  const insert = () => {
    for (const name of picked) {
      const svg = grid.current?.querySelector(`[data-icon="${name}"] svg`);
      if (!svg) continue;
      void svgToPng(iconSvgDataUrl(svg.outerHTML, color), 96, 96, 3).then((src) => editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src, altText: iconLabel(name), width: 96, height: 96 }));
    }
    onClose();
  };
  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));

  return (
    <Shell title="Insert Icons" onClose={onClose} width={560}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="search" style={{ ...field, flex: 1 }} placeholder="Search icons" aria-label="Search icons" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Colour <input type="color" aria-label="Icon colour" value={color} onChange={(e) => setColor(e.target.value)} /></label>
      </div>
      <div ref={grid} style={{ maxHeight: '50vh', overflowY: 'auto', color }}>
        {groups.map((g) => (
          <div key={g.name} role="group" aria-label={g.name}>
            <div style={{ fontSize: 12, fontWeight: 600, margin: '8px 0 4px', color: 'var(--text-secondary)' }}>{g.name}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {g.icons.map((name) => {
                const Icon = ICONS[name];
                if (!Icon) return null;
                const on = picked.includes(name);
                return (
                  <button key={name} type="button" data-icon={name} aria-pressed={on} title={iconLabel(name)} aria-label={iconLabel(name)} onClick={() => toggle(name)}
                    onDoubleClick={() => { setPicked([name]); requestAnimationFrame(() => document.getElementById('kw-icons-insert')?.click()); }}
                    style={{ width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, cursor: 'pointer', color: 'inherit',
                      border: on ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)', background: on ? 'var(--accent-light, rgba(109,40,217,0.08))' : 'var(--bg-primary)' }}>
                    <Icon size={28} strokeWidth={1.75} aria-hidden />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {!groups.length && <p style={{ color: 'var(--text-secondary)' }}>No icons match “{query}”.</p>}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }} aria-live="polite">{picked.length ? `${picked.length} selected` : 'Pick one or more icons'}</span>
        <button type="button" style={{ ...button, marginLeft: 'auto' }} onClick={onClose}>Cancel</button>
        <button id="kw-icons-insert" type="button" style={primary} disabled={!picked.length} onClick={insert}>Insert</button>
      </div>
    </Shell>
  );
}
