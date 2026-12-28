import { describe, expect, it } from 'vitest';
import { lookUp, lookUpWithContext, setThesaurusLoader } from '../thesaurus';
describe('KaiWriter contextual thesaurus', () => {
  it('ranks meanings locally when context supports one and preserves default order otherwise', async () => {
    const loaded:string[]=[];
    setThesaurusLoader(async key => {
      loaded.push(key);
      return {bank:[['n','sloping land beside a body of water',['riverbank']],['n','financial institution that accepts deposits of money',['depository']]]};
    });
    const original=await lookUp('bank');
    const noContext=await lookUpWithContext('bank','word');
    expect(noContext.contextMatch).toBe(false);
    expect(noContext.entry).toEqual(original);
    const context=await lookUpWithContext('bank','The financial institution accepts deposits of money.');
    expect(context.contextMatch).toBe(true);
    expect(context.contextEvidence).toContain('deposits');
    const negated=await lookUpWithContext('bank','Not a financial institution accepting deposits of money.');
    expect(negated.contextMatch).toBe(false);
    expect(context.entry?.senses[0].synonyms).toContain('depository');
    expect(loaded).toEqual(['b']);
    expect((await lookUp('bank'))?.senses[0].synonyms).toContain('riverbank');
  });
});
