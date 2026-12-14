let runtime:Promise<typeof import('pdfjs-dist')>|undefined;
export function loadPdfRuntime(){
 return runtime??=Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([pdf,worker])=>{pdf.GlobalWorkerOptions.workerSrc=worker.default;return pdf;}).catch(error=>{runtime=undefined;throw error;});
}
