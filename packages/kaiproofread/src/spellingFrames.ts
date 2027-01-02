/**
 * Authored, offline collocation frames for ambiguous rejected words. Both
 * adjacent tokens must match; a frame is never a dictionary or error detector.
 * All proposed words must separately pass locale and distance checks.
 */
interface Frame { word: string; left: readonly string[]; right: readonly string[] }
const frames: readonly Frame[] = [
  // Administrative documentation only; no medication or clinical term
  // substitutions. Rejected spelling must still pass the distance gate.
  {word:'referral',left:['formal','written','initial','external','internal','urgent'],right:['letter','form','document','process','request']},
  {word:'supervision',left:['staff','regular','monthly','individual','professional'],right:['meeting','record','session','notes','schedule']},
  {word:'attendance',left:['daily','weekly','monthly','staff','student'],right:['record','register','report','sheet']},
  {word:'assessment',left:['formal','initial','annual','routine','risk'],right:['report','form','record','review','document']},
  {word:'documentation',left:['care','support','project','service','handover'],right:['review','record','records','process','requirements']},
  {word:'induction',left:['staff','employee','new','initial'],right:['training','programme','program','session','course']},
  {word:'completion',left:['work','project','job','installation'],right:['certificate','date','report','record']},
  {word:'collection',left:['waste','refuse','rubbish','data','payment'],right:['schedule','date','service','report','process']},
  {word:'appraisal',left:['annual','staff','performance','formal'],right:['meeting','record','report','form']},
  {word:'reconciliation',left:['monthly','annual','bank','financial'],right:['report','statement','process','record']},

  {word:'advise',left:['please','kindly','to','will','should','can','must','could','would'],right:['the','a','an','our','your','them','him','her','me','us','you']},
  {word:'advice',left:['helpful','useful','professional','expert','medical','legal','financial','some','your','their'],right:['from','about','on','for','was','is','provided','given']},
  {word:'affect',left:['may','might','could','will','would','can','should'],right:['the','our','your','their','a','an']},
  {word:'effect',left:['side','adverse','direct','immediate','overall','lasting'],right:['was','is','has','of','on','from','occurred']},
  {word:'council',left:['local','district','city','borough','county','parish','town'],right:['approved','issued','received','meeting','met','decided','rejected','agreed','confirmed','members','officers']},
  {word:'counsel',left:['legal','senior','defence','defense','external'],right:['advised','represented','recommended','confirmed','reviewed','attended','opinion']},
  {word:'action',left:['an','the','our','your','corrective','urgent','immediate'],right:['plan','plans','required','points']},
  {word:'action',left:['take','took','taking','requires','require','need'],right:['immediately','promptly','now','against','before','on']},
  {word:'knowledge',left:['practical','basic','advanced','technical','working','detailed','extensive','prior','specialist'],right:['of','about','in','required','needed']},
  {word:'technique',left:['installation','welding','painting','repair','measurement','construction','teaching','testing','new','best'],right:['reduces','improves','during','for','used','requires','can','works','helps']},
  {word:'quotation',left:['written','detailed','formal','revised','initial','fixed','competitive'],right:['for','by','from','including','with','before']},
  {word:'inspection',left:['safety','annual','visual','electrical','routine','final','initial','site'],right:['is','was','before','report','certificate','schedule','findings']},
  {word:'confirmation',left:['written','formal','email','final','official'],right:['of','from','before','that','by']},
  {word:'specification',left:['detailed','technical','written','design','product','material'],right:['for','of','requires','includes','document','sheet']},
  {word:'receipt',left:['official','payment','original','printed','digital'],right:['for','of','from','number','issued']},
  {word:'maintenance',left:['routine','preventive','planned','annual','regular'],right:['schedule','work','contract','plan','checks','tasks']},
  {word:'statement',left:['financial','bank','monthly','annual'],right:['for','of','shows','confirms','balance']},
  {word:'certificate',left:['electrical','safety','completion','training','inspection'],right:['for','of','issued','number','renewal','is']},
  {word:'objection',left:['main','formal','written','strong','initial'],right:['to','from','was','raised']},
  {word:'pressure',left:['water','gas','air','operating','hydraulic'],right:['before','after','during','gauge','test','reading','is','was']},
  {word:'procedure',left:['new','standard','safety','operating','written','formal'],right:['for','requires','includes','describes','states']},
];
const byLeft = new Map<string, Frame[]>();
for (const frame of frames) for (const left of frame.left) {
  const list = byLeft.get(left) ?? [];
  list.push(frame);
  byLeft.set(left, list);
}
export function framedCandidates(before: string, after: string): string[] {
  const left=/(?:^|[^\p{L}\p{N}'’-])([a-z]{1,32})[ \t]+$/iu.exec(before)?.[1].toLowerCase();
  const right=/^[ \t]+([a-z]{1,32})(?=$|[^\p{L}\p{N}'’-])/iu.exec(after)?.[1].toLowerCase();
  if (!left || !right) return [];
  return [...new Set((byLeft.get(left) ?? []).filter(f=>f.right.includes(right)).map(f=>f.word))];
}
