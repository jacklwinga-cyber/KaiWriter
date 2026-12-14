import {it,expect,vi} from 'vitest';
vi.mock('../offlineSpelling',()=>({offlineSpelling:async()=>[]}));
import {analyzeWriting} from '../writingAssist';
it('offers a shorter statement without changing text automatically',async()=>{
 const text='Hello. I am writing to inform you that the project is ready.';
 const issues=await analyzeWriting(text);const suggestion=issues.find(issue=>issue.original==='I am writing to inform you that');expect(suggestion?.suggestions).toEqual(['Please note that']);expect(text.slice(suggestion!.offset,suggestion!.offset+suggestion!.length)).toBe(suggestion!.original);
});
it('keeps long-sentence selection offsets aligned after leading whitespace',async()=>{
 const text='  '+Array.from({length:40},(_,i)=>'word'+i).join(' ')+'.';const issue=(await analyzeWriting(text)).find(issue=>issue.kind==='clarity'&&issue.suggestions.length===0);expect(text.slice(issue!.offset,issue!.offset+issue!.length)).toBe(issue!.original);
});
