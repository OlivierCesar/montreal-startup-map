import real from '../data/orgs.json';
import { RAMPS } from './looks.js';
// Which organizations have a logo, and how it sits on its tile. Filled at build time from data/logos.json.
const LOGOS = __LOGOS__;
// `npm run dev` can swap in the worst realistic data (?data=worst). The built site drops these lines.
let raw = real; if (import.meta.env.DEV) { const t = await import('../data/worst.js'); raw = t.pick(); Object.assign(LOGOS, t.logos); }
export const logoUrl = id => new URL(`logos/${id}.webp`, document.baseURI).href;
export const REPO = 'https://github.com/OlivierCesar/montreal-startup-map';
export const TYPES = [
  { id: 'startup', short: 'Startup', many: 'Startups', label: 'Startups', one: 'Startup or scale-up', color: '#2F5D8C', ink: '#fff' },
  { id: 'company', short: 'Big tech', many: 'Tech companies', label: 'Big tech', one: 'Large technology company', color: '#2A8480', ink: '#fff' },
  { id: 'accelerator', short: 'Accelerator', many: 'Accelerators', label: 'Accelerators', one: 'Accelerator or incubator', color: '#8C5A2E', ink: '#fff' },
  { id: 'vc', short: 'Investor', many: 'Investors', label: 'Investors', one: 'Venture capital or investor', color: '#5B7A3A', ink: '#fff' },
  { id: 'space', short: 'Space', many: 'Spaces', label: 'Spaces', one: 'Coworking or shared space', color: '#DBA531', ink: '#141413' },
  { id: 'lab', short: 'Lab or school', many: 'Labs and schools', label: 'Labs & schools', one: 'University or research lab', color: '#6E4F93', ink: '#fff' },
  { id: 'support', short: 'Support group', many: 'Support groups', label: 'Support', one: 'Support organization', color: '#A8456B', ink: '#fff' },
];
for (const t of TYPES) { t.color = RAMPS[t.id][1]; if (['vc', 'accelerator', 'company'].includes(t.id)) t.ink = '#121314'; }
export const typeOf = Object.fromEntries(TYPES.map((t, i) => [t.id, { ...t, i }]));
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();
// Two letters that stand in for a logo, from letters and digits only, in any alphabet: the first letters of two words, or the first two of one.
const SKIP = /^(de|du|des|la|le|les|the|of|and|et|l|d|à|a)$/i;
export const mono = name => { const all = name.match(/[\p{L}\p{N}\p{M}]+/gu) || [...name].slice(0, 1), w = all.filter(x => !SKIP.test(x)).map(x => [...x]), one = w[0] || [...all[0]]; return w.length > 1 ? (w[0][0] + w[1][0]).toUpperCase() : one[0].toUpperCase() + (one[1] || '').toLowerCase(); };
const curl = s => s.replace(/'/g, '’');
export const orgs = raw.map(o => ({
  ...o, name: curl(o.name), mono: mono(o.name), logo: LOGOS[o.id] ?? null, about: curl(o.about), address: curl(o.address),
  // Search covers names, sectors, streets and the sentence, with accents removed.
  hay: plain([o.name, o.sector, typeOf[o.type].one, o.about, o.address, o.city].join(' ')),
  place: o.lat === null ? null : `${o.lat.toFixed(4)},${o.lng.toFixed(4)}`,
}));
// Two addresses a few steps apart, such as both doors of a corner building, share one pin.
const pinned = [];
for (const o of orgs) if (o.place) {
  const same = pinned.find(p => Math.hypot((p.lng - o.lng) * 77900, (p.lat - o.lat) * 111200) < 13);
  if (same) Object.assign(o, { lat: same.lat, lng: same.lng, place: same.place }); else pinned.push(o);
}
export const byId = new Map(orgs.map(o => [o.id, o]));
export const month = d => new Date(d + '-15T12:00:00').toLocaleDateString('en-CA', { month: 'short', year: 'numeric' }).replace('.', '');
export function search(q) {
  const words = plain(q).replace(/\bst[ -](?=\S)/g, 'saint ').replace(/\bste[ -](?=\S)/g, 'sainte ').split(/\s+/).filter(Boolean);
  return o => words.every(w => o.hay.includes(w));
}
