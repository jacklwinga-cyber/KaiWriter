/** The slide list: previews in order and by section, with selecting, reordering and the slide commands. */
import { openCount } from '../../lib/present/comments';
import { useState } from 'react';
import { metaOf, sectionGroups, type Presentation } from '../../lib/present/model';
import { LAYOUTS } from '../../lib/present/layouts';
import { SlideThumb } from './SlideThumb';

export interface SlideCommands {
  add: () => void;
  /** A new slide from a layout, after the current slide. */
  addLayout: (layout: string) => void;
  /** Opens the ready-made slides. */
  openLibrary: () => void;
  duplicate: () => void;
  remove: () => void;
  toggleHidden: () => void;
  addSection: () => void;
  renameSection: (id: string) => void;
  removeSection: (id: string) => void;
  toggleSection: (id: string) => void;
  /** Moves the selected slides to this index among the other slides. */
  moveTo: (index: number) => void;
}

interface Props {
  p: Presentation;
  activeId: string;
  selected: string[];
  /** Click: one slide; Ctrl/Cmd-click: add or remove one; Shift-click: a range. */
  onSelect: (id: string, how: 'one' | 'toggle' | 'range') => void;
  cmd: SlideCommands;
  onFocus: () => void;
}

export function SlidePanel({ p, activeId, selected, onSelect, cmd, onFocus }: Props) {
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [layoutsOpen, setLayoutsOpen] = useState(false);
  const order = p.deck.artboards.map((a) => a.id);
  const groups = sectionGroups(p);
  const numberOf = (id: string) => order.indexOf(id) + 1;
  const one = selected.length <= 1;
  const allHidden = selected.length > 0 && selected.every((id) => metaOf(p, id).hidden);
  // The index among the slides that are not being dragged.
  const restIndex = (overIndex: number) => order.slice(0, overIndex).filter((id) => !selected.includes(id)).length;
  return (
    <aside className="kw-kp-slides" aria-label="Slides" onFocus={onFocus} onMouseDown={onFocus}>
      <div className="kw-kp-slides-bar" role="toolbar" aria-label="Slide commands">
        <span className="kw-kp-split">
          <button type="button" className="kw-ds-primary" onClick={cmd.add} title="New slide (Ctrl+M)">+ New slide</button>
          <button type="button" className="kw-ds-primary" aria-haspopup="menu" aria-expanded={layoutsOpen} aria-label="New slide from a layout" title="Choose a layout" onClick={() => setLayoutsOpen((o) => !o)}>▾</button>
          {layoutsOpen && (
            <div className="kw-kp-menu" role="menu" aria-label="Layouts" onKeyDown={(e) => { if (e.key === 'Escape') setLayoutsOpen(false); }}>
              {LAYOUTS.map((l) => <button key={l.id} type="button" role="menuitem" onClick={() => { setLayoutsOpen(false); cmd.addLayout(l.id); }}><b>{l.label}</b><small>{l.hint}</small></button>)}
              <button type="button" role="menuitem" onClick={() => { setLayoutsOpen(false); cmd.openLibrary(); }}><b>Ready-made slides…</b><small>Agenda, summary, case study, KPIs, team and more</small></button>
            </div>
          )}
        </span>
        <button type="button" onClick={cmd.duplicate} title="Duplicate (Ctrl+D)">Duplicate</button>
        <button type="button" onClick={cmd.remove} disabled={selected.length >= order.length} title="Delete the selected slides (Delete)">Delete</button>
        <button type="button" onClick={cmd.toggleHidden} aria-pressed={allHidden} title="Hidden slides are skipped in the slideshow">{allHidden ? 'Unhide' : 'Hide'}</button>
        <button type="button" onClick={cmd.addSection} disabled={!one} title="Start a section at this slide">Section</button>
      </div>
      <ol className="kw-kp-list" aria-label={`${order.length} slide${order.length === 1 ? '' : 's'}`}>
        {groups.map((g) => (
          <li key={g.section?.id ?? 'start'} className="kw-kp-group">
            {g.section && (
              <div className="kw-kp-section">
                <button type="button" className="kw-kp-section-toggle" aria-expanded={!g.section.collapsed} onClick={() => cmd.toggleSection(g.section!.id)}
                  aria-label={`${g.section.collapsed ? 'Expand' : 'Collapse'} section ${g.section.name}`}>{g.section.collapsed ? '▸' : '▾'}</button>
                <strong>{g.section.name}</strong><small>{g.slides.length}</small>
                <button type="button" className="kw-ds-mini" onClick={() => cmd.renameSection(g.section!.id)} aria-label={`Rename section ${g.section.name}`}>Rename</button>
                <button type="button" className="kw-ds-mini" onClick={() => cmd.removeSection(g.section!.id)} aria-label={`Remove section ${g.section.name} (its slides stay)`}>✕</button>
              </div>
            )}
            {!g.section?.collapsed && <ol>
              {g.slides.map((s) => {
                const n = numberOf(s.id);
                const m = metaOf(p, s.id);
                const isSel = selected.includes(s.id);
                return (
                  <li key={s.id} className={`kw-kp-item${s.id === activeId ? ' is-active' : ''}${isSel ? ' is-selected' : ''}${m.hidden ? ' is-hidden' : ''}${dropAt === n - 1 ? ' drop-before' : ''}${dropAt === n && n === order.length ? ' drop-after' : ''}`}
                    draggable
                    onDragStart={(e) => { if (!isSel) onSelect(s.id, 'one'); e.dataTransfer.setData('application/x-kaipresent-slides', 'move'); e.dataTransfer.effectAllowed = 'move'; }}
                    onDragOver={(e) => { if (!e.dataTransfer.types.includes('application/x-kaipresent-slides')) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropAt(e.clientY > r.top + r.height / 2 ? n : n - 1); }}
                    onDragLeave={() => setDropAt(null)}
                    onDrop={(e) => { e.preventDefault(); if (dropAt !== null) cmd.moveTo(restIndex(dropAt)); setDropAt(null); }}
                    onDragEnd={() => setDropAt(null)}>
                    <button type="button" className="kw-kp-pick" aria-current={s.id === activeId ? 'true' : undefined} aria-pressed={isSel}
                      aria-label={`Slide ${n}${m.hidden ? ' (hidden)' : ''}: ${s.name}`}
                      onClick={(e) => onSelect(s.id, e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : 'one')}>
                      <span className="kw-kp-num">{n}</span>
                      <SlideThumb slide={s} label={`Preview of slide ${n}`} />
                      {m.hidden && <span className="kw-kp-badge">Hidden</span>}
                      {m.locked && <span className="kw-kp-badge kw-kp-lock" title="Locked: Refresh Studio leaves this slide as it is">Locked</span>}
                      {openCount(p, s.id) > 0 && <span className="kw-kp-badge kw-kp-comment-badge" title="Open comments on this slide">Comments {openCount(p, s.id)}</span>}
                      {m.notes.trim() && <span className="kw-kp-notes-dot" title="Has speaker notes" aria-hidden>✎</span>}
                    </button>
                  </li>
                );
              })}
            </ol>}
          </li>
        ))}
      </ol>
    </aside>
  );
}
