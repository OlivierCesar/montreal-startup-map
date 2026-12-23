// Fills lat/lng in data/orgs.json from OpenStreetMap Nominatim.
// When OSM has no house number, or its postal area differs, Québec's public address service (iCherche) is asked instead.
// One request per second, results cached in data/geocache.json, so a re-run only asks for new addresses.
import fs from 'node:fs';
const file = 'data/orgs.json', cacheFile = 'data/geocache.json';
const orgs = JSON.parse(fs.readFileSync(file, 'utf8'));
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
const wait = ms => new Promise(r => setTimeout(r, ms));
const save = () => fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 1) + '\n');
export const key = o => `${o.address.split(',')[0]}, ${o.city}`;
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
async function ask(params) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  Object.entries({ format: 'jsonv2', limit: 1, addressdetails: 1, countrycodes: 'ca', ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: { 'User-Agent': 'montreal-startup-map/1.0 (static map data build)' } });
  await wait(1100);
  if (!r.ok) throw new Error('Nominatim ' + r.status);
  return (await r.json())[0];
}
for (const o of orgs) {
  if (!o.address) continue;
  const k = key(o);
  if (cache[k]) continue;
  const street = o.address.split(',')[0];
  const hit = await ask({ street, city: o.city, state: 'Québec' }) || await ask({ q: `${street}, ${o.postal || ''} ${o.city}, Québec` }) || await ask({ q: `${street}, ${o.city}` });
  cache[k] = hit ? { lat: +(+hit.lat).toFixed(6), lng: +(+hit.lon).toFixed(6), number: hit.address.house_number || '', road: hit.address.road || '', postcode: hit.address.postcode || '', kind: hit.addresstype, label: hit.display_name } : { none: true };
  save();
}
// Second pass: exact building from the Government of Québec address index.
const num = s => parseInt(s);
for (const o of orgs) {
  if (!o.address) continue;
  const k = key(o), g = cache[k], n = num(o.address);
  if (g.checked) continue;
  const okNumber = !g.none && g.number.split(/[;,–-]/).some(x => num(x) === n);
  const okPostal = !o.postal || !g.postcode || g.postcode.slice(0, 3) === o.postal.slice(0, 3);
  if (okNumber && okPostal) continue;
  const r = await fetch('https://geoegl.msp.gouv.qc.ca/apis/icherche/geocode?type=adresses&limit=8&geometry=1&q=' + encodeURIComponent(`${k} ${o.postal}`));
  await wait(1000);
  const hits = (await r.json()).features || [], pc = o.postal.replace(' ', '');
  // Same number first; else the closest number (within 6) that shares the full postal code or the street.
  const street = plain(o.address.split(',')[0].replace(/^\S+ /, ''));
  const best = hits.find(f => num(f.properties.nom) === n && (!pc || f.properties.nom.endsWith(pc) || plain(f.properties.nom).includes(street)))
    || hits.find(f => Math.abs(num(f.properties.nom) - n) <= 6 && plain(f.properties.nom).includes(street));
  if (best) {
    const [lng, lat] = best.geometry.coordinates;
    const moved = g.none ? null : Math.round(Math.hypot((g.lat - lat) * 111200, (g.lng - lng) * 78000));
    cache[k] = { lat: +lat.toFixed(6), lng: +lng.toFixed(6), number: String(num(best.properties.nom)), postcode: best.properties.nom.slice(-6), label: best.properties.nom, via: 'icherche', checked: true };
    console.log(k, '->', best.properties.nom, moved === null ? '' : `moved ${moved} m`);
  } else { g.checked = true; console.log('no better match', k, g.label || ''); }
  save();
}
for (const o of orgs) {
  const g = o.address && cache[key(o)];
  if (g && !g.none && o.precision !== 'city') { o.lat = g.lat; o.lng = g.lng; }
}
fs.writeFileSync(file, JSON.stringify(orgs, null, 1) + '\n');
console.log('geocoded', orgs.filter(o => o.lat).length, 'of', orgs.length);
