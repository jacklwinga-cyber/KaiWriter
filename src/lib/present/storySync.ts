/**
 * Keeping the storyboard and the slides together.
 *
 * Each card remembers the slide made from it and a fingerprint of that slide as it was made.
 * Updating the slides from the storyboard redraws a slide only while its fingerprint still matches,
 * that is, while nobody has changed it by hand. Slides that were edited are kept as they are and
 * listed, new cards get new slides, and slides whose card was removed are left alone (the person
 * deletes them if they want to). Updating can be undone in one step, like any change.
 */
import type { Artboard, DesignNode } from '../design/model';
import { presentationFromOutline, type GenerateOptions } from './generate';
import { themeOfPresentation, applyMaster } from './layouts';
import { metaOf, type Presentation, type SlideSize } from './model';
import { slideBody, slideTitle } from './exportPresentation';
import { normalizeStory, storyOutline, type Story, type StoryCard } from './story';
import type { OutlineKind } from './outline';

const isMaster = (id: string) => /-kpm-(footer|number|logo)$/.test(id);

/**
 * A short fingerprint of what is on a slide, to tell whether it was changed by hand: what each
 * object shows (not the footer, number or logo, nor details the editor tidies when a slide opens),
 * the background and the speaker notes.
 */
const rnd = (n: number) => Math.round(Number(n) || 0);
/** What an object shows: kind, words, place and size (rounded), colour, picture, and a table's or chart's cells. */
function sig(n: DesignNode): unknown {
  const x = n as DesignNode & { text?: string; fill?: unknown; src?: string; data?: { kind?: string; rows?: unknown; title?: unknown }; children?: DesignNode[] };
  if (x.data) return [n.type, rnd(n.x), rnd(n.y), rnd(n.w), rnd(n.h), x.data.kind ?? '', JSON.stringify(x.data.rows ?? ''), String(x.data.title ?? '')];
  return [n.type, rnd(n.x), rnd(n.y), rnd(n.w), rnd(n.h), x.text ?? '', typeof x.fill === 'string' ? x.fill : '',
    x.src ? `${x.src.length}:${x.src.slice(-24)}` : '', Array.isArray(x.children) ? x.children.map(sig) : ''];
}
const shown = (nodes: DesignNode[]) => JSON.stringify(nodes.filter((n) => !isMaster(n.id)).map(sig));

export function slideFingerprint(p: Presentation, a: Artboard): string {
  const body = JSON.stringify([a.background ?? '', shown(a.children), (metaOf(p, a.id).notes ?? '').trim()]);
  let h = 5381;
  for (let i = 0; i < body.length; i++) h = ((h << 5) + h + body.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}-${body.length.toString(36)}`;
}

const linkAll = (story: Story, p: Presentation, ids: string[]): Story => ({
  ...story,
  cards: story.cards.map((c, i) => {
    const a = p.deck.artboards.find((x) => x.id === ids[i]);
    return a ? { ...c, link: { slideId: a.id, made: slideFingerprint(p, a) } } : c;
  }),
});

/** A new presentation from the storyboard, with the storyboard saved in it and linked to each slide. */
export function presentationFromStory(story: Story, size: SlideSize, options: GenerateOptions = {}): Presentation {
  const p = presentationFromOutline(storyOutline(story), size, { ...options, name: options.name ?? (story.subject || undefined) });
  const ids = p.deck.artboards.map((a) => a.id);
  return { ...p, story: linkAll(story, p, ids) };
}

const kindFromLayout = (layout?: string): OutlineKind => {
  switch (layout) {
    case 'title': return 'title';
    case 'section': return 'section';
    case 'comparison': return 'comparison';
    case 'timeline': return 'timeline';
    case 'statistics': return 'statistics';
    case 'image-text': return 'picture';
    case 'quote': return 'quote';
    case 'conclusion': return 'conclusion';
    case 'three-column': return 'columns';
    default: return 'content';
  }
};

/**
 * A storyboard from the slides a presentation already has: one card per slide, linked to it, so the
 * person can plan the story of an existing deck. The slides are not changed.
 */
export function storyFromPresentation(p: Presentation): Story {
  const cards: StoryCard[] = p.deck.artboards.slice(0, 30).map((a) => {
    const meta = metaOf(p, a.id);
    const body = slideBody(p, a).map((l) => l.replace(/^\s*(?:[-•–▪◦]|\d+[.)])\s+/, '').trim()).filter(Boolean).slice(0, 10);
    return {
      id: `c${a.id}`, role: 'custom', kind: kindFromLayout(meta.layout), title: slideTitle(p, a), message: '',
      points: body, evidence: [], visual: '', notes: meta.notes ?? '', references: [],
      link: { slideId: a.id, made: slideFingerprint(p, a) },
    };
  });
  return normalizeStory({ version: 1, blueprint: 'story', audience: 'general', knowledge: 'some', subject: p.name, cards })!;
}

export interface SyncReport { updated: string[]; kept: string[]; added: string[]; notInStory: string[] }

/**
 * The slides brought up to date with the storyboard. Slides changed by hand since they were made
 * are kept. Linked slides follow the storyboard's order; slides that are not on it keep their place
 * after the slide they followed.
 */
export function syncStory(p: Presentation, story: Story, options: GenerateOptions = {}): { presentation: Presentation; story: Story; report: SyncReport } {
  const report: SyncReport = { updated: [], kept: [], added: [], notInStory: [] };
  const fresh = presentationFromOutline(storyOutline(story), p.size, { ...options, theme: options.theme ?? themeOfPresentation(p) });
  const byId = new Map(p.deck.artboards.map((a) => [a.id, a]));
  const slides = { ...p.slides };
  const madeIds: string[] = [];
  const cardSlides: Artboard[] = [];
  const keptIds = new Set<string>();
  story.cards.forEach((c, i) => {
    const made = fresh.deck.artboards[i];
    const linked = c.link ? byId.get(c.link.slideId) : undefined;
    if (linked) {
      if (slideFingerprint(p, linked) !== c.link!.made) {
        report.kept.push(slideTitle(p, linked));
        keptIds.add(linked.id);
        cardSlides.push(linked); madeIds.push(linked.id);
        return;
      }
      // Unchanged since it was made: redraw it from the card, keeping the slide's id and settings.
      const old = metaOf(p, linked.id);
      const meta = metaOf(fresh, made.id);
      const roles = Object.fromEntries(Object.entries(meta.roles ?? {}).map(([id, r]) => [id, r]));
      slides[linked.id] = { ...old, layout: meta.layout, roles, notes: meta.notes };
      const next = { ...made, id: linked.id, name: made.name };
      if (shown(made.children) !== shown(linked.children) || (old.notes ?? '') !== (meta.notes ?? '')) report.updated.push(c.title || made.name);
      cardSlides.push(next); madeIds.push(linked.id);
      return;
    }
    slides[made.id] = metaOf(fresh, made.id);
    report.added.push(c.title || made.name);
    cardSlides.push(made); madeIds.push(made.id);
  });
  // Slides not on the storyboard stay, after the slide they followed.
  const linkedIds = new Set(madeIds);
  const order: Artboard[] = [];
  const extrasAfter = new Map<string | null, Artboard[]>();
  let prev: string | null = null;
  for (const a of p.deck.artboards) {
    if (linkedIds.has(a.id)) { prev = a.id; continue; }
    report.notInStory.push(slideTitle(p, a));
    extrasAfter.set(prev, [...(extrasAfter.get(prev) ?? []), a]);
  }
  order.push(...(extrasAfter.get(null) ?? []));
  for (const a of cardSlides) { order.push(a); order.push(...(extrasAfter.get(a.id) ?? [])); }
  let next: Presentation = applyMaster({ ...p, slides, deck: { ...p.deck, artboards: order } });
  const linked = { ...story, cards: story.cards.map((c, i) => {
    const a = next.deck.artboards.find((x) => x.id === madeIds[i]);
    return a ? { ...c, link: { slideId: a.id, made: keptIds.has(a.id) && c.link ? c.link.made : slideFingerprint(next, a) } } : c;
  }) };
  next = { ...next, story: linked };
  return { presentation: next, story: linked, report };
}
