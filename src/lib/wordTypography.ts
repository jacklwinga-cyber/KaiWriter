type WordElement={type?:string;children?:WordElement[];styleName?:string;styleId?:string;font?:unknown;fontSize?:unknown};
/** Preserve explicit run typography while retaining Mammoth's semantic structure. */
export function wordTypography(){
 const styles:string[]=[];
 const styleMap=Array.from({length:128},(_,i)=>`r[style-name='KaiWriterFont${i}'] => span.kw-font-${i}`);
 const transformDocument=(element:WordElement):WordElement=>{
  const children=element.children?.map(transformDocument);const node=children?{...element,children}:{...element};
  if(node.type==='run'&&!node.styleName&&!node.styleId?.startsWith('KWRevision')){
   const font=typeof node.font==='string'&&/^[\p{L}\p{N} _-]{1,80}$/u.test(node.font)?node.font:'';
   const size=typeof node.fontSize==='number'&&Number.isFinite(node.fontSize)&&node.fontSize>=4&&node.fontSize<=240?node.fontSize:0;
   const css=[font?`font-family: '${font}'`:'',size?`font-size: ${size}pt`:''].filter(Boolean).join('; ');
   if(css){let index=styles.indexOf(css);if(index<0&&styles.length<128){index=styles.length;styles.push(css);}if(index>=0){node.styleName=`KaiWriterFont${index}`;node.styleId=node.styleName;}}
  }return node;
 };
 const apply=(html:string)=>html.replace(/<span class="kw-font-(\d+)">/g,(match,index)=>styles[Number(index)]?`<span style="${styles[Number(index)]}">`:match);
 return {styleMap,transformDocument,apply};
}
