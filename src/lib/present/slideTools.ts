/**
 * Slide helpers that work on this device with no AI: speaker notes from a slide's own text, a
 * layout suggestion from what is on the slide, splitting a crowded slide in two, and a closing
 * slide that lists the talk's own slide titles. They never add facts that are not on the slides.
 */
import { newId } from '../brand/brandProfile';
import { isDataBlock } from '../design/dataBlock';
import type { Artboard, TextNode } from '../design/model';
import { remapRuns } from '../design/richText';
import { layoutSlide, PLACEHOLDER } from './layouts';
import { insertSlides, metaOf, type Presentation } from './model';

const isText = (n: { type: string }): n is TextNode => n.type === 'text';
const PROMPTS = new Set<string>([...Object.values(PLACEHOLDER), 'SECTION', 'What the number means', '— Name, role', 'Thank you — questions welcome']);
const real = (t: string) => t.trim() !== '' && !PROMPTS.has(t.trim()) && !/^\[[^\]]*\]$/.test(t.trim());

function slideText(p: Presentation, a: Artboard) {
  const roles = metaOf(p, a.id).roles ?? {};
  const texts = a.children.filter(isText).filter((n) => !/-kpm-/.test(n.id) && roles[n.id] !== 'footer' && roles[n.id] !== 'number');
  const title = texts.find((n) => roles[n.id] === 'title') ?? texts.slice().sort((x, y) => y.fontSize - x.fontSize)[0];
  const rest = texts.filter((n) => n !== title);
  const lines = rest.flatMap((n) => n.text.split('\n')).map((l) => l.replace(/^\t+/, '').trim()).filter(real);
  return { title: title && real(title.text) ? title.text.trim() : '', lines, roles, texts };
}

/** Speaker notes built from what is on the slide. */
export function notesFromSlide(p: Presentation, slideId: string): string {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  if (!a) return '';
  const { title, lines } = slideText(p, a);
  if (!title && !lines.length) return '';
  const parts = [title ? `Introduce “${title}”.` : 'Introduce this slide.'];
  if (lines.length === 1) parts.push(`Make the point: ${lines[0]}`);
  else if (lines.length) parts.push(`Cover these points in turn:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`);
  if (a.children.some((n) => isDataBlock(n))) parts.push('Explain what the table or chart shows and the one thing to take from it.');
  if (a.children.some((n) => n.type === 'image')) parts.push('Say what the picture shows.');
  parts.push('Pause for questions before moving on.');
  return parts.join('\n\n');
}

/** A layout that suits what is on the slide, with the reason, or null when the current one fits. */
export function suggestLayout(p: Presentation, slideId: string): { layout: string; reason: string } | null {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  if (!a) return null;
  const current = metaOf(p, slideId).layout;
  const { lines } = slideText(p, a);
  const pictures = a.children.filter((n) => n.type === 'image').length;
  const numbers = lines.filter((l) => /^[£$€]?\d[\d,.]*\s?(%|k|m)?$/i.test(l.split(/\s+/)[0] ?? '') && l.split(/\s+/).length <= 6);
  const pick = (layout: string, reason: string) => (layout === current ? null : { layout, reason });
  if (pictures >= 1 && lines.length <= 5) return pick('image-text', 'It has a picture and a few points: a picture beside the text gives both room.');
  if (numbers.length >= 2 && numbers.length <= 3 && lines.length <= 3) return pick('statistics', 'It shows a few figures: big numbers with labels make them stand out.');
  if (lines.length > 7) return pick('two-column', `It has ${lines.length} points: two columns keep them readable (or split the slide).`);
  if (lines.length === 3 && lines.every((l) => l.split(/\s+/).length <= 12)) return pick('three-column', 'It has three short points: three columns give each its own space.');
  if (lines.length >= 1 && lines.length <= 7) return pick('title-content', 'A title with a list suits this many points.');
  return null;
}

/** Splits the slide's longest list box in two: the second half moves to a copy placed after it, titled “(continued)”. */
export function splitSlide(p: Presentation, slideId: string): { presentation: Presentation; id: string } | null {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  if (!a) return null;
  const { roles, texts } = slideText(p, a);
  const box = texts.filter((n) => roles[n.id] !== 'title').sort((x, y) => y.text.split('\n').length - x.text.split('\n').length)[0];
  const lines = box?.text.split('\n') ?? [];
  if (!box || lines.length < 4) return null;
  const half = Math.ceil(lines.length / 2);
  const keep = lines.slice(0, half).join('\n'), move = lines.slice(half).join('\n');
  const base = { fontFamily: box.fontFamily, fontSize: box.fontSize, fontWeight: box.fontWeight, italic: box.italic, underline: box.underline, colour: box.colour };
  const edit = (t: TextNode, text: string): TextNode => ({ ...t, text, ...(t.runs ? { runs: remapRuns(t.text, text, t.runs, base) } : {}) });
  const meta = metaOf(p, slideId);
  const newIds = new Map(a.children.map((n) => [n.id, newId()]));
  const copy: Artboard = {
    ...a, id: newId(), name: `${a.name} (continued)`.slice(0, 120),
    children: a.children.map((n) => {
      const id = newIds.get(n.id)!;
      if (n.id === box.id) return { ...edit(box, move), id };
      if (isText(n) && roles[n.id] === 'title' && real(n.text) && !/\(continued\)$/.test(n.text)) return { ...n, id, text: `${n.text} (continued)`, ...(n.runs ? { runs: remapRuns(n.text, `${n.text} (continued)`, n.runs, n) } : {}) };
      return { ...n, id };
    }),
  };
  const roles2 = Object.fromEntries(Object.entries(meta.roles ?? {}).map(([k, r]) => [newIds.get(k) ?? k, r]));
  const kept = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((x) => (x.id === slideId ? { ...x, children: x.children.map((n) => (n.id === box.id ? edit(box, keep) : n)) } : x)) } };
  return { presentation: insertSlides(kept, [{ artboard: copy, meta: { ...meta, roles: roles2, notes: '' } }], slideId), id: copy.id };
}

/** A closing slide listing the talk's own slide titles (title, section and closing slides left out). */
export function conclusionFromSlides(p: Presentation): { presentation: Presentation; id: string } | null {
  const skip = new Set(['title', 'section', 'conclusion', 'quote', 'full-image']);
  const titles = p.deck.artboards.filter((a) => !metaOf(p, a.id).hidden && !skip.has(metaOf(p, a.id).layout)).map((a) => slideText(p, a).title).filter(Boolean)
    .filter((t, i, all) => all.indexOf(t.replace(/ \(continued\)$/, '')) === i && !/\(continued\)$/.test(t));
  if (!titles.length) return null;
  const s = layoutSlide(p, 'conclusion', 'Summary');
  const roles = s.meta.roles ?? {};
  const children = s.artboard.children.map((n) => (isText(n) && roles[n.id] === 'title' ? { ...n, text: 'Summary' } : isText(n) && roles[n.id] === 'body' ? { ...n, text: titles.slice(0, 6).join('\n') } : n));
  const last = p.deck.artboards[p.deck.artboards.length - 1]?.id ?? null;
  const artboard = { ...s.artboard, id: newId(), children };
  return { presentation: insertSlides(p, [{ artboard, meta: { ...s.meta, notes: 'Recap the main points, then invite questions.' } }], last), id: artboard.id };
}
