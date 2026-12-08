import { describe, it, expect } from 'vitest';
import { cleanWordHtml, isWordHtml } from '../../components/editor/paste/cleanPastedHtml';

// Shaped like what Word for Windows/Mac puts on the clipboard.
const WORD_HTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta name=Generator content="Microsoft Word 15"><style><!-- p.MsoNormal {margin:0cm;} --></style></head>
<body lang=EN-GB>
<!--StartFragment-->
<p class=MsoNormal><b><span style='font-size:14.0pt;mso-bidi-font-size:11.0pt'>Plan</span></b><o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span><![endif]>Buy <i>milk</i><o:p></o:p></p>
<p class=MsoListParagraphCxSpMiddle style='margin-left:72.0pt;mso-list:l0 level2 lfo1'><span style='font-family:"Courier New";mso-list:Ignore'>o<span>&nbsp;&nbsp; </span></span>Semi-skimmed<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp; </span></span>Bread<o:p></o:p></p>
<p class=MsoNormal><o:p>&nbsp;</o:p></p>
<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp; </span></span>First step<o:p></o:p></p>
<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>2.<span>&nbsp; </span></span>Second step<o:p></o:p></p>
<!--EndFragment-->
</body></html>`;

describe('pasting from Word', () => {
  it('recognises Word HTML', () => {
    expect(isWordHtml(WORD_HTML)).toBe(true);
    expect(isWordHtml('<p>Hello <b>web</b></p>')).toBe(false);
  });

  it('turns Word list paragraphs into real, nested lists', () => {
    const doc = new DOMParser().parseFromString(cleanWordHtml(WORD_HTML), 'text/html');
    const bullets = doc.querySelector('ul')!;
    expect(bullets).not.toBeNull();
    const ownText = (li: Element) => {
      const copy = li.cloneNode(true) as Element;
      copy.querySelectorAll('ul, ol').forEach((n) => n.remove());
      return copy.textContent?.replace(/\s+/g, ' ').trim();
    };
    const items = Array.from(bullets.children).map(ownText);
    expect(items).toEqual(['Buy milk', 'Bread']);
    expect(bullets.querySelector('li > ul > li')?.textContent?.trim()).toBe('Semi-skimmed');
    expect(bullets.querySelector('i')?.textContent).toBe('milk'); // formatting kept
    const numbered = doc.querySelector('ol')!;
    expect(Array.from(numbered.children).map((li) => li.textContent?.trim())).toEqual(['First step', 'Second step']);
    // No leftover bullet characters or Office markup.
    const html = doc.body.innerHTML;
    expect(html).not.toMatch(/·|mso-|<o:p|MsoList|StartFragment/);
    // One blank paragraph (Word's empty line), not one per source line break.
    expect(Array.from(doc.body.childNodes).map((n) => n.nodeName)).toEqual(['P', 'UL', 'P', 'OL']);
  });

  it('keeps ordinary formatting and drops Office-only styles', () => {
    const doc = new DOMParser().parseFromString(cleanWordHtml(WORD_HTML), 'text/html');
    const span = doc.querySelector('b span');
    expect(span?.getAttribute('style')).toBe('font-size:14.0pt');
    expect(doc.body.textContent).toContain('Plan');
  });
});
