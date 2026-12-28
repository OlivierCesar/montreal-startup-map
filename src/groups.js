// Which pins stand alone and which share a tile, for every zoom level.
// Two tiles are joined when they would touch, so nothing on the map overlaps. Zoomed out, tiles also keep some air between them.
import { world } from './home.js';
export const FIRST = 6, LAST = 18;
const AIR = 70, STREET = 15, GAP = 3;
// `places` are { at: [lng, lat], n, ... }; `width(n, zoom)` is how wide a tile for n organizations is drawn.
// Every tile comes back with the levels it exists on (`from` to `to`) and the places inside it.
export function groups(places, width, air = AIR) {
  const done = []; let live = places.map(p => ({ xy: world(p.at), n: p.n, places: [p], to: LAST }));
  for (let z = LAST; z >= FIRST; z--) {
    const scale = 2 ** z, room = (a, b) => Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) * scale - Math.max(z < STREET ? air : 0, (width(a.n, z) + width(b.n, z)) / 2 + GAP);
    // The pairs that are too close, tightest first. After a join, only the new tile is measured again.
    let close = []; const measure = (t, others) => { for (const o of others) { const r = room(t, o); if (r < 0) close.push([r, t, o]); } };
    live.forEach((t, i) => measure(t, live.slice(0, i)));
    while (close.length) {
      const [, a, b] = close.reduce((x, y) => y[0] < x[0] ? y : x), pair = [a, b], k = a.places.length, m = b.places.length;
      for (const t of pair) done.push({ ...t, from: z + 1 });
      live = live.filter(t => t !== a && t !== b);
      close = close.filter(c => !pair.includes(c[1]) && !pair.includes(c[2]));
      const joined = { xy: [0, 1].map(i => (a.xy[i] * k + b.xy[i] * m) / (k + m)), n: a.n + b.n, places: [...a.places, ...b.places], to: z };
      measure(joined, live); live.push(joined);
    }
  }
  return [...done, ...live.map(t => ({ ...t, from: 0 }))].filter(t => t.from <= t.to);
}
