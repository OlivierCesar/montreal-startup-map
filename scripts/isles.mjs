// The outlines of the islands, from OpenStreetMap, for the looks where the island is one flat shape. Writes src/isles.json. Usage: node scripts/isles.mjs
import fs from 'node:fs';
const NAMES = ['Île de Montréal', 'Île Jésus, Laval', 'Île des Sœurs, Montréal', 'Île Sainte-Hélène, Montréal', 'Île Notre-Dame, Montréal', 'Île Bizard, Montréal'];
const out = [];
for (const q of NAMES) {
  const r = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', polygon_geojson: 1, polygon_threshold: .0004, limit: 8, countrycodes: 'ca' }), { headers: { 'user-agent': 'island-outlines-script/1.0' } });
  const all = await r.json(), hit = all.find(x => ['island', 'islet'].includes(x.type) && /Polygon/.test(x.geojson?.type));
  if (!hit) { console.log('none', q, all.map(x => [x.category, x.type, x.geojson?.type].join('/'))); }
  else {
    const polys = hit.geojson.type === 'Polygon' ? [hit.geojson.coordinates] : hit.geojson.coordinates;
    polys.forEach(p => out.push({ name: q.split(',')[0], ring: p[0].map(c => c.map(v => +v.toFixed(5))) }));
    console.log('ok', q, polys.map(p => p[0].length));
  }
  await new Promise(r => setTimeout(r, 1100)); // the service asks for one request a second
}
fs.writeFileSync('src/isles.json', JSON.stringify(out)); console.log(fs.statSync('src/isles.json').size, 'bytes');
