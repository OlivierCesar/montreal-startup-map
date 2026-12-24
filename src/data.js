import raw from '../data/orgs.json';
import { LOOK, ROOT } from './looks/index.js';
// Which organizations have a logo, and how it sits on its tile. Filled at build time from data/logos.json.
const LOGOS = __LOGOS__;
export const logoUrl = id => new URL(`logos/${id}.webp`, ROOT).href;
export const REPO = 'https://github.com/OlivierCesar/montreal-startup-map';
export const TYPES = [
  { id: 'startup', short: 'Startup', many: 'Startups', label: 'Startups', one: 'Startup or scale-up', color: '#1F4FFF', ink: '#fff' },
  { id: 'accelerator', short: 'Accelerator', many: 'Accelerators', label: 'Accelerators', one: 'Accelerator or incubator', color: '#FF6A2B', ink: '#0B1220' },
  { id: 'vc', short: 'Investor', many: 'Investors', label: 'Investors', one: 'Venture capital or investor', color: '#00856F', ink: '#fff' },
  { id: 'space', short: 'Space', many: 'Spaces', label: 'Spaces', one: 'Coworking or shared space', color: '#FFB91F', ink: '#0B1220' },
  { id: 'lab', short: 'Lab or school', many: 'Labs and schools', label: 'Labs & schools', one: 'University or research lab', color: '#8E3BEB', ink: '#fff' },
  { id: 'support', short: 'Support group', many: 'Support groups', label: 'Support', one: 'Support organization', color: '#DB2777', ink: '#fff' },
];
for (const t of TYPES) if (LOOK.types) [t.color, t.ink] = LOOK.types[t.id];
export const typeOf = Object.fromEntries(TYPES.map((t, i) => [t.id, { ...t, i }]));
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();
// Two letters that stand in for a logo: the first letters of two words, or the first two of one.
const SKIP = /^(de|du|des|la|le|les|the|of|and|et|l|d|à|a)$/i;
export const mono = name => { const w = name.split(/[\s\-–.&'’()/+]+/).filter(x => x && !SKIP.test(x)); return w.length > 1 ? (w[0][0] + w[1][0]).toUpperCase() : (w[0] || name)[0].toUpperCase() + ((w[0] || name)[1] || '').toLowerCase(); };
const curl = s => s.replace(/'/g, '’');
export const orgs = raw.map(o => ({
  ...o, name: curl(o.name), mono: mono(o.name), logo: LOGOS[o.id] ?? null, about: curl(o.about), address: curl(o.address),
  // Search covers names, sectors, streets and the sentence, with accents removed.
  hay: plain([o.name, o.sector, typeOf[o.type].one, o.about, o.address, o.city].join(' ')),
  place: o.lat === null ? null : `${o.lat.toFixed(4)},${o.lng.toFixed(4)}`,
}));
export const byId = new Map(orgs.map(o => [o.id, o]));
export const month = d => new Date(d + '-15T12:00:00').toLocaleDateString('en-CA', { month: 'short', year: 'numeric' }).replace('.', '');
export function search(q) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return o => words.every(w => o.hay.includes(w));
}
