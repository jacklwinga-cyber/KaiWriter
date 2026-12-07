import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { offlinePlugin } from './offlinePlugin'

import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {releaseIdentity} from './scripts/release-identity.mjs';
const releaseMetadata=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'));
if(!Number.isSafeInteger(releaseMetadata.buildNumber)||releaseMetadata.buildNumber<1)throw new Error('Invalid build number');
const buildId=process.env.KAIWRITER_RELEASE_ID??releaseIdentity(fileURLToPath(new URL('.',import.meta.url)));
if(!/^\d+\.\d+\.\d+-[a-f0-9]{12}$/.test(buildId))throw new Error('Invalid coordinated release identity');
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlinePlugin(buildId)],
  define:{'import.meta.env.VITE_BUILD_ID':JSON.stringify(buildId),'import.meta.env.VITE_BUILD_NUMBER':JSON.stringify(releaseMetadata.buildNumber),'import.meta.env.VITE_APP_VERSION':JSON.stringify(releaseMetadata.version)},
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  envPrefix: ['VITE_', 'TAURI_'],
})
