import type { PartOfSpeech, ThesaurusSense } from './lexicon.js';
/**
 * Authored usage profiles, linked to existing local WordNet senses by POS
 * and exact gloss prefix. Alternatives within a group count as one clue.
 * Profiles do not add meanings, synonyms, spelling acceptance or clinical advice.
 * At least two distinct cue groups must support an unopposed sense.
 */
type Profile = readonly [PartOfSpeech, string, readonly string[]];
const PROFILES: Readonly<Record<string, readonly Profile[]>> = Object.freeze({
 bank:[
  ['n','a financial institution',['savings|deposit|deposits|account|accounts|loan|loans','customer|money|credit|branch|interest|balance|cash']],
  ['n','sloping land',['river|stream|canal|waterway','water|path|footpath|shore|walked|walk|downstream|flood|slope']],
 ],
 bill:[
  ['n','an itemized statement',['labour|labor|materials|services|goods|invoice','cost|paid|pay|payment|attached|email|total|amount']],
  ['n','a statute in draft',['parliament|legislation|legislature','law|vote|amendment|debate|reading']],
  ['v','demand payment',['customer|client|tenant','fee|fees|charges|installation|payment|service|services']],
 ],
 charge:[
  ['n','the price charged',['labour|labor|materials|fee|fees|service|services','invoice|payment|price|cost|amount|total']],
  ['n','the quantity of unbalanced electricity',['capacitor|battery|electrode|terminal','electrical|voltage|electricity|meter|coulomb|measured']],
  ['n','(criminal law) a pleading',['criminal|offence|offense|allegation','court|police|prosecution|trial|accused']],
  ['v','demand payment',['client|customer|tenant','fee|payment|invoice|cost|amount']],
 ],
 support:[
  ['v','be the physical support',['joist|joists|beam|beams|column|columns|bracket|brackets','floor|roof|load|structural|weight|ceiling']],
  ['v','give moral or psychological support',['resident|person|individual|staff|family|carer|carers','reassurance|encouragement|confidence|emotional|comfort']],
  ['v','establish or strengthen',['photograph|photographs|document|documents|data|records','evidence|findings|conclusion|claim|assertion|results']],
 ],
 patient:[
  ['n','a person who requires medical care',['hospital|clinic|surgery|ward|doctor|nurse','medical|appointment|treatment|consultation|admitted|attended']],
  ['a','enduring trying circumstances',['wait|waiting|waited|delay|delays|delayed','queue|turn|calm|calmly|tolerant|tolerance']],
 ],
 review:[
  ['n','a subsequent examination',['nurse|doctor|clinic|hospital|patient','treatment|follow-up|followup|monitor|appointment|consultation']],
  ['n','(accounting) a service',['accountant|accounting|auditor|audit','financial|statements|assurance|accounts']],
  ['n','an essay or article',['book|film|play|novel','critic|critique|literature|article|published']],
  ['n','a new appraisal',['plan|proposal|policy|performance','reassessment|evaluation|appraisal|update|objectives']],
 ],
 shift:[
  ['n','the time period during which you are at work',['staff|worker|workers|nurse|carer|colleague|team','handover|roster|rota|clocked|hours|night|day']],
 ],
 contract:[
  ['n','a binding agreement',['signed|signature|signatures|agreement','parties|legally|binding|terms|supplier|customer']],
  ['v','become smaller',['metal|pipe|pipes|material|plastic|copper','temperature|cool|cools|cooled|cooling|shrink|cold']],
  ['v','be stricken by an illness',['infection|illness|disease|virus','exposure|infected|contagious|symptoms']],
 ],
 estimate:[
  ['n','a statement indicating the likely cost',['labour|labor|materials|proposed|installation','cost|price|job|quotation|budget']],
 ],
 plan:[
  ['n','scale drawing',['scale|drawing|drawings|blueprint','dimensions|extension|floor|building|structure']],
  ['n','a series of steps',['resident|care|support|project|team','goals|steps|objectives|milestones|actions']],
 ],
 present:[
  ['v','give an exhibition',['audience|attendees|delegates|team','slides|deck|presentation|demonstration|findings']],
  ['v','hand over formally',['application|document|proposal|certificate','submit|submission|committee|approval']],
 ],
 draft:[
  ['n','any of the various versions',['written|proposal|letter|report|document|manuscript','revision|publication|edit|editing|version|saved']],
  ['n','a current of air',['window|door|chimney|room','air|cold|wind|breeze|draught']],
 ],
 report:[
  ['n','a written document',['inspection|investigation|survey|audit','findings|observations|written|document|results']],
 ],
 current:[
  ['n','a flow of electricity',['conductor|circuit|wire|cable','voltage|electrical|ampere|amperes|electricity']],
  ['n','a steady flow of a fluid',['river|stream|tide|sea|canal','water|downstream|flow|fluid|tides']],
 ],
 care:[
  ['n','the work of providing treatment',['hospital|clinic|resident|patient|nurse','treatment|attending|assistance|health|medical']],
  ['n','activity involved in maintaining',['equipment|machine|machinery|vehicle|tools','servicing|maintenance|upkeep|routine|working']],
 ],
 permit:[
  ['n','a legal document',['construction|planning|building|work','official|approval|council|permission|authority']],
 ],
 seal:[
  ['v','make tight',['gap|pipe|joint|edge|opening','leaking|leak|water|airtight|watertight|draught']],
 ],
 file:[
  ['n','a set of related records',['electronic|digital|scanned|paper','records|documents|folder|attached|storage']],
  ['n','a steel hand tool',['rough|smooth|smoothing|sharp','metal|teeth|edge|steel|tool']],
 ],
 tender:[
  ['n','a formal proposal',['bid|proposal|quotation|supplier','price|contract|procurement|specified|submission']],
 ],
 light:[
  ['n','any device serving as a source',['lamp|bulb|fitting|lantern','illumination|hallway|room|lighting']],
  ['a','of comparatively little physical weight',['board|material|load|bag|object','lift|weighs|weight|carry|lightweight']],
  ['a','(used of color)',['shade|colour|color|paint','pale|pastel|tone|cream']],
 ],
});
export interface ProfileMatch { sense: ThesaurusSense; evidence:string[] }
export function profileMatch(word:string,senses:readonly ThesaurusSense[],tokens:readonly string[],preferredPos?:PartOfSpeech):{match?:ProfileMatch;conflict:boolean}{
 const definitions=Object.hasOwn(PROFILES,word)?PROFILES[word]:[];
 const found=definitions.flatMap(([pos,prefix,groups])=>{
  const candidates=senses.filter(s=>s.pos===pos&&s.gloss.startsWith(prefix));
  if(candidates.length!==1)return [];
  const evidence=groups.flatMap(group=>{
   const cue=tokens.find(t=>group.split('|').includes(t));
   return cue?[cue]:[];
  });
  return [{sense:candidates[0],evidence:[...new Set(evidence)]}];
 }).filter(x=>x.evidence.length>0);
 // Grammatical cues may resolve a cross-POS conflict (the charge
 // versus we charge); they cannot settle competing meanings within one POS.
 const preferred=preferredPos&&found.some(x=>x.sense.pos===preferredPos&&x.evidence.length>=2)
   ?found.filter(x=>x.sense.pos===preferredPos):found;
 const leaders=preferred.filter(x=>x.evidence.length>=2);
 if(leaders.length===1&&!preferred.some(x=>x.sense!==leaders[0].sense))return {match:leaders[0],conflict:false};
 return {conflict:preferred.length>1};
}
