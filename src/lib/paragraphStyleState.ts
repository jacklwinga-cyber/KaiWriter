import {$getState,$setState,createState,type ElementNode,type LexicalNode,$isElementNode} from 'lexical';
import {buildParagraphStyle,type ParagraphFormat} from './paragraphFormat';
// ElementNode's transient style field is not included in Lexical JSON. NodeState is.
export const paragraphStyleState=createState('paragraphStyle',{parse:(value:unknown)=>typeof value==='string'?value:''});
export function getParagraphStyle(node:ElementNode):string{return $getState(node,paragraphStyleState)||node.getStyle();}
export function setParagraphFormat(node:ElementNode,partial:Partial<ParagraphFormat>):void {
 const style=buildParagraphStyle(partial,getParagraphStyle(node));node.setStyle(style);$setState(node,paragraphStyleState,style);
}

export function paragraphTarget(node:LexicalNode):ElementNode|null {
 let current:LexicalNode|null=node;
 while(current){if(['paragraph','heading','quote'].includes(current.getType())&&$isElementNode(current))return current;current=current.getParent();}
 return null;
}
