/**
 * Clean HTML pasted from Microsoft Word (and Outlook): turn Word's list
 * paragraphs ("·" + mso-list) into real lists, drop Office-only markup
 * (<o:p>, conditional comments, mso- styles) and keep ordinary formatting.
 */

export function isWordHtml(html: string): boolean {
  return /urn:schemas-microsoft-com:office|class="?Mso|mso-list|<o:p>/i.test(html);
}

const LIST_LEVEL = /mso-list:\s*l(\d+)\s+level(\d+)/i;
const ORDERED_MARKER = /^\(?([0-9]{1,3}|[a-z]{1,3}|[ivxlcdm]{1,6})[.)]$/i;

/** Remove mso-* declarations from a style attribute; returns the rest. */
function cleanStyle(style: string): string {
  return style
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d && !/^mso-/i.test(d) && !/^(tab-stops|text-indent|margin[a-z-]*|line-height|page-break[a-z-]*)\s*:/i.test(d))
    .join('; ');
}

export function cleanWordHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  // Office-only markup.
  doc.querySelectorAll('style, meta, link, xml, script, title').forEach((n) => n.remove());
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.parentNode?.removeChild(c));
  // <o:p> (DOMParser keeps the prefix in the tag name).
  Array.from(body.getElementsByTagName('*'))
    .filter((el) => el.tagName.toLowerCase() === 'o:p')
    .forEach((el) => {
      const text = el.textContent?.replace(/\u00A0/g, ' ').trim();
      if (text) el.replaceWith(...Array.from(el.childNodes));
      else el.remove();
    });

  // Word lists: consecutive <p style="mso-list:lN levelM"> paragraphs.
  const paragraphs = Array.from(body.querySelectorAll('p'));
  let run: { list: HTMLElement; level: number; stack: HTMLElement[] } | null = null;
  let lastList: Element | null = null;
  for (const p of paragraphs) {
    const m = LIST_LEVEL.exec(p.getAttribute('style') ?? '');
    if (!m) {
      run = null;
      continue;
    }
    const level = Math.max(1, Number(m[2]));
    // The bullet/number Word writes out, in a span marked mso-list:Ignore.
    const ignore = Array.from(p.querySelectorAll('span')).find((s) => /mso-list:\s*Ignore/i.test(s.getAttribute('style') ?? ''));
    const marker = (ignore?.textContent ?? '').replace(/\u00A0/g, ' ').trim();
    const ordered = ORDERED_MARKER.test(marker);
    ignore?.remove();

    const li = doc.createElement('li');
    li.append(...Array.from(p.childNodes));
    // Continue the list only if this paragraph directly follows the previous list paragraph.
    const continues = run && lastList && p.previousElementSibling === lastList;
    if (!continues || !run) {
      const list = doc.createElement(ordered ? 'ol' : 'ul');
      p.replaceWith(list);
      run = { list, level: 1, stack: [list] };
    } else {
      p.remove();
    }
    // Nest to the paragraph's level.
    while (run.stack.length < level) {
      const parentLi = run.stack[run.stack.length - 1].lastElementChild ?? run.stack[run.stack.length - 1].appendChild(doc.createElement('li'));
      const nested = doc.createElement(ordered ? 'ol' : 'ul');
      parentLi.appendChild(nested);
      run.stack.push(nested);
    }
    while (run.stack.length > level) run.stack.pop();
    run.stack[run.stack.length - 1].appendChild(li);
    lastList = run.stack[0];
  }

  // Office styles and classes.
  body.querySelectorAll('[style]').forEach((el) => {
    const rest = cleanStyle(el.getAttribute('style') ?? '');
    if (rest) el.setAttribute('style', rest);
    else el.removeAttribute('style');
  });
  body.querySelectorAll('[class]').forEach((el) => {
    if (/^Mso/i.test(el.getAttribute('class') ?? '')) el.removeAttribute('class');
  });
  body.querySelectorAll('[lang]').forEach((el) => el.removeAttribute('lang'));

  // Line breaks in Word's HTML source between blocks are not blank lines.
  const BLOCK = /^(P|UL|OL|LI|TABLE|TBODY|THEAD|TR|TD|TH|H[1-6]|DIV|BLOCKQUOTE)$/;
  const stripBetweenBlocks = (parent: Element) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim() && (parent === body || BLOCK.test(parent.tagName))) {
        const prev = child.previousSibling;
        const next = child.nextSibling;
        const isBlock = (n: ChildNode | null) => !n || (n.nodeType === Node.ELEMENT_NODE && BLOCK.test((n as Element).tagName));
        if (isBlock(prev) && isBlock(next)) child.remove();
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        stripBetweenBlocks(child as Element);
      }
    }
  };
  body.normalize(); // merge neighbouring text nodes first
  stripBetweenBlocks(body);

  return body.innerHTML;
}

/**
 * Paste ▸ Merge Formatting, as in Word: keep emphasis (bold, italic,
 * underline, strikethrough), lists, links, tables and pictures; drop fonts,
 * sizes, colours, highlights and heading styles so the text takes the
 * formatting where it lands.
 */
export function mergeFormattingHtml(html: string): string {
  const source = isWordHtml(html) ? cleanWordHtml(html) : html;
  const doc = new DOMParser().parseFromString(source, 'text/html');
  const body = doc.body;
  body.querySelectorAll('style, meta, link, script, title').forEach((el) => el.remove());

  // Emphasis given by inline styles (Google Docs, web pages) becomes tags.
  body.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    const s = el.style;
    const weight = s.fontWeight;
    const wrap: string[] = [];
    if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) wrap.push('b');
    if (s.fontStyle === 'italic' || s.fontStyle === 'oblique') wrap.push('i');
    const deco = `${s.textDecoration} ${s.textDecorationLine}`;
    if (/underline/.test(deco)) wrap.push('u');
    if (/line-through/.test(deco)) wrap.push('s');
    // A bold <b> with font-weight: normal (Google Docs' wrapper) is not bold.
    if (el.tagName === 'B' && (weight === 'normal' || weight === '400')) {
      el.replaceWith(...Array.from(el.childNodes));
      return;
    }
    if (wrap.length && el.childNodes.length) {
      let inner: Node = doc.createDocumentFragment();
      Array.from(el.childNodes).forEach((c) => inner.appendChild(c));
      for (const tag of wrap) {
        const w = doc.createElement(tag);
        w.appendChild(inner);
        inner = w;
      }
      el.appendChild(inner);
    }
  });

  body.querySelectorAll('[style], [class], [color], [face], [size], [bgcolor], [align], [id]').forEach((el) => {
    for (const a of ['style', 'class', 'color', 'face', 'size', 'bgcolor', 'align', 'id']) el.removeAttribute(a);
  });
  body.querySelectorAll('font, span, mark').forEach((el) => el.replaceWith(...Array.from(el.childNodes)));
  // Headings and quotes take the destination's paragraph style.
  body.querySelectorAll('h1, h2, h3, h4, h5, h6, blockquote').forEach((el) => {
    const p = doc.createElement('p');
    p.append(...Array.from(el.childNodes));
    el.replaceWith(p);
  });
  return body.innerHTML;
}
