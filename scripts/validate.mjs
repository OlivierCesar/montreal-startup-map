// Checks data/orgs.json. `node scripts/validate.mjs` for schema, duplicates and coordinates; add --links to test every URL.
import fs from 'node:fs';
const orgs = JSON.parse(fs.readFileSync('data/orgs.json', 'utf8'));
const TYPES = ['startup', 'company', 'accelerator', 'vc', 'space', 'lab', 'support'];
const ISLAND = ['Montréal', 'Westmount', 'Kirkland', 'Dorval', 'Sainte-Anne-de-Bellevue', 'Pointe-Claire'];
const GREATER = ['Laval', 'Longueuil', 'Brossard', 'Boucherville', 'Varennes', 'Saint-Lambert', 'Saint-Bruno-de-Montarville', 'Terrebonne', 'Boisbriand', 'Blainville', 'Saint-Jérôme', 'Repentigny', 'Vaudreuil-Dorion', "L'Assomption"];
// Postal areas: H1-H5, H8, H9 are the island; H7 is Laval; J is the rest of the region.
const POSTAL = { Laval: /^H7/, montreal: /^H[1-689]/, greater: /^(H7|J[3-7])/ };
// Outline of the island of Montréal, simplified, lng/lat.
const ISLE = [[-73.985,45.40],[-73.95,45.475],[-73.87,45.52],[-73.80,45.515],[-73.76,45.515],[-73.70,45.555],[-73.665,45.588],[-73.62,45.632],[-73.53,45.70],[-73.47,45.71],[-73.485,45.64],[-73.515,45.59],[-73.53,45.54],[-73.545,45.505],[-73.53,45.47],[-73.55,45.44],[-73.60,45.41],[-73.68,45.425],[-73.75,45.425],[-73.85,45.405],[-73.95,45.395]];
const inside = (p, ring) => { let r = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if ((b > p[1]) !== (d > p[1]) && p[0] < (c - a) * (p[1] - b) / (d - b) + a) r = !r; } return r; };
const errors = [], bad = (o, m) => errors.push(`${o.name || o.id}: ${m}`);
const seen = { id: new Map(), name: new Map(), site: new Map() };
const simple = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// Longer than this does not fit on a card.
const MOST = { name: 80, sector: 30, round: 40, address: 90 };
const FIELDS = ['id', 'name', 'type', 'about', 'sector', 'round', 'roundDate', 'website', 'address', 'city', 'postal', 'zone', 'lat', 'lng', 'precision', 'sources', 'checked'];
for (const o of orgs) {
  for (const f of FIELDS) if (!(f in o)) bad(o, `missing field ${f}`);
  for (const f of Object.keys(o)) if (!FIELDS.includes(f)) bad(o, `unknown field ${f}`);
  if (!/^[a-z0-9-]+$/.test(o.id)) bad(o, 'bad id');
  if (!TYPES.includes(o.type)) bad(o, `type ${o.type}`);
  if (!o.about || o.about.length > 110 || !o.about.endsWith('.')) bad(o, 'about: one sentence, 110 characters at most');
  if (/\d/.test((o.about || '').replace(/\b(3D|5G|District 3)\b/g, ''))) bad(o, 'about: no numbers');
  if (['startup', 'company'].includes(o.type) && !o.sector) bad(o, 'company without sector');
  for (const [f, most] of Object.entries(MOST)) if ((o[f] || '').length > most) bad(o, `${f}: ${most} characters at most`);
  if (!/^https:\/\//.test(o.website)) bad(o, 'website');
  if (!o.sources.length || o.sources.some(s => !/^https:\/\//.test(s))) bad(o, 'needs a source URL');
  if (!/^\d{4}-\d\d-\d\d$/.test(o.checked)) bad(o, 'checked date');
  if (!!o.round !== !!o.roundDate || (o.round && !/^\d{4}-\d\d$/.test(o.roundDate))) bad(o, 'round needs a YYYY-MM date');
  if (/@/.test(JSON.stringify(o))) bad(o, 'contains an email or handle');
  const island = ISLAND.includes(o.city);
  if (!island && !GREATER.includes(o.city)) bad(o, `city ${o.city}`);
  if (o.zone !== (island ? 'montreal' : 'greater')) bad(o, 'zone does not match city');
  if (o.precision === 'city') { if (o.lat !== null || o.address) bad(o, 'city-level entry must have no address or pin'); }
  else if (o.precision !== 'exact') bad(o, 'precision');
  else if (!o.address || typeof o.lat !== 'number') bad(o, 'exact entry needs an address and a pin');
  else {
    const p = [o.lng, o.lat];
    if (inside(p, ISLE) !== island) bad(o, `pin ${o.lat},${o.lng} is on the wrong side of the water for ${o.city}`);
    if (o.lat < 45.35 || o.lat > 45.83 || o.lng < -74.1 || o.lng > -73.33) bad(o, 'pin outside Greater Montréal');
    if (o.postal && !(o.city === 'Laval' ? POSTAL.Laval : POSTAL[o.zone]).test(o.postal)) bad(o, `postal code ${o.postal}`);
  }
  for (const [k, v] of [['id', o.id], ['name', simple(o.name)], ['site', o.website.replace(/^https:\/\/(www\.)?|\/$/g, '')]]) {
    if (seen[k].has(v)) bad(o, `same ${k} as ${seen[k].get(v)}`); seen[k].set(v, o.name);
  }
}
const count = f => Object.entries(orgs.reduce((a, o) => (a[o[f]] = (a[o[f]] || 0) + 1, a), {})).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`${orgs.length} entries | ${count('type')} | ${count('zone')} | ${count('precision')}`);

if (process.argv.includes('--links')) {
  const urls = [...new Set(orgs.flatMap(o => [o.website, ...o.sources]))], hosts = new Map();
  for (const u of urls) { const h = new URL(u).host; hosts.set(h, [...(hosts.get(h) || []), u]); }
  const dead = [], guarded = [], queue = [...hosts.values()];
  const head = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', 'Accept-Language': 'en-CA,fr;q=0.8', Accept: 'text/html,*/*' };
  const get = async u => { try { const r = await fetch(u, { headers: head, signal: AbortSignal.timeout(15000) }); r.body?.cancel(); return r.status; } catch (e) { return e.cause?.code || e.name; } };
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (let list; (list = queue.shift());) for (const u of list) {
      let s = await get(u); if (typeof s === 'string') s = await get(u);
      if ([401, 403, 405, 406, 429, 503, 999].includes(s)) guarded.push(`${s} ${u}`); else if (s !== 200) dead.push(`${s} ${u}`);
    }
  }));
  console.log(`${urls.length} links: ${urls.length - dead.length - guarded.length} ok, ${guarded.length} answer but refuse scripts, ${dead.length} failed`);
  guarded.forEach(l => console.log('  refuses scripts:', l));
  dead.forEach(l => errors.push('link ' + l));
}
if (errors.length) { console.error(errors.map(e => 'x ' + e).join('\n')); process.exit(1); }
console.log('data ok');
