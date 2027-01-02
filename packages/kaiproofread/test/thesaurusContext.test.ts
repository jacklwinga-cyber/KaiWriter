import { expect,it } from 'vitest';
import { rankThesaurusAlternatives } from '../src/thesaurusContext';
import type { ThesaurusEntry } from '../src/lexicon';
const entry:ThesaurusEntry={word:'aid',senses:[
  {pos:'v',gloss:'give assistance',synonyms:['assist','help'],antonyms:[],broader:[]},
  {pos:'n',gloss:'money or material help',synonyms:['financial aid','assistance'],antonyms:[],broader:[]},
]};
it('ranks existing alternatives within a sense using both neighbouring pairs',()=>{
  const text='We will aid you with the project.';
  const ranked=rankThesaurusAlternatives(entry,'aid',text,text.indexOf('aid'));
  expect(ranked.senses[0].synonyms).toEqual(['help','assist']);
  expect(ranked.senses[0].contextualAlternative).toBe('help');
  expect(ranked.senses[1]).toEqual(entry.senses[1]);
  expect(entry.senses[0].synonyms).toEqual(['assist','help']);
});
it('abstains with one cue, punctuation, literals, changed selections and inflections',()=>{
  for(const text of ['We will aid.','We will aid, you.','We will aid\nyou.','We will `aid` you.']){
    expect(rankThesaurusAlternatives(entry,'aid',text,text.indexOf('aid'))).toEqual(entry);
  }
  expect(rankThesaurusAlternatives(entry,'aids','We will aids you.',8)).toEqual(entry);
  expect(rankThesaurusAlternatives(entry,'aid','We will aid you.',0)).toEqual(entry);
});
