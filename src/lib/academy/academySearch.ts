/**
 * KaiAcademy offline search (brief §25): lessons, features and keyboard
 * shortcuts, found by ordinary words, menu names, keys and other words for the
 * same thing. Runs entirely on this device; no AI service is called.
 */
import { FEATURES, type Feature } from './featureRegistry';
import { COURSES, LESSONS } from './courses';
import { SHORTCUTS } from '../../components/editor/shortcuts/shortcutList';
import { TUTORIALS } from './tutorials';
import { HELP_ANSWERS, RULE_FAMILIES } from './help';

/** Words and phrases that mean the same thing. */
const SAME: string[][] = [
  ['delete', 'remove', 'get rid of', 'erase', 'take out', 'clear', 'bin'],
  ['insert', 'add', 'put in', 'create', 'make', 'new'],
  ['table', 'grid', 'rows and columns'],
  ['picture', 'image', 'photo', 'photograph', 'pic'],
  ['save', 'download', 'keep', 'store'],
  ['send', 'email', 'e-mail', 'share', 'attach', 'attachment'],
  ['find', 'search', 'look for', 'locate'],
  ['replace', 'swap', 'change every'],
  ['word', 'docx', 'microsoft word'],
  ['presentation', 'slides', 'slideshow', 'deck', 'powerpoint', 'pptx'],
  ['spelling', 'spell check', 'typo', 'proofread', 'proofreading', 'grammar'],
  ['shortcut', 'keyboard', 'keys', 'hotkey'],
  ['backup', 'back up', 'recover', 'restore'],
  ['calendar', 'events', 'diary', 'schedule', 'ics'],
  ['template', 'ready-made', 'layout'],
  ['colour', 'color'],
  ['centre', 'center'],
  ['print', 'printer'],
  ['logo', 'brand', 'branding'],
  ['help', 'how do i', 'tutorial', 'guide', 'learn'],
  ['undo', 'go back', 'mistake'],
  ['scan', 'ocr', 'camera'],
];
const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'my', 'i', 'how', 'do', 'can', 'is', 'it', 'with', 'from', 'what', 'where', 'please', 'want', 'me', 'this', 'that']);

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9+./#\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);

/** Groups a query touches, by whole phrase. */
function groupsIn(q: string): number[] {
  const out: number[] = [];
  SAME.forEach((g, i) => { if (g.some((p) => (` ${q} `).includes(` ${p} `) || (!p.includes(' ') && q.split(' ').some((w) => stem(w) === stem(p))))) out.push(i); });
  return out;
}

export type ResultKind = 'lesson' | 'feature' | 'shortcut' | 'tutorial' | 'answer' | 'rule';
export interface SearchResult { kind: ResultKind; id: string; title: string; detail: string; score: number }

interface Doc { kind: ResultKind; id: string; title: string; detail: string; text: string }

function docs(): Doc[] {
  const out: Doc[] = [];
  for (const l of LESSONS) {
    const feats = l.featureIds.map((id) => FEATURES.find((f) => f.id === id)).filter(Boolean) as Feature[];
    const course = COURSES.find((c) => c.id === l.courseId);
    out.push({ kind: 'lesson', id: l.id, title: l.title, detail: `${l.kind === 'quick guide' ? 'Quick guide' : 'Lesson'} · ${course?.title ?? ''} · ${l.minutes} min`,
      text: norm([l.title, l.objective, l.explanation, ...l.steps.map((s) => s.text), ...l.shortcuts, ...l.troubleshooting, ...feats.map((f) => `${f.name} ${f.keywords ?? ''} ${f.where}`)].join(' ')) });
  }
  for (const f of FEATURES) {
    out.push({ kind: 'feature', id: f.id, title: f.name, detail: `${f.module} · ${f.where}${f.status === 'available' ? '' : ` · ${f.status}`}`,
      text: norm(`${f.name} ${f.summary} ${f.where} ${f.keywords ?? ''} ${f.shortcut ?? ''} ${f.module}`) });
  }
  for (const t of TUTORIALS) {
    out.push({ kind: 'tutorial', id: t.id, title: t.title, detail: `Guided tutorial · ${t.steps.length} steps`, text: norm([t.title, ...t.steps.map((s) => `${s.title} ${s.instruction}`)].join(' ')) });
  }
  for (const a of HELP_ANSWERS) {
    out.push({ kind: 'answer', id: a.id, title: a.question, detail: 'Help', text: norm([a.question, a.keywords, ...a.answer].join(' ')) });
  }
  RULE_FAMILIES.forEach((r, i) => {
    out.push({ kind: 'rule', id: `rule:${i}`, title: `Why is this flagged? ${r.name}`, detail: r.necessity === 'style' ? 'Proofreading · a suggestion' : 'Proofreading · a correction', text: norm(`${r.name} ${r.rule} flagged underlined error mistake why`) });
  });
  for (const s of SHORTCUTS) {
    out.push({ kind: 'shortcut', id: `key:${s.keys}`, title: s.label, detail: `${s.keys}${s.mac ? ` (Mac: ${s.mac})` : ''}`, text: norm(`${s.label} ${s.keys} ${s.mac ?? ''} ${s.group}`) });
  }
  return out;
}
let INDEX: Doc[] | null = null;

/** Best matches first. An empty query returns nothing. */
export function searchAcademy(query: string, limit = 20): SearchResult[] {
  const q = norm(query);
  if (!q) return [];
  INDEX ??= docs();
  const words = q.split(' ').filter((w) => !STOP.has(w));
  const groups = groupsIn(q);
  const keyLike = /^(ctrl|cmd|alt|shift|option|f\d+)/.test(q);
  const results: SearchResult[] = [];
  for (const d of INDEX) {
    let score = 0;
    const title = norm(d.title);
    if (keyLike && norm(d.detail).startsWith(q)) score += 8;
    if (title === q) score += 6; else if (title.includes(q)) score += 4;
    else if (d.text.includes(q)) score += 3;
    let hit = 0;
    for (const w of words) {
      const sw = stem(w);
      if (title.split(' ').some((t) => stem(t) === sw)) { score += 2; hit++; }
      else if (d.text.split(' ').some((t) => stem(t) === sw)) { score += 1; hit++; }
    }
    // Other words for the same thing: each group the query touches that the document also has.
    for (const gi of groups) {
      if (SAME[gi].some((p) => (` ${d.text} `).includes(` ${p} `) || (!p.includes(' ') && d.text.split(' ').some((t) => stem(t) === stem(p))))) { score += 2; hit++; }
    }
    if (!hit && score < 3) continue;
    if (d.kind === 'lesson') score += 1; // a lesson is the most useful answer to a question
    results.push({ kind: d.kind, id: d.id, title: d.title, detail: d.detail, score });
  }
  results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  // Keep the useful answers: drop matches far weaker than the best one.
  const floor = (results[0]?.score ?? 0) * 0.4;
  return results.filter((r) => r.score >= floor).slice(0, limit);
}
