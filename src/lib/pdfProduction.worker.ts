/// <reference lib="webworker" />
import { buildPdf, type PagePlan } from './pdfOrganise';
import type { PageLayoutOptions } from '../../packages/kaidocs-engine/src/page-production/layout';
export type ProductionRequest = {sources:ArrayBuffer[];plan:PagePlan[];title:string;layout:PageLayoutOptions};
self.onmessage=async(event:MessageEvent<ProductionRequest>)=>{
  try {
    const request=event.data;
    const bytes=await buildPdf(request.sources,request.plan,request.title,request.layout);
    (self as unknown as Worker).postMessage({ok:true,bytes},[bytes.buffer as ArrayBuffer]);
  } catch(error) {
    // User-facing validation errors contain no document content. Unexpected parser details
    // are replaced by a generic failure message.
    const message=error instanceof Error?error.message:'';
    const safe=/^(Page layout blocked:|Page layout supports|Crop must|Crop margins|Unsupported PDF page geometry|Only quarter-turn|Fit margins|Choose valid paper|Watermark |Header |Page numbers|Header, watermark|The page layout output|Generated page |Invalid |A source page|This PDF is password-protected|Choose at least one)/.test(message);
    self.postMessage({ok:false,message:safe?message:'The PDF could not be safely produced. Your original is unchanged.'});
  }
};
