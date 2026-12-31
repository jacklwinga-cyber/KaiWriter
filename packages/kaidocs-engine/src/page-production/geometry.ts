/** Adapted from KaiDocs Pro page-production/geometry.ts, with PDF.js visual-axis rotation and CropBox origin corrections. */
export type Margins = {top:number;right:number;bottom:number;left:number};
export type Rect = {x:number;y:number;width:number;height:number};
export const MIN_REMAINING_PT=36;
export function rotationOf(angle:number):0|90|180|270 {
  const normalized=((angle%360)+360)%360;
  if(![0,90,180,270].includes(normalized))throw new Error('Only quarter-turn PDF rotations are supported.');
  return normalized as 0|90|180|270;
}
export function validateRect(box:Rect) {
  if(![box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<MIN_REMAINING_PT||box.height<MIN_REMAINING_PT||box.width>14400||box.height>14400||Math.abs(box.x)>14400||Math.abs(box.y)>14400)throw new Error('Unsupported PDF page geometry.');
}
export function visualSize(box:Rect,rotation:number){
  return rotationOf(rotation)%180===0?{width:box.width,height:box.height}:{width:box.height,height:box.width};
}
/** Change only the visible CropBox; preserve its existing origin and hidden content. */
export function cropVisual(box:Rect,margins:Margins,rotation:number):Rect {
  validateRect(box);
  if(![margins.top,margins.right,margins.bottom,margins.left].every(n=>Number.isFinite(n)&&n>=0))throw new Error('Crop margins must be non-negative finite numbers.');
  const {top,right,bottom,left}=margins;
  const r=rotationOf(rotation);
  const raw = r===90?{top:right,right:bottom,bottom:left,left:top}:r===180?{top:bottom,right:left,bottom:top,left:right}:r===270?{top:left,right:top,bottom:right,left:bottom}:margins;
  const next={x:box.x+raw.left,y:box.y+raw.bottom,width:box.width-raw.left-raw.right,height:box.height-raw.top-raw.bottom};
  if(next.width<MIN_REMAINING_PT||next.height<MIN_REMAINING_PT)throw new Error('Crop must leave at least 36 points on each side of every page.');
  validateRect(next);return next;
}
/** Map a point in visually upright, bottom-left coordinates into the page's PDF coordinates. */
export function visualPoint(box:Rect,rotation:number,x:number,y:number){
  switch(rotationOf(rotation)){
    case 90:return {x:box.x+box.width-y,y:box.y+x};
    case 180:return {x:box.x+box.width-x,y:box.y+box.height-y};
    case 270:return {x:box.x+y,y:box.y+box.height-x};
    default:return {x:box.x+x,y:box.y+y};
  }
}
/** PDF page placement: fit inside target, center, never stretch or fill/crop. */
export function fitPlacement(width:number,height:number,targetWidth:number,targetHeight:number,margin:number){
  if(![width,height,targetWidth,targetHeight,margin].every(Number.isFinite)||width<=0||height<=0||margin<0||targetWidth-margin*2<36||targetHeight-margin*2<36)throw new Error('Fit margins leave insufficient room on the target paper.');
  const scale=Math.min((targetWidth-margin*2)/width,(targetHeight-margin*2)/height);
  const w=width*scale,h=height*scale;
  return {scale,x:(targetWidth-w)/2,y:(targetHeight-h)/2,width:w,height:h};
}
