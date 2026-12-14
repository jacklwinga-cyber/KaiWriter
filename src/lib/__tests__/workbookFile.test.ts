import {describe,it,expect} from 'vitest';
import {utils,write} from 'xlsx';
import {parseWorkbook,sheetCsv} from '../workbookFile';
import {isReaderFile} from '../readerFormats';
const workbook=(bookType:'xlsx'|'xls'|'xlsb'|'ods'='xlsx')=>{const book=utils.book_new();utils.book_append_sheet(book,utils.aoa_to_sheet([['Item','Total'],['Service',125],['<script>alert(1)</script>',200]]),'Costs');utils.book_append_sheet(book,utils.aoa_to_sheet([['Month'],['October']]),'Notes');return write(book,{type:'array',bookType}) as ArrayBuffer;};
describe('local workbook opening',()=>{
 for(const ext of ['xlsx','xls','xlsb','ods'] as const)it(`reads ${ext} sheets and displayed cells`,async()=>{const sheets=await parseWorkbook(workbook(ext),`test.${ext}`);expect(sheets.map(s=>s.name)).toEqual(['Costs','Notes']);expect(sheets[0].rows[1]).toEqual(['Service','125']);expect(sheets[0].rows[2][0]).toContain('<script>');});
 it('reads CSV locally and recognizes Excel extensions',async()=>{expect(isReaderFile('BUDGET.XLSX')).toBe(true);const sheets=await parseWorkbook(new TextEncoder().encode('Name,Amount\nA,20').buffer,'budget.csv');expect(sheets[0].rows[1]).toEqual(['A','20']);});
 it('rejects invalid Excel bytes and oversized files',async()=>{await expect(parseWorkbook(new ArrayBuffer(8),'bad.xlsx')).rejects.toThrow('damaged');await expect(parseWorkbook(new ArrayBuffer(25*1024*1024+1),'big.xls')).rejects.toThrow('25 MB');});
 it('limits wide previews and neutralizes CSV formulas',async()=>{const book=utils.book_new();utils.book_append_sheet(book,utils.aoa_to_sheet([Array(101).fill('x')]),'Wide');const [sheet]=await parseWorkbook(write(book,{type:'array',bookType:'xlsx'}),'wide.xlsx');expect(sheet.columns).toHaveLength(100);expect(sheet.truncated).toBe(true);expect(sheetCsv({...sheet,rows:[['=HYPERLINK("evil")','normal','+cmd']]})).toContain("'=");});
});
