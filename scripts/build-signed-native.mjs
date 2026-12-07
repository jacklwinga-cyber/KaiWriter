// Produces a staged release only. Publishing is a separate, reviewed operation.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,cpSync,existsSync,mkdtempSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {releaseIdentity} from './release-identity.mjs';
const root=resolve(import.meta.dirname,'..');
function fail(message){throw new Error(message);}
function run(command,args,env=process.env){const r=spawnSync(command,args,{cwd:root,env,stdio:'inherit'});if(r.status!==0)fail(`${command} failed; no update manifest was published.`);}
if(process.platform!=='darwin')fail('Build and notarize the macOS release on a Mac.');
const identities=spawnSync('security',['find-identity','-v','-p','codesigning'],{encoding:'utf8'});
const certificates=[...identities.stdout.matchAll(/([A-F0-9]{40}) "(Developer ID Application:[^"]+)"/g)];
const selected=process.env.APPLE_SIGNING_IDENTITY;
const certificate=selected?certificates.find(row=>row[1]===selected||row[2]===selected):certificates[0];
if(!certificate)fail('A valid Developer ID Application certificate and private key are required.');
const identity=certificate[1];
const notaryProfile=process.env.KAIWRITER_NOTARY_PROFILE;
if(!notaryProfile&&!(process.env.APPLE_ID&&process.env.APPLE_PASSWORD&&process.env.APPLE_TEAM_ID)&&!(process.env.APPLE_API_ISSUER&&process.env.APPLE_API_KEY&&process.env.APPLE_API_KEY_PATH))fail('Provide KAIWRITER_NOTARY_PROFILE or Apple notarization environment credentials. Never put passwords in the repository.');
const key=join(homedir(),'.kaiwriter-release/updater.key'),password=join(homedir(),'.kaiwriter-release/updater-password');
if(!existsSync(key)||!existsSync(password))fail('Protected updater signing key is missing. Do not generate a replacement for an existing release channel.');
const config=JSON.parse(readFileSync(join(root,'src-tauri/tauri.conf.json')));
if(readFileSync(`${key}.pub`,'utf8').trim()!==config.plugins.updater.pubkey)fail('Updater key does not match the pinned public key.');
const dist=process.argv[2]&&resolve(process.argv[2]),out=process.argv[3]&&resolve(process.argv[3]);
if(!dist||!out)fail('Usage: node scripts/build-signed-native.mjs <verified-frontend-dist> <staging-output-folder>');
const pkg=JSON.parse(readFileSync(join(root,'package.json'))),buildId=releaseIdentity(root);
if(JSON.parse(readFileSync(join(dist,'build.json'))).buildId!==buildId)fail('Frontend does not match this release source. Build and freeze one release identity first.');
if(existsSync(join(out,'latest.json')))fail('Staging manifest already exists. Choose a new output folder.');
const temporary=mkdtempSync(join(tmpdir(),'kaiwriter-signed-release-'));
const appFrontend=join(temporary,'frontend');
const deliveryDirectory=join(dist,'native');
cpSync(dist,appFrontend,{recursive:true,filter:source=>source!==deliveryDirectory&&!source.startsWith(deliveryDirectory+sep)});
const override=join(temporary,'config.json');
writeFileSync(override,JSON.stringify({build:{frontendDist:appFrontend,beforeBuildCommand:''},bundle:{macOS:{signingIdentity:identity,hardenedRuntime:true}}}));
const target=join(temporary,'target');
run('npm',['run','desktop:build','--','--config',override,'--bundles','app'],{...process.env,CARGO_TARGET_DIR:target,KAIWRITER_SIGNED_RELEASE:'1',TAURI_SIGNING_PRIVATE_KEY:key,TAURI_SIGNING_PRIVATE_KEY_PASSWORD:readFileSync(password,'utf8').trim()});
const bundle=join(target,'release/bundle/macos'),app=join(bundle,'KaiWriter.app');
run('codesign',['--verify','--deep','--strict',app]);
if(notaryProfile){
 const zip=join(temporary,'KaiWriter-notarization.zip');
 run('ditto',['-c','-k','--keepParent',app,zip]);
 run('xcrun',['notarytool','submit',zip,'--keychain-profile',notaryProfile,'--wait']);
 run('xcrun',['stapler','staple',app]);
 // Stapling changes the archive. Recreate and sign the final bytes, never an earlier archive.
 run('python3',['-c',"import tarfile,sys; t=tarfile.open(sys.argv[2],'w:gz',format=tarfile.PAX_FORMAT); t.add(sys.argv[1],arcname='KaiWriter.app'); t.close()",app,join(bundle,'KaiWriter.app.tar.gz')]);
 run('npx',['tauri','signer','sign','--private-key-path',key,join(bundle,'KaiWriter.app.tar.gz')],{...process.env,TAURI_SIGNING_PRIVATE_KEY_PASSWORD:readFileSync(password,'utf8').trim()});
}
run('xcrun',['stapler','validate',app]);
run('spctl',['--assess','--type','execute',app]);
const signature=readFileSync(join(bundle,'KaiWriter.app.tar.gz.sig'),'utf8').trim();
if(!signature)fail('Signed updater archive is missing.');
const arch=process.arch==='arm64'?'aarch64':process.arch==='x64'?'x86_64':fail('Unsupported macOS architecture');
const name=`KaiWriter-${pkg.version}-${arch}.app.tar.gz`;
mkdirSync(out,{recursive:true});copyFileSync(join(bundle,'KaiWriter.app.tar.gz'),join(out,name));copyFileSync(join(bundle,'KaiWriter.app.tar.gz.sig'),join(out,`${name}.sig`));
writeFileSync(join(out,'latest.json'),JSON.stringify({version:pkg.version,buildId,buildNumber:pkg.buildNumber,notes:'Coordinated KaiWriter release. Saves, signatures, proofreading and signed native updates.',pub_date:new Date().toISOString(),platforms:{[`darwin-${arch}`]:{url:`https://kaiwriter.kainoter.com/native/${pkg.version}/${name}`,signature}}},null,2)+'\n');
console.log(`Staged ${pkg.version} (${buildId}). Test an upgrade in an isolated installation, then publish the archive before latest.json. Keep the previous signed package for recovery. No files were published automatically.`);
