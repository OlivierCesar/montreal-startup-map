import fs from 'node:fs';
import { defineConfig } from 'vite';
// The page only needs to know which logos exist and how they sit: d = dark tile, f = fills the tile, z = last choice for a group.
const logos = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('data/logos.json', 'utf8'))).map(([id, l]) => [id, (l.dark ? 'd' : '') + (l.full ? 'f' : '') + (l.last ? 'z' : '')]));
export default defineConfig({ define: { __LOGOS__: JSON.stringify(logos) }, base: './', worker: { format: 'es' }, optimizeDeps: { exclude: ['maplibre-gl'] }, build: { target: 'es2022', chunkSizeWarningLimit: 1200 }, server: { port: 5191, strictPort: true }, preview: { port: 5192, strictPort: true } });
