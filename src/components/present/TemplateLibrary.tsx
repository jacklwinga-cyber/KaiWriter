/**
 * The template library on KaiPresent's start page: search in ordinary words, filter by collection,
 * audience, style, colours and length, favourites, recently used and a full preview before use.
 * Matching is done on this device; nothing is sent anywhere.
 */
import { useMemo, useState } from 'react';
import type { TextNode } from '../../lib/design/model';
import type { SlideSize } from '../../lib/present/model';
import { PRESENTATION_TEMPLATES, TEMPLATE_COLLECTIONS, TEMPLATE_STYLES, presentationFromTemplate, searchTemplates, templateCover, type TemplateFilter, type TemplateInfo } from '../../lib/present/templates';
import { favouriteTemplates, noteTemplateUsed, recentTemplates, toggleFavouriteTemplate } from '../../lib/present/templatePrefs';
import { AUDIENCES } from '../../lib/present/story';
import { THEMES } from '../../lib/present/layouts';
import { SlideThumb } from './SlideThumb';

interface Props { size: SlideSize; fit: (n: TextNode) => TextNode; onUse: (id: string, name: string) => void }

const PAGE = 12;
/** Shown first before any search: a spread across the collections. */
const FEATURED = ['renovation-proposal', 'business-pitch', 'training-session', 'product-launch', 'portfolio', 'progress-report', 'company-introduction', 'gantt-chart', 'client-quotation', 'lesson', 'charity-fundraiser', 'status-report'];
const rank = (id: string) => { const i = FEATURED.indexOf(id); return i < 0 ? FEATURED.length : i; };

export function TemplateLibrary({ size, fit, onUse }: Props) {
  const [f, setF] = useState<TemplateFilter & { theme?: string }>({});
  const [favOnly, setFavOnly] = useState(false);
  const [favs, setFavs] = useState<string[]>(() => favouriteTemplates());
  const [recent, setRecent] = useState<string[]>(() => recentTemplates());
  const [all, setAll] = useState(false);
  const [preview, setPreview] = useState<TemplateInfo | null>(null);
  const covers = useMemo(() => new Map(PRESENTATION_TEMPLATES.map((t) => [t.id, templateCover(t.id, size, fit)])), [size, fit]);
  const found = useMemo(() => searchTemplates(PRESENTATION_TEMPLATES, { ...f, only: favOnly ? favs : undefined }).filter((t) => !f.theme || t.theme === f.theme), [f, favOnly, favs]);
  const filtering = !!(f.query?.trim() || f.collection || f.audience || f.style || f.length || f.theme || favOnly);
  const ordered = filtering ? found : [...found].sort((a, b) => rank(a.id) - rank(b.id));
  const shown = all || filtering ? ordered : ordered.slice(0, PAGE);
  const recentList = recent.map((id) => PRESENTATION_TEMPLATES.find((t) => t.id === id)).filter((t): t is TemplateInfo => !!t);
  const use = (t: TemplateInfo) => { setRecent(noteTemplateUsed(t.id)); onUse(t.id, t.name); };
  const set = (k: keyof (TemplateFilter & { theme?: string }), v: string) => setF((x) => ({ ...x, [k]: v }));

  const card = (t: TemplateInfo) => {
    const fav = favs.includes(t.id);
    const cover = covers.get(t.id);
    return (
      <li key={t.id}>
        <button type="button" onClick={() => use(t)} aria-label={`Use the ${t.name} template (${t.category})`}>
          {cover ? <SlideThumb slide={cover} label="" /> : <span className="kw-kp-tplthumb" />}
          <span className="kw-kp-cat">{t.category}</span>
          <b>{t.name}</b>
          <small>{t.description} · {t.slides.length} slides</small>
        </button>
        <div className="kw-kp-tpl-actions">
          <button type="button" className="kw-ds-mini" onClick={() => setPreview(t)} aria-label={`Preview the ${t.name} template`}>Preview</button>
          <button type="button" className="kw-ds-mini" aria-pressed={fav} onClick={() => setFavs(toggleFavouriteTemplate(t.id))}
            aria-label={fav ? `Remove ${t.name} from favourites` : `Add ${t.name} to favourites`} title={fav ? 'Favourite' : 'Add to favourites'}>{fav ? '★' : '☆'}</button>
        </div>
      </li>
    );
  };

  return (
    <div className="kw-kp-tpl" role="region" aria-label="Template library">
      <h3>Start from a template</h3>
      <p className="kw-ds-hint">{PRESENTATION_TEMPLATES.length} original templates with example text to replace; figures, dates and names to fill in are in [brackets]. Everything stays editable and works offline.</p>
      <div className="kw-kp-tpl-filters">
        <input type="search" value={f.query ?? ''} onChange={(e) => set('query', e.target.value)} aria-label="Search templates"
          placeholder="Search or describe your presentation, e.g. quote for a bathroom refit" />
        <select aria-label="Filter templates by collection" value={f.collection ?? ''} onChange={(e) => set('collection', e.target.value)}>
          <option value="">All collections</option>{TEMPLATE_COLLECTIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Filter templates by audience" value={f.audience ?? ''} onChange={(e) => set('audience', e.target.value)}>
          <option value="">Any audience</option>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <select aria-label="Filter templates by style" value={f.style ?? ''} onChange={(e) => set('style', e.target.value)}>
          <option value="">Any style</option>{TEMPLATE_STYLES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Filter templates by colours" value={f.theme ?? ''} onChange={(e) => set('theme', e.target.value)}>
          <option value="">Any colours</option>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select aria-label="Filter templates by length" value={f.length ?? ''} onChange={(e) => set('length', e.target.value)}>
          <option value="">Any length</option><option value="short">Up to 5 slides</option><option value="medium">6 or 7 slides</option><option value="long">8 slides or more</option>
        </select>
        <label className="kw-kp-tpl-fav"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> Favourites only</label>
        {filtering && <button type="button" className="kw-ds-mini" onClick={() => { setF({}); setFavOnly(false); }}>Clear</button>}
      </div>
      {!filtering && recentList.length > 0 && (
        <section aria-label="Recently used templates">
          <h4>Recently used</h4>
          <ul>{recentList.slice(0, 4).map(card)}</ul>
        </section>
      )}
      <p className="kw-ds-hint" role="status">
        {filtering ? (found.length ? `${found.length} template${found.length === 1 ? '' : 's'} found${f.query?.trim() ? ', best matches first' : ''}.` : 'No templates match. Try other words or clear the filters.') : ''}
      </p>
      <ul aria-label="Templates">{shown.map(card)}</ul>
      {!filtering && !all && found.length > PAGE && <button type="button" onClick={() => setAll(true)}>Show all {found.length} templates</button>}
      {preview && <TemplatePreview t={preview} size={size} fit={fit} onUse={() => { const t = preview; setPreview(null); use(t); }} onClose={() => setPreview(null)} />}
    </div>
  );
}

function TemplatePreview({ t, size, fit, onUse, onClose }: { t: TemplateInfo; size: SlideSize; fit: (n: TextNode) => TextNode; onUse: () => void; onClose: () => void }) {
  const p = useMemo(() => presentationFromTemplate(t.id, size, fit), [t, size, fit]);
  return (
    <div className="kw-kp-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-kp-dialog kw-kp-tpl-preview" role="dialog" aria-modal="true" aria-labelledby="kw-kp-tplprev-title">
        <h2 id="kw-kp-tplprev-title">{t.name}</h2>
        <p className="kw-ds-hint">{t.category} · {t.style} · {t.slides.length} slides · {t.description}</p>
        <ol className="kw-kp-tpl-slides" aria-label={`Slides in ${t.name}`}>
          {p?.deck.artboards.map((a, i) => <li key={a.id}><SlideThumb slide={a} label={`Slide ${i + 1}: ${a.name}`} /></li>)}
        </ol>
        <div className="kw-kp-dialog-buttons">
          <button type="button" className="kw-ds-primary" onClick={onUse} autoFocus>Use this template</button>
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
