import { defineConfig } from 'vite';
export default defineConfig({ base: './', worker: { format: 'es' }, optimizeDeps: { exclude: ['maplibre-gl'] }, build: { target: 'es2022', chunkSizeWarningLimit: 1200 }, server: { port: 5191, strictPort: true }, preview: { port: 5192, strictPort: true } });
