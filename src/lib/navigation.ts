export type SearchPart={key:string;text:string;parent:string};
export type SearchResult={key:string;endKey:string;start:number;end:number;preview:string};
export function searchDocument(parts:SearchPart[],query:string):SearchResult[]{
 if(!query.trim())return [];
 let text='';const spans:{key:string;start:number;end:number}[]=[];let parent='';
 for(const part of parts){if(parent&&parent!==part.parent)text+='\n';parent=part.parent;const start=text.length;text+=part.text;spans.push({key:part.key,start,end:text.length});}
 const results:SearchResult[]=[];const lower=text.toLowerCase(),needle=query.toLowerCase();let from=0;
 while(results.length<500){const index=lower.indexOf(needle,from);if(index<0)break;const end=index+needle.length;const a=spans.find(s=>s.start<=index&&s.end>index),b=spans.find(s=>s.start<end&&s.end>=end);if(a&&b)results.push({key:a.key,endKey:b.key,start:index-a.start,end:end-b.start,preview:(index>35?'…':'')+text.slice(Math.max(0,index-35),Math.min(text.length,end+65))});from=end;}
 return results;
}
