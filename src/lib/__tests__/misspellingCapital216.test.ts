import { writeFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { handleLanguageRequest,type LanguageReply } from '../languageService';
const cases = [
  ['Inthe morning we will check the work.', 'Inthe', 'In the'],
  ['Pleaseconfirm the date before Friday.', 'Pleaseconfirm', 'Please confirm'],
  ['They arrived. Inthe evening we reviewed the work.', 'Inthe', 'In the'],
  ['Havebeen waiting for the parts.', 'Havebeen', 'Have been'],
  ['Beforethe meeting we checked the figures.', 'Beforethe', 'Before the'],
] as const;
const controls = [
  'In the morning we will check the work.',
  'Please confirm the date before Friday.',
  'Before the meeting we checked the figures.',
  'We met Inthe at the office. Inthe confirmed the date.',
  'Inthe Panel is a brand name.',
  'We spoke to Dr. Inthe today.',
  'The web address is https://example.com/Inthe and the code is `Inthe`.',
];
async function check(text:string,words:string[]=[]){
  const replies:LanguageReply[]=[];
  await handleLanguageRequest({id:216,op:'spell',text,language:'en-GB',words},r=>replies.push(r));
  expect(replies.some(r=>'error' in r)).toBe(false);
  return replies.flatMap(r=>'matches' in r?r.matches:[]);
}
it('recognises sentence-initial missing spaces and preserves names and protected text',async()=>{
  let detected=0, first=0;
  const results=[];
  for(const [text,original,correction] of cases){
    const hit=(await check(text)).find(f=>f.original===original);
    if(hit)detected++;
    if(hit?.suggestions[0]===correction)first++;
    results.push({original,suggestions:hit?.suggestions??[]});
  }
  const falseFlags=[];
  for(const text of controls){const matches=await check(text);if(matches.length) falseFlags.push({text,matches});}
  const report={cases:cases.length,detected,first,controls:controls.length,falseFlags,results};
  if(process.env.KAI_CAP216_REPORT)writeFileSync(process.env.KAI_CAP216_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.KAI_CAP216_BASELINE==='1')return;
  expect(report.first).toBe(cases.length);
  expect(report.falseFlags).toEqual([]);
  expect(await check('Inthe morning.', ['inthe'])).toEqual([]);
},60000);
