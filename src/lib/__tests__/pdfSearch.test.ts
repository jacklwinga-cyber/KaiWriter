import { expect, it } from 'vitest';
import { markMatches } from '../pdfSearch';

it('highlights every match in a PDF text layer and clears old highlights', () => {
  const box = document.createElement('div');
  box.innerHTML = '<span>The quarterly Budget is reviewed.</span><span>budget, budget</span><span>Nothing here</span>';
  expect(markMatches(box, 'budget')).toBe(3);
  expect([...box.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Budget', 'budget', 'budget']);
  expect(box.textContent).toBe('The quarterly Budget is reviewed.budget, budgetNothing here');
  expect(markMatches(box, 'reviewed (')).toBe(0);
  expect(box.querySelectorAll('mark').length).toBe(0);
  expect(box.querySelector('span')!.childNodes.length).toBe(1);
});
