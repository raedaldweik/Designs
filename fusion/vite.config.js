import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // In development the assistant's API runs beside Vite: npm run dev:api
  server: { port: 5174, proxy: { '/api': 'http://localhost:8080' } },
  // MapLibre alone is ~800 kB minified; the default 500 kB hint is not useful here.
  build: { chunkSizeWarningLimit: 1300 },
});
