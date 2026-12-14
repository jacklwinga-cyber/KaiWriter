import {parseWorkbook} from './workbookFile';
self.onmessage=async(e:MessageEvent<{bytes:ArrayBuffer;name:string}>)=>{try{self.postMessage({sheets:await parseWorkbook(e.data.bytes,e.data.name)});}catch(error){self.postMessage({error:error instanceof Error?error.message:'Could not read workbook.'});}};
