import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
  // MapLibre alone is ~800 kB minified; the default 500 kB hint is not useful here.
  build: { chunkSizeWarningLimit: 1300 },
});
