import raw from '../data/orgs.json';
export const REPO = 'https://github.com/OlivierCesar/montreal-startup-map';
export const TYPES = [
  { id: 'startup', label: 'Startups', one: 'Startup or scale-up', color: '#0B62D6' },
  { id: 'accelerator', label: 'Accelerators', one: 'Accelerator or incubator', color: '#E8590C' },
  { id: 'vc', label: 'Investors', one: 'Venture capital or investor', color: '#0A7F52' },
  { id: 'space', label: 'Spaces', one: 'Coworking or shared space', color: '#F2B705' },
  { id: 'lab', label: 'Labs & schools', one: 'University or research lab', color: '#9A3FD5' },
  { id: 'support', label: 'Support', one: 'Support organization', color: '#101820' },
];
export const typeOf = Object.fromEntries(TYPES.map((t, i) => [t.id, { ...t, i }]));
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();
const curl = s => s.replace(/'/g, '’');
export const orgs = raw.map(o => ({
  ...o, name: curl(o.name), about: curl(o.about), address: curl(o.address),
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
