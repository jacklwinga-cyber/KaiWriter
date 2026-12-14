import { lexicalToPlainText } from './exportPlainText';
export function checkDocument(content:unknown):string[] {
 const text=lexicalToPlainText(content);const findings:string[]=[];
 const placeholders=[...new Set([...(text.match(/\[[^\]\n]{2,100}\]/g)??[]).filter(t=>!/^\[(?:[FE]\d+|\d+)\]$/.test(t)),...(text.match(/\{\{[^{}\n]+\}\}/g)??[])])];
 if(placeholders.length)findings.push(`Fill ${placeholders.length} remaining placeholders: ${placeholders.slice(0,8).join(', ')}.`);
 if(!text.trim())findings.push('Your document is empty.');
 if(/\b(TODO|TBC|TBD|INSERT HERE)\b/i.test(text))findings.push('There are unfinished notes such as TODO or TBC.');
 const dates=[...text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)];
 for(const d of dates){const dt=new Date(`${d[0]}T12:00:00Z`);if(isNaN(+dt)||dt.toISOString().slice(0,10)!==d[0])findings.push(`Check the date ${d[0]}.`);}
 if(/\bproposal\b/i.test(text)&&!/(scope|deliverable|services)/i.test(text))findings.push('Consider adding a clear scope or deliverables section.');
 if(/\bproposal\b/i.test(text)&&!/(timeline|schedule|completion|deadline)/i.test(text))findings.push('Consider stating a timeline or completion date.');
 return findings;
}
