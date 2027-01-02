/**
 * Original, curated English phrase followers. These ordinal preferences are not
 * corpus frequencies or neural predictions. No user text is retained or sent.
 * A caller must independently confirm dictionary acceptance for every candidate.
 */
const FOLLOWERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'thank': ['you'],
  'thank you': ['for', 'very', 'again'],
  'thanks': ['for', 'again'],
  'good': ['morning', 'afternoon', 'evening', 'night', 'luck'],
  'good morning': ['everyone', 'all'],
  'please': ['send', 'check', 'confirm', 'review', 'let', 'contact', 'provide'],
  'could you': ['please', 'send', 'check', 'confirm', 'help'],
  'would you': ['please', 'like', 'confirm', 'prefer'],
  'i will': ['send', 'check', 'contact', 'confirm', 'arrive', 'return'],
  'we will': ['send', 'review', 'check', 'confirm', 'contact'],
  'send the': ['invoice', 'quotation', 'estimate', 'report', 'payment', 'document'],
  'check the': ['invoice', 'report', 'payment', 'document', 'details'],
  'the invoice': ['is', 'was', 'has', 'number', 'details'],
  'the quotation': ['is', 'was', 'has'],
  'payment': ['received', 'due', 'confirmation', 'details'],
  'site': ['visit', 'inspection', 'address', 'manager'],
  'site visit': ['is', 'was', 'tomorrow'],
  'kind': ['regards', 'words', 'of'],
  'best': ['regards', 'wishes'],
  'let me': ['know', 'check', 'confirm', 'see'],
  'look forward': ['to'],
  'as soon': ['as'],
  'in the': ['morning', 'afternoon', 'evening', 'meantime'],
  'on the': ['way', 'site', 'phone', 'day'],
  'at the': ['moment', 'site', 'office', 'end'],
  'next': ['week', 'month', 'day', 'time'],
  'last': ['week', 'month', 'year', 'night'],
  'have a': ['good', 'great', 'nice', 'look'],
  'happy': ['birthday', 'new', 'to'],
  'take': ['care', 'a', 'the'],
  'get back': ['to'],
  'feel free': ['to'],
});

export function contextFollowers(previous: string): readonly string[] {
  const value = previous.trim().toLowerCase().replaceAll('’', "'");
  if (!/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*)?$/.test(value) || value.length > 80) return [];
  const direct = Object.hasOwn(FOLLOWERS, value) ? FOLLOWERS[value] : [];
  const last = value.split(' ').at(-1)!;
  const fallback = Object.hasOwn(FOLLOWERS, last) ? FOLLOWERS[last] : [];
  return [...new Set([...direct, ...fallback])];
}

/** Authored phrase continuations (not frequencies or a trained language model).
 * Longest explicit suffix wins; multiword context never falls back to a lone
 * generic word, and no completed phrase is inserted automatically. */
const PHRASE_FOLLOWERS:Readonly<Record<string,readonly string[]>>=Object.freeze({
  'please send me':['the','your','a'],
  'please let me':['know'],
  'could you please':['send','confirm','check','review','provide'],
  'would you be able':['to'],
  'i would like':['to'],
  'i look forward':['to'],
  'look forward to':['hearing','seeing','meeting'],
  'thank you for':['your','the','taking','sending'],
  'thank you for your':['time','help','patience','payment','support'],
  'please find attached':['the','my','our'],
  'i have attached':['the','a','my'],
  'we have received':['your','the','payment'],
  'we will send':['the','you','a'],
  'will send the':['invoice','quotation','estimate','report'],
  'please confirm the':['date','time','address','details'],
  'let me know if':['you','there','this'],
  'as soon as possible':['please'],
  'at the end of':['the','each','this'],
  'in accordance with':['the','this','your'],
  'in relation to':['the','your','this'],
  'for more information':['please','contact','see'],
  'for further information':['please','contact','see'],
  'if you have any':['questions','concerns','queries'],
  'please do not':['hesitate','reply','share'],
  'do not hesitate to':['contact','ask','call'],
  'we apologise for':['the','any','our'],
  'we apologize for':['the','any','our'],
  'payment is due':['on','within','by'],
  'the amount due':['is','includes'],
  'amount due by':['the'],
  'on completion of':['the','this'],
  'completion of the':['work','project','job','installation'],
  'before starting the':['work','job','project'],
  'the site inspection':['is','was','will'],
  'the work has':['been','started','finished'],
  'in the event of':['a','an','any'],
  'on behalf of':['the','our','my'],
  'with reference to':['the','your','our'],
  'as discussed during':['the','our','your'],
  'based on the':['information','results','report','evidence'],
  'we recommend that':['you','the','this'],
  'please ensure that':['the','you','all'],
  'the next step is':['to'],
  'a number of':['people','items','issues','options'],
  'the results of':['the','our','this'],
  'in response to':['the','your','this'],
  'by the end of':['the','this','next'],
  'i hope you':['are','have','can'],
  'i am writing to':['confirm','request','inform','ask'],
  'we are pleased to':['confirm','announce','inform'],
  'we would like to':['confirm','thank','request'],
  // Documentation phrases only, never clinical decisions or auto-insertions.
  'health and social':['care'],
  'person centred':['care','support'],
  'care and support':['plan','needs','services'],
  'daily living':['skills','activities'],
  'infection prevention':['control'],
  'nutrition and':['hydration'],
  'mental capacity':['assessment'],
  'best interests':['decision','meeting'],
  'support plan':['review','meeting'],
  'care plan':['review','update'],
  'moving and handling':['assessment','equipment'],
  'shift handover':['notes','report'],
  // Original professional document continuations, verified through the
  // same active-locale catalog. These are not automated clinical advice.
  'individualised care':['plan','support'],
  'individualized care':['plan','support'],
  'person centred care':['plan','approach'],
  'person centered care':['plan','approach'],
  'care plan review':['meeting','date','notes'],
  'daily support':['needs','plan','tasks'],
  'person centred support':['plan','needs'],
  'person centered support':['plan','needs'],
  'daily care':['records','notes','routine'],
  'care and support plan':['review','meeting'],
  'reasonable adjustments':['agreed','required','recorded'],
  'staff supervision':['meeting','record','session'],
  'records must be':['updated','completed','accurate'],
  'multidisciplinary team':['meeting','review','members'],
  'written consent':['form','record'],
  'incident reporting':['procedure','policy','form'],
  'customer service':['team','department','representative'],
  'work order':['number','details','status'],
  'quality control':['checks','process','report'],
  'care documentation':['records','review','training'],
  'support worker':['role','training','notes'],
  'personal care':['plan','needs','routine'],
  'communication needs':['assessment','review','record'],
  'care preferences':['recorded','discussed','reviewed'],
  'handover documentation':['review','process'],
  'appointment booking':['confirmation','details','system'],
  'service delivery':['plan','report','review'],
  'project handover':['meeting','document','report'],
  'safeguarding concerns':['reported','raised','recorded'],
  'staff handover':['notes','report'],
  'support needs':['assessment','review'],
  'risk assessment':['review','form','report'],
  'project progress':['report','update','meeting'],
  'scope of works':['includes','document','review'],
  'payment terms':['agreed','apply','outlined'],
  'site safety':['inspection','assessment','report'],
  'electrical installation':['certificate','work','inspection'],
  'customer feedback':['review','report','received'],
  'quality assurance':['checks','process','review'],
  'data protection':['policy','requirements','training'],
  'business continuity':['plan','planning'],
  'professional development':['plan','training','review'],
});
export interface PhraseContext {
  matchedContext:string|null;
  candidates:string[];
}
export function phraseContextFollowers(previous:string):PhraseContext {
  const value=previous.trim().toLowerCase().replaceAll('’',"'");
  if(value.length>120||!/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*){0,3}$/.test(value))
    return {matchedContext:null,candidates:[]};
  const parts=value.split(' ');
  for(let count=parts.length;count>=Math.min(2,parts.length);count--){
    const suffix=parts.slice(-count).join(' ');
    const exact=Object.hasOwn(PHRASE_FOLLOWERS,suffix)?PHRASE_FOLLOWERS[suffix]:
      Object.hasOwn(FOLLOWERS,suffix)?FOLLOWERS[suffix]:undefined;
    if(exact) return {matchedContext:suffix,candidates:[...exact]};
  }
  return {matchedContext:null,candidates:[]};
}
