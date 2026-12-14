import type {WritingIssue} from './writingAssist';
export function rebaseWritingIssues(issues:WritingIssue[],applied:WritingIssue,replacement:string,latest:string):WritingIssue[]{
 const delta=replacement.length-applied.length,end=applied.offset+applied.length;
 return issues.filter(candidate=>candidate.id!==applied.id&&(candidate.offset+candidate.length<=applied.offset||candidate.offset>=end)).map(candidate=>({...candidate,offset:candidate.offset>=end?candidate.offset+delta:candidate.offset})).filter(candidate=>latest.slice(candidate.offset,candidate.offset+candidate.length)===candidate.original);
}
