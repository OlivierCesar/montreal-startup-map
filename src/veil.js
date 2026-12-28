import { Delaunay } from 'd3-delaunay';
import isles from './isles.json';
import { RAMPS } from './looks.js';
import { TYPES } from './data.js';
// The coloured layer of the trial looks. Density: a grid of squares along the city's streets, darker where organizations sit close together.
// Mosaic: every address owns the land closest to it. Both are plain polygons, cut by the water and the shore drawn above them.
export const ISLES = isles.map(i => i.ring), MONTREAL = isles.filter(i => i.name !== 'Île Jésus').map(i => i.ring), SHORE = MONTREAL.flat();
const LAT = 45.52, LNG = -73.6, MY = 111200, MX = MY * Math.cos(LAT * Math.PI / 180), A = -56 * Math.PI / 180, S = Math.sin(A), C = Math.cos(A);
const flat = (lng, lat) => { const x = (lng - LNG) * MX, y = (lat - LAT) * MY; return [x * C - y * S, x * S + y * C]; };
const round = ([u, v]) => [+(LNG + (u * C + v * S) / MX).toFixed(6), +(LAT + (v * C - u * S) / MY).toFixed(6)];
const grain = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
const poly = (ring, properties) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [ring] } });

export function density(list, type, greater) {
  const size = greater ? 520 : 250, r = (greater ? 3600 : 2100) / size, sum = new Map(), ramp = RAMPS[type] || RAMPS.all, few = list.length < 60 ? 1.8 : 1;
  for (const o of list) {
    if (!o.place) continue;
    const [x, y] = flat(o.lng, o.lat).map(v => v / size);
    for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(y - r); j <= y + r; j++) {
      const d = Math.hypot(i + .5 - x, j + .5 - y) / r; if (d < 1) { const k = i + ',' + j; sum.set(k, (sum.get(k) || 0) + (1 - d) ** 1.4); }
    }
  }
  const out = [];
  for (const [k, v] of sum) {
    const [i, j] = k.split(',').map(Number), w = v * few * (.55 + .9 * grain(i, j)); if (w < .12) continue;
    const l = w < .95 ? 0 : w < 4 ? 1 : 2, at = (a, b) => round([a * size, b * size]);
    out.push(poly([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i, j)], { c: ramp[l], e: ramp[Math.min(2, l + 1)] }));
  }
  return out;
}
// The tessellation stays the same when a filter is on: patches of the other types turn into plain land.
// In the region a patch ends REACH metres from its address, so the edge of the mosaic is round and not a box.
export const REACH = 9000;
function within(ring, [cx, cy]) {
  let p = ring.slice(0, -1); const N = 48, at = k => [cx + REACH * Math.cos(k * 2 * Math.PI / N), cy + REACH * Math.sin(k * 2 * Math.PI / N)];
  for (let k = 0; k < N && p.length; k++) {
    const a = at(k), b = at(k + 1), side = q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), out = [];
    p.forEach((q, i) => { const o = p[(i + p.length - 1) % p.length], sq = side(q), so = side(o); if (sq >= 0 !== so >= 0) { const t = so / (so - sq); out.push([o[0] + (q[0] - o[0]) * t, o[1] + (q[1] - o[1]) * t]); } if (sq >= 0) out.push(q); }); p = out;
  }
  return p.length > 2 ? [...p, p[0]] : null;
}
export function mosaic(list, on, greater) {
  const at = new Map(); for (const o of list) if (o.place) (at.get(o.place) || at.set(o.place, []).get(o.place)).push(o);
  const all = [...at].map(([place, g]) => ({ place, g, xy: flat(g[0].lng, g[0].lat) })); if (!all.length) return [];
  // How busy the area is, in three equal parts.
  const busy = all.map(a => all.reduce((n, b) => { const d = Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]); return n + (d < 1500 ? b.g.length * (1 - d / 1500) : 0); }, 0)), rank = [...busy].sort((a, b) => a - b), cut = [rank[Math.floor(rank.length * .34)], rank[Math.floor(rank.length * .7)]];
  const cells = all.length > 1 ? Delaunay.from(all.map(a => a.xy)).voronoi([-60000, -60000, 60000, 60000]) : null;
  return all.map((a, i) => {
    const g = a.g.filter(o => !on.size || on.has(o.type)), whole = cells ? cells.cellPolygon(i) : [[-6e4, -6e4], [6e4, -6e4], [6e4, 6e4], [-6e4, 6e4], [-6e4, -6e4]], ring = whole && (greater ? within(whole, a.xy) : whole); if (!ring) return null;
    const type = g.length && TYPES.map(t => [g.filter(o => o.type === t.id).length, t.id]).reduce((m, t) => t[0] > m[0] ? t : m)[1], step = busy[i] <= cut[0] ? 0 : busy[i] <= cut[1] ? 1 : 2;
    return poly(ring.map(round), { place: a.place, id: (g[0] || a.g[0]).id, n: g.length, lng: a.g[0].lng, lat: a.g[0].lat, label: a.g[0].address.split(',')[0], c: type ? RAMPS[type][step] : '#D7D8DE', e: type ? RAMPS[type][2] : '#B4B7C2' });
  }).filter(Boolean);
}
const area = ring => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const wound = (ring, up) => area(ring) > 0 === up ? ring : [...ring].reverse();
// Everything that is not the island: laid over the mainland, so the island reads as one shape.
export const MAINLAND = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-78, 43], [-69, 43], [-69, 48], [-78, 48], [-78, 43]], ...MONTREAL.map(r => wound(r, false))] } }] };
export const fc = features => ({ type: 'FeatureCollection', features });
