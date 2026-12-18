import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';

export default defineConfig({
  plugins: [react(), imagetools()],
  build: {
    // The CSP's font-src is 'self' only, so a small font must stay a file, never a data: URL.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    // Same origin as production: the browser never calls the API cross-origin.
    proxy: { '/api': 'http://localhost:3000' },
    // Polling: native file events don't reach the dev server from every editor setup.
    watch: { usePolling: true },
  },
});
