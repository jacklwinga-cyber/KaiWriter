import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { 'iconv-lite': fileURLToPath(new URL('./src/lib/shims/iconvLite.ts', import.meta.url)) } },
  test: {
    // jsdom gives us localStorage, window, etc.
    environment: 'jsdom',
    globals: true,
    // fake-indexeddb is set up per-test file via setupFiles
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/__tests__/**/*.test.tsx', 'packages/*/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/components/editor/plugins/DocumentSavePlugin.tsx'],
    },
  },
});
