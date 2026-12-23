// Picks well-known neighbourhood names out of the basemap tiles, so they can show earlier than the tiles allow.
import fs from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile'; import * as PB from 'pbf';
const Pbf = PB.default || PB.PbfReader;
const all = new Map();
for (const z of [12, 13]) for (const x of fs.readdirSync(`public/tiles/${z}`)) for (const f of fs.readdirSync(`public/tiles/${z}/${x}`)) {
  const l = new VectorTile(new Pbf(gunzipSync(fs.readFileSync(`public/tiles/${z}/${x}/${f}`)))).layers.places;
  for (let i = 0; l && i < l.length; i++) { const g = l.feature(i); if (!all.has(g.properties.name)) all.set(g.properties.name, { kind: g.properties.kind_detail, at: g.toGeoJSON(+x, parseInt(f), z).geometry.coordinates.map(v => +v.toFixed(5)) }); }
}
const want = process.argv.slice(2);
if (!want.length) { console.log([...all].filter(([, v]) => v.at[0] > -73.75 && v.at[0] < -73.48 && v.at[1] > 45.43 && v.at[1] < 45.62).map(([n, v]) => `${n} (${v.kind})`).join(', ')); process.exit(); }
fs.writeFileSync('src/hoods.json', JSON.stringify(want.map(n => { const v = all.get(n); if (!v) console.log('not found', n); return v && [n, ...v.at]; }).filter(Boolean)));
