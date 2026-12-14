import {it,expect} from 'vitest';
import {signatureBounds} from '../signatureImage';
it('removes the empty canvas around signature ink and keeps a small border',()=>{
 const pixels=new Uint8ClampedArray(900*220*4);for(let y=90;y<140;y++)for(let x=30;x<190;x++)pixels[(y*900+x)*4+3]=255;
 expect(signatureBounds(pixels,900,220)).toEqual({x:24,y:84,width:172,height:62});
});
it('does not crop visible strokes at the edge or treat a blank canvas as a signature',()=>{
 const pixels=new Uint8ClampedArray(20*10*4);expect(signatureBounds(pixels,20,10)).toBeNull();pixels[3]=255;expect(signatureBounds(pixels,20,10)).toEqual({x:0,y:0,width:7,height:7});
});
