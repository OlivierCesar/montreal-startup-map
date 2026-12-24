import fs from 'node:fs';
import { defineConfig } from 'vite';
import { LOOK_IDS, page } from './src/looks/parts.js';
// The page only needs to know which logos exist and how they sit: d = dark tile, f = fills the tile, z = last choice for a group.
const logos = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('data/logos.json', 'utf8'))).map(([id, l]) => [id, (l.dark ? 'd' : '') + (l.full ? 'f' : '') + (l.last ? 'z' : '')]));
// The design versions are the live page with another look, so there is one copy of the markup.
const looks = { name: 'looks', transformIndexHtml: { order: 'pre', handler: (html, { path }) => { const look = LOOK_IDS.find(id => path.includes(`/v/${id}/`)); return look ? page(look, fs.readFileSync('index.html', 'utf8')) : html; } } };
export default defineConfig({ plugins: [looks], define: { __LOGOS__: JSON.stringify(logos) }, base: './', worker: { format: 'es' }, optimizeDeps: { exclude: ['maplibre-gl'] }, build: { rollupOptions: { input: ['index.html', ...LOOK_IDS.map(id => `v/${id}/index.html`)] }, target: 'es2022', chunkSizeWarningLimit: 1200 }, server: { port: 5191, strictPort: true }, preview: { port: 5192, strictPort: true } });
