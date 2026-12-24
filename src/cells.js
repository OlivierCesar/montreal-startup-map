import { TYPES } from './data.js';
import { LOOK } from './looks/index.js';
// The colour under the pins: a fine grid of see-through squares, one layer per type, stronger where
// organizations of that type sit close together. The grid follows Montréal's street grid.
// Two sizes of square, in metres: small ones for the island view, large ones for the whole region.
const SWAP = LOOK.cells?.swap; // patterns must not fade through each other, so these looks switch grids at once
const GRIDS = [{ size: 210, reach: 1050, from: SWAP ? 10.3 : 10.1, full: SWAP ? 10.34 : 10.7 }, { size: 520, reach: 2600, from: 0, full: 0 }], LEVELS = LOOK.cells?.levels ?? [.16, .3, .5], DOTS = LOOK.cells?.dots, GAP = LOOK.cells?.gap ?? .07;
// Some looks draw dots instead of squares, each type a little off centre so overlapping types stay visible.
const dot = (i, j, t, r) => Array.from({ length: 10 }, (_, k) => { const a = k * Math.PI / 5, o = t * Math.PI / 3; return [i + .5 + .2 * Math.cos(o) + r * Math.cos(a), j + .5 + .2 * Math.sin(o) + r * Math.sin(a)]; });
const LAT = 45.52, LNG = -73.6, MY = 111200, MX = MY * Math.cos(LAT * Math.PI / 180);
const A = -56 * Math.PI / 180, S = Math.sin(A), C = Math.cos(A);
const toGrid = (lng, lat, SIZE) => { const x = (lng - LNG) * MX, y = (lat - LAT) * MY; return [(x * C - y * S) / SIZE, (x * S + y * C) / SIZE]; };
const toMap = (a, b, SIZE) => { const u = a * SIZE, v = b * SIZE; return [+(LNG + (u * C + v * S) / MX).toFixed(6), +(LAT + (v * C - u * S) / MY).toFixed(6)]; };
// The same cell always gets the same grain, so the edge of a patch is speckled but never flickers.
const grain = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

export function cells(list) {
  const features = [];
  GRIDS.forEach(({ size, reach }, z) => TYPES.forEach((type, t) => {
    const r = reach / size;
    const sum = new Map();
    for (const o of list) {
      if (o.type !== type.id || !o.place) continue;
      const [x, y] = toGrid(o.lng, o.lat, size);
      for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(y - r); j <= y + r; j++) {
        const d = Math.hypot(i + .5 - x, j + .5 - y) / r;
        if (d < 1) { const k = i + ',' + j; sum.set(k, (sum.get(k) || 0) + (1 - d) ** 1.4); }
      }
    }
    const squares = LEVELS.map(() => []);
    for (const [k, v] of sum) {
      const [i, j] = k.split(',').map(Number), w = v * (.55 + .9 * grain(i, j));
      if (w < .2) continue;
      const l = w < .6 ? 0 : w < 1.6 ? 1 : 2, g = GAP, ring = (DOTS ? dot(i, j, t, DOTS[l]) : [[i + g, j + g], [i + 1 - g, j + g], [i + 1 - g, j + 1 - g], [i + g, j + 1 - g]]).map(p => toMap(...p, size));
      squares[l].push([[...ring, ring[0]]]);
    }
    squares.forEach((coordinates, l) => coordinates.length && features.push({ type: 'Feature', properties: { k: `${z}-${t}-${l}` }, geometry: { type: 'MultiPolygon', coordinates } }));
  }));
  return { type: 'FeatureCollection', features };
}
const fade = (z, v) => ['interpolate', ['linear'], ['zoom'], ...(z ? [GRIDS[0].from, v, GRIDS[0].full, 0] : [GRIDS[0].from, 0, GRIDS[0].full, v, 11.4, v, 12.9, 0])];
const each = f => GRIDS.flatMap((_, z) => TYPES.flatMap((t, i) => LEVELS.map((v, l) => f(`${z}-${i}-${l}`, z, t, i, v))));
export const cellLayers = () => each((k, z, t) => ({
  id: 'cell-' + k, type: 'fill', source: 'cells', filter: ['==', ['get', 'k'], k], ...(z ? { maxzoom: GRIDS[0].full } : { minzoom: GRIDS[0].from, maxzoom: 13 }),
  paint: { 'fill-color': t.color, 'fill-opacity': fade(z, 0), 'fill-opacity-transition': { duration: 420, delay: 0 } },
}));
export function showCells(map, on, strength, stagger = 0) {
  each((k, z, t, i, v) => {
    if (stagger) map.setPaintProperty('cell-' + k, 'fill-opacity-transition', { duration: 700, delay: i * stagger });
    map.setPaintProperty('cell-' + k, 'fill-opacity', fade(z, on(t.id) ? v * strength : 0));
  });
}
