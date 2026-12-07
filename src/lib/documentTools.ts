export interface CitationSource {id:string;author:string;year:string;title:string;publisher:string;url:string;}
export function formatCitation(source:CitationSource,index:number,style='author-date'){return style==='numeric'?`[${index+1}]`:`(${source.author||'Unknown author'}, ${source.year||'n.d.'})`;}
export function formatBibliography(source:CitationSource,index:number,style='author-date'){return `${style==='numeric'?`${index+1}. `:''}${source.author||'Unknown author'}. (${source.year||'n.d.'}). ${source.title}. ${source.publisher}${source.url?' '+source.url:''}`.trim();}
export function parseRecipients(csv:string):Record<string,string>[] {
 if(csv.length>2_000_000)throw new Error('Recipient list exceeds 2 MB.');
 const rows:string[][]=[];let row:string[]=[];let cell='';let quoted=false;
 for(let i=0;i<csv.length;i++){const c=csv[i];if(c==='"'){if(quoted&&csv[i+1]==='"'){cell+='"';i++;}else if(!cell||quoted)quoted=!quoted;else throw new Error('Unexpected quote in CSV.');}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&csv[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}else cell+=c;if(rows.length>1000)throw new Error('Use at most 1,000 recipients.');}
 if(quoted)throw new Error('A CSV quoted field is unfinished.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
 const headers=rows.shift()?.map(v=>v.replace(/^\uFEFF/,'').trim())??[];
 if(!headers.length||headers.some(h=>!h||h.length>100||/[{}]/.test(h))||new Set(headers).size!==headers.length)throw new Error('Use unique, non-empty column headings without braces (maximum 100 characters).');
 if(rows.some(r=>r.length!==headers.length))throw new Error('Each recipient must have the same number of columns as the headings.');
 if(!rows.length)throw new Error('Add at least one recipient below the column headings.');if(rows.length>1000)throw new Error('Use at most 1,000 recipients.');
 return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));
}
export function mergeRecipient(content:string,recipient:Record<string,string>):string {
 const doc=JSON.parse(content);
 const walk=(node:{type?:string;text?:string;children?:unknown[]})=>{
  if(node.type==='text'&&typeof node.text==='string')node.text=node.text.replace(/\{\{([^{}]+)\}\}/g,(token,key)=>Object.hasOwn(recipient,key.trim())?recipient[key.trim()]:token);
  for(const child of node.children??[])walk(child as typeof node);
 };walk(doc.root);return JSON.stringify(doc);
}
export function unresolvedMergeFields(content:string):string[]{const doc=JSON.parse(content);const walk=(n:{text?:string;children?:unknown[]}):string=>(n.text??'')+(n.children??[]).map(c=>walk(c as typeof n)).join('');return [...new Set(Array.from(walk(doc.root).matchAll(/\{\{([^{}]+)\}\}/g),m=>m[1]))];}
