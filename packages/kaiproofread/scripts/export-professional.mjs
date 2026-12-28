// Data-only, deterministic portable bundle. No network or third-party service.
import {writeFileSync,readFileSync} from 'node:fs';
import {ENGINE_VERSION,exportProfessionalPack} from '../dist/index.js';
const data = JSON.stringify({...exportProfessionalPack(),engine:ENGINE_VERSION},null,2)+'\n';
const path = new URL('../rules/professional-lexicon.json',import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(path,'utf8') !== data) throw new Error('Stale portable professional pack');
} else writeFileSync(path,data);
console.log('Professional pack:',exportProfessionalPack().info.uniqueTerms,'terms');
