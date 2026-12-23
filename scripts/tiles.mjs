// Builds the self-hosted basemap in public/tiles from the public Protomaps planet build (OpenStreetMap data, ODbL).
// Only the map tiles over Greater Montréal are read, and only the layers the map draws are kept.
import { PMTiles } from 'pmtiles';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
const BUILD = process.argv[2] || '20261222';
const KEEP = new Set(['earth', 'water', 'landuse', 'roads', 'places', 'buildings']);
const BOX = [-74.35, 45.22, -73.05, 45.86];          // tiles for zoom 8 to 12
const CORE = [-73.98, 45.38, -73.38, 45.72];         // zoom 13
const DEEP = [-73.70, 45.44, -73.50, 45.57];         // zoom 14, with buildings
const out = 'public/tiles';
const x = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z);
const y = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
function varint(b, p) { let v = 0, s = 1, c; do { c = b[p++]; v += (c & 127) * s; s *= 128; } while (c & 128); return [v, p]; }
// A vector tile is a list of layers (field 3). Copy the wanted layers byte for byte.
function filter(buf, z) {
  const parts = []; let p = 0;
  while (p < buf.length) {
    const start = p; let tag, len; [tag, p] = varint(buf, p); [len, p] = varint(buf, p);
    let q = p, name = ''; const end = p + len;
    while (q < end) { let t; [t, q] = varint(buf, q); if ((t & 7) === 2) { let l; [l, q] = varint(buf, q); if (t >> 3 === 1) { name = Buffer.from(buf.subarray(q, q + l)).toString(); break; } q += l; } else [, q] = varint(buf, q); }
    if (KEEP.has(name) && !(name === 'buildings' && z < 14)) parts.push(buf.subarray(start, end));
    p = end;
  }
  return Buffer.concat(parts);
}
const src = new PMTiles(`https://build.protomaps.com/${BUILD}.pmtiles`);
const jobs = [];
for (let z = 8; z <= 14; z++) { const b = z < 13 ? BOX : z === 13 ? CORE : DEEP;
  for (let i = x(b[0], z); i <= x(b[2], z); i++) for (let j = y(b[3], z); j <= y(b[1], z); j++) jobs.push([z, i, j]); }
console.log(jobs.length, 'tiles'); fs.rmSync(out, { recursive: true, force: true });
let bytes = 0; const queue = [...jobs];
await Promise.all(Array.from({ length: 6 }, async () => { for (let t; (t = queue.shift());) {
  const [z, i, j] = t; const r = await src.getZxy(z, i, j); if (!r) continue;
  const g = gzipSync(filter(new Uint8Array(r.data), z), { level: 9 }); bytes += g.length;
  fs.mkdirSync(`${out}/${z}/${i}`, { recursive: true }); fs.writeFileSync(`${out}/${z}/${i}/${j}.gz`, g); } }));
const count = {}; for (const [z] of jobs) count[z] = (count[z] || 0) + 1;
console.log(count, (bytes / 1e6).toFixed(1), 'MB');
