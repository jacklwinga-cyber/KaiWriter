/// <reference lib="webworker" />
import {calculateMath,type MathRequest} from './mathematics';
self.onmessage=(event:MessageEvent<MathRequest>)=>{try{self.postMessage({result:calculateMath(event.data)});}catch(error){self.postMessage({error:error instanceof Error?error.message:'Could not solve this calculation.'});}};
