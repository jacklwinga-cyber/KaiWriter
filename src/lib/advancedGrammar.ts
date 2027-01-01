import type {WritingIssue} from './writingAssist';
import {maskNonProse,isProseRange} from '../../packages/kaiproofread/src/spelling';
import {ADDRESS_RULES} from '../../packages/kaiproofread/src/grammar';
import {loadAdvancedPreferences,activeDictionaryAddons,type AdvancedPreferences,type DictionaryAddon} from './advancedWriting';
import {englishGrammarFindings} from './grammarRules';
import {englishVariantFor,findVariantSpellings} from './englishVariants';
export function advancedGrammarIssues(text:string,language='en-GB',ctx?:{prefs:AdvancedPreferences;addons:DictionaryAddon[];consistency?:boolean}):WritingIssue[]{
 const p=ctx?.prefs??loadAdvancedPreferences(),issues:WritingIssue[]=[];
 const masked=maskNonProse(text);
 const add=(offset:number,original:string,suggestions:string[],message:string,kind:WritingIssue['kind']='grammar',rule?:string)=>{if(issues.length<150&&(ADDRESS_RULES.has(rule??'')||isProseRange(text,masked,offset,original.length)))issues.push({id:`advanced-${offset}-${issues.length}`,offset,length:original.length,original,suggestions,message,kind,context:text.slice(Math.max(0,offset-20),offset+original.length+20),source:'local',...(rule?{rule}:{})});};
 // Rule names for these quick rules, so Help ▸ Why? can explain them (the same names KaiProofread uses).
 const RULE_IDS:[RegExp,string][]=[[/agreement/i,'agreement'],[/modal verb/,'modal-of'],[/base form after/,'do-base-form'],[/“an”|“a”/,'article'],[/space before punctuation/,'space-before-punctuation'],[/space after this comma/,'space-after-punctuation']];
 const rule=(pattern:RegExp,replacement:(m:RegExpMatchArray)=>string,message:string,kind:WritingIssue['kind']='grammar')=>{const id=RULE_IDS.find(([r])=>r.test(message))?.[1]??(kind==='style'?'style':undefined);for(const m of text.matchAll(pattern))add(m.index!,m[0],[replacement(m)],message,kind,id);};
 if(p.grammar&&language.startsWith('en')){
  rule(/(?<!\b(?:and|or|nor) )\bI (?:is|are)\b/g,()=> 'I am','Possible subject–verb agreement error.');
  rule(/\b(he|she|it) (are|have|do)\b/gi,m=>`${m[1]} ${{are:'is',have:'has',do:'does'}[m[2].toLowerCase()]}`,'Check agreement with a singular subject.');
  rule(/\b(we|they|you) (is|has)\b/gi,m=>`${m[1]} ${m[2].toLowerCase()==='is'?'are':'have'}`,'Check agreement with this subject.');
  rule(/\b(could|would|should|must|might) of\b(?!\s+course\b)/gi,m=>`${m[1]} have`,'The modal verb usually takes “have”, rather than “of”.');
  rule(/\b(did|didn't|did not) (went|saw|knew|wrote|took|gave|made)\b/gi,m=>`${m[1]} ${{went:'go',saw:'see',knew:'know',wrote:'write',took:'take',gave:'give',made:'make'}[m[2].toLowerCase()]}`,'Use the base form after “did”.');
  // The shared engine (KaiProofread) adds context-aware sentence rules after these; overlapping ones are skipped.
  rule(/\ba (apple|orange|idea|example|issue|error|opportunity)\b/gi,m=>`${m[0][0]==='A'?'An':'an'} ${m[1]}`,'Consider “an” before this vowel sound.');
  rule(/\ban (university|user|European|one-time)\b/gi,m=>`${m[0][0]==='A'?'A':'a'} ${m[1]}`,'Consider “a” before this consonant sound.');
 }
 if(p.punctuation){rule(/\b([A-Za-z]+)[ \t]+([,;!?])/g,m=>m[1]+m[2],'Remove the space before punctuation.','punctuation');rule(/\b([A-Za-z]+),([a-z]{2,})\b/g,m=>`${m[1]}, ${m[2]}`,'Consider a space after this comma.','punctuation');}
 if(p.clarity&&p.style==='academic')rule(/\b(a lot of|lots of)\b/gi,()=> 'many','Consider a more formal expression; check that it fits the noun.','style');
 if(p.clarity&&p.style==='business')rule(/\bat your earliest convenience\b/gi,()=> 'when you can','Consider clearer, more direct wording. Specify a deadline separately if needed.','style');
 for(const pack of ctx?.addons??activeDictionaryAddons(language))for(const preferred of pack.replacements){const escaped=preferred.from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const pattern=new RegExp(`(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`,'giu');for(const m of text.matchAll(pattern))add(m.index!+m[1].length,m[2],[preferred.to],`${pack.name}: ${preferred.message}`,'style');}
 // UK or US spelling, to match the proofing language ("color" in a UK document).
 const variant=englishVariantFor(language);
 if(variant&&p.grammar)for(const m of findVariantSpellings(text,variant))add(m.offset,m.original,[m.replacement],m.message??(variant==='en-GB'?'US spelling. In UK English this is spelled differently.':'UK spelling. In US English this is spelled differently.'),'spelling','variant-spelling');
 // The fuller offline English rules (precise: they rarely flag correct writing).
 if(language.startsWith('en')){
  const wanted=(kind:WritingIssue['kind'])=>kind==='grammar'||kind==='spelling'?p.grammar:kind==='punctuation'?p.punctuation:p.clarity;
  const taken=issues.map(i=>[i.offset,i.offset+i.length] as const);
  for(const f of englishGrammarFindings(text,{consistency:ctx?.consistency,language})){
   if(issues.length>=150)break;
   if(!wanted(f.kind)||taken.some(([a,b])=>f.offset<b&&f.offset+f.length>a))continue;
   add(f.offset,f.original,f.suggestions,f.message,f.kind,f.rule);taken.push([f.offset,f.offset+f.length]);
  }
 }
 return issues;
}
