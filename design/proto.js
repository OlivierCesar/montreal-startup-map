// Shared by the two design studies: same data, same map, different look.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibregl.setWorkerUrl(workerUrl);
import orgs from '../data/orgs.json';
import { basemap, tileProtocol } from '../src/basemap.js';
export { orgs };
export const TYPES = [['startup', 'Startups'], ['accelerator', 'Accelerators'], ['vc', 'Investors'], ['space', 'Spaces'], ['lab', 'Labs & schools'], ['support', 'Support']];
export async function show(el, palette, colors, font, opts) {
  await document.fonts.load(`500 14px "${font}"`); await document.fonts.ready;
  maplibregl.addProtocol('mtl', tileProtocol(new URL('/', location.href)));
  const style = basemap(palette, font);
  const map = new maplibregl.Map({ container: el, style, bearing: -56, center: [-73.60, 45.515], zoom: 11.9, attributionControl: { compact: true }, ...opts });
  const groups = new Map();
  for (const o of orgs) if (o.lat) { const k = o.lat.toFixed(4) + o.lng.toFixed(4); (groups.get(k) || groups.set(k, []).get(k)).push(o); }
  map.on('load', () => {
    map.addSource('o', { type: 'geojson', data: { type: 'FeatureCollection', features: [...groups.values()].map(g => ({ type: 'Feature', properties: { t: g[0].type, n: g.length }, geometry: { type: 'Point', coordinates: [g[0].lng, g[0].lat] } })) } });
    map.addLayer({ id: 'o', type: 'circle', source: 'o', paint: { 'circle-color': ['match', ['get', 't'], ...Object.entries(colors).flat(), '#888'], 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 1, 5, 20, 15], 'circle-stroke-color': palette.ring, 'circle-stroke-width': 1.75 } });
    map.once('idle', () => { window.__ready = true; });
  });
  return map;
}
