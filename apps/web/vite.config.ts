import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';

export default defineConfig({
  plugins: [react(), imagetools()],
  server: {
    // Same origin as production: the browser never calls the API cross-origin.
    proxy: { '/api': 'http://localhost:3000' },
    // Polling: native file events don't reach the dev server from every editor setup.
    watch: { usePolling: true },
  },
});
