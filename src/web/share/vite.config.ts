import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The page of a shared run, on share.draf.run. Run from src/web. */
export default defineConfig({
  root: 'share',
  plugins: [react()],
  build: {
    outDir: '../dist-share',
    emptyOutDir: true,
  },
  server: {
    port: 5174,
    strictPort: true,
    // The run analysis is shared with the app.
    fs: { allow: ['.', '../app/src/core'] },
    proxy: { '/api': 'http://127.0.0.1:7071' },
  },
});
