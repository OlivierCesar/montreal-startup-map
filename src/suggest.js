// Search suggestions in three groups: names, sectors (with the organization types) and streets.
import { orgs, plain, TYPES } from './data.js';

// "Saint-Laurent", "saint laurent" and "St-Laurent" are the same thing to a person typing.
export const fold = s => plain(s).replace(/[\s\-'./&]/g, ' ');
const full = s => s.replace(/\bst (?=\S)/g, 'saint ').replace(/\bste (?=\S)/g, 'sainte ');
export const slug = s => fold(s).trim().replace(/\s+/g, '-');

// "1000 boul. Saint-Laurent, bureau 300" → "boulevard Saint-Laurent"
export const streetOf = o => {
  const s = o.address.split(',')[0].replace(/^\d\S*\s+(?:[-–]\s*\d\S*\s+)?/, '').trim();
  return s.replace(/^av\. /i, 'avenue ').replace(/^boul\. /i, 'boulevard ').replace(/^(.+) Street$/, 'rue $1');
};
// The part people type: without "rue", "boulevard", "de la"...
const KIND = /^(rue|avenue|boulevard|chemin|place|cote|route|autoroute|complexe) /, SMALL = /^(de|du|des|la|le|les|l|d) /;
const core = s => { let t = s.replace(KIND, ''); while (SMALL.test(t)) t = t.replace(SMALL, ''); return t; };

function group(kind, nameOf) {
  const found = new Map();
  for (const o of orgs) {
    const name = nameOf(o); if (!name) continue;
    const key = slug(name), g = found.get(key) || found.set(key, { kind, key, names: {}, all: [] }).get(key);
    g.names[name] = (g.names[name] || 0) + 1; g.all.push(o);
  }
  // Spelled the way most of its addresses spell it.
  for (const g of found.values()) { g.label = Object.entries(g.names).sort((a, b) => b[1] - a[1])[0][0]; g.ids = new Set(g.all.map(o => o.id)); }
  return found;
}
export const GROUPS = { sector: group('sector', o => o.sector), street: group('street', o => o.address && streetOf(o)) };

const entry = (label, extra) => { const f = fold(label); return { label, f, core: f, ...extra }; };
const NAMES = orgs.map(o => entry(o.name, { kind: 'org', key: o.id, org: o }));
const SECTORS = [...TYPES.map(t => entry(t.label, { kind: 'type', key: t.id, type: t, all: orgs.filter(o => o.type === t.id) })), ...[...GROUPS.sector.values()].map(g => entry(g.label, g))];
const STREETS = [...GROUPS.street.values()].map(g => { const e = entry(g.label, g); return { ...e, core: core(e.f) }; });

// 0: starts with it. 1: one of its words does. 2: a small word does ("de la"). 3: somewhere inside. 9: no.
function score(e, q, words) {
  if (e.core.startsWith(q)) return 0;
  if (e.core.includes(' ' + q)) return e.kind === 'street' ? 0 : 1; // for "la", Saint-Laurent with its 13 offices beats Lafleur
  if ((' ' + e.f).includes(' ' + q)) return 2;
  return words.every(w => e.f.includes(w)) ? 3 : 9;
}
const query = text => full(fold(text).replace(/\s+/g, ' ').trimStart());
export function suggest(text, tally) {
  const q = query(text), words = q.split(' ').filter(Boolean); if (!words.length) return [];
  // With several words, loose matches only show when nothing fits better.
  const tight = l => words.length > 1 && l[0]?.s < 3 ? l.filter(e => e.s < 3) : l;
  const best = (list, n) => tight( list.map(e => ({ ...e, n: e.all ? tally(e.all) : 1, s: score(e, q.trimEnd(), words) })).filter(e => e.s < 9)
    .sort((a, b) => a.s - b.s || b.n - a.n || a.label.localeCompare(b.label, 'fr-CA'))).slice(0, n);
  return [['Names', best(NAMES, 5)], ['Sectors', best(SECTORS, 4)], ['Streets', best(STREETS, 4)]].filter(g => g[1].length);
}
// The label cut in pieces, [text, matched], to mark the letters that match.
export function pieces(label, text) {
  const q = query(text).trimEnd(), f = fold(label); if (!q || f.length !== label.length) return [[label, false]];
  const on = Array(label.length).fill(false), find = w => { const i = (' ' + f).indexOf(' ' + w); return i < 0 ? f.indexOf(w) : i; };
  for (const w of find(q) < 0 ? q.split(' ') : [q]) { const i = find(w); if (i >= 0) on.fill(true, i, i + w.length); }
  const out = []; label.split('').forEach((c, i) => { const l = out.at(-1); l && l[1] === on[i] ? l[0] += c : out.push([c, on[i]]); }); return out;
}
