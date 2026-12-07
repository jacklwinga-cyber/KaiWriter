import {read,utils} from 'xlsx';
import {openDocumentArchive} from './safeArchive';
import {WORKBOOK_EXTENSIONS} from './readerFormats';
import type {WorkbookSheet} from './workbookView';
export {sheetCsv} from './workbookView';
export type {WorkbookSheet} from './workbookView';
export async function parseWorkbook(bytes:ArrayBuffer,name:string):Promise<WorkbookSheet[]> {
 if(bytes.byteLength>25*1024*1024)throw new Error('Choose a workbook smaller than 25 MB.');
 const ext=name.split('.').pop()?.toLowerCase()??'';
 if(!WORKBOOK_EXTENSIONS.includes(ext))throw new Error('Unsupported workbook type.');
 const signature=new Uint8Array(bytes,0,Math.min(8,bytes.byteLength));
 const zip=signature[0]===0x50&&signature[1]===0x4b;
 const ole=signature[0]===0xd0&&signature[1]===0xcf&&signature[2]===0x11&&signature[3]===0xe0;
 if(['xlsx','xlsm','xlsb','ods'].includes(ext)&&!zip)throw new Error('This workbook is damaged, encrypted or not the format in its filename.');
 if(ext==='xls'&&!ole&&!(signature[0]===9&&[0,2,4,8].includes(signature[1])))throw new Error('This is not a supported Excel XLS workbook.');
 if(zip)await openDocumentArchive(bytes);
 const book=read(bytes,{type:'array',sheetRows:2001,cellHTML:false,cellFormula:false,cellStyles:false,bookVBA:false,raw:true});
 if(!book.SheetNames.length||book.SheetNames.length>100)throw new Error('Choose a workbook with between 1 and 100 sheets.');
 let textSize=0;
 return book.SheetNames.map(name=>{
  const sheet=book.Sheets[name];const range=utils.decode_range(sheet['!ref']||'A1');const original=utils.decode_range(sheet['!fullref']||sheet['!ref']||'A1');
  const rows:string[][]=[];const cols=Math.min(range.e.c+1,100);const rowCount=Math.min(range.e.r+1,2000);
  for(let r=0;r<rowCount;r++){const row:string[]=[];for(let c=0;c<cols;c++){const cell=sheet[utils.encode_cell({r,c})];const value=cell?String(cell.w??utils.format_cell(cell)??''):'';textSize+=value.length;if(textSize>10000000)throw new Error('Workbook text exceeds the reading limit.');row.push(value);}rows.push(row);}
  return {name,rows,columns:Array.from({length:cols},(_,c)=>utils.encode_col(c)),totalRows:original.e.r+1,totalColumns:original.e.c+1,truncated:original.e.r>=2000||original.e.c>=100};
 });
}
