import {useState} from 'react';
import {detectDeviceCapabilities,describeCapabilities,type DeviceCapabilities} from '../../lib/localAI/capabilities';
import {MODEL_CANDIDATES,isApproved,whyNotApproved,assessFitness,type ModelCandidate} from '../../lib/localAI/modelCatalog';
import {downloadModel,removeModel} from '../../lib/localAI/modelStore';

/** Settings → On-device AI models. Shows what this device can run and the measured candidates.
 *  Nothing is detected or downloaded until the person asks. */
export function LocalAISettings(){
 const [caps,setCaps]=useState<DeviceCapabilities|null>(null);const [message,setMessage]=useState('');const [busy,setBusy]=useState('');
 const check=async()=>{setMessage('Checking this device…');try{setCaps(await detectDeviceCapabilities());setMessage('');}catch{setMessage('This device could not be checked.');}};
 const download=async(model:ModelCandidate)=>{setBusy(model.id);try{await downloadModel(model,{onProgress:(done,total)=>setMessage(`Downloading ${model.name}: ${Math.round(done/total*100)}%`)});setMessage(`${model.name} is downloaded and checked.`);}catch(error){setMessage(error instanceof Error?error.message:'The download failed.');}finally{setBusy('');}};
 const remove=async(model:ModelCandidate)=>{try{await removeModel(model);setMessage(`${model.name} was removed.`);}catch{setMessage('Could not remove the model.');}};
 const approved=MODEL_CANDIDATES.filter(isApproved);
 return <details><summary>On-device AI models</summary>
  <p>KaiWriter checks spelling and grammar with its own rules, on this device. Optional AI models could suggest rewrites without going online, but only models that rarely change correct sentences and may be used commercially are offered.</p>
  <p>{approved.length===0?'No model has passed these checks yet, so none can be downloaded. Your writing is checked by KaiProofread rules as usual.':`${approved.length} model${approved.length===1?'':'s'} can be downloaded.`}</p>
  <button type="button" onClick={()=>void check()}>Check this device</button>
  {caps&&<ul aria-label="Device capabilities">{describeCapabilities(caps).map(line=><li key={line}>{line}</li>)}</ul>}
  <table aria-label="Models tested"><thead><tr><th>Model</th><th>Licence</th><th>Download</th><th>Mistakes fixed</th><th>Correct sentences changed</th><th>Status</th></tr></thead><tbody>
  {MODEL_CANDIDATES.map(model=>{const ok=isApproved(model);const fit=caps?assessFitness(model,caps):null;return <tr key={model.id}>
   <td>{model.name}</td><td>{model.licence}</td><td>{model.downloadMB} MB</td><td>{Math.round(model.measured.heldOutFixed*100)}%</td><td>{model.measured.correctChanged} of {model.measured.correctSentences}</td>
   <td>{!ok?`Not offered: ${whyNotApproved(model).join('; ')}.`:fit&&!fit.canRun?`Cannot run here: ${fit.reasons.join('; ')}.`:<><button type="button" disabled={Boolean(busy)} onClick={()=>void download(model)}>Download</button> <button type="button" onClick={()=>void remove(model)}>Remove</button></>}</td>
  </tr>;})}
  </tbody></table>
  {message&&<p role="status">{message}</p>}
 </details>;
}
