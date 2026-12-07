export interface WorkbookSheet {name:string;rows:string[][];columns:string[];totalRows:number;totalColumns:number;truncated:boolean;}
export function sheetCsv(sheet:WorkbookSheet):string {
 // Neutralize spreadsheet formula injection when exporting viewed text as CSV.
 return '\uFEFF'+sheet.rows.map(row=>row.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
}
