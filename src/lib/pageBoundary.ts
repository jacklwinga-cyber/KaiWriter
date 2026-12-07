export const BOUNDARY_DESIGNS=[
 {id:'classic',name:'Classic ink',color:'#263b50',style:'solid'},
 {id:'executive',name:'Executive gold',color:'#a67c32',style:'double'},
 {id:'editorial',name:'Editorial navy',color:'#233b6e',style:'double'},
 {id:'emerald',name:'Emerald estate',color:'#257466',style:'solid'},
 {id:'platinum',name:'Platinum fine line',color:'#788593',style:'double'},
 {id:'rose',name:'Rose gold',color:'#ad7063',style:'double'},
 {id:'artdeco',name:'Art Deco corners',color:'#a67c32',style:'solid'},
 {id:'botanical',name:'Botanical corners',color:'#46704b',style:'solid'},
 {id:'manuscript',name:'Manuscript dashed',color:'#81705e',style:'dashed'},
 {id:'modern',name:'Modern azure',color:'#287aab',style:'solid'},
 {id:'violet',name:'Royal violet',color:'#705197',style:'double'},
 {id:'certificate',name:'Certificate frame',color:'#88672d',style:'double'},
] as const;
export type BoundaryDesign=typeof BOUNDARY_DESIGNS[number]['id'];
export function boundaryDesign(value:unknown){return BOUNDARY_DESIGNS.find(d=>d.id===value)??BOUNDARY_DESIGNS[0];}
export function boundaryThickness(value:unknown){return typeof value==='number'&&Number.isFinite(value)?Math.min(8,Math.max(.5,value)):1.5;}
