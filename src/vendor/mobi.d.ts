export class MOBI {
 constructor(options:{unzlib:(data:Uint8Array)=>Promise<Uint8Array>});
 open(file:File):Promise<{sections:{createDocument:()=>Promise<Document>}[];destroy:()=>void}>;
}
