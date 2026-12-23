import type { GrammarFinding } from './grammar.js';
import { protectedSpans, maskLiterals, type LiteralSpan } from './literalSpans.js';
interface Token { text: string; lower: string; offset: number }
// Kai AI contextual grammar v1. Conservative, deterministic, English-only.
// All offsets are UTF-16. No I/O, external model, or mutation of user text.
const set = (words: string) => new Set(words.split(' '));
const pronouns = set('i you he she it we they');
const modals = set("can could will would shall should may might must can't couldn't won't wouldn't shouldn't mustn't");
const doAux = set("do does did don't doesn't didn't");
const perfectAux = set("have has had haven't hasn't hadn't");
const adverbs = set('always usually often sometimes rarely seldom never already just still yet recently really probably certainly definitely normally generally regularly frequently not');
const singularIndefinite = set('everyone everybody everything someone somebody something anyone anybody anything nobody nothing');
const massNouns = set('equipment information advice furniture luggage homework software evidence news paperwork bedding machinery stationery');
const countPlural = set('invoices estimates receipts appointments customers suppliers electricians plumbers engineers repairs installations payments orders documents reports windows doors switches sockets boilers radiators pumps parts cables fittings items tools materials people children men women');
const singularHeads = set('list price cost value total number amount condition quality size length height width weight colour color status result purpose name address location serial type model');
const mechanical = set('boiler pump radiator switch socket cable pipe valve thermostat timer fuse heater sink tap basin toilet window door circuit motor fan');
const adjective = set('new old faulty damaged broken replacement existing main spare electrical central external internal upstairs downstairs');
const determiners = set('the this that these those my your our their his her its');
const irregular = [
  ['begin','began','begun'], ['break','broke','broken'], ['choose','chose','chosen'],
  ['come','came','come'], ['do','did','done'], ['draw','drew','drawn'],
  ['drink','drank','drunk'], ['drive','drove','driven'], ['eat','ate','eaten'],
  ['fall','fell','fallen'], ['fly','flew','flown'], ['forget','forgot','forgotten'],
  ['give','gave','given'], ['go','went','gone'], ['grow','grew','grown'],
  ['hide','hid','hidden'], ['know','knew','known'], ['ride','rode','ridden'],
  ['ring','rang','rung'], ['rise','rose','risen'], ['run','ran','run'],
  ['see','saw','seen'], ['shake','shook','shaken'], ['sing','sang','sung'],
  ['speak','spoke','spoken'], ['steal','stole','stolen'], ['swim','swam','swum'],
  ['take','took','taken'], ['throw','threw','thrown'], ['wear','wore','worn'],
  ['write','wrote','written'], ['freeze','froze','frozen'], ['buy','bought','bought'],
  ['bring','brought','brought'], ['pay','paid','paid'], ['send','sent','sent'],
  ['make','made','made'], ['teach','taught','taught'], ['catch','caught','caught'],
  ['build','built','built'], ['sell','sold','sold'], ['tell','told','told'],
  ['say','said','said'], ['meet','met','met'], ['be','was','been'], ['have','had','had']
];
const differentPast = new Map<string,string>(), wrongBase = new Map<string,string>();
for (const [base,past,part] of irregular) {
  if (past!==part && past!==base) differentPast.set(past,part);
  for (const form of [past,part]) if(form!==base) wrongBase.set(form,base);
}
wrongBase.set('were','be');
// "saw" can mean cut with a saw; "broke" can be an adjective but not a
// direct modal verb. Do not guess when the token is itself a standard base.
wrongBase.delete('saw');
const third = new Map<string,string>();
const thirdOf = (b: string) => b==='have'?'has':b==='do'?'does':b==='go'?'goes':
  /[^aeiou]y$/.test(b)?b.slice(0,-1)+'ies':/(?:s|sh|ch|x|z)$/.test(b)?b+'es':b+'s';
for(const b of 'work live play walk like want need look use try ask call help start talk turn move believe seem show love hate open close agree arrive cook learn listen travel study watch wait stay visit finish enjoy answer change decide happen hope join plan remember report return smile worry install repair replace check test inspect connect quote invoice fit measure supply charge fix explain support require go have do come eat drink write take give know speak drive buy sell pay send run'.split(' ')){
  third.set(b,thirdOf(b));
}
const fromThird=new Map<string,string>([...third].map(([b,s])=>[s,b] as [string,string]));
const singularAux=new Map([['are','is'],['were','was'],['have','has'],['do','does'],["don't","doesn't"],["aren't","isn't"],["weren't","wasn't"]]);
const pluralAux=new Map([['is','are'],['was','were'],['has','have'],['does','do'],["doesn't","don't"],["isn't","aren't"],["wasn't","weren't"]]);
const word=(t: Token|undefined)=>t?.lower??'';
const caseLike=(original: string,replacement: string)=>{
  let value=original===original.toUpperCase()?replacement.toUpperCase():
    /^\p{Lu}/u.test(original)?replacement[0].toUpperCase()+replacement.slice(1):replacement;
  if(original.includes('’'))value=value.replace(/'/g,'’');
  return value;
};
function tokens(text: string,offset: number): Token[] {
  return [...text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*|[^\s]/gu)].map(m=>({
    text:m[0],lower:m[0].toLowerCase().replace(/’/g,"'"),offset:offset+m.index!
  }));
}
function sentenceRanges(text: string): [number,number][] {
  const ranges: [number,number][]=[];let start=0;
  for(const m of text.matchAll(/[.!?]+(?=\s|$)|[\r\n]+/g)){
    const end=m.index!+m[0].length;
    ranges.push([start,end]);start=end;
  }
  if(start<text.length)ranges.push([start,text.length]);
  return ranges;
}
// Only allow the small explicit set of intervening words; no arbitrary
// traversal across subordinate clauses, negation boundaries, or markup.
function skipAdverbs(t: Token[],i: number){let n=0;while(n<3&&adverbs.has(word(t[i]))){i++;n++;}return i;}
const terminal = (token: Token|undefined) => !token || /^[.!?,;:]$/.test(token.text);
function agreementNoun(t: Token[],i: number,nouns: Set<string>){
  if(determiners.has(word(t[i])))i++;
  if(adjective.has(word(t[i])))i++;
  return nouns.has(word(t[i]))?i:-1;
}
/** Return contextual candidates only; baseline has priority when edits overlap. */
export function contextualGrammarFindings(text: string,spans: readonly LiteralSpan[]=protectedSpans(text)): GrammarFinding[] {
  const prose=maskLiterals(text,spans);
  const findings: GrammarFinding[]=[];
  const add=(token: Token|undefined,replacement: string|undefined,rule: string,message: string)=>{
    if(!token||!replacement||replacement===token.lower)return;
    const suggestion=caseLike(token.text,replacement);
    findings.push({rule:'kai-context-'+rule,kind:'grammar',message,offset:token.offset,
      length:token.text.length,original:text.slice(token.offset,token.offset+token.text.length),suggestions:[suggestion]});
  };
  for(const [start,end] of sentenceRanges(prose)){
    const t=tokens(prose.slice(start,end),start);
    if(!t.length)continue;
    const subject=word(t[0]);const subjectIsPronoun=pronouns.has(subject);
    // Main statement or inverted question, not arbitrary embedded clauses.
    // "We could already went" / "Could you went" / "Did she really wrote".
    let auxIndex=subjectIsPronoun?1:0;
    if(subjectIsPronoun)auxIndex=skipAdverbs(t,auxIndex);
    const aux=word(t[auxIndex]);
    if(subjectIsPronoun||pronouns.has(word(t[auxIndex+1]))){
      const inverted=!subjectIsPronoun;
      const vi=skipAdverbs(t,auxIndex+(inverted?2:1));
      const v=t[vi],w=word(v);
      if(modals.has(aux)||doAux.has(aux)){
        const base=wrongBase.get(w)??fromThird.get(w);
        add(v,base,modals.has(aux)?'modal-infinitive':'do-infinitive',
          `Use the base verb after “${t[auxIndex].text}”.`);
        // A bad past form after a modal can express a present/future or a
        // past intention. Offer the perfect construction for review rather
        // than silently assuming the writer's tense.
        if(modals.has(aux)&&wrongBase.has(w)&&base){
          const part=irregular.find(row=>row[0]===base)?.[2];
          const last=findings.at(-1);
          if(part&&last?.offset===v.offset&&last.rule==='kai-context-modal-infinitive'){
            last.suggestions.push(caseLike(v.text,'have '+part));
            last.message+=' If referring to a past event, consider the second suggestion.';
          }
        }
      }else if(perfectAux.has(aux)){
        const part=differentPast.get(w);
        // "has just saw" could be a typo, but a direct clause is clear.
        add(v,part,'perfect-participle',`Use the past participle after “${t[auxIndex].text}”.`);
      }
    }
    // Frequency adverbs between a personal subject and the present-tense verb.
    // Do not assume a tense for ambiguous forms (e.g. "she read", "they put").
    if(subjectIsPronoun){
      const vi=skipAdverbs(t,1);const v=t[vi],w=word(v);
      if(vi>1){
        const singular=['he','she','it'].includes(subject);
        const replacement=singular?(w==='fit'?undefined:third.get(w)):fromThird.get(w);
        add(v,replacement,'adverb-agreement','Match the verb to the subject even when an adverb intervenes.');
        if(singular)add(v,singularAux.get(w),'adverb-agreement','Match the verb to the singular subject.');
        else if(subject!=='i')add(v,pluralAux.get(w),'adverb-agreement','Match the verb to the plural or second-person subject.');
      }
    }
    // Indefinite singular subjects and a small reviewed mass-noun list.
    if(singularIndefinite.has(subject)){
      const v=t[skipAdverbs(t,1)];
      add(v,singularAux.get(word(v)),'indefinite-agreement','This indefinite pronoun takes a singular verb.');
    }
    const mass=determiners.has(subject)?1:0;
    if(massNouns.has(word(t[mass]))){
      const v=t[skipAdverbs(t,mass+1)];
      add(v,singularAux.get(word(v)),'mass-agreement','This noun normally takes a singular verb in standard English.');
    }
    // Agreement across prepositional modifiers. Explicit lexical heads,
    // never UK collectives, proper names, "a number of", or "data".
    if(['the','this','that','my','your','our','their','his','her'].includes(subject)&&singularHeads.has(word(t[1]))&&word(t[2])==='of'){
      const noun=agreementNoun(t,3,countPlural);
      if(noun>=0){
        const v=t[skipAdverbs(t,noun+1)];
        add(v,singularAux.get(word(v)),'modifier-agreement',`Match the verb to “${t[1].text}”, not the noun after “of”.`);
      }
    }
    if(determiners.has(subject)&&countPlural.has(word(t[1]))&&['of','for','in','at','on'].includes(word(t[2]))){
      const noun=agreementNoun(t,3,mechanical);
      if(noun>=0){
        const v=t[skipAdverbs(t,noun+1)];
        add(v,pluralAux.get(word(v)),'modifier-agreement',`Match the verb to “${t[1].text}”, not the following singular noun.`);
      }
    }
    // Two separately determined, distinct concrete items.
    if(['the','this','that','my','your','our','their'].includes(subject)){
      const a=agreementNoun(t,0,mechanical);
      if(a>=0&&word(t[a+1])==='and'&&determiners.has(word(t[a+2]))){
        const b=agreementNoun(t,a+2,mechanical);
        if(b>=0&&word(t[a])!==word(t[b])){
          const v=t[skipAdverbs(t,b+1)];
          add(v,pluralAux.get(word(v)),'coordinated-agreement','Two distinct items joined by “and” take a plural verb.');
        }
      }
    }
    // Count/mass quantifiers only at the end of a phrase, before an
    // unambiguous auxiliary. "Many equipment suppliers" is left untouched.
    for(let i=0;i+1<t.length;i++){
      const q=t[i],n=t[i+1],after=t[i+2];
      const boundary=terminal(after)||['is','are','was','were','has','have','needs','need'].includes(word(after));
      if(!boundary)continue;
      if(word(q)==='many'&&massNouns.has(word(n)))add(q,'a lot of','mass-quantifier','Use a quantity expression suitable for an uncountable noun.');
      if(word(q)==='much'&&countPlural.has(word(n)))add(q,'many','count-quantifier','Use “many” with a plural countable noun.');
    }
  }
  return findings;
}
