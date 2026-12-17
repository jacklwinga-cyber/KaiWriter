import {useState} from 'react';
import {createPortal} from 'react-dom';
import {inspectFile,type SafetyReport} from '../../lib/fileSafety';

const HEADINGS={safe:'✓ No problems found',caution:'! Opens with care',blocked:'⚠ Dangerous or damaged: KaiWriter won\'t open it'} as const;
const size=(bytes:number)=>bytes<1024?`${bytes} bytes`:bytes<1048576?`${Math.round(bytes/1024)} KB`:`${(bytes/1048576).toFixed(1)} MB`;

/** Checks files on this device for programs, disguises, damage and risky content, without opening them. */
export function FileSafetyDialog({onClose}:{onClose:()=>void}){
 const [reports,setReports]=useState<SafetyReport[]>([]);const [busy,setBusy]=useState(false);
 const check=async(files:FileList|null)=>{if(!files?.length)return;setBusy(true);try{const next:SafetyReport[]=[];for(const file of Array.from(files).slice(0,20))next.push(await inspectFile(file));setReports(next);}finally{setBusy(false);}};
 return createPortal(<div className="kw-overlay" onKeyDown={event=>{if(event.key==='Escape')onClose();}}><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="safety-title"><header><h2 id="safety-title">Check files for safety</h2><button onClick={onClose} aria-label="Close safety check">×</button></header>
  <p>Checks files on this device before you open them: programs disguised as documents, damaged or incomplete files, macros, embedded programs, PDF scripts, remote templates and archives built to overload apps. Nothing is uploaded and nothing in the files runs.</p>
  <label className="kw-field">Choose up to 20 files<input type="file" multiple disabled={busy} onChange={event=>void check(event.target.files)}/></label>
  {busy&&<p role="status">Checking…</p>}
  <div aria-live="polite">{reports.map((report,i)=><article key={`${report.name}-${i}`} className={`kw-safety-report kw-safety-${report.level}`}><h3>{report.name}</h3><p><strong>{HEADINGS[report.level]}</strong> · {report.detected} · {size(report.size)}</p>{report.findings.length>0&&<ul>{report.findings.map(f=><li key={f.message}>{f.message}</li>)}</ul>}</article>)}</div>
  <p><small>This checks how files are built; it is not antivirus and doesn't recognise individual viruses. Keep your device's own protection on.</small></p>
  <footer><button onClick={onClose}>Close</button></footer></section></div>,document.body);
}
