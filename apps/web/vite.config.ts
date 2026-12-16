import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin as production: the browser never calls the API cross-origin.
    proxy: { '/api': 'http://localhost:3000' },
    // Polling: native file events don't reach the dev server from every editor setup.
    watch: { usePolling: true },
  },
});
