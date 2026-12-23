export interface LiteralSpan { start: number; end: number }
/** Detect literal spans, including incomplete fenced/inline code during editing.
 * No protection is inferred for ordinary quotations or generic prose.
 * Inline backticks are protected to end of line if unmatched.
 */
export function protectedSpans(text: string): LiteralSpan[] {
  const out: LiteralSpan[]=[];
  // Find backtick runs once; closing runs must match their exact length
  // (or at least the opening fence length). An unmatched inline run ends
  // at the line break; an unmatched fence ends at the end of the draft.
  const runs=[...text.matchAll(/`+|~{3,}/g)];
  for(let i=0;i<runs.length;i++){
    const open=runs[i],n=open[0].length,marker=open[0][0];
    const start=open.index!;
    const before=text.lastIndexOf('\n',Math.max(0,start-1))+1;
    const fence=n>=3&&/^ {0,3}$/.test(text.slice(before,start));
    if(marker==='~'&&!fence)continue;
    const lineEnd=text.indexOf('\n',start+n);
    const boundary=fence||lineEnd===-1?text.length:lineEnd;
    let end=boundary;
    for(let j=i+1;j<runs.length&&runs[j].index!<boundary;j++){
      const close=runs[j];
      if(close[0][0]!==marker)continue;
      if(fence){
        const lineStart=text.lastIndexOf('\n',Math.max(0,close.index!-1))+1;
        if(close[0].length<n||!/^ {0,3}$/.test(text.slice(lineStart,close.index!)))continue;
      }else if(close[0].length!==n)continue;
      end=close.index!+close[0].length;i=j;break;
    }
    while(i+1<runs.length&&runs[i+1].index!<end)i++;
    out.push({start,end});
  }
  const links=/(?:https?:\/\/|www\.)[^\s<>"'`]+|(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}.-]{1,253}\.[\p{L}]{2,63}(?![\p{L}\p{N}-])/giu;
  for(const m of text.matchAll(links)){
    let value=m[0];
    if(/^(?:https?:\/\/|www\.)/i.test(value))value=value.replace(/[.,!?;:)]+$/,'');
    if(value.length)out.push({start:m.index!,end:m.index!+value.length});
  }
  out.sort((a,b)=>a.start-b.start||a.end-b.end);
  const merged: LiteralSpan[]=[];
  for(const span of out){
    const last=merged.at(-1);
    if(last&&span.start<=last.end)last.end=Math.max(last.end,span.end);
    else merged.push(span);
  }
  return merged;
}

/** Binary search over sorted disjoint spans, measured in UTF-16. */
export function touchesLiteral(spans: readonly LiteralSpan[], offset: number, length: number): boolean {
  let lo=0,hi=spans.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(spans[mid].end<=offset)lo=mid+1;else hi=mid;}
  return lo<spans.length&&spans[lo].start<offset+length;
}
/** Retain offsets but prevent grammar from matching across code or links. */
export function maskLiterals(text: string, spans: readonly LiteralSpan[]): string {
  let cursor=0;const parts: string[]=[];
  for(const {start,end} of spans){
    parts.push(text.slice(cursor,start),text.slice(start,end).replace(/[^\r\n]/g,'\uFFFC'));cursor=end;
  }
  parts.push(text.slice(cursor));return parts.join('');
}
/** Make a forward-only slicer for consecutive document chunks. */
export function makeLiteralSlicer(text: string) {
  const spans=protectedSpans(text);let cursor=0;
  return (start: number, length: number): LiteralSpan[] => {
    const end=start+length;
    while(cursor<spans.length&&spans[cursor].end<=start)cursor++;
    const local: LiteralSpan[]=[];
    for(let i=cursor;i<spans.length&&spans[i].start<end;i++){
      local.push({start:Math.max(start,spans[i].start)-start,end:Math.min(end,spans[i].end)-start});
    }
    return local;
  };
}
