/**
 * Opening a .kaipresent file someone sent you: hostile content must be refused or made harmless,
 * and nothing in the file may make KaiWriter fetch from the internet or run script.
 */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { readNativeFile, writeNativeFile } from '../present/nativeFile';
import { presentationFromOutline } from '../present/generate';
import { SLIDE_SIZES, type Presentation } from '../present/model';
import { validateOutline } from '../present/outline';
import { makeImage, type DesignNode } from '../design/model';

const deck = () => presentationFromOutline(validateOutline({ title: 'Test', slides: [{ kind: 'title', title: 'Hello', message: 'World' }, { kind: 'content', title: 'Two', points: ['a'] }] })!, SLIDE_SIZES[0]);
const bytesOf = (blob: Blob) => new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(blob); });
const walk = (nodes: DesignNode[], out: DesignNode[] = []) => { for (const n of nodes) { out.push(n); if ('children' in n && Array.isArray(n.children)) walk(n.children as DesignNode[], out); } return out; };
const srcs = (p: Presentation) => walk(p.deck.artboards.flatMap((a) => a.children)).filter((n) => n.type === 'image').map((n) => (n as { src: string }).src);

async function fileWith(edit: (json: Record<string, unknown>, zip: JSZip) => void | Promise<void>): Promise<Blob> {
  const zip = await JSZip.loadAsync(await bytesOf(await writeNativeFile(deck())));
  const json = JSON.parse(await zip.file('presentation.json')!.async('string'));
  await edit(json, zip);
  zip.file('presentation.json', JSON.stringify(json));
  return zip.generateAsync({ type: 'blob' });
}
const withImage = (src: string) => fileWith((json) => {
  const slides = (json.deck as { artboards: Array<{ children: unknown[] }> }).artboards;
  slides[0].children.push({ ...makeImage(src, { x: 10, y: 10, w: 100, h: 100 }, 100, 100), id: 'evil' });
});

describe('Opening a .kaipresent file safely', () => {
  it('never keeps a picture that would load from the internet or run script', async () => {
    for (const src of ['https://tracker.example/pixel.png', 'http://example.com/a.png', '//example.com/a.png', 'javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'blob:https://x/y']) {
      const p = (await readNativeFile(await withImage(src))).presentation;
      expect(srcs(p).filter((s) => !/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i.test(s)), src).toEqual([]);
    }
  });

  it('keeps an ordinary picture (so the checks above are not just dropping every picture)', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    expect(srcs((await readNativeFile(await withImage(png))).presentation)).toContain(png);
  });

  it('removes script from an SVG picture stored inside the presentation itself', async () => {
    const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><image href="https://tracker.example/x.png"/><rect width="5" height="5"/></svg>');
    const p = (await readNativeFile(await withImage(svg))).presentation;
    for (const s of srcs(p)) {
      const text = s.startsWith('data:image/svg') ? decodeURIComponent(s.replace(/^data:image\/svg\+xml(;base64)?,/, '')) : '';
      expect(text).not.toMatch(/<script|onload|https?:/i);
    }
  });

  it('refuses unsafe paths and files that unpack to far more than their size', async () => {
    const zip = new JSZip();
    zip.file('presentation.json', JSON.stringify(deck()));
    zip.file('../outside.txt', 'x');
    await expect(readNativeFile(await zip.generateAsync({ type: 'blob' }))).rejects.toThrow(/unsafe paths/);
    const bomb = new JSZip();
    bomb.file('presentation.json', JSON.stringify(deck()));
    bomb.file('assets/a.png', new Uint8Array(20_000_000));
    await expect(readNativeFile(await bomb.generateAsync({ type: 'blob', compression: 'DEFLATE' }))).rejects.toThrow(/zip bomb/);
  });

  it('refuses things that are not KaiPresent files, with a plain message', async () => {
    await expect(readNativeFile(new Blob(['hello']))).rejects.toThrow(/not a KaiPresent file/);
    const zip = new JSZip(); zip.file('presentation.json', '{not json');
    await expect(readNativeFile(await zip.generateAsync({ type: 'blob' }))).rejects.toThrow(/damaged/);
    const empty = new JSZip(); empty.file('presentation.json', JSON.stringify({ format: 'something-else' }));
    await expect(readNativeFile(await empty.generateAsync({ type: 'blob' }))).rejects.toThrow(/does not hold a KaiPresent presentation/);
  });

  it('a link on an object that is not http, https or mailto is not kept', async () => {
    const f = await fileWith((json) => {
      const slides = (json.deck as { artboards: Array<{ children: Array<Record<string, unknown>> }> }).artboards;
      slides[0].children[0].link = 'javascript:alert(1)';
    });
    const p = (await readNativeFile(f)).presentation;
    const links = walk(p.deck.artboards.flatMap((a) => a.children)).map((n) => (n as { link?: string }).link).filter(Boolean);
    expect(links.filter((l) => !/^(https?:|mailto:)/i.test(l!))).toEqual([]);
  });
});
