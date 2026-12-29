// Worst realistic data, for `npm run dev` only: ?data=worst, empty, one or many. Nothing here is a real entry and the built site never loads it.
// Every value keeps to the rules of scripts/validate.mjs. Where it sets no limit (name, sector, round, address, sources), it is long but believable.
import real from './orgs.json';
const base = { sector: '', round: '', roundDate: '', website: 'https://example.com/', address: '1000 rue Sainte-Catherine Ouest', city: 'Montréal', postal: 'H3B 1A1', zone: 'montreal', precision: 'exact', sources: ['https://example.com/'], checked: '2026-12-23' };
const LONG = "Centre d'accompagnement et de recherche en entrepreneuriat technologique du Centre-Sud-de-l'Île-de-Montréal";
const ABOUT = 'Helps founders of every background find a first customer, a mentor, a lab, a grant and an office near downtown.';
const list = [
  // The first three cards, each with a different problem.
  { name: LONG, type: 'support', about: ABOUT, sector: 'Regulatory technology and compliance automation', round: 'Series C extension and venture debt, US$1,250M', roundDate: '2026-09', address: "1000 rue De La Gauchetière Ouest, tour de la Bourse, 24e étage, bureau 2400-B, porte C", website: 'https://accelerateur-entrepreneuriat-universitaire.quartier-innovation-montreal.example.com/',
    sources: ['https://accelerateur-entrepreneuriat-universitaire.quartier-innovation-montreal.example.com/', ...Array.from({ length: 11 }, (_, i) => `https://press-releases-${i + 1}.example.org/news`)] },
  { name: 'Q', type: 'startup', sector: 'AI', about: 'Notes.', logo: 'missing' },
  { name: 'Neuropsychopharmakologieforschungsgesellschaft', type: 'lab', about: 'Studies antidisestablishmentarianism-pneumonoultramicroscopicsilicovolcanoconiosis in patients.' },
  { name: '🦊 Fox Robotics', type: 'startup', sector: 'Robotics', about: 'Robots that sort parcels.', round: 'Seed, $1M', roundDate: '2026-12' },
  { name: '王秀英 Studio', type: 'space', about: 'Shared desks for artists.' },
  { name: 'Đặng Thị Ngọc Hân Ventures', type: 'vc', about: 'Invests in founders from Southeast Asia.' },
  { name: 'نور الهدى للاستثمار', type: 'vc', about: 'Early investor in health and education.' },
  { name: '<b>Bold</b> & Fils "R&D"', type: 'startup', sector: 'Software', about: 'Writes &amp; ships <script>alert(1)</script> tags as plain text.' },
  { name: 'dana', type: 'accelerator', about: 'A small program for solo founders.' },
  { name: '— Ø —', type: 'company', sector: 'Hardware', about: 'Speakers and headphones.' },
  { name: 'Université de Montréal, Faculté des arts et des sciences, Département de chimie', type: 'lab', about: 'Teaches chemistry in French.' },
  { name: 'Université de Montréal, Faculté des arts et des sciences, Département de physique', type: 'lab', about: 'Teaches physics in French.' },
  { name: 'No Address Yet', type: 'startup', sector: 'Software', about: 'Works from home.', address: '', postal: '', lat: null, lng: null, precision: 'city' },
  // One tower with 45 tenants.
  ...Array.from({ length: 45 }, (_, i) => ({ name: `Tenant ${i + 1} of the Same Very Tall Tower on René-Lévesque`, type: ['startup', 'vc', 'space', 'lab'][i % 4], sector: i % 4 ? '' : 'Software', about: 'Rents a desk in a tower.', address: `1250 boulevard René-Lévesque Ouest, bureau ${2200 + i}`, lat: 45.4972, lng: -73.5703 })),
];
const worst = list.map((o, i) => ({ ...base, id: `worst-${i + 1}`, lat: 45.5021 + (i % 5) * .0004, lng: -73.5671 + (i >> 2) * .0005, ...o, website: o.website || `https://worst-${i + 1}.example.com/` }));
// 1,500 entries: about four times today's list.
const many = () => Array.from({ length: 1500 }, (_, i) => { const o = real[i % real.length], k = Math.floor(i / real.length); return k ? { ...o, id: `${o.id}-x${k}`, name: `${o.name} ${k + 1}`, lat: o.lat && o.lat + Math.sin(i) * .004, lng: o.lng && o.lng + Math.cos(i) * .004 } : o; }).reverse(); // the entries with logos come last, past the first thousand
export const STATES = { demo: 'Demo data', worst: 'Worst case', empty: 'Empty', one: 'One', many: '1,500 rows' };
export const asked = new URLSearchParams(location.search).get('data');
export const pick = () => asked === 'worst' ? [...worst.map(({ logo, ...o }) => o), ...real] : asked === 'empty' ? [] : asked === 'one' ? [real.find(o => o.id === 'haply-robotics')] : asked === 'many' ? many() : real;
// A logo the build knows about, but whose file does not load.
export const logos = Object.fromEntries(worst.filter(o => o.logo).map(o => [o.id, '']));
// The switch, bottom centre, above the cards.
export function bar() {
  const nav = document.createElement('nav'); nav.id = 'data-states'; nav.ariaLabel = 'Test data';
  nav.style.cssText = 'position:fixed;z-index:9;left:50%;bottom:calc(var(--dock) + 6px);transform:translateX(-50%);display:flex;padding:2px;border-radius:8px;background:#E4E4E7;font:500 12px/1 system-ui,sans-serif;white-space:nowrap';
  for (const [id, name] of Object.entries(STATES)) { const a = document.createElement('a'), on = id === (STATES[asked] ? asked : 'demo'); a.href = id === 'demo' ? './' : `?data=${id}`; a.textContent = name; if (on) a.setAttribute('aria-current', 'page'); a.style.cssText = `padding:7px 9px;border-radius:6px;text-decoration:none;color:#18181B;background:${on ? '#fff' : 'none'}`; nav.append(a); }
  document.body.append(nav);
}
