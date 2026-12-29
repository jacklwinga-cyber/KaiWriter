/** Load explicitly configured local files at startup. No HTTP import, URLs, symlinks,
 * provider credentials, write operations or directory traversal from client requests. */
import { readdir, open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
import { GLOSSARY_LIMITS, parseDictionaryGlossary, validateDictionaryGlossaries } from '../dist/index.js';
export async function loadLocalGlossaries(directory) {
  if (typeof directory !== 'string' || !isAbsolute(directory)) throw new Error('Glossary directory must be an absolute local path');
  const files = (await readdir(directory,{withFileTypes:true})).filter(e=>e.name.endsWith('.json'));
  if (files.length > GLOSSARY_LIMITS.packs || files.some(e=>!e.isFile())) throw new Error('Invalid glossary directory contents');
  const packs = [];
  for (const entry of files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)) {
    const handle = await open(resolve(directory,entry.name),constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size > GLOSSARY_LIMITS.fileBytes) throw new Error('Invalid glossary file size');
      const buffer = Buffer.alloc(GLOSSARY_LIMITS.fileBytes+1);
      let length = 0;
      while (length < buffer.length) {
        const read = await handle.read(buffer,length,buffer.length-length,length);
        if (!read.bytesRead) break;
        length += read.bytesRead;
      }
      if (length > GLOSSARY_LIMITS.fileBytes) throw new Error('Invalid glossary file size');
      packs.push(parseDictionaryGlossary(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length))));
    } finally { await handle.close(); }
  }
  return validateDictionaryGlossaries(packs);
}
