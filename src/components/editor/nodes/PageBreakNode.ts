import {DecoratorNode,type NodeKey,type SerializedLexicalNode,type DOMConversionMap,type DOMExportOutput} from 'lexical';
export class PageBreakNode extends DecoratorNode<null> {
 static getType(){return 'pagebreak';}
 static clone(node:PageBreakNode){return new PageBreakNode(node.__key);}
 constructor(key?:NodeKey){super(key);}
 static importDOM():DOMConversionMap{return {div:(element:HTMLElement)=>element.hasAttribute('data-page-break')?{conversion:()=>({node:new PageBreakNode()}),priority:1}:null};}
 static importJSON(){return new PageBreakNode();}
 exportJSON():SerializedLexicalNode{return {type:'pagebreak',version:1};}
 createDOM(){const div=document.createElement('div');div.className='kw-page-break';div.setAttribute('aria-label','Page break');div.contentEditable='false';return div;}
 updateDOM(){return false;}
 decorate(){return null;}
 exportDOM():DOMExportOutput{const div=document.createElement('div');div.style.breakAfter='page';div.setAttribute('data-page-break','true');return {element:div};}
}
export function $createPageBreakNode(){return new PageBreakNode();}
