import {createState} from 'lexical';
import type {WordRevision} from './wordReview';
export function parseRevision(value:unknown):WordRevision|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(!['insert','delete'].includes(String(v.kind))||typeof v.author!=='string'||typeof v.date!=='string'||typeof v.id!=='string')return null;
 return {kind:v.kind as WordRevision['kind'],author:v.author.slice(0,200),date:v.date.slice(0,40),id:v.id.slice(0,100)};
}
export const revisionState=createState('wordRevision',{parse:parseRevision});
