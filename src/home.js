// The widest view: every organization just fits on this screen, whatever its size and shape.
// It is also the limit when zooming out, and the edge of the screen in that view is where the fog begins.
const D = Math.PI / 180, W = 512;
export const world = ([lng, lat]) => [(lng + 180) / 360 * W, (.5 - Math.log(Math.tan(Math.PI / 4 + lat * D / 2)) / (2 * Math.PI)) * W];
export const lnglat = ([x, y]) => [x / W * 360 - 180, (2 * Math.atan(Math.exp((.5 - y / W) * 2 * Math.PI)) - Math.PI / 2) / D];
// Everything is measured along the edges of the screen, so on a map turned by its bearing.
const turn = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + y * s, y * c - x * s]; };

export function home(points, bearing, width, height, pad) {
  const a = bearing * D, p = points.map(q => turn(world(q), a)), xs = p.map(q => q[0]), ys = p.map(q => q[1]), edge = 34; // half a tile
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const free = [width - pad.left - pad.right - 2 * edge, height - pad.top - pad.bottom - 2 * edge].map(v => Math.max(80, v));
  const scale = Math.min(free[0] / (x1 - x0), free[1] / (y1 - y0));
  const mid = [(x0 + x1) / 2 - (pad.left - pad.right) / 2 / scale, (y0 + y1) / 2 - (pad.top - pad.bottom) / 2 / scale];
  return { a, scale, mid, width, height, dock: pad.dock, zoom: Math.log2(scale), center: lnglat(turn(mid, -a)) };
}
// Zoomed out, the middle stays put; the closer you are, the further you may go. So the screen never leaves the map.
export function hold(h, center, zoom) {
  const z = Math.min(18, Math.max(h.zoom, zoom)), s = 2 ** z, k = 1 - .7 * Math.min(1, (z - h.zoom) / 2), p = turn(world([center.lng, center.lat]), h.a);
  const q = p.map((v, i) => { const room = Math.max(0, (i ? h.height : h.width) / 2 * (1 / h.scale - k / s)); return Math.min(h.mid[i] + room, Math.max(h.mid[i] - room, v)); });
  const [lng, lat] = q.every((v, i) => v === p[i]) ? [center.lng, center.lat] : lnglat(turn(q, -h.a));
  return { lng, lat, zoom: z };
}
// The fog: thin rings with rounded corners, in the shape of the free part of the screen, each a little thicker than the one inside it.
const RINGS = 22, FROM = .74, TO = 1.06, THICK = .86;
export function fog(h) {
  const rx = h.width / 2 / h.scale, ry = (h.height - h.dock) / 2 / h.scale, mid = [h.mid[0], h.mid[1] - h.dock / 2 / h.scale];
  const ring = t => { const r = Array.from({ length: 73 }, (_, i) => { const c = Math.cos(i * 5 * D), s = Math.sin(i * 5 * D), e = 2 / 3.4; return lnglat(turn([mid[0] + rx * t * Math.sign(c) * Math.abs(c) ** e, mid[1] + ry * t * Math.sign(s) * Math.abs(s) ** e], -h.a)); }); r[72] = r[0]; return r; };
  const features = Array.from({ length: RINGS + 1 }, (_, i) => {
    const t = i / RINGS, at = FROM + (TO - FROM) * t, next = i === RINGS ? 4 : at + (TO - FROM) / RINGS;
    return { type: 'Feature', properties: { o: THICK * t * t * (3 - 2 * t) }, geometry: { type: 'Polygon', coordinates: [ring(next), ring(at).reverse()] } };
  });
  return { type: 'FeatureCollection', features };
}
