import {it,expect,afterEach,vi} from 'vitest';
import {parseDictionaryAddon,saveDictionaryAddons,activeDictionaryAddons,addonWords,addonAlternatives,saveAdvancedPreferences,DEFAULT_ADVANCED} from '../advancedWriting';
import {advancedGrammarIssues} from '../advancedGrammar';
import {connectPremium,disconnectPremium,premiumConnected,checkPremium} from '../languageToolPremium';
import {setStorageOwner} from '../idb';
afterEach(()=>{localStorage.clear();disconnectPremium();setStorageOwner('guest');vi.unstubAllGlobals();});
it('imports reusable words, alternatives and literal preferred phrases without executing regex',()=>{
 const pack=parseDictionaryAddon(JSON.stringify({format:'kaiwriter-dictionary',version:1,name:'Engineering',language:'en',words:['KaiWriter'],synonyms:{important:['critical']},replacements:[{from:'a+b',to:'sum',message:'Preferred wording'}]}));saveDictionaryAddons([pack]);
 expect(addonWords('en-GB')).toEqual(['KaiWriter']);expect(addonAlternatives('Important','en-US')).toEqual(['critical']);const issues=advancedGrammarIssues('An a+b expression, not aaab.');expect(issues.filter(i=>i.original==='a+b')).toHaveLength(1);expect(issues.some(i=>i.original==='aaab')).toBe(false);
 saveDictionaryAddons([{...pack,enabled:false}]);expect(activeDictionaryAddons('en-US')).toEqual([]);setStorageOwner('another');expect(activeDictionaryAddons('en-US')).toEqual([]);
});
it('rejects oversized, invalid and prototype-like dictionary entries',()=>{
 expect(()=>parseDictionaryAddon('x'.repeat(500001))).toThrow('500 KB');expect(()=>parseDictionaryAddon('{bad')).toThrow('JSON');expect(()=>parseDictionaryAddon(JSON.stringify({format:'kaiwriter-dictionary',version:1,name:'Bad',language:'en',words:[],synonyms:{constructor:['evil']}}))).toThrow('alternative');
 expect(parseDictionaryAddon('KaiWriter\nKainoter\nKaiWriter','Names').words).toEqual(['KaiWriter','Kainoter']);
});
it('offers agreement, tense and punctuation fixes with exact offsets and respects controls',()=>{
 const text='He have a idea,which we is reviewing . They did went home.';const issues=advancedGrammarIssues(text);expect(issues.map(i=>i.suggestions[0])).toEqual(expect.arrayContaining(['He has','an idea','we are','did go']));for(const issue of issues)expect(text.slice(issue.offset,issue.offset+issue.length)).toBe(issue.original);
 saveAdvancedPreferences({...DEFAULT_ADVANCED,grammar:false,punctuation:false,clarity:false});expect(advancedGrammarIssues(text)).toEqual([]);
});
it('never sends text before explicit consent and keeps API credentials out of local storage',async()=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);connectPremium('test@example.invalid','test-token','Medical');expect(premiumConnected()).toBe(true);expect(localStorage.length).toBe(0);await expect(checkPremium('Private draft','en-GB',false)).rejects.toThrow('Choose');expect(fetch).not.toHaveBeenCalled();setStorageOwner('other');expect(premiumConnected()).toBe(false);await expect(checkPremium('Text','en-GB',true)).rejects.toThrow('Connect');expect(fetch).not.toHaveBeenCalled();
});
it('uses the documented Premium endpoint and validates returned ranges and subscription confirmation',async()=>{
 connectPremium('test@example.invalid','test-token','Medical,Legal');saveAdvancedPreferences({...DEFAULT_ADVANCED,strict:true});const fetch=vi.fn(async()=>new Response(JSON.stringify({software:{premium:true},matches:[{offset:0,length:7,message:'Agreement',replacements:[{value:'He has'}],rule:{issueType:'grammar'}},{offset:500,length:9,message:'Invalid'}]}),{status:200}));vi.stubGlobal('fetch',fetch);
 const issues=await checkPremium('He have a pen.','en-GB',true);expect(issues).toHaveLength(1);expect(issues[0].original).toBe('He have');const [url,request]=fetch.mock.calls[0] as unknown as [string,RequestInit];expect(url).toBe('https://api.languagetoolplus.com/v2/check');const body=request.body as URLSearchParams;expect(body.get('apiKey')).toBe('test-token');expect(body.get('dicts')).toBe('Medical,Legal');expect(body.get('level')).toBe('picky');expect(request.redirect).toBe('error');expect(localStorage.getItem('apiKey')).toBeNull();
});
it('does not label free access or rejected credentials as Premium success',async()=>{
 connectPremium('test@example.invalid','test-token','');vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({software:{premium:false},matches:[]}),{status:200})));await expect(checkPremium('Text','en-US',true)).rejects.toThrow('did not confirm');
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('{}',{status:403})));await expect(checkPremium('Text','en-US',true)).rejects.toThrow('rejected');disconnectPremium();expect(premiumConnected()).toBe(false);
});

it('keeps subsequent suggestions aligned after a replacement and discards overlapping matches',async()=>{
 const {rebaseWritingIssues}=await import('../rebaseWritingIssues');const original='He have a idea.';const issues=advancedGrammarIssues(original);const first=issues.find(i=>i.original==='He have')!;const latest='He has a idea.';const remaining=rebaseWritingIssues(issues,first,'He has',latest);const next=remaining.find(i=>i.original==='a idea')!;expect(latest.slice(next.offset,next.offset+next.length)).toBe('a idea');expect(remaining.some(i=>i.id===first.id)).toBe(false);
 const stale=rebaseWritingIssues(issues,first,'He has','Something completely different.');expect(stale).toEqual([]);
});
