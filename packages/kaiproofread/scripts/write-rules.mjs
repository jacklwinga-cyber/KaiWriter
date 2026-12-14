// Writes the engine's word lists to rules/kaiproofread-rules.json (run after build).
import { writeFileSync } from 'node:fs';
import { rulesData } from '../dist/rulesData.js';
writeFileSync(new URL('../rules/kaiproofread-rules.json', import.meta.url), JSON.stringify(rulesData(), null, 2) + '\n');
console.log('Wrote rules/kaiproofread-rules.json');
