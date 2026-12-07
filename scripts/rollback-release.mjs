import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const input=process.argv.slice(2).find(a=>!a.startsWith('--'));
if(!input)throw new Error('Provide the exact previously verified KaiWriter deployment URL. Add --confirm only when ready to restore that release.');
const target=new URL(input);
if(target.protocol!=='https:'||!/^kaiwriter-[a-z0-9]+-jacklwinga-3258s-projects\.vercel\.app$/.test(target.hostname)||target.pathname!=='/'||target.search||target.hash)throw new Error('Use an exact KaiWriter production deployment URL from this project’s release record.');
const project=JSON.parse(readFileSync(new URL('../.vercel/project.json',import.meta.url),'utf8'));
if(project.projectId!=='prj_apDsxcJ7puWlFRHQ0R04zIYIvgtB')throw new Error('This checkout is not linked to the KaiWriter Vercel project.');
console.log('Rollback target:',target.origin);console.log('This restores hosted app code, not user documents or browser storage.');
if(!process.argv.includes('--confirm'))console.log('Check only. No hosting changes made. Add --confirm to perform this rollback.');
else {const result=spawnSync('vercel',['rollback',target.origin,'--yes','--scope',project.orgId],{cwd:root,stdio:'inherit'});process.exitCode=result.status??1;}
