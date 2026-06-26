import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.config';

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  // pdf.js uses top-level await / large worker; keep modern target.
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        viewer: 'src/viewer/viewer.html',
      },
    },
  },
  test: {
    // core/ logic is DOM-free and unit-tested in a node environment.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
