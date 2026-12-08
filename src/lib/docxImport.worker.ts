import {prepareWordReview,applyWordReview} from './wordReview';
import {wordTypography} from './wordTypography';
import {convertToHtml} from 'mammoth';
import {inspectWordArchive} from './wordPreflight';
self.onmessage=async(event:MessageEvent<ArrayBuffer|{data:ArrayBuffer;styleMap?:string[]}>)=>{
 try {
  const message=event.data instanceof ArrayBuffer?{data:event.data,styleMap:[] as string[]}:{data:event.data.data,styleMap:(event.data.styleMap??[]).filter(line=>typeof line==='string').slice(0,500)};
  self.postMessage({progress:'Checking document safety…'});
  const xml=await inspectWordArchive(message.data);
  self.postMessage({progress:'Converting Word text, tables and images…'});
  const review=await prepareWordReview(message.data,xml);
  const typography=wordTypography();
  const result=await convertToHtml({arrayBuffer:review.data},{externalFileAccess:false,includeEmbeddedStyleMap:false,ignoreEmptyParagraphs:false,styleMap:[...review.styleMap,...message.styleMap,'u => u',"br[type='page'] => br.kw-word-pagebreak",...typography.styleMap],transformDocument:typography.transformDocument});
  result.value=applyWordReview(typography.apply(result.value),review.revisions);
  if(result.value.length>15_000_000)throw new Error('The converted document is too large. Split it into smaller documents and try again.');
  self.postMessage({result:{...result,xml}});
 }catch(error){self.postMessage({error:error instanceof Error?error.message:'Word conversion failed.'});}
};
