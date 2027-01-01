/** Reproduce the bundled lookup tiers from the two pinned, licensed source files. No network. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const [unigramPath,bigramPath] = process.argv.slice(2);
if (!unigramPath || !bigramPath) throw new Error('Supply the pinned unigram and bigram source paths. See docs/KAIPROOFREAD_FREQUENCY_DATA.md.');
const revision = '6b8efd7d5053b68013e0193357a79011aa648ce2';
const unigramSha = '3682dedea3400a7f3ff34d521844c9c0c427ed74';
const bigramSha = 'c7cfb005b460aa1e4b3462111ffaf08861bd4ffd';
function readPinned(path, expected) {
  const bytes = readFileSync(path);
  const actual = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (actual !== expected) throw new Error('Wrong source Git blob: ' + actual + '; expected ' + expected);
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}
function tiers(text, pattern, pair, size) {
  const all = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = pattern.exec(line.trim());
    if (!m) continue;
    const key = pair ? m[1] + ' ' + m[2] : m[1], count = Number(m[pair ? 3 : 2]);
    all.set(key, Math.max(all.get(key) ?? 0, count));
  }
  const entries = [...all].sort((a,b)=>b[1]-a[1] || (a[0]<b[0]?-1:1)).slice(0,size);
  if (entries.length !== size) throw new Error('Unexpected source count');
  const bins = new Map();
  for (const [key,count] of entries) {
    const tier = Math.floor(Math.log10(count)*10), row = bins.get(tier) ?? [];
    row.push(key); bins.set(tier,row);
  }
  return { minTier: Math.floor(Math.log10(entries.at(-1)[1])*10),
    lines: [...bins].sort((a,b)=>b[0]-a[0]).map(([tier,row])=>`${tier}\t${row.sort().join(pair?'|':' ')}`) };
}
const u = tiers(readPinned(unigramPath,unigramSha),/^([a-z]{2,32}) ([0-9]+)$/,false,40000);
const b = tiers(readPinned(bigramPath,bigramSha),/^([a-z]{1,32}) ([a-z]{1,32}) ([0-9]+)$/,true,50000);
writeFileSync(new URL('../src/spellingFrequencyData.ts',import.meta.url), `/** Generated frequency tiers — DO NOT EDIT BY HAND.
 * Source: SymSpell frequency_dictionary_en_82_765.txt at ${revision},
 * Git blob ${unigramSha}. 40,000 highest-count lowercase ASCII words (2–32 characters),
 * grouped by floor(10 * log10(count)). Ranking evidence only; never dictionary acceptance.
 * Attribution and regeneration: see docs/KAIPROOFREAD_FREQUENCY_DATA.md.
 */
export const SPELLING_FREQUENCY_TIERS: string = \`\n${u.lines.join('\n')}\n\`;\n`);
writeFileSync(new URL('../src/spellingBigramData.ts',import.meta.url), `/** Generated phrase frequency tiers — DO NOT EDIT BY HAND.
 * Source: SymSpell frequency_bigramdictionary_en_243_342.txt at ${revision},
 * Git blob ${bigramSha}. 50,000 highest-count ASCII two-word pairs, tiered by floor(10 * log10(count)).
 * Missing pairs are unknown, not impossible; statistics are review-only ranking evidence.
 * Attribution and regeneration: see docs/KAIPROOFREAD_FREQUENCY_DATA.md.
 */
export const BIGRAM_MIN_TIER = ${b.minTier};
export const SPELLING_BIGRAM_TIERS: string = \`\n${b.lines.join('\n')}\n\`;\n`);
console.log('Wrote 40,000 unigram and 50,000 bigram tiers.');
