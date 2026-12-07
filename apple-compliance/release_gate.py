#!/usr/bin/env python3
"""Evidence-based, local release gate. Never uploads or accepts agreements."""
import argparse, hashlib, json, os, sys
from datetime import datetime, timezone, timedelta
from pathlib import Path
PROGRAM = Path(__file__).resolve().parent
ROOT = PROGRAM.parent
SKIP = {'node_modules','Pods','.git','dist','build','target','target-fresh','.next','.build','Releases','.playwright-browsers','.vercel','.turbo','apple-compliance','preserved-copies-2026-10-04','Uploads','test-results','coverage'}
SOURCE_EXTENSIONS = {'.ts','.tsx','.js','.jsx','.mjs','.cjs','.swift','.rs','.toml','.json','.plist','.entitlements','.xcprivacy','.pbxproj','.xcworkspacedata','.xcscheme','.sql','.css','.html','.yaml','.yml','.lock','.sh','.py','.xcconfig','.xib','.storyboard','.png','.jpg','.jpeg','.svg','.webp','.ttf','.otf','.pdf','.xcassets','.h','.m','.mm','.c','.cpp','.metal','.strings','.stringsdict','.xcstrings','.icns','.ico','.wav','.mp4'}

def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''): h.update(block)
    return h.hexdigest()

def source_files(repo):
    for base, dirs, files in os.walk(repo):
        dirs[:]=sorted(d for d in dirs if d not in SKIP and (not d.startswith('.') or d == '.github') and not d.endswith(' 2') and not Path(base,d).is_symlink())
        for name in sorted(files):
            p=Path(base,name)
            if p.is_symlink(): raise ValueError(f'Source symlink requires manual scope review: {p.relative_to(repo)}')
            if p.suffix in SOURCE_EXTENSIONS and not name.startswith('.') and not name.endswith('.tsbuildinfo'):
                yield p

def fingerprint(repo):
    h=hashlib.sha256()
    for p in sorted(source_files(repo)):
        h.update(str(p.relative_to(repo)).encode());h.update(b'\0');h.update(digest(p).encode());h.update(b'\n')
    return h.hexdigest()

def verify_evidence(item, repo):
    if not isinstance(item,dict): return False
    path=item.get('path','')
    if not isinstance(path,str) or not path: return False
    p=(repo/path).resolve()
    return p.is_file() and item.get('sha256')==digest(p)

def check(candidate, repo, app, gates, now=None):
    problems=[]; now=now or datetime.now(timezone.utc)
    if candidate.get('schemaVersion')!=1 or candidate.get('app')!=app['id']: problems.append('Candidate identity/schema mismatch')
    for k in ['target','version','build','bundleId','appStoreId']:
        if not isinstance(candidate.get(k),str) or not candidate[k].strip(): problems.append(f'Missing {k}')
    if candidate.get('target') not in ['ios-app-store','ipados-app-store','macos-app-store','tvos-app-store','visionos-app-store','watchos-app-store']:problems.append('Unsupported target: choose an App Store platform')
    if candidate.get('sourceFingerprint')!=fingerprint(repo):problems.append('Source fingerprint absent/stale; regenerate after final source edits')
    if not verify_evidence(candidate.get('artifact'),repo):problems.append('Signed release artifact missing or hash mismatch')
    snap=candidate.get('reviewSnapshot',{})
    if not verify_evidence({'path':snap.get('evidencePath'),'sha256':snap.get('sha256')},repo):problems.append('Fresh App Store review snapshot evidence missing')
    try:
        stamp=datetime.fromisoformat(snap.get('checkedAt','').replace('Z','+00:00'))
        if stamp.tzinfo is None or not timedelta(0)<=now-stamp<=timedelta(days=7):problems.append('Review snapshot must be timezone-aware and within last 7 days')
    except (ValueError,TypeError):problems.append('Review snapshot date missing/invalid')
    checks=candidate.get('checks',{})
    for gate in gates:
        item=checks.get(gate['id'],{})
        if item.get('status') not in ['passed','not_applicable']:
            problems.append(f"{gate['id']}: {item.get('status','missing')}");continue
        if not item.get('owner') or not item.get('reviewedBy') or not item.get('reason'):
            problems.append(f"{gate['id']}: named reviewer, owner and substantive reason required")
        evidence=item.get('evidence',[])
        if not isinstance(evidence,list) or not evidence or not all(verify_evidence(e,repo) for e in evidence):problems.append(f"{gate['id']}: evidence missing/changed")
        if gate['id'] in ['account','privacy','review','build','device','owner'] and item.get('status')=='not_applicable':problems.append(f"{gate['id']}: cannot waive this gate")
    for rejection in app.get('rejections',[]):
        resolution=candidate.get('reviewResolutions',{}).get(rejection['source'])
        if not isinstance(resolution,dict) or not verify_evidence(resolution,repo):problems.append('Known Apple rejection requires resolution evidence: '+', '.join(rejection['guidelines']))
    return problems

def scan(repo):
    result={'sourceFingerprint':fingerprint(repo),'privacyManifests':[],'aiEndpoints':[],'paymentReferences':[],'permissionFiles':[]}
    for p in source_files(repo):
        rel=str(p.relative_to(repo))
        if p.name=='PrivacyInfo.xcprivacy':result['privacyManifests'].append(rel)
        if p.suffix not in ['.swift','.ts','.tsx','.rs','.plist','.entitlements']:continue
        text=p.read_text(errors='replace')
        if any(t in text for t in ['api.openai.com','apps.abacus.ai','api.anthropic.com','FoundationModels']):result['aiEndpoints'].append(rel)
        if any(t in text for t in ['StoreKit','RevenueCat','stripe','Stripe']):result['paymentReferences'].append(rel)
        if p.suffix in ['.plist','.entitlements']:result['permissionFiles'].append(rel)
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('command',choices=['check','scan','fingerprint']);parser.add_argument('--app',required=True);parser.add_argument('--candidate',type=Path);parser.add_argument('--repo',type=Path);parser.add_argument('--manifest',type=Path)
    args=parser.parse_args(); manifest=json.loads((args.manifest or PROGRAM/'portfolio.json').read_text());app=next((a for a in manifest['apps'] if a['id']==args.app),None)
    if app is None:parser.error('Unknown app; use folder identity in portfolio.json')
    repo=(args.repo or ROOT/app['folder']).resolve()
    if args.command=='fingerprint':print(fingerprint(repo));return 0
    if args.command=='scan':print(json.dumps(scan(repo),indent=2));return 0
    path=args.candidate or repo/'apple-compliance/release-candidate.json'
    try:
        candidate=json.loads(path.read_text());problems=check(candidate,repo,app,manifest['gates'])
    except (OSError,ValueError,TypeError,KeyError,AttributeError) as error:
        print(json.dumps({'app':app['name'],'ready':False,'blockers':[f'Invalid evidence/candidate: {error}']}));return 2
    print(json.dumps({'app':app['name'],'ready':not problems,'blockers':problems,'submission':'Not performed'},indent=2));return 1 if problems else 0
if __name__=='__main__':sys.exit(main())
