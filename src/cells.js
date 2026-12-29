import { TYPES } from './data.js';
import { RAMPS } from './looks.js';
// The colour under the pins: a fine grid of printed dots, one layer per type, stronger where
// organizations of that type sit close together. The grid follows Montréal's street grid.
// One grid for every zoom, in metres. Close up, every dot shows. Further out, every third dot grows and reaches wider while the dots
// between them shrink away, so a scroll changes the pattern little by little and never swaps it.
// The two zooms must be whole numbers: MapLibre works out sizes that differ per dot at whole zooms only, and blends between.
const SIZE = 210, NEAR = { reach: 1050, step: 1, zoom: 10 }, FAR = { reach: 2400, step: 3, zoom: 9 }, DOTS = [.2, .29, .38];
// Each type sits a little off centre, so overlapping types stay visible, like colours in print.
const dot = (i, j, t) => { const o = t * 2 * Math.PI / TYPES.length; return toMap(i + .5 + .2 * Math.cos(o), j + .5 + .2 * Math.sin(o)); };
const LAT = 45.52, LNG = -73.6, MY = 111200, MX = MY * Math.cos(LAT * Math.PI / 180);
const A = -56 * Math.PI / 180, S = Math.sin(A), C = Math.cos(A);
const toGrid = (lng, lat) => { const x = (lng - LNG) * MX, y = (lat - LAT) * MY; return [(x * C - y * S) / SIZE, (x * S + y * C) / SIZE]; };
const toMap = (a, b) => { const u = a * SIZE, v = b * SIZE; return [+(LNG + (u * C + v * S) / MX).toFixed(6), +(LAT + (v * C - u * S) / MY).toFixed(6)]; };
// The same cell always gets the same grain, so the edge of a patch is speckled but never flickers.
const grain = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

// How strong a type is around each dot: 0 for none, then 1 to 3.
function levels(list, t, { reach, step }) {
  const r = reach / SIZE, sum = new Map(), out = new Map(), own = [t % 3, Math.floor(t / 3)], mod = v => ((v % 3) + 3) % 3; // further out, each type keeps its own third of the rows and columns
  for (const o of list) {
    const [x, y] = toGrid(o.lng, o.lat);
    for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(y - r); j <= y + r; j++) {
      if (step === 3 && (mod(i) !== own[0] || mod(j) !== own[1])) continue;
      const d = Math.hypot(i + .5 - x, j + .5 - y) / r;
      if (d < 1) { const k = i + ',' + j; sum.set(k, (sum.get(k) || 0) + (1 - d) ** 1.4); }
    }
  }
  for (const [k, v] of sum) { const w = v * (.55 + .9 * grain(...k.split(',').map(Number))); if (w >= .2) out.set(k, w < .6 ? 1 : w < 1.6 ? 2 : 3); }
  return out;
}
export function cells(list) {
  const features = [];
  TYPES.forEach((type, t) => {
    const mine = list.filter(o => o.type === type.id && o.place), near = levels(mine, t, NEAR), far = levels(mine, t, FAR);
    for (const k of new Set([...near.keys(), ...far.keys()])) {
      const [i, j] = k.split(',').map(Number), n = near.get(k) || 0, f = far.get(k) || 0;
      // `n` and `f` are the steps of colour, `rn` and `rf` the radius in metres. A dot missing from one end keeps the colour of the other.
      features.push({ type: 'Feature', properties: { t, n: n || f, f: f || n, rn: n && DOTS[n - 1] * SIZE, rf: f && DOTS[f - 1] * SIZE * FAR.step * 1.25 }, geometry: { type: 'Point', coordinates: dot(i, j, t) } });
    }
  });
  return { type: 'FeatureCollection', features };
}
// Metres to pixels, plus half a pixel so small dots stay crisp. A dot that is not there stays at 0.
const px = (z, key) => ['case', ['>', ['get', key], 0], ['+', .5, ['*', ['get', key], 2 ** z * 512 / (40075017 * Math.cos(LAT * Math.PI / 180))]], 0];
const radius = ['interpolate', ['exponential', 2], ['zoom'], 5, px(5, 'rf'), FAR.zoom, px(FAR.zoom, 'rf'), NEAR.zoom, px(NEAR.zoom, 'rn'), 14, px(14, 'rn')];
const ink = (id, key) => ['match', ['get', key], 1, RAMPS[id][0], 2, RAMPS[id][1], RAMPS[id][2]];
const fade = v => ['interpolate', ['linear'], ['zoom'], 11.4, v, 12.9, 0];
export const cellLayers = () => TYPES.map((t, i) => ({
  id: 'cell-' + i, type: 'circle', source: 'cells', maxzoom: 13, filter: ['==', ['get', 't'], i], layout: { 'circle-sort-key': ['get', 'n'] },
  paint: { 'circle-radius': radius, 'circle-color': ['interpolate', ['linear'], ['zoom'], FAR.zoom, ink(t.id, 'f'), NEAR.zoom, ink(t.id, 'n')], 'circle-opacity': fade(0), 'circle-opacity-transition': { duration: 420, delay: 0 } },
}));
export function showCells(map, on, strength, stagger = 0) {
  TYPES.forEach((t, i) => {
    if (stagger) map.setPaintProperty('cell-' + i, 'circle-opacity-transition', { duration: 700, delay: i * stagger });
    map.setPaintProperty('cell-' + i, 'circle-opacity', fade(on(t.id) ? .9 * strength : 0));
  });
}
