import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { basemap, tileProtocol } from './basemap.js';
import { cells, showCells } from './cells.js';
import { drawPill, drawTile, logosOf, PICS, picsOf, sizeOf, tileId } from './tiles.js';
import { MAPS } from './theme.js';
import { TYPES, typeOf } from './data.js';

// Locals call the direction of boulevard Saint-Laurent "north". It is really about 56 degrees west of north.
export const CITY_NORTH = -56;
export const VIEWS = {
  montreal: [[-73.655, 45.470], [-73.535, 45.555]],
  greater: [[-73.985, 45.43], [-73.42, 45.75]],
};
const FONT = 'Archivo Variable';
const RATIO = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));

export async function createMap(el, { onOrg, onPlace, onMove, describe, view, area, pad, theme }) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 is not available');
  await Promise.all([500, 680].map(w => document.fonts.load(`${w} 14px "${FONT}"`)));
  maplibregl.setWorkerUrl(workerUrl);
  maplibregl.addProtocol('mtl', tileProtocol(new URL('./', document.baseURI)));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const map = new maplibregl.Map({
    container: el, style: basemap(MAPS[theme], FONT), minZoom: 8.4, maxZoom: 18, maxBounds: [[-74.95, 44.88], [-72.45, 46.2]],
    bearing: view ? view[3] : CITY_NORTH, attributionControl: false, pitchWithRotate: false, maxPitch: 0,
    ...(view ? { center: [view[0], view[1]], zoom: view[2] } : { bounds: VIEWS[area], fitBoundsOptions: { bearing: CITY_NORTH, padding: pad() } }),
  });
  map.addControl(new maplibregl.AttributionControl({ compact: innerWidth < 760 }), 'bottom-right');
  map.getCanvas().setAttribute('aria-label', 'Map of organizations. The cards have the same information.');
  // The pins wait a moment for their logos. A logo that is slower than that replaces the initials when it comes.
  map.setMissingStyleImageResolver(async id => {
    if (!id.includes('|') || map.hasImage(id)) return;
    const coming = logosOf(id), logos = coming && await Promise.race([coming, new Promise(r => setTimeout(r, 1200))]);
    if (map.hasImage(id)) return;
    map.addImage(id, drawTile(id, RATIO, logos), { pixelRatio: RATIO });
    if (coming && !logos) coming.then(l => map.updateImage(id, drawTile(id, RATIO, l)));
  });
  let loaded = false;
  await new Promise((ok, fail) => { map.on('error', e => loaded ? console.warn(e.error) : fail(e.error)); map.once('load', ok); });
  loaded = true;

  map.addImage('pill', ...drawPill(RATIO));
  const sums = Object.fromEntries(TYPES.map((t, i) => [`t${i}`, ['+', ['get', `t${i}`]]]));
  map.addSource('orgs', { type: 'geojson', data: empty(), cluster: true, clusterRadius: 70, clusterMaxZoom: 14, clusterProperties: { n: ['+', ['get', 'n']], ...sums, pics: [['slice', ['concat', ['accumulated'], ['get', 'pics']], 0, PICS], ['get', 'pics']], more: [['slice', ['concat', ['accumulated'], ['get', 'more']], 0, PICS], ['get', 'more']] } });
  map.addSource('focus', { type: 'geojson', data: empty() });
  // Labels keep clear of the tile, which is larger when it stands for several organizations.
  const around = d => ['literal', ['left', [d, 0], 'right', [-d, 0], 'top', [0, d - .1], 'bottom', [0, .1 - d]]];
  const text = { 'text-field': ['get', 'label'], 'text-font': [FONT], 'text-size': 12.5, 'text-max-width': 11, 'text-justify': 'auto', 'text-padding': 3,
    'text-variable-anchor-offset': ['step', ['get', 'n'], around(1.6), 2, around(2.5), 6, around(2.7), 20, around(3)] };
  const paint = c => ({ 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.8 });
  const own = t => [
    { id: 'names', type: 'symbol', source: 'orgs', minzoom: 13.2, filter: ['!', ['has', 'point_count']], layout: text, paint: paint(MAPS[t]) },
    { id: 'orgs', type: 'symbol', source: 'orgs', layout: { 'icon-image': tileId(t), 'icon-allow-overlap': true, 'icon-padding': 0, 'symbol-sort-key': ['get', 'n'] } },
    // The chosen organization is drawn again on top, so it stays visible even inside a cluster.
    { id: 'focus', type: 'symbol', source: 'focus', layout: { 'icon-image': tileId(t, 'f'), 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
    { id: 'focus-name', type: 'symbol', source: 'focus', layout: { 'icon-image': 'pill', 'icon-text-fit': 'both', 'icon-allow-overlap': true, 'text-field': ['get', 'label'], 'text-font': [FONT], 'text-size': 13, 'text-max-width': 40, 'text-allow-overlap': true, 'text-anchor': 'bottom', 'text-offset': ['step', ['get', 'n'], ['literal', [0, -2.3]], 2, ['literal', [0, -3.1]], 20, ['literal', [0, -3.6]]] }, paint: { 'text-color': '#fff' } },
  ];
  own(theme).forEach(l => map.addLayer(l));

  let types = new Set(), look = theme;
  const lit = id => !types.size || types.has(id);
  const near = (f, e) => { const p = map.project(f.geometry.coordinates); return Math.hypot(p.x - e.point.x, p.y - e.point.y); };
  const hit = e => map.queryRenderedFeatures([[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]], { layers: ['focus', 'orgs', 'names'] }).sort((a, b) => near(a, e) - near(b, e))[0];
  const tip = document.getElementById('tip');
  const hide = () => { tip.classList.remove('on'); tipFor = null; };
  let tipFor = null;
  map.on('click', async e => {
    const f = hit(e); if (!f) return;
    hide();
    const p = f.properties;
    if (p.cluster) {
      const z = await map.getSource('orgs').getClusterExpansionZoom(p.cluster_id);
      go({ center: f.geometry.coordinates, zoom: Math.min(z + .35, 16.2) }, 520);
    } else if (p.n > 1) onPlace(p.place); else onOrg(p.id);
  });
  if (matchMedia('(hover: hover)').matches) {
    map.on('mousemove', e => {
      const f = hit(e); map.getCanvas().style.cursor = f ? 'pointer' : '';
      if (!f) return hide();
      const p = f.properties, key = p.cluster ? 'c' + p.cluster_id : p.place + p.n;
      if (key === tipFor) return;
      tipFor = key; tip.replaceChildren(...describe(p));
      const at = map.project(f.geometry.coordinates), gap = 12 + sizeOf(p.n) / 2, below = at.y - gap - tip.offsetHeight < pad().top - 30;
      const half = tip.offsetWidth / 2 + 12, x = Math.max(half, Math.min(el.clientWidth - half, at.x));
      tip.dataset.side = below ? 'below' : 'above';
      tip.style.translate = `calc(${x}px - 50%) ${below ? at.y + gap + 'px' : `calc(${at.y - gap}px - 100%)`}`;
      tip.classList.add('on');
    });
    map.on('mouseout', hide); map.on('movestart', hide);
  }
  map.on('moveend', e => onMove(!!e.originalEvent));

  // The floating bars cover the edges of the map, so "the middle" is the middle of what is left.
  const shift = () => { const p = pad(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
  function go(to, duration = 900) {
    const o = { ...(to.center ? { offset: shift() } : {}), duration: still.matches ? 0 : duration, easing: t => 1 - (1 - t) ** 4, ...to };
    map.easeTo(o);
  }
  const feature = (place, g) => {
    const t = TYPES.map(() => 0); g.forEach(o => t[typeOf[o.type].i]++);
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [g[0].lng, g[0].lat] },
      properties: { place, id: g[0].id, type: g[0].type, mono: g[0].mono, pics: picsOf(g, false), more: picsOf(g, true), n: g.length, label: g.length > 1 ? g[0].address.split(',')[0] : g[0].name, ...Object.fromEntries(t.map((v, i) => [`t${i}`, v])) } };
  };
  const showOrg = o => o.place && go({ center: [o.lng, o.lat], zoom: Math.max(map.getZoom(), 15.4) }, 1000);
  return {
    map, go, showOrg,
    view: () => { const c = map.getCenter(); return [c.lng.toFixed(4), c.lat.toFixed(4), map.getZoom().toFixed(2), Math.round(map.getBearing())]; },
    middle: () => { const c = map.getContainer(), [x, y] = shift(); return map.unproject([c.clientWidth / 2 + x, c.clientHeight / 2 + y]); },
    // `list` becomes pins. `all` is the same search without the type filter: its colour stays loaded, so types can fade in and out.
    setOrgs(list, all, on) {
      const groups = new Map();
      for (const o of list) if (o.place) (groups.get(o.place) || groups.set(o.place, []).get(o.place)).push(o);
      map.getSource('orgs').setData({ type: 'FeatureCollection', features: [...groups].map(([place, g]) => feature(place, g)) });
      map.getSource('cells').setData(cells(all));
      types = new Set(on); showCells(map, lit, MAPS[look].cells);
    },
    bloom() { if (!still.matches) showCells(map, lit, MAPS[look].cells, 90); },
    setTheme(t) {
      look = t;
      for (const l of [...basemap(MAPS[t], FONT).layers, ...own(t)]) if (!l.id.startsWith('cell-')) for (const [k, v] of Object.entries(l.paint || {})) map.setPaintProperty(l.id, k, v);
      map.setLayoutProperty('orgs', 'icon-image', tileId(t)); map.setLayoutProperty('focus', 'icon-image', tileId(t, 'f'));
      showCells(map, lit, MAPS[t].cells);
    },
    // One organization gets its own tile and name; a building gets its count and address.
    focus(...list) {
      map.setFilter('names', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'place'], list[0]?.place ?? '']]);
      map.getSource('focus').setData(list[0]?.place ? feature(list[0].place, list) : empty());
    },
    // Moves only when the pin would sit under a bar or a panel.
    reveal(o) {
      if (!o.place) return;
      const p = map.project([o.lng, o.lat]), b = pad(), c = map.getContainer();
      if (p.x < b.left || p.y < b.top || p.x > c.clientWidth - b.right || p.y > c.clientHeight - b.bottom) go({ center: [o.lng, o.lat] }, 600);
    },
    showArea(a, duration = 1400) { const c = map.cameraForBounds(VIEWS[a], { bearing: map.getBearing(), padding: pad() }); map.easeTo({ center: c.center, zoom: c.zoom, duration: still.matches ? 0 : duration, easing: t => 1 - (1 - t) ** 4 }); },
  };
}
const empty = () => ({ type: 'FeatureCollection', features: [] });
