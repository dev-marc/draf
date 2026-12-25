import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The run analysis is shared with the app.
    fs: { allow: ['.', '../app/src/core'] },
  },
});
