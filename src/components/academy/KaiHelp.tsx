/**
 * KaiHelp (KaiAcademy 2.0, Module 3): help on the tool you are using, without leaving it.
 *
 * Open it with F1 (help on the control that has the keyboard focus, or the one under the
 * pointer), with the Help button, or from a suggestion card's Why?. "Pick a tool" lets you
 * click any control to see its help instead of using it. Everything is on this device.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchAcademy, type SearchResult } from '../../lib/academy/academySearch';
import { answerById, explainFinding, helpForElement, helpTopic, HELP_EVENT, RULE_FAMILIES, tabFeatures, type HelpRequest } from '../../lib/academy/help';
import { targetById } from '../../lib/academy/targets';
import { lessonStatus } from '../../lib/academy/lessonStatus';
import { lessonById } from '../../lib/academy/courses';
import { startTutorial } from '../../lib/academy/startTutorial';
import './kaiHelp.css';

const List = ({ title, items }: { title: string; items: string[] }) => items.length ? (
  <section><h3>{title}</h3><ul>{items.map((t) => <li key={t}>{t}</li>)}</ul></section>
) : null;

export function KaiHelp() {
  const [req, setReq] = useState<HelpRequest | null>(null);
  const [picking, setPicking] = useState(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => { setPicking(false); setReq((e as CustomEvent<HelpRequest>).detail ?? {}); };
    const onMove = (e: PointerEvent) => { pointer.current = { x: e.clientX, y: e.clientY }; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F1' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      const focused = document.activeElement;
      const usable = focused && focused !== document.body && !focused.closest('[data-lexical-editor="true"],.kw-help');
      const at = pointer.current ? document.elementFromPoint(pointer.current.x, pointer.current.y) : null;
      const found = (usable ? helpForElement(focused) : null) ?? (at && !at.closest('.kw-help') ? helpForElement(at) : null);
      setPicking(false);
      setReq(found ?? {});
    };
    window.addEventListener(HELP_EVENT, onOpen);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener(HELP_EVENT, onOpen); window.removeEventListener('pointermove', onMove); window.removeEventListener('keydown', onKey); };
  }, []);

  // Pick a tool: the next click shows help on what was clicked, and does not use it.
  useEffect(() => {
    if (!picking) return;
    const stop = (e: Event) => {
      if ((e.target as Element).closest?.('.kw-help-picking')) return;
      e.preventDefault(); e.stopPropagation();
      if (e.type === 'click') { setPicking(false); setReq(helpForElement(e.target as Element) ?? {}); }
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setPicking(false); setReq({}); } };
    for (const t of ['pointerdown', 'mousedown', 'click']) document.addEventListener(t, stop, true);
    document.addEventListener('keydown', esc, true);
    return () => { for (const t of ['pointerdown', 'mousedown', 'click']) document.removeEventListener(t, stop, true); document.removeEventListener('keydown', esc, true); };
  }, [picking]);

  if (picking) return (
    <div className="kw-help-picking" role="status">
      Click any button or tool to see help on it. <button type="button" onClick={() => { setPicking(false); setReq({}); }}>Cancel</button>
    </div>
  );
  if (!req) return null;
  return <HelpPanel key={JSON.stringify(req)} req={req} onClose={() => setReq(null)} onPick={() => { setReq(null); setPicking(true); }} onOpen={setReq} />;
}

/** A fresh value for each help link, so the dashboard re-opens on the guide. */
let helpNavCount = 0;
const helpNav = () => ({ state: { helpNav: ++helpNavCount } });

function HelpPanel({ req, onClose, onPick, onOpen }: { req: HelpRequest; onClose: () => void; onPick: () => void; onOpen: (r: HelpRequest) => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(req.query ?? '');
  const [error, setError] = useState('');
  const results = useMemo(() => (query.trim() ? searchAcademy(query, 12) : []), [query]);
  const topic = req.feature ? helpTopic(req.feature) : null;
  const answer = req.answer ? answerById(req.answer) : null;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.querySelector<HTMLElement>('h2')?.focus(); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const guide = (id: string) => { onClose(); navigate(`/app?view=academy&lesson=${id}`, helpNav()); };
  const tutorial = (id: string) => { startTutorial(id, (to) => { onClose(); navigate(to, helpNav()); }).catch((e: Error) => setError(e.message)); };
  const openResult = (r: SearchResult) => {
    if (r.kind === 'feature') onOpen({ feature: r.id });
    else if (r.kind === 'answer') onOpen({ answer: r.id });
    else if (r.kind === 'lesson') guide(r.id);
    else if (r.kind === 'tutorial') tutorial(r.id);
    else if (r.kind === 'rule') onOpen({ ruleFamily: Number(r.id.slice(5)) });
  };

  // Typing in the search box shows results, whatever the panel was showing.
  const searching = query.trim() !== '' && (query !== (req.query ?? '') || (!topic && !answer && !req.finding && req.ruleFamily === undefined && !req.tab));
  let body: React.ReactNode;
  const family = req.ruleFamily !== undefined ? RULE_FAMILIES[req.ruleFamily] : undefined;
  if (req.finding || family) {
    const info = family ? { ...family, lesson: family.necessity === 'style' ? 'pr-suggestions' : 'pr-spelling' } : explainFinding(req.finding!);
    const f = req.finding ?? { kind: '', message: '', original: '', suggestions: [] };
    body = (
      <>
        <h2 tabIndex={-1}>Why is this flagged? {info.name}</h2>
        {f.original && <p>KaiWriter flagged <strong>“{f.original}”</strong>{f.message ? `: ${f.message}` : '.'}</p>}
        <section><h3>The rule</h3><p>{info.rule}</p></section>
        <p className={info.necessity === 'style' ? 'kw-help-tag is-style' : 'kw-help-tag'}>{info.necessity === 'style' ? 'A suggestion about style. Your wording is not wrong; keep it if you prefer it.' : 'A correction. It is usually a mistake, but check: names, quotations and trade words can be right as they are.'}</p>
        {f.suggestions[0] && <section><h3>Suggested</h3><p>{f.suggestions[0]}</p></section>}
        {f.suggestions.length > 1 && <List title="Other choices" items={f.suggestions.slice(1, 6)} />}
        <div className="kw-help-actions"><button type="button" className="kw-help-primary" onClick={() => guide(info.lesson)}>Learn this in KaiAcademy: {lessonById(info.lesson)?.title}</button></div>
      </>
    );
  } else if (req.tab) {
    const feats = tabFeatures(req.tab);
    body = (
      <>
        <h2 tabIndex={-1}>{req.tab} tab</h2>
        {targetById(`editor.tab.${req.tab}`) && <p>{targetById(`editor.tab.${req.tab}`)!.purpose}</p>}
        <section><h3>Tools on this tab</h3><ul className="kw-help-links">{feats.map((f) => <li key={f.id}><button type="button" onClick={() => onOpen({ feature: f.id })}>{f.name}</button><span className="kw-help-muted"> · {f.summary}</span></li>)}</ul></section>
      </>
    );
  } else if (answer) {
    body = (
      <>
        <h2 tabIndex={-1}>{answer.question}</h2>
        <ol>{answer.answer.map((t) => <li key={t}>{t}</li>)}</ol>
        <div className="kw-help-actions">{answer.features.map((id) => { const t = helpTopic(id); return t ? <button key={id} type="button" onClick={() => onOpen({ feature: id })}>Help on {t.feature.name}</button> : null; })}</div>
      </>
    );
  } else if (topic) {
    const { feature } = topic;
    const offered = topic.tutorials.filter((t) => !t.featureIds.some((id) => helpTopic(id)?.feature.status === 'planned'));
    body = (
      <>
        <h2 tabIndex={-1}>{feature.name}</h2>
        {req.control && req.control !== feature.name && <p className="kw-help-muted">Help for “{req.control}”</p>}
        {feature.status !== 'available' && <p className="kw-help-tag is-style">{feature.status === 'experimental' ? 'Experimental' : 'Not available yet'}{feature.limits ? `: ${feature.limits}` : ''}</p>}
        {feature.unavailable && <p className="kw-help-tag is-style">{feature.unavailable}</p>}
        <section><h3>What it does</h3><p>{feature.summary}</p><p className="kw-help-muted">Where: {feature.where}{feature.offline ? ' · Works offline' : ''}</p></section>
        <List title="When to use it" items={topic.when} />
        {topic.how.length > 0 && <section><h3>How to use it</h3><ol>{topic.how.map((t) => <li key={t}>{t}</li>)}</ol></section>}
        <List title="Settings and options" items={topic.settings} />
        <List title="Shortcuts" items={topic.shortcuts} />
        <List title="Examples" items={topic.examples} />
        <List title="Common mistakes" items={topic.mistakes} />
        <List title="If it does not work" items={topic.troubleshooting} />
        {offered.length > 0 && <section><h3>Interactive tutorial</h3>{offered.map((t) => <button key={t.id} type="button" className="kw-help-primary" onClick={() => tutorial(t.id)}>Guide me: {t.title}</button>)}</section>}
        {topic.lessons.length > 0 && <section><h3>Related guides</h3><ul className="kw-help-links">{topic.lessons.slice(0, 6).map((l) => { const st = lessonStatus(l, import.meta.env.VITE_APP_VERSION); return <li key={l.id}><button type="button" onClick={() => guide(l.id)}>{l.title}</button>{st.status !== 'verified' && <span className="kw-help-muted"> ({st.status})</span>}</li>; })}</ul></section>}
      </>
    );
  } else {
    body = <h2 tabIndex={-1}>{req.control ? `Help on “${req.control}”` : 'KaiHelp'}</h2>;
  }

  return (
    <div ref={panel} className="kw-help" role="dialog" aria-label="KaiHelp" aria-modal="false">
      <div className="kw-help-top">
        <button type="button" onClick={onPick} title="Click a button or tool to see help on it">Pick a tool</button>
        <button type="button" aria-label="Close help" onClick={onClose}>×</button>
      </div>
      <label className="kw-help-search">Search help<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="For example: how do I delete a table?" /></label>
      {query.trim() && <p className="kw-help-ask"><button type="button" onClick={() => { onClose(); navigate(`/app?view=academy&ask=${encodeURIComponent(query.trim().slice(0, 600))}`, helpNav()); }}>Ask Kai about “{query.trim().length > 40 ? `${query.trim().slice(0, 40)}…` : query.trim()}”</button></p>}
      {error && <p role="alert">{error}</p>}
      {searching ? (
        <section aria-label="Help results">
          {req.control && !topic && query === req.query && <><h2 tabIndex={-1}>Help on “{req.control}”</h2><p className="kw-help-muted">{results.length ? 'Closest matches in KaiWriter’s help:' : ''}</p></>}
          {results.length ? <ul className="kw-help-results">{results.map((r) => (
            <li key={`${r.kind}:${r.id}`}><button type="button" onClick={() => openResult(r)}><span className="kw-help-kind">{{ lesson: 'Guide', feature: 'Tool', shortcut: 'Shortcut', tutorial: 'Tutorial', answer: 'Answer', rule: 'Proofreading' }[r.kind]}</span>{r.title}<small>{r.detail}</small></button></li>
          ))}</ul> : <p>No help found for “{query}”. Try other words, or browse KaiAcademy.</p>}
        </section>
      ) : body}
      {!searching && !topic && !answer && !req.finding && !family && !req.tab && <p className="kw-help-muted">Press F1 on any button for help on it, choose Pick a tool, or search. Everything here works offline.</p>}
    </div>
  );
}
