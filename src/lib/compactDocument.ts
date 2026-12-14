/** Export a smaller copy without replacing the open document or its images. */
export async function compactDocumentImages(content: string): Promise<{content:string;saved:number}> {
  const state=JSON.parse(content);let saved=0;
  const walk=async(node:Record<string,unknown>):Promise<void>=>{
    if(node.type==='image'&&typeof node.src==='string'&&/^data:image\/(png|jpeg|webp);base64,/i.test(node.src)){
      const src=node.src;
      const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('An embedded image could not be read.'));i.src=src;});
      const ratio=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*ratio);canvas.height=Math.round(image.naturalHeight*ratio);
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image compression is unavailable.');
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const next=canvas.toDataURL('image/webp',.85);
      if(next.length<src.length){node.src=next;saved+=src.length-next.length;}
    }
    if(Array.isArray(node.children))for(const child of node.children)await walk(child);
  };
  await walk(state.root);return {content:JSON.stringify(state),saved};
}
