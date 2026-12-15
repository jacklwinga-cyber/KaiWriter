import {afterEach,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import nspell from 'nspell';
import {spellingFindings} from '../../../packages/kaiproofread/src/index';
const checkSpelling=(text:string,aff:string,dic:string,words:string[])=>spellingFindings(text,nspell(aff,dic),{accepted:words});
import {loadWritingPreferences,saveWritingPreferences,correctCommonTypo} from '../writingPreferences';
import {setStorageOwner} from '../idb';
const dictionary=(language:string)=>({aff:readFileSync(`src/vendor/dictionaries/${language}/index.aff`,'utf8'),dic:readFileSync(`src/vendor/dictionaries/${language}/index.dic`,'utf8')});
afterEach(()=>{localStorage.clear();setStorageOwner('guest');});
it('recognises dictionary words, returns replacements with exact document offsets, and honours custom words',()=>{
 const {aff,dic}=dictionary('en-US');const text='A mispelled word and Prowire.';
 const issues=checkSpelling(text,aff,dic,['prowire']);expect(issues).toHaveLength(1);expect(issues[0].suggestions).toContain('misspelled');expect(text.slice(issues[0].offset,issues[0].offset+issues[0].original.length)).toBe('mispelled');
});
it('uses British and American dictionaries independently',()=>{
 const us=dictionary('en-US'),gb=dictionary('en-GB');expect(checkSpelling('colour',gb.aff,gb.dic,[])).toEqual([]);expect(checkSpelling('colour',us.aff,us.dic,[])[0].suggestions).toContain('color');
});
it('keeps personal words workspace-scoped and preserves them through reload',()=>{
 saveWritingPreferences({autoCorrect:true,words:['KaiWriter','teh']});expect(loadWritingPreferences().words).toEqual(['KaiWriter','teh']);expect(correctCommonTypo('teh')).toBeNull();setStorageOwner('other');expect(loadWritingPreferences().words).toEqual([]);expect(correctCommonTypo('Teh')).toBe('The');
});
it('allows autocorrect to be disabled and never changes unknown or correctly spelled words',()=>{
 saveWritingPreferences({autoCorrect:false,words:[]});expect(correctCommonTypo('teh')).toBeNull();expect(correctCommonTypo('Jackson',{autoCorrect:true,words:[]})).toBeNull();expect(correctCommonTypo('THE',{autoCorrect:true,words:[]})).toBeNull();expect(correctCommonTypo('TEH',{autoCorrect:true,words:[]})).toBe('THE');expect(correctCommonTypo('constructor',{autoCorrect:true,words:[]})).toBeNull();
});
