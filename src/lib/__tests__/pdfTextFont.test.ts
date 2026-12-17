import {it,expect} from 'vitest';
import {jsPDF} from 'jspdf';
import {buildTextLayerFont,textFontCharacters,MAX_TEXT_FONT_CHARACTERS} from '../pdfTextFont';
import {addScriptFontIfNeeded,drawTextLayerPage,textLayerCanCarry,type TextLayer} from '../pdfTextLayer';

const layer:TextLayer={lines:[
  {page:0,x:50,y:50,width:200,size:16,text:'C 你好'},
  {page:0,x:50,y:80,width:200,size:16,text:'K 안녕하세요 😀'},
  {page:0,x:50,y:110,width:200,size:16,text:'مرحبا'},
  {page:0,x:50,y:140,width:200,size:16,text:'Plain line'},
],links:[],headings:[]};

it('builds a valid TrueType font that maps each character to its own glyph',()=>{
  const codes=textFontCharacters(['你好你','a']);
  expect(codes).toEqual([0x61,0x4f60,0x597d]);
  const font=buildTextLayerFont(codes);
  const view=new DataView(font.buffer);
  expect(view.getUint32(0)).toBe(0x10000);
  const tables=view.getUint16(4);expect(tables).toBe(10);
  // The whole file sums to the TrueType magic number once head.checkSumAdjustment is set.
  let sum=0;for(let i=0;i<font.length;i+=4)sum=(sum+view.getUint32(i))>>>0;
  expect(sum).toBe(0xb1b0afba);
});
it('leaves out emoji and caps the character count',()=>{
  expect(textFontCharacters(['😀x'])).toEqual([0x78]);
  const many=Array.from({length:MAX_TEXT_FONT_CHARACTERS+500},(_,i)=>String.fromCharCode(0x4e00+i)).join('');
  expect(textFontCharacters([many])).toHaveLength(MAX_TEXT_FONT_CHARACTERS);
});
it('writes Chinese, Korean and Arabic as selectable PDF text with a Unicode map',()=>{
  const pdf=new jsPDF({unit:'pt',format:'a4',compress:false});
  const script=addScriptFontIfNeeded(pdf,layer);
  expect(script?.has(0x4f60)).toBe(true);
  expect(textLayerCanCarry('你好',{unicode:false,script})).toBe(true);
  expect(textLayerCanCarry('你好',false)).toBe(false);
  drawTextLayerPage(pdf,layer,0,1,{unicode:false,script});
  const out=pdf.output();
  expect(out).toContain('/ToUnicode');
  expect(out.toLowerCase()).toContain('<4f60>');
  expect(out.toLowerCase()).toContain('<c548>');
});
it('adds no font when every line is Western',()=>{
  const pdf=new jsPDF();expect(addScriptFontIfNeeded(pdf,{lines:[{page:0,x:0,y:0,width:1,size:1,text:'Hello'}],links:[],headings:[]})).toBeNull();
});
