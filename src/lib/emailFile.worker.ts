/// <reference lib="webworker" />
import {parseEmailFile} from './emailFile';
self.onmessage=async(event:MessageEvent<ArrayBuffer>)=>{try{self.postMessage({email:await parseEmailFile(event.data)});}catch(error){self.postMessage({error:error instanceof Error?error.message:'Could not read this email.'});}};
