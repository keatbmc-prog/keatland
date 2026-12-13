import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
// Relative base so dist/ works from any static server or sub-path.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        keatland: fileURLToPath(new URL('./index.html', import.meta.url)),
        characterLab: fileURLToPath(new URL('./character-lab/index.html', import.meta.url)),
      },
    },
  },
  server: { host: true },
});
