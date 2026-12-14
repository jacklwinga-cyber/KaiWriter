export function signatureBounds(data:Uint8ClampedArray,width:number,height:number,padding=6){
 let left=width,top=height,right=-1,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>8){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 if(right<left)return null;
 left=Math.max(0,left-padding);top=Math.max(0,top-padding);right=Math.min(width-1,right+padding);bottom=Math.min(height-1,bottom+padding);
 return {x:left,y:top,width:right-left+1,height:bottom-top+1};
}
export function trimSignatureCanvas(source:HTMLCanvasElement):HTMLCanvasElement{
 const context=source.getContext('2d');if(!context)return source;
 const bounds=signatureBounds(context.getImageData(0,0,source.width,source.height).data,source.width,source.height);if(!bounds)return source;
 const target=document.createElement('canvas');target.width=bounds.width;target.height=bounds.height;
 const output=target.getContext('2d');if(!output)return source;
 output.drawImage(source,bounds.x,bounds.y,bounds.width,bounds.height,0,0,bounds.width,bounds.height);return target;
}
export async function prepareSignatureImage(src:string){
 const image=new Image();image.src=src;await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare signature.');context.drawImage(image,0,0);
 const trimmed=trimSignatureCanvas(canvas);const scale=Math.min(1,180/trimmed.width,64/trimmed.height);
 return {src:trimmed.toDataURL('image/png'),width:Math.max(1,Math.round(trimmed.width*scale)),height:Math.max(1,Math.round(trimmed.height*scale))};
}
