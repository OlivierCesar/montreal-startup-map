import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { basemap, tileProtocol } from './basemap.js';
import { TYPES, typeOf } from './data.js';

// Locals call the direction of boulevard Saint-Laurent "north". It is really about 56 degrees west of north.
export const CITY_NORTH = -56;
export const VIEWS = {
  montreal: [[-73.655, 45.470], [-73.535, 45.555]],
  greater: [[-73.985, 45.43], [-73.42, 45.75]],
};
const FONT = 'Archivo Variable';
const PALETTE = { land: '#EEF1F0', block: '#E4E9E8', park: '#D8E6D6', water: '#A9CFE4', building: '#E0E5E4', minor: '#FFFFFF', rail: '#C9D1D2', street: '#FFFFFF', highway: '#CFD7D9', roadText: '#6B777E', placeText: '#34414A', halo: '#F4F6F5' };
const RATIO = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));

const radius = n => n === 1 ? 6.5 : Math.min(27, 11 + Math.sqrt(n) * 1.55);
// One mark for everything: a dot for one organization, a ring split by type for several.
function mark(counts) {
  const n = counts.reduce((a, b) => a + b, 0);
  const r = radius(n);
  const size = Math.ceil((r + 3) * 2), c = document.createElement('canvas');
  c.width = c.height = size * RATIO;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(RATIO, RATIO); x.translate(size / 2, size / 2);
  const disc = (rad, fill) => { x.beginPath(); x.arc(0, 0, rad, 0, 7); x.fillStyle = fill; x.fill(); };
  disc(r + 2, '#fff');
  if (n === 1) disc(r, TYPES[counts.indexOf(1)].color);
  else {
    const width = r < 16 ? 4 : 5, used = counts.filter(Boolean).length; let a = -Math.PI / 2;
    x.lineWidth = width;
    counts.forEach((k, i) => {
      if (!k) return;
      const b = a + k / n * Math.PI * 2, gap = used > 1 ? .9 / r : 0;
      x.beginPath(); x.arc(0, 0, r - width / 2, a + gap, b - gap); x.strokeStyle = TYPES[i].color; x.stroke(); a = b;
    });
    x.fillStyle = '#101820'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `620 ${r < 16 ? 12 : 14}px "${FONT}"`; x.fillText(n, 0, .8);
  }
  return x.getImageData(0, 0, c.width, c.height);
}

export async function createMap(el, { onOrg, onPlace, onMove, view, area, pad }) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 is not available');
  await document.fonts.load(`500 14px "${FONT}"`);
  maplibregl.setWorkerUrl(workerUrl);
  maplibregl.addProtocol('mtl', tileProtocol(new URL('./', document.baseURI)));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const map = new maplibregl.Map({
    container: el, style: basemap(PALETTE, FONT), minZoom: 8.4, maxZoom: 18, maxBounds: [[-74.75, 44.98], [-72.65, 46.1]],
    bearing: view ? view[3] : CITY_NORTH, attributionControl: false, pitchWithRotate: false, maxPitch: 0,
    ...(view ? { center: [view[0], view[1]], zoom: view[2] } : { bounds: VIEWS[area], fitBoundsOptions: { bearing: CITY_NORTH, padding: pad() } }),
  });
  map.addControl(new maplibregl.AttributionControl({ compact: innerWidth < 760 }), 'bottom-right');
  map.getCanvas().setAttribute('aria-label', 'Map of organizations. The list has the same information.');
  map.setMissingStyleImageResolver(id => {
    if (id.startsWith('m:') && !map.hasImage(id)) map.addImage(id, mark(id.slice(2).split(',').map(Number)), { pixelRatio: RATIO });
  });
  let loaded = false;
  await new Promise((ok, fail) => { map.on('error', e => loaded ? console.warn(e.error) : fail(e.error)); map.once('load', ok); });
  loaded = true;

  const sums = Object.fromEntries(TYPES.map((t, i) => [`t${i}`, ['+', ['get', `t${i}`]]]));
  map.addSource('orgs', { type: 'geojson', data: empty(), cluster: true, clusterRadius: 32, clusterMaxZoom: 14, clusterProperties: { n: ['+', ['get', 'n']], ...sums } });
  map.addSource('focus', { type: 'geojson', data: empty() });
  const icon = ['concat', 'm:', ...TYPES.flatMap((t, i) => [['to-string', ['get', `t${i}`]], i < TYPES.length - 1 ? ',' : ''])];
  // Labels keep clear of the mark, which is larger when it stands for several organizations.
  const around = d => ['literal', ['left', [d, 0], 'right', [-d, 0], 'top', [0, d - .1], 'bottom', [0, .1 - d]]];
  const text = { 'text-field': ['get', 'label'], 'text-font': [FONT], 'text-size': 12.5, 'text-max-width': 11, 'text-justify': 'auto', 'text-padding': 3,
    'text-variable-anchor-offset': ['step', ['get', 'n'], around(1), 2, around(1.5), 8, around(1.75), 16, around(1.95)] };
  const paint = { 'text-color': '#101820', 'text-halo-color': '#fff', 'text-halo-width': 1.8 };
  map.addLayer({ id: 'names', type: 'symbol', source: 'orgs', minzoom: 12.6, filter: ['!', ['has', 'point_count']], layout: text, paint });
  map.addLayer({ id: 'orgs', type: 'symbol', source: 'orgs', layout: { 'icon-image': icon, 'icon-allow-overlap': true, 'icon-padding': 0, 'symbol-sort-key': ['get', 'n'] } });
  // The chosen organization is drawn again on top, so it stays visible even inside a cluster.
  map.addLayer({ id: 'ring', type: 'circle', source: 'focus', paint: { 'circle-radius': ['+', ['get', 'r'], 4], 'circle-color': '#fff', 'circle-stroke-color': '#101820', 'circle-stroke-width': 2.5 } });
  map.addLayer({ id: 'focus', type: 'symbol', source: 'focus', layout: { ...text, 'icon-image': icon, 'icon-allow-overlap': true, 'text-allow-overlap': true, 'text-size': 13.5, 'text-variable-anchor-offset': ['step', ['get', 'n'], around(1.35), 2, around(1.8), 16, around(2.25)] }, paint: { ...paint, 'text-halo-width': 2.4 } });

  const hit = e => map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ['orgs', 'names'] })
    .sort((a, b) => dist(a, e) - dist(b, e))[0];
  const dist = (f, e) => { const p = map.project(f.geometry.coordinates); return Math.hypot(p.x - e.point.x, p.y - e.point.y); };
  map.on('click', async e => {
    const f = hit(e); if (!f) return;
    tip.classList.remove('on');
    const p = f.properties;
    if (p.cluster) {
      const z = await map.getSource('orgs').getClusterExpansionZoom(p.cluster_id);
      go({ center: f.geometry.coordinates, zoom: Math.min(z + .35, 16.2) }, 520);
    } else if (p.n > 1) onPlace(p.place); else onOrg(p.id);
  });
  const tip = document.getElementById('tip');
  if (matchMedia('(hover: hover)').matches) {
    map.on('mousemove', e => {
      const f = hit(e); map.getCanvas().style.cursor = f ? 'pointer' : '';
      tip.classList.toggle('on', !!f);
      if (!f) return;
      const p = f.properties, at = map.project(f.geometry.coordinates);
      tip.textContent = p.cluster ? `${p.n} organizations. Click to zoom in.` : p.n > 1 ? `${p.label}: ${p.n} organizations` : p.label;
      const half = tip.offsetWidth / 2 + 8, x = Math.max(half, Math.min(el.clientWidth - half, at.x));
      tip.style.transform = `translate(${x}px, ${at.y - 10 - radius(p.n)}px) translate(-50%, -100%)`;
    });
    map.on('mouseout', () => tip.classList.remove('on'));
  }
  map.on('moveend', e => { if (e.originalEvent) onMove(); });

  function go(to, duration = 900) {
    const o = { padding: pad(), duration: still.matches ? 0 : duration, easing: t => 1 - (1 - t) ** 4, ...to };
    still.matches ? map.jumpTo(o) : map.easeTo(o);
  }
  const feature = (place, g) => {
    const t = TYPES.map(() => 0); g.forEach(o => t[typeOf[o.type].i]++);
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [g[0].lng, g[0].lat] },
      properties: { place, id: g[0].id, n: g.length, r: radius(g.length), label: g.length > 1 ? g[0].address.split(',')[0] : g[0].name, ...Object.fromEntries(t.map((v, i) => [`t${i}`, v])) } };
  };
  return {
    map, go,
    view: () => { const c = map.getCenter(); return [c.lng.toFixed(4), c.lat.toFixed(4), map.getZoom().toFixed(2), Math.round(map.getBearing())]; },
    setOrgs(list) {
      const groups = new Map();
      for (const o of list) if (o.place) (groups.get(o.place) || groups.set(o.place, []).get(o.place)).push(o);
      map.getSource('orgs').setData({ type: 'FeatureCollection', features: [...groups].map(([place, g]) => feature(place, g)) });
    },
    // One organization gets its own dot and name; a building gets its ring and address.
    focus(...list) {
      map.setFilter('names', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'place'], list[0]?.place ?? '']]);
      map.getSource('focus').setData(list[0]?.place ? feature(list[0].place, list) : empty());
    },
    showArea(a, duration = 1400) { const c = map.cameraForBounds(VIEWS[a], { bearing: map.getBearing(), padding: pad() }); go({ center: c.center, zoom: c.zoom, bearing: map.getBearing(), padding: { top: 0, right: 0, bottom: 0, left: 0 } }, duration); },
    showOrg(o) { if (o.place) go({ center: [o.lng, o.lat], zoom: Math.max(map.getZoom(), 15.4) }, 1000); },
  };
}
const empty = () => ({ type: 'FeatureCollection', features: [] });
